import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { getPool, q, q1, tx, type Db } from "./db";
import { AppError, conflict, badRequest, notFound, isPgCode, PG_EXCLUSION_VIOLATION } from "./errors";
import { getSettings } from "./settings";
import { normalizePhone } from "./format";
import { audit } from "./audit";
import { track } from "./analytics";
import { onArrived, onBooked, onCancelled } from "./messages";

export type SeatStatus = "free" | "taken" | "unavailable" | "held";

export type EventRow = {
  id: number;
  slug: string;
  hall_id: number;
  title: string;
  starts_at: Date;
  seating_start: Date;
  seating_end: Date;
  seating_mode: "seats" | "free";
  booking_open: boolean;
  status: "draft" | "published" | "postponed" | "cancelled";
  seat_price: number;
  is_demo: boolean;
};

export type Actor = { kind: "guest" } | { kind: "staff"; id: number; login: string } | { kind: "system" };

export function actorLabel(a: Actor) {
  return a.kind === "staff" ? `staff:${a.login}` : a.kind;
}

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function bookingCode() {
  const bytes = crypto.randomBytes(6);
  let s = "";
  for (const b of bytes) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `TB-${s}`;
}
export function newToken() {
  return crypto.randomBytes(24).toString("base64url");
}

async function loadEvent(db: Db, eventId: number, lock = false): Promise<EventRow> {
  const ev = await q1<EventRow>(`SELECT * FROM events WHERE id = $1 ${lock ? "FOR UPDATE" : ""}`, [eventId], db);
  if (!ev) throw notFound("Событие не найдено");
  return ev;
}

function assertBookable(ev: EventRow) {
  if (ev.status === "cancelled") throw new AppError(409, "event_cancelled", "Трансляция отменена");
  if (ev.status === "draft") throw notFound("Событие не найдено");
  if (ev.seating_mode !== "seats") throw new AppError(409, "free_seating", "На это событие вход без брони");
  if (!ev.booking_open) throw new AppError(409, "booking_closed", "Бронирование на это событие закрыто");
  if (new Date(ev.seating_end).getTime() <= Date.now()) throw new AppError(409, "event_over", "Трансляция уже закончилась");
}

/**
 * Доступность мест события. Возвращает только ID и статусы — без имён гостей.
 * Просроченные удержания считаются свободными независимо от фоновой очистки.
 */
export async function getAvailability(eventId: number, ownerKey?: string | null, db?: Db) {
  const rows = await q<{ id: number; status: SeatStatus }>(
    `WITH ev AS (
       SELECT id, hall_id, tstzrange(seating_start, seating_end, '[)') AS period FROM events WHERE id = $1
     )
     SELECT s.id,
       CASE
         WHEN NOT s.active THEN 'unavailable'
         WHEN bool_or(c.kind = 'booking') THEN 'taken'
         WHEN bool_or(c.kind = 'block') THEN 'unavailable'
         WHEN bool_or(c.kind = 'hold' AND h.owner_key = $2 AND c.event_id = ev.id) THEN 'held'
         WHEN bool_or(c.kind = 'hold') THEN 'unavailable'
         ELSE 'free'
       END AS status
     FROM ev
     JOIN seats s ON s.hall_id = ev.hall_id
     LEFT JOIN seat_claims c
       ON c.seat_id = s.id AND c.period && ev.period
      AND (c.kind <> 'hold' OR c.expires_at > now())
     LEFT JOIN holds h ON h.id = c.hold_id
     GROUP BY s.id, s.active
     ORDER BY s.id`,
    [eventId, ownerKey ?? ""],
    db,
  );
  return rows;
}

/**
 * Общая проверка и захват мест для всех каналов (сайт, админка, ручной ввод).
 * Блокирует строки физических мест в стабильном порядке, убирает просроченные удержания
 * по этим местам, проверяет пересечения периодов. Бросает 409 со списком занятых мест.
 * `ignoreBookingId` — для пересадки: собственные места брони не считаются конфликтом.
 */
async function lockAndCheckSeats(
  c: PoolClient,
  ev: EventRow,
  seatIds: number[],
  opts: { ignoreBookingId?: number; ignoreHoldOwner?: string } = {},
) {
  const ids = [...new Set(seatIds)].sort((a, b) => a - b);
  if (ids.length === 0) throw badRequest("Не выбраны места");
  const locked = await q<{ id: number }>(
    `SELECT id FROM seats WHERE id = ANY($1::int[]) AND hall_id = $2 AND active ORDER BY id FOR UPDATE`,
    [ids, ev.hall_id],
    c,
  );
  if (locked.length !== ids.length) {
    const ok = new Set(locked.map((r) => r.id));
    throw conflict("Некоторые места недоступны", { seatIds: ids.filter((i) => !ok.has(i)) });
  }
  // Просроченные удержания по этим местам удаляем прямо здесь — не ждём фоновой очистки
  await q(
    `DELETE FROM holds WHERE id IN (
       SELECT hold_id FROM seat_claims WHERE seat_id = ANY($1::int[]) AND kind = 'hold' AND expires_at <= now()
     )`,
    [ids],
    c,
  );
  const busy = await q<{ seat_id: number }>(
    `SELECT DISTINCT c.seat_id FROM seat_claims c
       LEFT JOIN holds h ON h.id = c.hold_id
      WHERE c.seat_id = ANY($1::int[])
        AND c.period && tstzrange($2::timestamptz, $3::timestamptz, '[)')
        AND NOT COALESCE(c.booking_id = $4::int, false)
        AND NOT COALESCE(c.kind = 'hold' AND h.owner_key = $5::text AND c.event_id = $6, false)`,
    [ids, ev.seating_start, ev.seating_end, opts.ignoreBookingId ?? null, opts.ignoreHoldOwner ?? null, ev.id],
    c,
  );
  if (busy.length) {
    throw conflict("Эти места уже заняты", { seatIds: busy.map((b) => b.seat_id) });
  }
  return ids;
}

async function insertClaims(
  c: PoolClient,
  ev: EventRow,
  seatIds: number[],
  claim: { kind: "hold"; holdId: string; expiresAt: Date } | { kind: "booking"; bookingId: number } | { kind: "block"; reason: string },
) {
  try {
    await q(
      `INSERT INTO seat_claims (seat_id, event_id, period, kind, hold_id, booking_id, block_reason, expires_at)
       SELECT unnest($1::int[]), $2, tstzrange($3::timestamptz, $4::timestamptz, '[)'), $5, $6::uuid, $7::int, $8::text, $9::timestamptz`,
      [
        seatIds,
        ev.id,
        ev.seating_start,
        ev.seating_end,
        claim.kind,
        claim.kind === "hold" ? claim.holdId : null,
        claim.kind === "booking" ? claim.bookingId : null,
        claim.kind === "block" ? claim.reason : null,
        claim.kind === "hold" ? claim.expiresAt : null,
      ],
      c,
    );
  } catch (e) {
    // Последний рубеж: ограничение EXCLUDE в БД
    if (isPgCode(e, PG_EXCLUSION_VIOLATION)) throw conflict("Эти места уже заняты", { seatIds });
    throw e;
  }
}

// ---------------------------------------------------------------- Удержание

export async function createHold(input: { eventId: number; seatIds: number[]; guests: number; ownerKey: string }) {
  const settings = await getSettings();
  const { eventId, seatIds, guests, ownerKey } = input;
  if (!Number.isInteger(guests) || guests < 1) throw badRequest("Неверное число гостей");
  if (guests > settings.maxGroup)
    throw badRequest(`За один раз можно забронировать до ${settings.maxGroup} мест. Для компании больше напиши администратору.`);
  if (new Set(seatIds).size !== guests) throw badRequest("Выбери места");
  // Уборка давно истёкших удержаний (на корректность не влияет — просрочка проверяется по времени)
  await q(`DELETE FROM holds WHERE expires_at < now() - interval '1 hour'`);

  return tx(async (c) => {
    const ev = await loadEvent(c, eventId);
    assertBookable(ev);
    // Новое удержание того же гостя на это событие заменяет предыдущее
    await q(`DELETE FROM holds WHERE event_id = $1 AND owner_key = $2`, [eventId, ownerKey], c);
    const ids = await lockAndCheckSeats(c, ev, seatIds);
    const hold = await q1<{ id: string; expires_at: Date }>(
      `INSERT INTO holds (event_id, owner_key, guests, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(mins => $4)) RETURNING id, expires_at`,
      [eventId, ownerKey, guests, settings.holdMinutes],
      c,
    );
    await insertClaims(c, ev, ids, { kind: "hold", holdId: hold!.id, expiresAt: hold!.expires_at });
    const now = await q1<{ now: Date }>("SELECT now() AS now", [], c);
    return { holdId: hold!.id, expiresAt: hold!.expires_at, serverNow: now!.now, seatIds: ids };
  });
}

export async function releaseHold(holdId: string, ownerKey: string) {
  await q(`DELETE FROM holds WHERE id = $1 AND owner_key = $2`, [holdId, ownerKey]);
}

export async function getHold(holdId: string, ownerKey: string) {
  const h = await q1<{ id: string; event_id: number; guests: number; expires_at: Date; expired: boolean }>(
    `SELECT id, event_id, guests, expires_at, expires_at <= now() AS expired FROM holds WHERE id = $1 AND owner_key = $2`,
    [holdId, ownerKey],
  );
  if (!h) return null;
  const seats = await q<{ seat_id: number }>(`SELECT seat_id FROM seat_claims WHERE hold_id = $1 ORDER BY seat_id`, [holdId]);
  return { ...h, seatIds: seats.map((s) => s.seat_id) };
}

// ---------------------------------------------------------------- Подтверждение

export type BookingContact = { name: string; phone: string; comment?: string | null };

function validateContact(input: BookingContact) {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) throw badRequest("Напиши имя");
  const phone = normalizePhone(input.phone);
  if (!phone) throw badRequest("Проверь номер: нужно 10 цифр после +7");
  const comment = input.comment?.trim().slice(0, 500) || null;
  return { name, phone, comment };
}

async function insertBooking(
  c: PoolClient,
  data: {
    eventId: number;
    name: string;
    phone: string;
    comment: string | null;
    guests: number;
    status: string;
    channel: string;
    source?: Record<string, unknown>;
    idempotencyKey?: string | null;
    createdBy?: number | null;
  },
) {
  for (let i = 0; i < 5; i++) {
    try {
      await c.query("SAVEPOINT ins_booking");
      const row = await q1<{ id: number; code: string; token: string }>(
        `INSERT INTO bookings (code, token, event_id, name, phone, comment, guests, status, channel, source, idempotency_key, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id, code, token`,
        [
          bookingCode(),
          newToken(),
          data.eventId,
          data.name,
          data.phone,
          data.comment,
          data.guests,
          data.status,
          data.channel,
          JSON.stringify(data.source ?? {}),
          data.idempotencyKey ?? null,
          data.createdBy ?? null,
        ],
        c,
      );
      await c.query("RELEASE SAVEPOINT ins_booking");
      return row!;
    } catch (e) {
      await c.query("ROLLBACK TO SAVEPOINT ins_booking");
      const detail = String((e as { constraint?: string }).constraint ?? "");
      if (isPgCode(e, "23505") && detail.includes("code")) continue; // совпал номер — генерируем снова
      throw e;
    }
  }
  throw new Error("Не удалось сгенерировать номер брони");
}

async function bookingByIdempotency(key: string, db?: Db) {
  return q1<{ id: number; code: string; token: string; status: string }>(
    `SELECT id, code, token, status FROM bookings WHERE idempotency_key = $1`,
    [key],
    db,
  );
}

export async function confirmHold(input: {
  holdId: string;
  ownerKey: string;
  contact: BookingContact;
  idempotencyKey: string;
  source?: Record<string, unknown>;
  visitor?: string | null;
}) {
  const contact = validateContact(input.contact);
  if (!input.idempotencyKey || input.idempotencyKey.length < 8) throw badRequest("Нет ключа запроса");
  const settings = await getSettings();

  // Повторная отправка формы — возвращаем ту же бронь
  const existing = await bookingByIdempotency(input.idempotencyKey);
  if (existing) return { ...existing, repeated: true };

  try {
    return await tx(async (c) => {
      const hold = await q1<{ id: string; event_id: number; owner_key: string; guests: number; valid: boolean }>(
        `SELECT id, event_id, owner_key, guests, expires_at > now() AS valid FROM holds WHERE id = $1 FOR UPDATE`,
        [input.holdId],
        c,
      );
      if (!hold) {
        const again = await bookingByIdempotency(input.idempotencyKey, c);
        if (again) return { ...again, repeated: true };
        throw new AppError(410, "hold_expired", "Время удержания истекло. Выбери места ещё раз.");
      }
      if (hold.owner_key !== input.ownerKey) throw new AppError(403, "not_owner", "Удержание принадлежит другому гостю");
      if (!hold.valid) {
        await q(`DELETE FROM holds WHERE id = $1`, [hold.id], c);
        throw new AppError(410, "hold_expired", "Время удержания истекло. Выбери места ещё раз.");
      }
      const ev = await loadEvent(c, hold.event_id);
      assertBookable(ev);
      const seatRows = await q<{ seat_id: number }>(
        `SELECT seat_id FROM seat_claims WHERE hold_id = $1 ORDER BY seat_id`,
        [hold.id],
        c,
      );
      const seatIds = seatRows.map((r) => r.seat_id);
      await q(`SELECT id FROM seats WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [seatIds], c);

      const status = settings.confirmationMode === "manual" ? "pending" : "confirmed";
      const b = await insertBooking(c, {
        eventId: ev.id,
        ...contact,
        guests: hold.guests,
        status,
        channel: "site",
        source: input.source,
        idempotencyKey: input.idempotencyKey,
      });
      await q(`INSERT INTO booking_seats (booking_id, seat_id) SELECT $1, unnest($2::int[])`, [b.id, seatIds], c);
      // Удержание превращается в бронь в той же транзакции — места не освобождаются ни на миг
      await q(
        `UPDATE seat_claims SET kind = 'booking', booking_id = $1, hold_id = NULL, expires_at = NULL WHERE hold_id = $2`,
        [b.id, hold.id],
        c,
      );
      await q(`DELETE FROM holds WHERE id = $1`, [hold.id], c);
      await audit(c, { kind: "guest" }, "booking.create", "booking", b.id, { status, seats: seatIds, channel: "site" });
      await onBooked(c, b.id);
      await track(c, { eventId: ev.id, type: "booking", visitor: input.visitor, source: input.source, qty: seatIds.length });
      return { ...b, status, repeated: false };
    });
  } catch (e) {
    // Гонка двух одинаковых запросов: второй упал на уникальности ключа — отдаём бронь первого
    if (isPgCode(e, "23505")) {
      const again = await bookingByIdempotency(input.idempotencyKey);
      if (again) return { ...again, repeated: true };
    }
    throw e;
  }
}

// ---------------------------------------------------------------- Ручная бронь (админка)

export async function staffCreateBooking(input: {
  eventId: number;
  seatIds: number[];
  contact: BookingContact;
  guests?: number;
  channel: "whatsapp" | "phone" | "walk_in" | "site";
  actor: Actor & { kind: "staff" };
  status?: "confirmed" | "arrived";
}) {
  const contact = validateContact(input.contact);
  return tx(async (c) => {
    const ev = await loadEvent(c, input.eventId);
    if (ev.status === "cancelled") throw new AppError(409, "event_cancelled", "Трансляция отменена");
    if (ev.seating_mode !== "seats") throw new AppError(409, "free_seating", "У события свободная посадка");
    const ids = await lockAndCheckSeats(c, ev, input.seatIds);
    const status = input.status ?? "confirmed";
    const b = await insertBooking(c, {
      eventId: ev.id,
      ...contact,
      guests: input.guests ?? ids.length,
      status,
      channel: input.channel,
      createdBy: input.actor.id,
    });
    if (status === "arrived") await q(`UPDATE bookings SET arrived_at = now() WHERE id = $1`, [b.id], c);
    await q(`INSERT INTO booking_seats (booking_id, seat_id) SELECT $1, unnest($2::int[])`, [b.id, ids], c);
    await insertClaims(c, ev, ids, { kind: "booking", bookingId: b.id });
    await audit(c, input.actor, "booking.create", "booking", b.id, { status, seats: ids, channel: input.channel });
    await onBooked(c, b.id);
    if (status === "arrived") await onArrived(c, b.id);
    await track(c, { eventId: ev.id, type: "booking", source: { channel: input.channel }, qty: ids.length });
    if (status === "arrived") await track(c, { eventId: ev.id, type: "arrived", qty: ids.length });
    return b;
  });
}

// ---------------------------------------------------------------- Изменение статуса

export async function cancelBooking(where: { token: string } | { id: number }, actor: Actor) {
  return tx(async (c) => {
    const b = await q1<{ id: number; event_id: number; status: string; guests: number }>(
      "token" in where
        ? `SELECT id, event_id, status, guests FROM bookings WHERE token = $1 FOR UPDATE`
        : `SELECT id, event_id, status, guests FROM bookings WHERE id = $1 FOR UPDATE`,
      ["token" in where ? where.token : where.id],
      c,
    );
    if (!b) throw notFound("Бронь не найдена");
    if (b.status === "cancelled") return { id: b.id, status: "cancelled", already: true };
    if (b.status === "arrived" && actor.kind === "guest") throw new AppError(409, "arrived", "Гость уже в зале");
    await q(`UPDATE bookings SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1`, [b.id], c);
    // Места сразу возвращаются в продажу
    const freed = await q(`DELETE FROM seat_claims WHERE booking_id = $1 RETURNING seat_id`, [b.id], c);
    await onCancelled(c, b.id);
    await audit(c, actor, "booking.cancel", "booking", b.id, { from: b.status });
    await track(c, { eventId: b.event_id, type: "cancelled", qty: freed.length });
    return { id: b.id, status: "cancelled", already: false };
  });
}

export async function setBookingStatus(bookingId: number, status: "confirmed" | "arrived" | "no_show", actor: Actor) {
  return tx(async (c) => {
    const b = await q1<{ id: number; event_id: number; status: string }>(
      `SELECT id, event_id, status FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
      c,
    );
    if (!b) throw notFound("Бронь не найдена");
    if (b.status === "cancelled") throw new AppError(409, "cancelled", "Бронь отменена — создайте новую");
    if (b.status === "no_show" && status !== "no_show") {
      // Восстановить бронь после ошибочной неявки можно, только если места ещё свободны
      const ev = await loadEvent(c, b.event_id);
      const seats = await q<{ seat_id: number }>(`SELECT seat_id FROM booking_seats WHERE booking_id = $1`, [b.id], c);
      const ids = await lockAndCheckSeats(c, ev, seats.map((s) => s.seat_id));
      await insertClaims(c, ev, ids, { kind: "booking", bookingId: b.id });
    }
    await q(
      `UPDATE bookings SET status = $2, updated_at = now(),
         arrived_at = CASE WHEN $2 = 'arrived' THEN now() ELSE arrived_at END WHERE id = $1`,
      [b.id, status],
      c,
    );
    if (status === "no_show") {
      // Неявка освобождает места
      await q(`DELETE FROM seat_claims WHERE booking_id = $1`, [b.id], c);
    }
    const qty = (await q(`SELECT 1 FROM booking_seats WHERE booking_id = $1`, [b.id], c)).length;
    if (status === "arrived" || status === "no_show") await track(c, { eventId: b.event_id, type: status, qty });
    if (status === "arrived") await onArrived(c, b.id);
    if (status === "no_show") await onCancelled(c, b.id);
    await audit(c, actor, `booking.${status}`, "booking", b.id, { from: b.status });
    return { id: b.id, status };
  });
}

/**
 * Пересадка: сначала проверяем и занимаем новые места, и только после успешной
 * замены освобождаем старые. Всё в одной транзакции.
 */
export async function reseatBooking(bookingId: number, newSeatIds: number[], actor: Actor) {
  return tx(async (c) => {
    const b = await q1<{ id: number; event_id: number; status: string }>(
      `SELECT id, event_id, status FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
      c,
    );
    if (!b) throw notFound("Бронь не найдена");
    if (!["pending", "confirmed", "arrived"].includes(b.status)) throw new AppError(409, "inactive", "Бронь неактивна");
    const ev = await loadEvent(c, b.event_id);
    const old = (await q<{ seat_id: number }>(`SELECT seat_id FROM booking_seats WHERE booking_id = $1`, [b.id], c)).map(
      (r) => r.seat_id,
    );
    // Блокируем старые и новые места вместе в стабильном порядке
    const ids = await lockAndCheckSeats(c, ev, [...newSeatIds], { ignoreBookingId: b.id });
    await q(`SELECT id FROM seats WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [old], c);
    const toAdd = ids.filter((i) => !old.includes(i));
    const toRemove = old.filter((i) => !ids.includes(i));
    if (toAdd.length) await insertClaims(c, ev, toAdd, { kind: "booking", bookingId: b.id });
    if (toRemove.length) {
      await q(`DELETE FROM seat_claims WHERE booking_id = $1 AND seat_id = ANY($2::int[])`, [b.id, toRemove], c);
    }
    await q(`DELETE FROM booking_seats WHERE booking_id = $1`, [b.id], c);
    await q(`INSERT INTO booking_seats (booking_id, seat_id) SELECT $1, unnest($2::int[])`, [b.id, ids], c);
    await q(`UPDATE bookings SET updated_at = now() WHERE id = $1`, [b.id], c);
    await audit(c, actor, "booking.reseat", "booking", b.id, { from: old, to: ids });
    return { id: b.id, seatIds: ids };
  });
}

// ---------------------------------------------------------------- Закрытие мест

/** Закрыть места (ряд, всю трибуну) под частное мероприятие. Занятые бронью места пропускаются. */
export async function blockSeats(eventId: number, seatIds: number[], reason: string, actor: Actor) {
  return tx(async (c) => {
    const ev = await loadEvent(c, eventId);
    const ids = [...new Set(seatIds)].sort((a, b) => a - b);
    await q(`SELECT id FROM seats WHERE id = ANY($1::int[]) AND hall_id = $2 ORDER BY id FOR UPDATE`, [ids, ev.hall_id], c);
    await q(
      `DELETE FROM holds WHERE id IN (SELECT hold_id FROM seat_claims WHERE seat_id = ANY($1::int[]) AND kind='hold' AND expires_at <= now())`,
      [ids],
      c,
    );
    const busy = new Set(
      (
        await q<{ seat_id: number }>(
          `SELECT seat_id FROM seat_claims WHERE seat_id = ANY($1::int[]) AND period && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
          [ids, ev.seating_start, ev.seating_end],
          c,
        )
      ).map((r) => r.seat_id),
    );
    const free = ids.filter((i) => !busy.has(i));
    if (free.length) await insertClaims(c, ev, free, { kind: "block", reason: reason || "Закрыто" });
    await audit(c, actor, "seats.block", "event", ev.id, { seats: free, skipped: [...busy], reason });
    return { blocked: free, skipped: [...busy] };
  });
}

export async function unblockSeats(eventId: number, seatIds: number[], actor: Actor) {
  return tx(async (c) => {
    const rows = await q(
      `DELETE FROM seat_claims WHERE event_id = $1 AND kind = 'block' AND seat_id = ANY($2::int[]) RETURNING seat_id`,
      [eventId, seatIds],
      c,
    );
    await audit(c, actor, "seats.unblock", "event", eventId, { seats: rows.map((r) => r.seat_id) });
    return { unblocked: rows.length };
  });
}

// ---------------------------------------------------------------- Изменение времени события

export type PeriodConflict = {
  seat_id: number;
  row: number;
  label: string;
  number: number;
  other_event: string;
  booking_code: string | null;
  name: string | null;
  phone: string | null;
  kind: string;
};

/**
 * Продление/перенос матча. Если новый период посадки задевает брони других событий,
 * изменения не применяются: возвращаем список затронутых броней для ручного решения.
 */
export async function changeEventPeriod(
  eventId: number,
  next: { startsAt?: Date; seatingStart: Date; seatingEnd: Date; postponed?: boolean; note?: string | null },
  actor: Actor,
): Promise<{ ok: true } | { ok: false; conflicts: PeriodConflict[] }> {
  if (next.seatingEnd <= next.seatingStart) throw badRequest("Окончание посадки должно быть позже начала");
  return tx(async (c) => {
    const ev = await loadEvent(c, eventId, true);
    const seatIds = (await q<{ seat_id: number }>(`SELECT seat_id FROM seat_claims WHERE event_id = $1`, [eventId], c)).map(
      (r) => r.seat_id,
    );
    if (seatIds.length) {
      await q(`SELECT id FROM seats WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [seatIds], c);
      await q(
        `DELETE FROM holds WHERE id IN (SELECT hold_id FROM seat_claims WHERE seat_id = ANY($1::int[]) AND kind='hold' AND expires_at <= now())`,
        [seatIds],
        c,
      );
      const conflicts = await q<PeriodConflict>(
        `SELECT DISTINCT c.seat_id, r.number AS row, r.label, s.number, e.title AS other_event,
                b.code AS booking_code, b.name, b.phone, c.kind
           FROM seat_claims c
           JOIN seats s ON s.id = c.seat_id
           JOIN hall_rows r ON r.id = s.row_id
           JOIN events e ON e.id = c.event_id
           LEFT JOIN bookings b ON b.id = c.booking_id
          WHERE c.seat_id = ANY($1::int[]) AND c.event_id <> $2
            AND c.period && tstzrange($3::timestamptz, $4::timestamptz, '[)')
          ORDER BY r.number, s.number`,
        [seatIds, eventId, next.seatingStart, next.seatingEnd],
        c,
      );
      if (conflicts.length) return { ok: false as const, conflicts };
    }
    await q(
      `UPDATE events SET starts_at = COALESCE($2, starts_at), seating_start = $3, seating_end = $4,
         status = CASE WHEN $5 THEN 'postponed' ELSE status END,
         status_note = COALESCE($6, status_note)
       WHERE id = $1`,
      [eventId, next.startsAt ?? null, next.seatingStart, next.seatingEnd, !!next.postponed, next.note ?? null],
      c,
    );
    await q(
      `UPDATE seat_claims SET period = tstzrange($2::timestamptz, $3::timestamptz, '[)') WHERE event_id = $1`,
      [eventId, next.seatingStart, next.seatingEnd],
      c,
    );
    await audit(c, actor, next.postponed ? "event.postpone" : "event.period", "event", eventId, {
      from: { starts_at: ev.starts_at, seating_start: ev.seating_start, seating_end: ev.seating_end },
      to: next,
    });
    return { ok: true as const };
  });
}

/** Отмена трансляции: места освобождаются, брони остаются для обзвона гостей. */
export async function cancelEvent(eventId: number, note: string | null, actor: Actor) {
  return tx(async (c) => {
    await loadEvent(c, eventId, true);
    await q(`UPDATE events SET status = 'cancelled', booking_open = false, status_note = $2 WHERE id = $1`, [eventId, note], c);
    await q(`DELETE FROM seat_claims WHERE event_id = $1`, [eventId], c);
    await q(`DELETE FROM holds WHERE event_id = $1`, [eventId], c);
    await audit(c, actor, "event.cancel", "event", eventId, { note });
  });
}

// ---------------------------------------------------------------- Лист ожидания

export async function addToWaitlist(input: { eventId: number; contact: BookingContact; groupSize: number }) {
  const contact = validateContact(input.contact);
  if (!Number.isInteger(input.groupSize) || input.groupSize < 1 || input.groupSize > 30) throw badRequest("Размер группы");
  const ev = await q1<{ id: number; status: string }>(`SELECT id, status FROM events WHERE id = $1`, [input.eventId]);
  if (!ev || ev.status === "draft") throw notFound("Событие не найдено");
  const row = await q1<{ id: number }>(
    `INSERT INTO waitlist (event_id, name, phone, group_size, comment) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [input.eventId, contact.name, contact.phone, input.groupSize, contact.comment],
  );
  await audit(undefined, { kind: "guest" }, "waitlist.add", "waitlist", row!.id, { eventId: input.eventId });
  return row!;
}

// ---------------------------------------------------------------- Бронь для гостя

const GUEST_BOOKING = `
  SELECT b.id, b.code, b.token, b.name, b.phone, b.guests, b.status, b.created_at,
         json_build_object('id', e.id, 'slug', e.slug, 'title', e.title, 'starts_at', e.starts_at, 'time_known', e.time_known,
           'seating_start', e.seating_start, 'seating_end', e.seating_end, 'status', e.status, 'status_note', e.status_note,
           'seat_price', e.seat_price, 'is_demo', e.is_demo, 'sport', e.sport, 'stage', e.stage) AS event,
         (SELECT COALESCE(json_agg(json_build_object('id', s.id, 'label', r.label, 'number', s.number) ORDER BY r.number, s.number), '[]')
            FROM booking_seats bs JOIN seats s ON s.id = bs.seat_id JOIN hall_rows r ON r.id = s.row_id WHERE bs.booking_id = b.id) AS seats
    FROM bookings b JOIN events e ON e.id = b.event_id`;

export type GuestBooking = {
  id: number;
  code: string;
  token: string;
  name: string;
  phone: string;
  guests: number;
  status: "pending" | "confirmed" | "arrived" | "cancelled" | "no_show";
  created_at: Date;
  event: {
    id: number;
    slug: string;
    title: string;
    starts_at: string;
    time_known: boolean;
    seating_start: string;
    seating_end: string;
    status: string;
    status_note: string | null;
    seat_price: number;
    is_demo: boolean;
    sport: string;
    stage: string | null;
  };
  seats: { id: number; label: string; number: number }[];
};

export async function getBookingByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return q1<GuestBooking>(`${GUEST_BOOKING} WHERE b.token = $1`, [token]);
}

/** Предстоящие брони гостя: совпасть должны и телефон, и имя. */
export async function getGuestBookings(guest: { name: string; phone: string }) {
  return q<GuestBooking>(
    `${GUEST_BOOKING} WHERE b.phone = $1 AND lower(b.name) = lower($2)
        AND b.status IN ('pending','confirmed','arrived') AND e.seating_end > now() - interval '3 hours'
      ORDER BY e.starts_at`,
    [guest.phone, guest.name],
  );
}

/** После начала трансляции: освободить места всех, кто не пришёл (раздел 6 ТЗ). */
export async function releaseNoShows(eventId: number, actor: Actor) {
  const ev = await loadEvent(getPool(), eventId);
  if (new Date(ev.starts_at).getTime() > Date.now()) throw new AppError(409, "not_started", "Бронь держится до начала трансляции");
  const rows = await q<{ id: number }>(`SELECT id FROM bookings WHERE event_id = $1 AND status IN ('pending','confirmed') ORDER BY id`, [eventId]);
  for (const r of rows) await setBookingStatus(r.id, "no_show", actor);
  return { released: rows.length };
}

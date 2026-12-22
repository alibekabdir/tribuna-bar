import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { resetDemo, eventId, seat, statusOf, q, q1, getPool } from "./helpers";
import {
  createHold,
  confirmHold,
  cancelBooking,
  staffCreateBooking,
  reseatBooking,
  setBookingStatus,
  blockSeats,
  changeEventPeriod,
  getAvailability,
  addToWaitlist,
  cancelEvent,
  getGuestBookings,
  releaseNoShows,
} from "@/lib/booking";
import { createOrder, getOwnOrder } from "@/lib/orders";
import { dayWords } from "@/lib/format";
import { AppError } from "@/lib/errors";
import { saveSettings } from "@/lib/settings";

const staff = { kind: "staff" as const, id: 1, login: "admin" };
const contact = { name: "Алибек", phone: "+7 701 123 45 67" };

async function expectError(p: Promise<unknown>, status: number) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).status).toBe(status);
    return e as AppError;
  }
  throw new Error(`ожидалась ошибка ${status}`);
}

beforeEach(async () => {
  await resetDemo();
});
afterAll(async () => {
  await getPool().end();
});

describe("удержание и бронь", () => {
  it("гость бронирует два места: удержание → подтверждение → одна бронь на оба места", async () => {
    const ev = await eventId("demo-kairat-astana");
    const s1 = await seat(2, 5);
    const s2 = await seat(2, 1);
    const hold = await createHold({ eventId: ev, seatIds: [s1, s2], guests: 2, ownerKey: "guest-a" });
    expect(new Date(hold.expiresAt).getTime() - new Date(hold.serverNow).getTime()).toBeCloseTo(5 * 60e3, -3);
    expect(await statusOf(ev, s1, "guest-a")).toBe("held");
    expect(await statusOf(ev, s1, "guest-b")).toBe("unavailable"); // чужое удержание — недоступно

    const b = await confirmHold({ holdId: hold.holdId, ownerKey: "guest-a", contact, idempotencyKey: "idem-key-0001" });
    expect(b.status).toBe("confirmed");
    const seats = await q(`SELECT seat_id FROM booking_seats WHERE booking_id = $1`, [b.id]);
    expect(seats).toHaveLength(2);
    expect(await statusOf(ev, s1)).toBe("taken");
    const booking = await q1<{ phone: string }>(`SELECT phone FROM bookings WHERE id = $1`, [b.id]);
    expect(booking!.phone).toBe("+77011234567");
  });

  it("два гостя одновременно берут последнее место — удержание получает только один", async () => {
    const ev = await eventId("demo-kairat-astana");
    const s = await seat(4, 4);
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) => createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: `racer-${i}` })),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    const fails = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    for (const f of fails) expect((f.reason as AppError).status).toBe(409);
  });

  it("одновременное подтверждение: сайт и администратор на одно место — проходит один", async () => {
    const ev = await eventId("demo-kairat-astana");
    const s = await seat(3, 1);
    const hold = await createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: "g" });
    const [a, b] = await Promise.allSettled([
      confirmHold({ holdId: hold.holdId, ownerKey: "g", contact, idempotencyKey: "race-confirm-1" }),
      staffCreateBooking({ eventId: ev, seatIds: [s], contact, channel: "phone", actor: staff }),
    ]);
    // Место удержано гостем — ручная бронь должна получить 409, бронь гостя проходит
    expect(a.status).toBe("fulfilled");
    expect(b.status).toBe("rejected");
    expect(((b as PromiseRejectedResult).reason as AppError).status).toBe(409);
    const n = await q(`SELECT 1 FROM seat_claims WHERE seat_id = $1 AND event_id = $2`, [s, ev]);
    expect(n).toHaveLength(1);
  });

  it("если одно место группы занято, группа не оформляется частично", async () => {
    const ev = await eventId("demo-kairat-astana");
    const free = await seat(2, 2);
    const taken = await seat(2, 3); // занято демо-бронью
    const err = await expectError(createHold({ eventId: ev, seatIds: [free, taken], guests: 2, ownerKey: "g" }), 409);
    expect(err.extra.seatIds).toEqual([taken]);
    expect(await statusOf(ev, free)).toBe("free");
    expect(await q(`SELECT 1 FROM holds`)).toHaveLength(0);
  });

  it("повторная отправка формы возвращает ту же бронь, в том числе параллельно", async () => {
    const ev = await eventId("demo-kairat-astana");
    const s = await seat(1, 1);
    const hold = await createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: "g" });
    const args = { holdId: hold.holdId, ownerKey: "g", contact, idempotencyKey: "same-key-123" };
    const [r1, r2, r3] = await Promise.all([confirmHold(args), confirmHold(args), confirmHold(args)]);
    expect(new Set([r1.code, r2.code, r3.code]).size).toBe(1);
    const r4 = await confirmHold(args);
    expect(r4.code).toBe(r1.code);
    expect(r4.repeated).toBe(true);
    expect(await q(`SELECT 1 FROM bookings WHERE event_id = $1 AND channel = 'site'`, [ev])).toHaveLength(1);
  });

  it("после истечения таймера место свободно без фоновой очистки, подтверждение отклоняется", async () => {
    const ev = await eventId("demo-kairat-astana");
    const s = await seat(1, 2);
    const hold = await createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: "slow" });
    await q(`UPDATE holds SET expires_at = now() - interval '1 second' WHERE id = $1`, [hold.holdId]);
    await q(`UPDATE seat_claims SET expires_at = now() - interval '1 second' WHERE hold_id = $1`, [hold.holdId]);
    expect(await statusOf(ev, s)).toBe("free");
    // Другой гость может занять место, хотя запись старого удержания ещё в базе
    await createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: "fast" });
    await expectError(confirmHold({ holdId: hold.holdId, ownerKey: "slow", contact, idempotencyKey: "late-key-1" }), 410);
  });

  it("чужое удержание нельзя подтвердить", async () => {
    const ev = await eventId("demo-kairat-astana");
    const hold = await createHold({ eventId: ev, seatIds: [await seat(1, 3)], guests: 1, ownerKey: "owner" });
    await expectError(confirmHold({ holdId: hold.holdId, ownerKey: "thief", contact, idempotencyKey: "thief-key-1" }), 403);
  });

  it("число мест должно совпадать с числом гостей и не превышать лимит группы", async () => {
    const ev = await eventId("demo-kairat-astana");
    await expectError(createHold({ eventId: ev, seatIds: [await seat(1, 1)], guests: 2, ownerKey: "g" }), 400);
    const many = await Promise.all([1, 2, 3, 4, 5].flatMap((n) => [seat(5, n), seat(6, n)]));
    await expectError(createHold({ eventId: ev, seatIds: many, guests: 10, ownerKey: "g" }), 400);
  });

  it("отмена гостем сразу возвращает места в продажу", async () => {
    const ev = await eventId("demo-kairat-astana");
    const s = await seat(1, 4);
    const hold = await createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: "g" });
    const b = await confirmHold({ holdId: hold.holdId, ownerKey: "g", contact, idempotencyKey: "cancel-key-1" });
    const token = (await q1<{ token: string }>(`SELECT token FROM bookings WHERE id = $1`, [b.id]))!.token;
    await cancelBooking({ token }, { kind: "guest" });
    expect(await statusOf(ev, s)).toBe("free");
    const again = await cancelBooking({ token }, { kind: "guest" });
    expect(again.already).toBe(true);
  });

  it("ручной режим: заявка в статусе pending удерживает места", async () => {
    await saveSettings({ confirmationMode: "manual" });
    const ev = await eventId("demo-kairat-astana");
    const s = await seat(1, 5);
    const hold = await createHold({ eventId: ev, seatIds: [s], guests: 1, ownerKey: "g" });
    const b = await confirmHold({ holdId: hold.holdId, ownerKey: "g", contact, idempotencyKey: "manual-key-1" });
    expect(b.status).toBe("pending");
    expect(await statusOf(ev, s)).toBe("taken");
  });
});

describe("пересечения периодов посадки", () => {
  it("параллельная трансляция занимает те же физические места", async () => {
    const kairat = await eventId("demo-kairat-astana");
    const fener = await eventId("demo-fenerbahce-real");
    const s = await seat(4, 1); // занято на Фенербахче, периоды посадки пересекаются
    expect(await statusOf(kairat, s)).toBe("taken");
    await expectError(createHold({ eventId: kairat, seatIds: [s], guests: 1, ownerKey: "g" }), 409);
    // Бронь на Кайрат блокирует то же место на Фенербахче
    const s2 = await seat(4, 5);
    await staffCreateBooking({ eventId: kairat, seatIds: [s2], contact, channel: "whatsapp", actor: staff });
    expect(await statusOf(fener, s2)).toBe("taken");
  });

  it("ночной матч: посадка через полночь не пересекается со следующим днём", async () => {
    const real = await eventId("demo-real-city"); // 00:00, посадка 23:15–02:30
    const navi = await eventId("demo-navi-spirit"); // вечер того же дня
    const s = await seat(1, 5); // занято на Реал — Сити
    expect(await statusOf(real, s)).toBe("taken");
    expect(await statusOf(navi, s)).toBe("free");
  });

  it("стык интервалов без пересечения допустим", async () => {
    const kairat = await eventId("demo-kairat-astana");
    const ev = await q1<{ seating_end: Date; hall_id: number }>(`SELECT seating_end, hall_id FROM events WHERE id = $1`, [kairat]);
    const next = await q1<{ id: number }>(
      `INSERT INTO events (slug, hall_id, sport, title, starts_at, seating_start, seating_end, status)
       VALUES ('back-to-back', $1, 'football', 'Следующий', $2::timestamptz + interval '15 min', $2, $2::timestamptz + interval '2 hours', 'published')
       RETURNING id`,
      [ev!.hall_id, ev!.seating_end],
    );
    const s = await seat(2, 3); // занято на Кайрат до seating_end
    const hold = await createHold({ eventId: next!.id, seatIds: [s], guests: 1, ownerKey: "g" });
    expect(hold.seatIds).toEqual([s]);
  });

  it("продление матча с конфликтом не применяется и показывает затронутые брони", async () => {
    const kairat = await eventId("demo-kairat-astana");
    // На Кайрат бронируем 2-8; затем занимаем 2-8 на Фенербахче нельзя (пересечение)…
    // Поэтому проверим конфликт через новое событие сразу после Кайрата
    const ev = await q1<{ seating_start: Date; seating_end: Date; hall_id: number }>(
      `SELECT seating_start, seating_end, hall_id FROM events WHERE id = $1`,
      [kairat],
    );
    const later = await q1<{ id: number }>(
      `INSERT INTO events (slug, hall_id, sport, title, starts_at, seating_start, seating_end, status)
       VALUES ('later', $1, 'football', 'Позже', $2::timestamptz + interval '3 hours', $2::timestamptz + interval '3 hours', $2::timestamptz + interval '5 hours', 'published')
       RETURNING id`,
      [ev!.hall_id, ev!.seating_end],
    );
    const s = await seat(2, 3); // занято на Кайрат
    await staffCreateBooking({ eventId: later!.id, seatIds: [s], contact: { name: "Поздний", phone: "+77010000000" }, channel: "phone", actor: staff });
    const res = await changeEventPeriod(
      kairat,
      { seatingStart: ev!.seating_start, seatingEnd: new Date(new Date(ev!.seating_end).getTime() + 4 * 3600e3) },
      staff,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.conflicts.map((x) => x.name)).toContain("Поздний");
    }
    // Небольшое продление без конфликта применяется вместе с периодами мест
    const ok = await changeEventPeriod(
      kairat,
      { seatingStart: ev!.seating_start, seatingEnd: new Date(new Date(ev!.seating_end).getTime() + 30 * 60e3) },
      staff,
    );
    expect(ok.ok).toBe(true);
  });
});

describe("администратор", () => {
  it("пересадка: старые места освобождаются только после занятия новых", async () => {
    const ev = await eventId("demo-kairat-astana");
    const a = await seat(1, 1);
    const b = await seat(1, 2);
    const busy = await seat(2, 3);
    const bk = await staffCreateBooking({ eventId: ev, seatIds: [a, b], contact, channel: "phone", actor: staff });
    await expectError(reseatBooking(bk.id, [busy, b], staff), 409);
    expect(await statusOf(ev, a)).toBe("taken"); // старые места не потеряны
    const c = await seat(1, 3);
    await reseatBooking(bk.id, [b, c], staff);
    expect(await statusOf(ev, a)).toBe("free");
    expect(await statusOf(ev, c)).toBe("taken");
  });

  it("закрытие ряда пропускает занятые места; неявка освобождает места", async () => {
    const ev = await eventId("demo-kairat-astana");
    const row2 = (await q<{ id: number }>(`SELECT s.id FROM seats s JOIN hall_rows r ON r.id=s.row_id WHERE r.number=2`)).map((r) => r.id);
    const res = await blockSeats(ev, row2, "Корпоратив", staff);
    expect(res.skipped).toHaveLength(2);
    expect(res.blocked).toHaveLength(3);
    const bk = await staffCreateBooking({ eventId: ev, seatIds: [await seat(3, 1)], contact, channel: "walk_in", actor: staff });
    await setBookingStatus(bk.id, "no_show", staff);
    expect(await statusOf(ev, await seat(3, 1))).toBe("free");
  });

  it("отмена трансляции освобождает места, брони остаются для обзвона", async () => {
    const ev = await eventId("demo-kairat-astana");
    await cancelEvent(ev, "Матч перенесён организатором", staff);
    expect(await q(`SELECT 1 FROM seat_claims WHERE event_id = $1`, [ev])).toHaveLength(0);
    // Места, занятые параллельной трансляцией, остаются занятыми
    expect(await statusOf(ev, await seat(4, 1))).toBe("taken");
    expect(await statusOf(ev, await seat(2, 3))).toBe("free");
    expect((await q(`SELECT 1 FROM bookings WHERE event_id = $1`, [ev])).length).toBeGreaterThan(0);
    await expectError(createHold({ eventId: ev, seatIds: [await seat(1, 1)], guests: 1, ownerKey: "g" }), 409);
  });

  it("лист ожидания и свободная посадка", async () => {
    const ufc = await eventId("demo-ufc");
    expect((await getAvailability(ufc)).every((s) => s.status === "taken")).toBe(true);
    const w = await addToWaitlist({ eventId: ufc, contact, groupSize: 3 });
    expect(w.id).toBeGreaterThan(0);
    const free = await eventId("demo-ao-final");
    const err = await expectError(createHold({ eventId: free, seatIds: [await seat(1, 1)], guests: 1, ownerKey: "g" }), 409);
    expect(err.code).toBe("free_seating");
  });
});

describe("ТЗ от 14.12.2026", () => {
  it("после брони в очередь WhatsApp ставится подтверждение, после второй — приглашение в рассылку", async () => {
    const ev = await eventId("demo-kairat-astana");
    const next = await eventId("demo-navi-spirit");
    const book = (e: number, s: number) => staffCreateBooking({ eventId: e, seatIds: [s], contact, channel: "phone", actor: staff });
    const first = await book(ev, await seat(5, 1));
    const m = await q<{ kind: string; body: string }>(`SELECT kind, body FROM messages WHERE booking_id = $1`, [first.id]);
    expect(m.map((x) => x.kind)).toEqual(["confirm"]);
    expect(m[0].body).toContain("Трибуна, ряд 5, место 1");
    const second = await book(next, await seat(31, 6));
    expect(await q(`SELECT 1 FROM messages WHERE booking_id = $1 AND kind = 'subscribe'`, [second.id])).toHaveLength(1);
    await setBookingStatus(first.id, "arrived", staff);
    const f = await q1<{ later: boolean }>(`SELECT send_after > (SELECT seating_end FROM events WHERE id = $2) AS later FROM messages WHERE booking_id = $1 AND kind = 'followup'`, [first.id, ev]);
    expect(f!.later).toBe(true);
  });

  it("заказ: цена и обслуживание 10% считаются на сервере, повтор не создаёт второй заказ, стоп-лист отклоняется", async () => {
    const beer = (await q1<{ id: number }>(`SELECT id FROM menu_items WHERE name = 'Tribuna beer'`))!.id;
    const args = { seatId: await seat(2, 1), items: [{ id: beer, option: 1, qty: 2 }], owner: "g", idempotencyKey: "order-key-1", guest: null };
    const [a, b] = await Promise.all([createOrder(args), createOrder(args)]);
    expect(a.id).toBe(b.id);
    const o = await getOwnOrder(a.id, "g");
    expect(o).toMatchObject({ subtotal: 750000, service: 75000, total: 825000, seat: "Трибуна, ряд 2, место 1" });
    expect(await getOwnOrder(a.id, "чужой")).toBeNull();
    await q(`UPDATE menu_items SET available = false WHERE id = $1`, [beer]);
    await expectError(createOrder({ ...args, idempotencyKey: "order-key-2" }), 409);
  });

  it("после начала матча места непришедших освобождаются, пришедшие остаются", async () => {
    const ev = await eventId("demo-kairat-astana");
    await expectError(releaseNoShows(ev, staff), 409);
    const here = await staffCreateBooking({ eventId: ev, seatIds: [await seat(5, 1)], contact, channel: "phone", actor: staff, status: "arrived" });
    await q(`UPDATE events SET starts_at = now() - interval '5 min' WHERE id = $1`, [ev]);
    expect((await releaseNoShows(ev, staff)).released).toBe(1);
    expect(await statusOf(ev, await seat(2, 3))).toBe("free");
    expect(await q(`SELECT 1 FROM seat_claims WHERE booking_id = $1`, [here.id])).toHaveLength(1);
  });

  it("«Мои брони» открываются только при совпадении имени и телефона", async () => {
    await staffCreateBooking({ eventId: await eventId("demo-navi-spirit"), seatIds: [await seat(5, 1)], contact, channel: "phone", actor: staff });
    expect(await getGuestBookings({ name: "алибек", phone: "+77011234567" })).toHaveLength(1);
    expect(await getGuestBookings({ name: "Другой", phone: "+77011234567" })).toHaveLength(0);
  });

  it("ночной матч подписан двумя днями недели", () => {
    expect(dayWords(new Date("2027-01-21T01:00:00+05:00"))).toBe("ночь со среды на четверг");
    expect(dayWords(new Date("2027-01-23T22:30:00+05:00"))).toBe("суббота");
  });
});

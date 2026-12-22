import { q, q1, type Db } from "./db";
import { getSettings } from "./settings";
import { eventWhenLine, fmtMoney, seatLines, TZ_OFFSET_HOURS } from "./format";

/** Тексты и порядок отправки — раздел 7 ТЗ. */
export const SOURCES = ["Instagram", "2ГИС или карты", "от друзей", "сообщество болельщиков", "от блогера", "реклама в лифте или в городе", "увидел вывеску", "другое"];

type Info = {
  id: number;
  name: string;
  phone: string;
  title: string;
  starts_at: Date;
  time_known: boolean;
  seating_end: Date;
  seat_price: number;
  seats: { label: string; number: number }[];
};

const load = (c: Db, id: number) =>
  q1<Info>(
    `SELECT b.id, b.name, b.phone, e.title, e.starts_at, e.time_known, e.seating_end, e.seat_price,
       (SELECT COALESCE(json_agg(json_build_object('label', r.label, 'number', s.number) ORDER BY r.number, s.number), '[]')
          FROM booking_seats bs JOIN seats s ON s.id = bs.seat_id JOIN hall_rows r ON r.id = s.row_id WHERE bs.booking_id = b.id) AS seats
       FROM bookings b JOIN events e ON e.id = b.event_id WHERE b.id = $1`,
    [id],
    c,
  );

const push = (c: Db, b: Info, kind: string, body: string, at: Date) =>
  q(
    `INSERT INTO messages (booking_id, kind, name, phone, body, send_after) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (booking_id, kind) DO NOTHING`,
    [b.id, kind, b.name, b.phone, body, at],
    c,
  );

export async function onBooked(c: Db, bookingId: number) {
  const [b, s] = [(await load(c, bookingId))!, await getSettings(c)];
  const lines = [
    `Спасибо за бронирование в ${s.barName}!`,
    `Событие: ${b.title}`,
    `Дата и время: ${eventWhenLine(b)}`,
    `Твои места: ${seatLines(b.seats).join("; ")}`,
    ...(b.seat_price > 0 ? [`Депозит: ${fmtMoney(b.seat_price)} на человека, оплачивается в баре`] : []),
    `Адрес: ${s.address}, ${s.addressNote}`,
    `Как пройти: ${s.twoGisUrl}`,
    ...(s.parkingPhoto ? [`Парковка: ${s.parkingPhoto}`] : []),
  ];
  await push(c, b, "confirm", lines.join("\n"), new Date());

  // После второй брони — одно приглашение в рассылку, если гость ещё не подписан
  const n = await q1<{ bookings: number; invited: boolean; subscribed: boolean }>(
    `SELECT (SELECT count(*) FROM bookings WHERE phone = $1 AND status <> 'cancelled')::int AS bookings,
            EXISTS (SELECT 1 FROM messages WHERE phone = $1 AND kind = 'subscribe') AS invited,
            EXISTS (SELECT 1 FROM subscribers WHERE phone = $1) AS subscribed`,
    [b.phone],
    c,
  );
  if (n!.bookings >= 2 && !n!.invited && !n!.subscribed)
    await push(c, b, "subscribe", "Хочешь узнавать об открытии брони первым? Подпишись на рассылку в WhatsApp, и мы будем уведомлять тебя первым. Рассылку можно отключить в любое время", new Date());
}

/** На следующий день после визита, в полдень по Астане. До визита гостя вопросами не беспокоим. */
export async function onArrived(c: Db, bookingId: number) {
  const b = (await load(c, bookingId))!;
  const t = new Date(new Date(b.seating_end).getTime() + (6 + TZ_OFFSET_HOURS) * 3600e3);
  const noon = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 12 - TZ_OFFSET_HOURS);
  const at = new Date(noon < t.getTime() - TZ_OFFSET_HOURS * 3600e3 ? noon + 86400e3 : noon);
  await push(c, b, "followup", `Спасибо, что был с нами. Как всё прошло?\n\nПодскажи, откуда ты о нас узнал?\n${SOURCES.map((x, i) => `${i + 1}. ${x}`).join("\n")}`, at);
}

export const onCancelled = (c: Db, bookingId: number) =>
  q(`UPDATE messages SET status = 'skipped' WHERE booking_id = $1 AND status = 'pending'`, [bookingId], c);

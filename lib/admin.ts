import { q, q1 } from "./db";

export type HallPlan = {
  width: number;
  height: number;
  layout: { screen?: Box; entrance?: Box };
};
type Box = { x: number; y: number; w: number; h: number; label: string };

export async function getHallPlan(hallId: number) {
  return (await q1<HallPlan>(`SELECT scheme_width AS width, scheme_height AS height, scheme_layout AS layout FROM halls WHERE id = $1`, [hallId]))!;
}

export type BoardSeat = {
  id: number;
  row: number;
  label: string; // «Трибуна, ряд 2»
  short: string; // «2», «С1», «Бар», «Балк.»
  number: number;
  block: number;
  x: number;
  y: number;
  qr_code: string;
  state: "free" | "hold" | "booking" | "block" | "other_event";
  booking_id: number | null;
  block_reason: string | null;
  other_event: string | null;
};

export type BoardBooking = {
  id: number;
  code: string;
  token: string;
  name: string;
  phone: string;
  comment: string | null;
  guests: number;
  status: string;
  channel: string;
  created_at: Date;
  arrived_at: Date | null;
  seats: { id: number; label: string; short: string; number: number }[];
};

/** Всё для экрана администратора по одному матчу: места с владельцами, брони, лист ожидания. */
export async function getBoard(eventId: number) {
  const ev = await q1<{ id: number; hall_id: number; seating_start: Date; seating_end: Date }>(
    `SELECT id, hall_id, seating_start, seating_end FROM events WHERE id = $1`,
    [eventId],
  );
  if (!ev) return null;
  const seats = await q<BoardSeat>(
    `SELECT s.id, r.number AS row, r.label, r.short, s.number, s.block, s.scheme_x::float AS x, s.scheme_y::float AS y, s.qr_code,
       COALESCE(
         (SELECT CASE WHEN c.event_id <> $1 AND c.kind <> 'hold' THEN 'other_event' ELSE c.kind END
            FROM seat_claims c
           WHERE c.seat_id = s.id AND c.period && tstzrange($2::timestamptz, $3::timestamptz, '[)')
             AND (c.kind <> 'hold' OR c.expires_at > now())
           ORDER BY (c.event_id = $1) DESC LIMIT 1), 'free') AS state,
       (SELECT c.booking_id FROM seat_claims c WHERE c.seat_id = s.id AND c.event_id = $1 AND c.kind = 'booking' LIMIT 1) AS booking_id,
       (SELECT c.block_reason FROM seat_claims c WHERE c.seat_id = s.id AND c.event_id = $1 AND c.kind = 'block' LIMIT 1) AS block_reason,
       (SELECT e.title FROM seat_claims c JOIN events e ON e.id = c.event_id
         WHERE c.seat_id = s.id AND c.event_id <> $1 AND c.kind <> 'hold'
           AND c.period && tstzrange($2::timestamptz, $3::timestamptz, '[)') LIMIT 1) AS other_event
     FROM seats s JOIN hall_rows r ON r.id = s.row_id
    WHERE s.hall_id = $4 AND s.active
    ORDER BY r.number, s.number`,
    [eventId, ev.seating_start, ev.seating_end, ev.hall_id],
  );
  const bookings = await q<BoardBooking>(
    `SELECT b.id, b.code, b.token, b.name, b.phone, b.comment, b.guests, b.status, b.channel, b.created_at, b.arrived_at,
       COALESCE(json_agg(json_build_object('id', s.id, 'label', r.label, 'short', r.short, 'number', s.number) ORDER BY r.number, s.number)
         FILTER (WHERE s.id IS NOT NULL), '[]') AS seats
     FROM bookings b
     LEFT JOIN booking_seats bs ON bs.booking_id = b.id
     LEFT JOIN seats s ON s.id = bs.seat_id
     LEFT JOIN hall_rows r ON r.id = s.row_id
    WHERE b.event_id = $1
    GROUP BY b.id
    ORDER BY CASE b.status WHEN 'pending' THEN 0 WHEN 'confirmed' THEN 1 WHEN 'arrived' THEN 2 ELSE 3 END, b.created_at`,
    [eventId],
  );
  const waitlist = await q<{ id: number; name: string; phone: string; group_size: number; comment: string | null; status: string; created_at: Date }>(
    `SELECT id, name, phone, group_size, comment, status, created_at FROM waitlist WHERE event_id = $1 ORDER BY created_at`,
    [eventId],
  );
  return { seats, bookings, waitlist };
}

export async function searchBookings(term: string) {
  const t = term.trim();
  if (t.length < 2) return [];
  const digits = t.replace(/\D/g, "");
  return q<{ id: number; code: string; name: string; phone: string; status: string; guests: number; event_id: number; title: string; starts_at: Date }>(
    `SELECT b.id, b.code, b.name, b.phone, b.status, b.guests, b.event_id, e.title, e.starts_at
       FROM bookings b JOIN events e ON e.id = b.event_id
      WHERE b.name ILIKE $1 OR b.code ILIKE $1 OR ($2 <> '' AND regexp_replace(b.phone, '\\D', '', 'g') LIKE $3)
      ORDER BY e.starts_at DESC LIMIT 50`,
    [`%${t}%`, digits, `%${digits}%`],
  );
}

export async function listAdminEvents(scope: "upcoming" | "past" | "all") {
  return q<{
    id: number;
    slug: string;
    title: string;
    sport: string;
    starts_at: Date;
    seating_end: Date;
    status: string;
    seating_mode: string;
    booking_open: boolean;
    is_demo: boolean;
    tournament: string | null;
    bookings: number;
    people: number;
    pending: number;
    waitlist: number;
  }>(
    `SELECT e.id, e.slug, e.title, e.sport, e.starts_at, e.seating_end, e.status, e.seating_mode, e.booking_open, e.is_demo,
       t.name AS tournament,
       (SELECT count(*) FROM bookings b WHERE b.event_id = e.id AND b.status IN ('pending','confirmed','arrived'))::int AS bookings,
       (SELECT count(*) FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE b.event_id = e.id AND b.status IN ('pending','confirmed','arrived'))::int AS people,
       (SELECT count(*) FROM bookings b WHERE b.event_id = e.id AND b.status = 'pending')::int AS pending,
       (SELECT count(*) FROM waitlist w WHERE w.event_id = e.id AND w.status = 'waiting')::int AS waitlist
     FROM events e LEFT JOIN tournaments t ON t.id = e.tournament_id
     WHERE ${scope === "upcoming" ? "e.seating_end > now() - interval '6 hours'" : scope === "past" ? "e.seating_end <= now()" : "true"}
     ORDER BY e.starts_at ${scope === "past" ? "DESC" : "ASC"}
     LIMIT 200`,
  );
}

export function csv(rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Защита от формул при открытии в Excel
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
    return /[",;\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

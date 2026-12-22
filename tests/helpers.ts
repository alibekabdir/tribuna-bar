import fs from "node:fs";
for (const f of [".env.local", ".env"]) if (fs.existsSync(f)) process.loadEnvFile(f);
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

import type { PoolClient } from "pg";
import { getPool, q, q1 } from "@/lib/db";
import { seed } from "../scripts/seed";

/** События с известными пересечениями: завтра вечером две параллельные трансляции, ночь, следующий вечер. */
async function fixtures(c: PoolClient) {
  const day = Math.floor((Date.now() + 5 * 3600e3) / 86400e3) * 86400e3 - 5 * 3600e3;
  const at = (d: number, h: number, m = 0) => new Date(day + d * 86400e3 + (h * 60 + m) * 60e3);
  const list: [string, Date, string, number[][]][] = [
    ["demo-kairat-astana", at(1, 20), "seats", [[2, 3], [2, 4], [3, 3], [3, 4], [3, 5]]],
    ["demo-real-city", at(2, 0), "seats", [[1, 5]]],
    ["demo-fenerbahce-real", at(1, 22, 30), "seats", [[4, 1], [4, 2]]],
    ["demo-ao-final", at(1, 18), "free", []],
    ["demo-navi-spirit", at(2, 19), "seats", []],
    ["demo-ufc", at(4, 21), "seats", [[0, 0]]],
  ];
  for (const [slug, start, mode, busy] of list) {
    const ev = (
      await c.query(
        `INSERT INTO events (slug, hall_id, sport, title, starts_at, seating_start, seating_end, seating_mode, status)
         SELECT $1, id, 'football', $1, $2::timestamptz, $2::timestamptz - interval '45 min', $2::timestamptz + interval '150 min', $3, 'published' FROM halls RETURNING id`,
        [slug, start, mode],
      )
    ).rows[0].id;
    if (!busy.length) continue;
    const b = (await c.query(`INSERT INTO bookings (code, token, event_id, name, phone, guests, status, channel) VALUES ($1,$1,$2,'Занято','+77000000001',1,'confirmed','phone') RETURNING id`, [slug, ev])).rows[0].id;
    const all = busy[0][0] === 0;
    await c.query(
      `INSERT INTO seat_claims (seat_id, event_id, period, kind, booking_id)
       SELECT s.id, e.id, tstzrange(e.seating_start, e.seating_end, '[)'), 'booking', $2
         FROM seats s JOIN hall_rows r ON r.id = s.row_id, events e
        WHERE e.id = $1 AND ($3 OR (r.number || '-' || s.number) = ANY($4))`,
      [ev, b, all, busy.map((x) => x.join("-"))],
    );
  }
}

export async function resetDemo() {
  const c = await getPool().connect();
  try {
    await c.query("BEGIN");
    await c.query("TRUNCATE settings");
    await seed(c);
    await c.query("TRUNCATE events, bookings, seat_claims, messages CASCADE");
    await fixtures(c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

export async function eventId(slug: string) {
  return (await q1<{ id: number }>(`SELECT id FROM events WHERE slug = $1`, [slug]))!.id;
}

export async function seat(row: number, number: number) {
  return (await q1<{ id: number }>(
    `SELECT s.id FROM seats s JOIN hall_rows r ON r.id = s.row_id WHERE r.number = $1 AND s.number = $2`,
    [row, number],
  ))!.id;
}

export async function statusOf(eventId: number, seatId: number, owner?: string) {
  const { getAvailability } = await import("@/lib/booking");
  return (await getAvailability(eventId, owner)).find((s) => s.id === seatId)!.status;
}

export { q, q1, getPool };

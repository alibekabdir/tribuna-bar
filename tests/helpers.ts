import fs from "node:fs";
for (const f of [".env.local", ".env"]) if (fs.existsSync(f)) process.loadEnvFile(f);
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

import { getPool, q, q1 } from "@/lib/db";
import { seed } from "../scripts/seed";

export async function resetDemo() {
  const c = await getPool().connect();
  try {
    await c.query("BEGIN");
    await c.query("TRUNCATE settings");
    await seed(c);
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

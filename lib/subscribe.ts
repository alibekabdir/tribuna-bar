import { q1 } from "./db";
import type { Guest } from "./guest";

/** Предлагаем рассылку после второй брони; кто уже отказался или подписан — не предлагаем повторно. */
export async function subscriptionState(g: Guest): Promise<"offer" | "on" | "none"> {
  const r = await q1<{ n: number; active: boolean | null }>(
    `SELECT (SELECT count(*) FROM bookings WHERE phone = $1 AND lower(name) = lower($2) AND status <> 'cancelled')::int AS n,
            (SELECT active FROM subscribers WHERE phone = $1) AS active`,
    [g.phone, g.name],
  );
  return r!.active ? "on" : r!.active === null && r!.n >= 2 ? "offer" : "none";
}

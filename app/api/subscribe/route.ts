import { q } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { currentGuest } from "@/lib/guest";
import { route } from "@/lib/http";

const need = async () => {
  const g = await currentGuest();
  if (!g) throw new AppError(401, "unauthorized", "Сначала войди по имени и телефону");
  return g;
};

export async function POST() {
  return route(async () => {
    const g = await need();
    await q(`INSERT INTO subscribers (phone, name) VALUES ($1,$2) ON CONFLICT (phone) DO UPDATE SET active = true, name = EXCLUDED.name`, [g.phone, g.name]);
    await q(`UPDATE messages SET status = 'skipped' WHERE phone = $1 AND kind = 'subscribe' AND status = 'pending'`, [g.phone]);
    return { ok: true };
  });
}

export async function DELETE() {
  return route(async () => {
    const g = await need();
    await q(`UPDATE subscribers SET active = false WHERE phone = $1`, [g.phone]);
    return { ok: true };
  });
}

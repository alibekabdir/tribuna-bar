import { getHold, releaseHold } from "@/lib/booking";
import { guestKeys, route } from "@/lib/http";
import { notFound } from "@/lib/errors";
import { q1 } from "@/lib/db";

const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const { id } = await ctx.params;
    const { owner } = await guestKeys();
    if (!owner || !UUID.test(id)) throw notFound("Удержание не найдено");
    const h = await getHold(id, owner);
    if (!h || h.expired) throw notFound("Удержание истекло");
    const now = await q1<{ now: Date }>("SELECT now() AS now");
    return { holdId: h.id, eventId: h.event_id, guests: h.guests, seatIds: h.seatIds, expiresAt: h.expires_at, serverNow: now!.now };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const { id } = await ctx.params;
    const { owner } = await guestKeys();
    if (owner && UUID.test(id)) await releaseHold(id, owner);
    return { ok: true };
  });
}

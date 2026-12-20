import { getAvailability } from "@/lib/booking";
import { guestKeys, route } from "@/lib/http";
import { q1 } from "@/lib/db";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const { id } = await ctx.params;
    const { owner } = await guestKeys();
    const seats = await getAvailability(Number(id), owner);
    const now = await q1<{ now: Date }>("SELECT now() AS now");
    return { seats, serverNow: now!.now };
  });
}

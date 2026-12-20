import { cancelBooking } from "@/lib/booking";
import { route } from "@/lib/http";
import { notFound } from "@/lib/errors";

export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return route(async () => {
    const { token } = await ctx.params;
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw notFound("Бронь не найдена");
    return cancelBooking({ token }, { kind: "guest" });
  });
}

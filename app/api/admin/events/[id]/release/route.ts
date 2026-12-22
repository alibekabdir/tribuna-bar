import { staffActor } from "@/lib/auth";
import { releaseNoShows } from "@/lib/booking";
import { adminRoute } from "@/lib/http";

/** Матч начался: места тех, кто не пришёл, возвращаются гостям без брони. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["hall_admin"], async (u) => releaseNoShows(Number((await ctx.params).id), staffActor(u)));
}

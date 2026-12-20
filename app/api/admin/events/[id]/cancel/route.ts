import { adminRoute, readJson } from "@/lib/http";
import { cancelEvent } from "@/lib/booking";
import { staffActor } from "@/lib/auth";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["marketer"], async (u) => {
    const id = Number((await ctx.params).id);
    const body = await readJson<{ note?: string }>(req);
    await cancelEvent(id, body.note?.slice(0, 300) ?? null, staffActor(u));
    return { ok: true };
  });
}

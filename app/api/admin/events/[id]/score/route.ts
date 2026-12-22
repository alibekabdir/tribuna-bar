import { z } from "zod";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";
import { q } from "@/lib/db";
import { badRequest } from "@/lib/errors";
import { adminRoute, readJson } from "@/lib/http";

const s = z.number().int().min(0).max(99);
const Body = z.object({ a: s, b: s });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["hall_admin", "marketer"], async (u) => {
    const id = Number((await ctx.params).id);
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Впишите итоговый счёт");
    await q(`UPDATE events SET final_a = $2, final_b = $3 WHERE id = $1`, [id, parsed.data.a, parsed.data.b]);
    await audit(undefined, staffActor(u), "event.score", "event", id, parsed.data);
    return { ok: true };
  });
}

import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { q } from "@/lib/db";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";
import { badRequest } from "@/lib/errors";

const Body = z.object({ id: z.number().int(), status: z.enum(["waiting", "offered", "booked", "closed"]) });

export async function PATCH(req: Request) {
  return adminRoute(["hall_admin"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверные данные");
    await q(`UPDATE waitlist SET status = $2 WHERE id = $1`, [parsed.data.id, parsed.data.status]);
    await audit(undefined, staffActor(u), "waitlist.status", "waitlist", parsed.data.id, { status: parsed.data.status });
    return { ok: true };
  });
}

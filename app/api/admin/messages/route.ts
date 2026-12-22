import { z } from "zod";
import { q } from "@/lib/db";
import { badRequest } from "@/lib/errors";
import { adminRoute, readJson } from "@/lib/http";

const Body = z.object({ id: z.number().int(), status: z.enum(["pending", "sent", "skipped"]) });

export async function PATCH(req: Request) {
  return adminRoute(["hall_admin"], async () => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверные данные");
    await q(`UPDATE messages SET status = $2, sent_at = CASE WHEN $2 = 'sent' THEN now() END WHERE id = $1`, [parsed.data.id, parsed.data.status]);
    return { ok: true };
  });
}

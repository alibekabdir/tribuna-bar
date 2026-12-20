import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { q, q1, tx } from "@/lib/db";
import { badRequest, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";

const Body = z.object({
  markers: z.array(z.object({ seatId: z.number().int(), x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).optional(),
  publish: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["marketer"], async (u) => {
    const id = Number((await ctx.params).id);
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверные данные");
    const photo = await q1<{ id: number; hall_id: number }>(`SELECT id, hall_id FROM hall_photos WHERE id = $1`, [id]);
    if (!photo) throw notFound();
    return tx(async (c) => {
      if (parsed.data.markers) {
        await q(`DELETE FROM seat_markers WHERE photo_id = $1`, [id], c);
        for (const m of parsed.data.markers) {
          await q(`INSERT INTO seat_markers (photo_id, seat_id, x, y) SELECT $1, $2, $3, $4 WHERE EXISTS (SELECT 1 FROM seats WHERE id = $2 AND hall_id = $5)`, [id, m.seatId, m.x, m.y, photo.hall_id], c);
        }
      }
      if (parsed.data.publish !== undefined) {
        if (parsed.data.publish) {
          const missing = await q1<{ n: number }>(
            `SELECT count(*)::int AS n FROM seats s WHERE s.hall_id = $1 AND s.active AND NOT EXISTS (SELECT 1 FROM seat_markers m WHERE m.photo_id = $2 AND m.seat_id = s.id)`,
            [photo.hall_id, id],
            c,
          );
          if (missing!.n > 0) throw badRequest(`Разметка неполная: не отмечено мест — ${missing!.n}. До публикации гостям будет доступна только схема.`);
          await q(`UPDATE hall_photos SET published = false WHERE hall_id = $1`, [photo.hall_id], c);
        }
        await q(`UPDATE hall_photos SET published = $2 WHERE id = $1`, [id, parsed.data.publish], c);
      }
      await audit(c, staffActor(u), "photo.update", "hall_photo", id, { markers: parsed.data.markers?.length, publish: parsed.data.publish });
      return { ok: true };
    });
  });
}

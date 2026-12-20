import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { q, q1 } from "@/lib/db";
import { badRequest, isPgCode } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";

const Body = z.object({
  id: z.number().int().optional(),
  slug: z.string().regex(/^[a-z0-9-]{3,60}$/, "Адрес: латиница, цифры и дефис"),
  name: z.string().min(2).max(80),
  sport: z.string().min(2).max(30),
  poster_url: z.string().max(500).nullable(),
  sort_order: z.number().int(),
});

export async function POST(req: Request) {
  return adminRoute(["marketer"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Проверьте поля");
    const d = parsed.data;
    try {
      const row = d.id
        ? await q1<{ id: number }>(`UPDATE tournaments SET slug=$2, name=$3, sport=$4, poster_url=$5, sort_order=$6 WHERE id=$1 RETURNING id`, [d.id, d.slug, d.name, d.sport, d.poster_url, d.sort_order])
        : await q1<{ id: number }>(`INSERT INTO tournaments (slug, name, sport, poster_url, sort_order) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [d.slug, d.name, d.sport, d.poster_url, d.sort_order]);
      await audit(undefined, staffActor(u), d.id ? "tournament.update" : "tournament.create", "tournament", row!.id, { name: d.name });
      return { id: row!.id };
    } catch (e) {
      if (isPgCode(e, "23505")) throw badRequest("Такой адрес турнира уже есть");
      throw e;
    }
  });
}

export async function DELETE(req: Request) {
  return adminRoute(["marketer"], async (u) => {
    const id = Number(new URL(req.url).searchParams.get("id"));
    await q(`DELETE FROM tournaments WHERE id = $1`, [id]);
    await audit(undefined, staffActor(u), "tournament.delete", "tournament", id);
    return { ok: true };
  });
}

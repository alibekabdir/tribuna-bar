import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { q, q1, tx } from "@/lib/db";
import { badRequest } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";

const Create = z.object({ url: z.string().startsWith("/"), width: z.number().int().positive(), height: z.number().int().positive() });

/** Новый снимок трибуны. Метки копируются с текущего снимка как черновик — их нужно проверить до публикации. */
export async function POST(req: Request) {
  return adminRoute(["marketer"], async (u) => {
    const parsed = Create.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Нужны адрес и размеры снимка");
    const hall = await q1<{ id: number }>(`SELECT id FROM halls ORDER BY id LIMIT 1`);
    return tx(async (c) => {
      const prev = await q1<{ id: number }>(`SELECT id FROM hall_photos WHERE hall_id = $1 ORDER BY published DESC, created_at DESC LIMIT 1`, [hall!.id], c);
      const p = await q1<{ id: number }>(
        `INSERT INTO hall_photos (hall_id, url, width, height) VALUES ($1,$2,$3,$4) RETURNING id`,
        [hall!.id, parsed.data.url, parsed.data.width, parsed.data.height],
        c,
      );
      if (prev) await q(`INSERT INTO seat_markers (photo_id, seat_id, x, y) SELECT $1, seat_id, x, y FROM seat_markers WHERE photo_id = $2`, [p!.id, prev.id], c);
      await audit(c, staffActor(u), "photo.create", "hall_photo", p!.id, { copiedFrom: prev?.id ?? null });
      return { id: p!.id };
    });
  });
}

export async function GET() {
  return adminRoute(["marketer"], async () => {
    const photos = await q(`SELECT id, url, width, height, is_mockup, published, created_at FROM hall_photos ORDER BY created_at DESC`);
    return { photos };
  });
}


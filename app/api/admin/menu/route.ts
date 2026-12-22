import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { q, q1 } from "@/lib/db";
import { badRequest } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";

const Variant = z.object({ name: z.string().min(1).max(60), price: z.number().int().min(0), portion: z.string().max(40).optional() });
const Body = z.discriminatedUnion("type", [
  z.object({ type: z.literal("category"), id: z.number().int().optional(), name: z.string().min(1).max(60), sort_order: z.number().int(), visible: z.boolean() }),
  z.object({
    type: z.literal("item"),
    id: z.number().int().optional(),
    category_id: z.number().int(),
    name: z.string().min(1).max(100),
    composition: z.string().max(300).nullable(),
    portion: z.string().max(40).nullable(),
    price: z.number().int().min(0),
    photo_url: z.string().max(300).nullable(),
    variants: z.array(Variant).max(8),
    available: z.boolean(),
    visible: z.boolean(),
    sort_order: z.number().int(),
    group_name: z.string().max(60).nullable(),
    base_name: z.string().max(60).nullable(),
    recommended: z.boolean(),
    spicy: z.boolean(),
  }),
  z.object({ type: z.literal("stop"), id: z.number().int(), available: z.boolean() }),
]);

export async function POST(req: Request) {
  return adminRoute(["menu_editor"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Проверьте поля");
    const d = parsed.data;
    const actor = staffActor(u);
    if (d.type === "stop") {
      await q(`UPDATE menu_items SET available = $2 WHERE id = $1`, [d.id, d.available]);
      await audit(undefined, actor, d.available ? "menu.unstop" : "menu.stop", "menu_item", d.id);
      return { ok: true };
    }
    if (d.type === "category") {
      const row = d.id
        ? await q1<{ id: number }>(`UPDATE menu_categories SET name=$2, sort_order=$3, visible=$4 WHERE id=$1 RETURNING id`, [d.id, d.name, d.sort_order, d.visible])
        : await q1<{ id: number }>(`INSERT INTO menu_categories (name, sort_order, visible) VALUES ($1,$2,$3) RETURNING id`, [d.name, d.sort_order, d.visible]);
      await audit(undefined, actor, "menu.category", "menu_category", row!.id, { name: d.name });
      return { id: row!.id };
    }
    const vals = [d.category_id, d.name, d.composition, d.portion, d.price, d.photo_url, JSON.stringify(d.variants), d.available, d.visible, d.sort_order, d.group_name, d.base_name, d.recommended, d.spicy];
    const row = d.id
      ? await q1<{ id: number }>(
          `UPDATE menu_items SET category_id=$2, name=$3, composition=$4, portion=$5, price=$6, photo_url=$7, variants=$8, available=$9, visible=$10, sort_order=$11, group_name=$12, base_name=$13, recommended=$14, spicy=$15 WHERE id=$1 RETURNING id`,
          [d.id, ...vals],
        )
      : await q1<{ id: number }>(
          `INSERT INTO menu_items (category_id, name, composition, portion, price, photo_url, variants, available, visible, sort_order, group_name, base_name, recommended, spicy) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
          vals,
        );
    await audit(undefined, actor, "menu.item", "menu_item", row!.id, { name: d.name, price: d.price });
    return { id: row!.id };
  });
}

export async function DELETE(req: Request) {
  return adminRoute(["menu_editor"], async (u) => {
    const url = new URL(req.url);
    const id = Number(url.searchParams.get("id"));
    const type = url.searchParams.get("type");
    if (type === "category") await q(`DELETE FROM menu_categories WHERE id = $1`, [id]);
    else await q(`DELETE FROM menu_items WHERE id = $1`, [id]);
    await audit(undefined, staffActor(u), "menu.delete", type === "category" ? "menu_category" : "menu_item", id);
    return { ok: true };
  });
}

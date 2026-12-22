import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { MenuEditor } from "@/components/admin/MenuEditor";

export default async function MenuAdminPage() {
  if (!hasRole((await currentStaff())!, "menu_editor")) redirect("/admin");
  const cats = await q<{ id: number; name: string; sort_order: number; visible: boolean }>(`SELECT id, name, sort_order, visible FROM menu_categories ORDER BY sort_order, id`);
  const items = await q(`SELECT id, category_id, name, composition, portion, price, photo_url, variants, available, visible, sort_order, group_name, base_name, recommended, spicy FROM menu_items ORDER BY sort_order, id`);
  const data = cats.map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) }));
  return (
    <>
      <h1>Меню и стоп-лист</h1>
      <p className="muted small">Изменения сразу видны на сайте и по QR на местах. Один каталог для сайта и зала.</p>
      <MenuEditor cats={JSON.parse(JSON.stringify(data))} />
    </>
  );
}

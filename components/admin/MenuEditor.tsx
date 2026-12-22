"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi, uploadImage } from "./api";

type Item = {
  id: number;
  name: string;
  composition: string | null;
  portion: string | null;
  price: number;
  photo_url: string | null;
  variants: { name: string; price: number; portion?: string }[];
  available: boolean;
  group_name: string | null;
  base_name: string | null;
  recommended: boolean;
  spicy: boolean;
};
type Cat = { id: number; name: string; sort_order: number; visible: boolean; items: (Item & { visible: boolean; sort_order: number })[] };

const tenge = (t: number) => (t / 100).toLocaleString("ru-RU");

export function MenuEditor({ cats }: { cats: Cat[] }) {
  const router = useRouter();
  const [item, setItem] = useState<(Item & { category_id: number; visible: boolean; sort_order: number }) | null>(null);
  const [cat, setCat] = useState<{ id?: number; name: string; sort_order: number; visible: boolean } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const post = async (body: unknown) => {
    const r = await adminApi("/api/admin/menu", "POST", body);
    if (!r.ok) setMsg(r.data.message ?? "Ошибка");
    else {
      setMsg(null);
      router.refresh();
    }
    return r.ok;
  };
  return (
    <div className="stack">
      <div className="actions">
        <button className="btn btn-primary btn-sm" onClick={() => setCat({ name: "", sort_order: cats.length, visible: true })}>+ Категория</button>
      </div>
      {msg && <div className="notice notice-bad small">{msg}</div>}
      {cat && (
        <div className="card row-flex">
          <input value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} placeholder="Название категории" style={{ flex: 1, minHeight: 40, borderRadius: 10, background: "var(--graphite-2)", color: "var(--text)", border: "1px solid var(--line)", padding: "0 10px" }} />
          <input type="number" value={cat.sort_order} onChange={(e) => setCat({ ...cat, sort_order: Number(e.target.value) })} style={{ width: 70, minHeight: 40, borderRadius: 10, background: "var(--graphite-2)", color: "var(--text)", border: "1px solid var(--line)", padding: "0 8px" }} aria-label="Порядок" />
          <label className="check"><input type="checkbox" checked={cat.visible} onChange={(e) => setCat({ ...cat, visible: e.target.checked })} /> видна</label>
          <button className="btn btn-primary btn-sm" onClick={async () => (await post({ type: "category", ...cat })) && setCat(null)}>Сохранить</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setCat(null)}>Отмена</button>
        </div>
      )}
      {item && (
        <div className="card form-grid cols-2">
          <div className="field"><label>Название</label><input value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} /></div>
          <div className="field">
            <label>Категория</label>
            <select value={item.category_id} onChange={(e) => setItem({ ...item, category_id: Number(e.target.value) })}>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="field"><label>Подраздел</label><input value={item.group_name ?? ""} onChange={(e) => setItem({ ...item, group_name: e.target.value })} placeholder="Горячие" /></div>
          <div className="field"><label>Название основной цены (если вариантов несколько)</label><input value={item.base_name ?? ""} onChange={(e) => setItem({ ...item, base_name: e.target.value })} placeholder="Tribuna beer" /></div>
          <label className="check"><input type="checkbox" checked={item.recommended} onChange={(e) => setItem({ ...item, recommended: e.target.checked })} /> Рекомендуем (звёздочка)</label>
          <label className="check"><input type="checkbox" checked={item.spicy} onChange={(e) => setItem({ ...item, spicy: e.target.checked })} /> Острое (перчик)</label>
          <div className="field full"><label>Состав</label><input value={item.composition ?? ""} onChange={(e) => setItem({ ...item, composition: e.target.value })} /></div>
          <div className="field"><label>Вес или объём</label><input value={item.portion ?? ""} onChange={(e) => setItem({ ...item, portion: e.target.value })} placeholder="350 г / 0,5 л" /></div>
          <div className="field"><label>Цена, ₸</label><input type="number" min={0} value={item.price / 100} onChange={(e) => setItem({ ...item, price: Math.round(Number(e.target.value) * 100) })} /></div>
          <div className="field full">
            <label>Другие варианты и цены (по строке: название; цена ₸)</label>
            <textarea
              defaultValue={item.variants.map((v) => [v.name, v.price / 100, v.portion ?? ""].join("; ")).join("\n")}
              onChange={(e) =>
                setItem({
                  ...item,
                  variants: e.target.value
                    .split("\n")
                    .map((l) => l.split(";").map((x) => x.trim()))
                    .filter((p) => p[0] && p[1])
                    .map(([name, price, portion]) => ({ name, price: Math.round(Number(price.replace(/\s/g, "").replace(",", ".")) * 100) || 0, ...(portion ? { portion } : {}) })),
                })
              }
              placeholder="3 кружки; 3750"
            />
          </div>
          <div className="field">
            <label>Фото</label>
            {item.photo_url && <img src={item.photo_url} alt="" style={{ width: 88, height: 88, objectFit: "cover", borderRadius: 8 }} />}
            <input type="file" accept="image/*" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = await uploadImage(f);
              if ("error" in r) setMsg(r.error); else setItem({ ...item, photo_url: r.url });
            }} />
          </div>
          <div className="field"><label>Порядок</label><input type="number" value={item.sort_order} onChange={(e) => setItem({ ...item, sort_order: Number(e.target.value) })} /></div>
          <label className="check"><input type="checkbox" checked={item.available} onChange={(e) => setItem({ ...item, available: e.target.checked })} /> В наличии (снимите — блюдо уйдёт в стоп-лист)</label>
          <label className="check"><input type="checkbox" checked={item.visible} onChange={(e) => setItem({ ...item, visible: e.target.checked })} /> Показывать в меню</label>
          <div className="actions full">
            <button className="btn btn-primary btn-sm" onClick={async () => (await post({ type: "item", id: item.id || undefined, category_id: item.category_id, name: item.name, composition: item.composition || null, portion: item.portion || null, price: item.price, photo_url: item.photo_url, variants: item.variants, available: item.available, visible: item.visible, sort_order: item.sort_order, group_name: item.group_name || null, base_name: item.base_name || null, recommended: item.recommended, spicy: item.spicy })) && setItem(null)}>Сохранить</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setItem(null)}>Отмена</button>
          </div>
        </div>
      )}
      {cats.map((c) => (
        <section key={c.id} className="card stack">
          <div className="row-flex" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>{c.name} {!c.visible && <span className="badge">скрыта</span>}</h2>
            <div className="actions">
              <button className="btn btn-ghost btn-sm" onClick={() => setItem({ id: 0, category_id: c.id, name: "", composition: "", portion: "", price: 0, photo_url: null, variants: [], available: true, visible: true, group_name: c.items.at(-1)?.group_name ?? "", base_name: "", recommended: false, spicy: false, sort_order: c.items.length })}>+ Блюдо</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setCat(c)}>Изменить</button>
              <button className="btn btn-danger btn-sm" onClick={async () => { if (confirm(`Удалить категорию «${c.name}» вместе с блюдами?`)) { await adminApi(`/api/admin/menu?type=category&id=${c.id}`, "DELETE"); router.refresh(); } }}>Удалить</button>
            </div>
          </div>
          <div className="table-wrap">
            <table className="t">
              <tbody>
                {c.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.name}</strong> {i.recommended && "★"} {i.spicy && "🌶"} {!i.visible && <span className="badge">скрыто</span>}
                      <div className="muted small">{[i.group_name, i.portion, i.composition].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>{tenge(i.price)} ₸</td>
                    <td>
                      <label className="check" style={{ whiteSpace: "nowrap" }}>
                        <input type="checkbox" checked={!i.available} onChange={(e) => post({ type: "stop", id: i.id, available: !e.target.checked })} />
                        <span className={i.available ? "muted" : "st-cancelled"}>стоп-лист</span>
                      </label>
                    </td>
                    <td className="actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => setItem({ ...i, category_id: c.id })}>Изменить</button>
                      <button className="btn btn-danger btn-sm" onClick={async () => { if (confirm(`Удалить «${i.name}»?`)) { await adminApi(`/api/admin/menu?type=item&id=${i.id}`, "DELETE"); router.refresh(); } }}>✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

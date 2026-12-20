"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi, uploadImage } from "./api";

type T = { id?: number; slug: string; name: string; sport: string; poster_url: string | null; sort_order: number };

export function TournamentsEditor({ items }: { items: T[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState<T | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const save = async () => {
    if (!edit) return;
    const r = await adminApi("/api/admin/tournaments", "POST", edit);
    if (r.ok) {
      setEdit(null);
      setMsg(null);
      router.refresh();
    } else setMsg(r.data.message ?? "Ошибка");
  };
  return (
    <div className="stack">
      <button className="btn btn-primary btn-sm" style={{ justifySelf: "start" }} onClick={() => setEdit({ slug: "", name: "", sport: "football", poster_url: null, sort_order: 0 })}>
        + Турнир
      </button>
      {edit && (
        <div className="card form-grid cols-2">
          <div className="field"><label>Название</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          <div className="field"><label>Адрес (латиница)</label><input value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} placeholder="champions-league" /></div>
          <div className="field">
            <label>Вид спорта</label>
            <select value={edit.sport} onChange={(e) => setEdit({ ...edit, sport: e.target.value })}>
              <option value="football">Футбол</option><option value="basketball">Баскетбол</option><option value="tennis">Теннис</option>
              <option value="esports">Киберспорт</option><option value="mma">Единоборства</option><option value="hockey">Хоккей</option><option value="other">Другое</option>
            </select>
          </div>
          <div className="field"><label>Порядок на афише</label><input type="number" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })} /></div>
          <div className="field full">
            <label>Обложка турнира</label>
            {edit.poster_url && <img src={edit.poster_url} alt="" style={{ maxHeight: 120, borderRadius: 8 }} />}
            <input type="file" accept="image/*" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = await uploadImage(f);
              if ("error" in r) setMsg(r.error); else setEdit({ ...edit, poster_url: r.url });
            }} />
          </div>
          {msg && <div className="notice notice-bad small full">{msg}</div>}
          <div className="actions full">
            <button className="btn btn-primary btn-sm" onClick={save}>Сохранить</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Отмена</button>
          </div>
        </div>
      )}
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Турнир</th><th>Адрес</th><th>Порядок</th><th></th></tr></thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id}>
                <td><strong>{t.name}</strong></td>
                <td className="muted">/t/{t.slug}</td>
                <td className="num">{t.sort_order}</td>
                <td className="actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEdit(t)}>Изменить</button>
                  <button className="btn btn-danger btn-sm" onClick={async () => { if (confirm(`Удалить турнир «${t.name}»? Матчи останутся без турнира.`)) { await adminApi(`/api/admin/tournaments?id=${t.id}`, "DELETE"); router.refresh(); } }}>Удалить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

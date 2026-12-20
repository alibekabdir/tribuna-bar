"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "./api";

const ROLES: Record<string, string> = { manager: "Управляющий", marketer: "Маркетолог", hall_admin: "Администратор зала", menu_editor: "Редактор меню", staff: "Сотрудник зала" };
type S = { id?: number; login: string; name: string; roles: string[]; active: boolean; password?: string };

export function StaffEditor({ list }: { list: S[] }) {
  const router = useRouter();
  const [e, setE] = useState<S | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="stack">
      <button className="btn btn-primary btn-sm" style={{ justifySelf: "start" }} onClick={() => setE({ login: "", name: "", roles: ["staff"], active: true, password: "" })}>+ Сотрудник</button>
      {e && (
        <div className="card form-grid cols-2">
          <div className="field"><label>Имя</label><input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} /></div>
          <div className="field"><label>Логин</label><input value={e.login} onChange={(x) => setE({ ...e, login: x.target.value })} /></div>
          <div className="field full">
            <label>Роли</label>
            <div className="row-flex">
              {Object.entries(ROLES).map(([k, l]) => (
                <label key={k} className="check">
                  <input type="checkbox" checked={e.roles.includes(k)} onChange={(x) => setE({ ...e, roles: x.target.checked ? [...e.roles, k] : e.roles.filter((r) => r !== k) })} /> {l}
                </label>
              ))}
            </div>
          </div>
          <div className="field"><label>{e.id ? "Новый пароль (если меняете)" : "Пароль"}</label><input type="password" autoComplete="new-password" value={e.password ?? ""} onChange={(x) => setE({ ...e, password: x.target.value })} /></div>
          <label className="check"><input type="checkbox" checked={e.active} onChange={(x) => setE({ ...e, active: x.target.checked })} /> Доступ включён</label>
          {msg && <div className="notice notice-bad small full">{msg}</div>}
          <div className="actions full">
            <button className="btn btn-primary btn-sm" onClick={async () => {
              const body = { ...e, password: e.password || undefined };
              const r = await adminApi("/api/admin/staff", "POST", body);
              if (r.ok) { setE(null); setMsg(null); router.refresh(); } else setMsg(r.data.message ?? "Ошибка");
            }}>Сохранить</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setE(null)}>Отмена</button>
          </div>
        </div>
      )}
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Сотрудник</th><th>Роли</th><th>Доступ</th><th></th></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.name}</strong><div className="muted small">{s.login}</div></td>
                <td>{s.roles.map((r) => ROLES[r] ?? r).join(", ")}</td>
                <td>{s.active ? "включён" : <span className="st-cancelled">выключен</span>}</td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => setE({ ...s, password: "" })}>Изменить</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

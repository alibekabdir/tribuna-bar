import { redirect } from "next/navigation";
import Link from "next/link";
import { q } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";

const ENTITIES: Record<string, string> = { booking: "Брони", event: "События", menu_item: "Меню", settings: "Настройки", staff: "Сотрудники", hall_photo: "Фото" };

export default async function LogPage({ searchParams }: { searchParams: Promise<{ entity?: string }> }) {
  if (!hasRole((await currentStaff())!, "manager")) redirect("/admin");
  const sp = await searchParams;
  const entity = sp.entity && ENTITIES[sp.entity] ? sp.entity : null;
  const rows = await q<{ id: number; actor: string; action: string; entity: string; entity_id: string | null; data: unknown; at: Date; code: string | null }>(
    `SELECT a.id, a.actor, a.action, a.entity, a.entity_id, a.data, a.at, b.code
       FROM audit_log a LEFT JOIN bookings b ON a.entity = 'booking' AND b.id::text = a.entity_id
      WHERE ($1::text IS NULL OR a.entity = $1) ORDER BY a.at DESC LIMIT 300`,
    [entity],
  );
  const fmt = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", dateStyle: "short", timeStyle: "medium" });
  return (
    <>
      <h1>Журнал изменений</h1>
      <div className="chips" style={{ marginBottom: 10 }}>
        <Link className={`chip ${!entity ? "active" : ""}`} href="/admin/log">Все</Link>
        {Object.entries(ENTITIES).map(([k, l]) => (
          <Link key={k} className={`chip ${entity === k ? "active" : ""}`} href={`/admin/log?entity=${k}`}>{l}</Link>
        ))}
      </div>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Объект</th><th>Детали</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num" style={{ whiteSpace: "nowrap" }}>{fmt.format(r.at)}</td>
                <td>{r.actor}</td>
                <td>{r.action}</td>
                <td>{r.code ?? `${r.entity} ${r.entity_id ?? ""}`}</td>
                <td className="muted small" style={{ maxWidth: 380, wordBreak: "break-word" }}>{JSON.stringify(r.data)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

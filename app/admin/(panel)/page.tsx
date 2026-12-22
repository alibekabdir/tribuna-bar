import Link from "next/link";
import { listAdminEvents } from "@/lib/admin";
import { currentStaff, hasRole } from "@/lib/auth";
import { fmtWhen, SPORTS } from "@/lib/format";
import { SearchBox } from "@/components/admin/SearchBox";
import { CopyLink } from "@/components/admin/CopyLink";

const STATUS: Record<string, string> = { draft: "Черновик", published: "Опубликовано", postponed: "Перенесено", cancelled: "Отменено" };

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const sp = await searchParams;
  const scope = sp.scope === "past" ? "past" : "upcoming";
  const u = (await currentStaff())!;
  const events = await listAdminEvents(scope);
  const canEdit = hasRole(u, "marketer");
  return (
    <>
      <h1>Матчи</h1>
      {hasRole(u, "hall_admin", "staff") && (
        <div className="card" style={{ marginBottom: 14 }}>
          <SearchBox />
        </div>
      )}
      <div className="row-flex" style={{ marginBottom: 10 }}>
        <Link className={`chip ${scope === "upcoming" ? "active" : ""}`} href="/admin">
          Ближайшие
        </Link>
        <Link className={`chip ${scope === "past" ? "active" : ""}`} href="/admin?scope=past">
          Прошедшие
        </Link>
      </div>
      <div className="table-wrap">
        <table className="t cards">
          <thead>
            <tr>
              <th>Начало</th>
              <th>Матч</th>
              <th>Статус</th>
              <th>Брони · люди</th>
              <th>Ожидание</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td className="num" style={{ whiteSpace: "nowrap" }}>{fmtWhen(e.starts_at)}</td>
                <td>
                  <Link href={`/admin/events/${e.id}`} style={{ fontWeight: 700 }}>
                    {e.title}
                  </Link>
                  <div className="muted small">
                    {[e.tournament, SPORTS[e.sport] ?? e.sport].filter(Boolean).join(" · ")}
                    {e.is_demo && <span className="badge badge-demo" style={{ marginLeft: 6 }}>демо</span>}
                  </div>
                </td>
                <td>
                  {STATUS[e.status]}
                  <div className="muted small">{e.seating_mode === "free" ? "без брони" : e.booking_open ? "бронь открыта" : "бронь закрыта"}</div>
                </td>
                <td className="num">
                  броней {e.bookings} · мест {e.people}
                  {e.pending > 0 && <div className="st-pending small">заявок: {e.pending}</div>}
                </td>
                <td className="num">{e.waitlist > 0 ? <>ждут: {e.waitlist}</> : null}</td>
                <td>
                  <div className="actions">
                    <Link className="btn btn-primary btn-sm" href={`/admin/events/${e.id}`}>
                      Схема и гости
                    </Link>
                    {canEdit && (
                      <Link className="btn btn-ghost btn-sm" href={`/admin/events/${e.id}/edit`}>
                        Изменить
                      </Link>
                    )}
                    <CopyLink path={`/events/${e.slug}`} />
                  </div>
                </td>
              </tr>
            ))}
            {events.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Событий нет.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

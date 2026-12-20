import Link from "next/link";
import { notFound } from "next/navigation";
import { q1 } from "@/lib/db";
import { getBoard } from "@/lib/admin";
import { getHall } from "@/lib/queries";
import { currentStaff, hasRole } from "@/lib/auth";
import { fmtWhen, fmtTime } from "@/lib/format";
import { AdminBoard } from "@/components/admin/Board";
import { ExtendMatch } from "@/components/admin/ExtendMatch";
import { CopyLink } from "@/components/admin/CopyLink";

export default async function EventBoardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ booking?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const u = (await currentStaff())!;
  const ev = await q1<{ id: number; slug: string; title: string; hall_id: number; starts_at: Date; seating_start: Date; seating_end: Date; status: string; status_note: string | null; seating_mode: string; is_demo: boolean }>(
    `SELECT id, slug, title, hall_id, starts_at, seating_start, seating_end, status, status_note, seating_mode, is_demo FROM events WHERE id = $1`,
    [id],
  );
  if (!ev) notFound();
  const [board, hall] = await Promise.all([getBoard(id), getHall(ev.hall_id)]);
  const canManage = hasRole(u, "hall_admin");
  return (
    <>
      <div className="row-flex" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>{ev.title}</h1>
          <div className="muted">
            {fmtWhen(ev.starts_at)} · посадка {fmtTime(ev.seating_start)}–{fmtTime(ev.seating_end)}
            {ev.is_demo && <span className="badge badge-demo" style={{ marginLeft: 8 }}>демо</span>}
          </div>
        </div>
        <div className="actions">
          <Link className="btn btn-ghost btn-sm" href={`/events/${ev.slug}`} target="_blank">
            Открыть на сайте
          </Link>
          <CopyLink path={`/events/${ev.slug}`} label="Скопировать ссылку" />
          {hasRole(u, "marketer") && (
            <Link className="btn btn-ghost btn-sm" href={`/admin/events/${ev.id}/edit`}>
              Изменить событие
            </Link>
          )}
        </div>
      </div>
      {ev.status === "cancelled" && (
        <div className="notice notice-bad" style={{ margin: "12px 0" }}>
          Трансляция отменена. {ev.status_note} Свяжитесь с гостями из списка ниже (вкладка «Гости» → CSV).
        </div>
      )}
      {ev.status === "postponed" && (
        <div className="notice notice-warn" style={{ margin: "12px 0" }}>
          Матч перенесён. Гости не пересажены автоматически — свяжитесь с ними и при необходимости пересадите вручную.
        </div>
      )}
      {canManage && ev.status !== "cancelled" && <ExtendMatch eventId={ev.id} seatingEnd={ev.seating_end.toISOString()} />}
      {ev.seating_mode === "free" && <div className="notice" style={{ margin: "12px 0" }}>У события свободная посадка — гости не бронируют места на сайте. Вручную внести бронь можно.</div>}
      <div style={{ marginTop: 12 }}>
        <AdminBoard
          eventId={ev.id}
          hall={{ width: hall.width, height: hall.height, layout: hall.layout }}
          initial={JSON.parse(JSON.stringify(board))}
          canManage={canManage}
          focusBooking={sp.booking ? Number(sp.booking) : null}
        />
      </div>
    </>
  );
}

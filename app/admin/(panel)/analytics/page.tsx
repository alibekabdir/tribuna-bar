import { redirect } from "next/navigation";
import { currentStaff, hasRole } from "@/lib/auth";
import { report, sourceReport } from "@/lib/analytics";
import { fmtWhen, localYmd, localDayRange, addDaysYmd } from "@/lib/format";

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  if (!hasRole((await currentStaff())!, "marketer")) redirect("/admin");
  const sp = await searchParams;
  const today = localYmd(new Date());
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const from = ok(sp.from) ?? addDaysYmd(today, -30);
  const to = ok(sp.to) ?? addDaysYmd(today, 30);
  const [rows, sources] = await Promise.all([report(localDayRange(from)[0], localDayRange(to)[1]), sourceReport(localDayRange(from)[0], localDayRange(to)[1])]);
  const total = rows.reduce(
    (a, r) => ({ views: a.views + r.views, sel: a.sel + r.select_start, b: a.b + r.bookings, seats: a.seats + r.booked_seats, ag: a.ag + r.arrived_groups, ap: a.ap + r.arrived_people, c: a.c + r.cancelled_groups, ns: a.ns + r.no_show_groups }),
    { views: 0, sel: 0, b: 0, seats: 0, ag: 0, ap: 0, c: 0, ns: 0 },
  );
  return (
    <>
      <h1>Аналитика</h1>
      <form className="row-flex" style={{ marginBottom: 12 }}>
        <label className="field">с <input type="date" name="from" defaultValue={from} /></label>
        <label className="field">по <input type="date" name="to" defaultValue={to} /></label>
        <button className="btn btn-ghost btn-sm">Показать</button>
        <a className="btn btn-ghost btn-sm" href={`/api/admin/export?kind=report&from=${from}&to=${to}`}>Скачать CSV</a>
      </form>
      <div className="kpis">
        <div className="kpi"><b>{total.views}</b><span>просмотры событий</span></div>
        <div className="kpi"><b>{total.sel}</b><span>начали выбор мест</span></div>
        <div className="kpi"><b>{total.b}</b><span>броней (групп)</span></div>
        <div className="kpi"><b>{total.seats}</b><span>мест (людей)</span></div>
        <div className="kpi"><b>{total.ag} / {total.ap}</b><span>пришли: группы / люди</span></div>
        <div className="kpi"><b>{total.c}</b><span>отмены</span></div>
        <div className="kpi"><b>{total.ns}</b><span>неявки</span></div>
      </div>
      <h2>По матчам</h2>
      <div className="table-wrap" style={{ marginBottom: 16 }}>
        <table className="t">
          <thead><tr><th>Матч</th><th>Просм.</th><th>Выбор мест</th><th>Брони</th><th>Мест</th><th>Пришли (гр./люди)</th><th>Отмены</th><th>Неявки</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.event_id}>
                <td><strong>{r.title}</strong><div className="muted small">{fmtWhen(r.starts_at)}</div></td>
                <td className="num">{r.views}</td><td className="num">{r.select_start}</td><td className="num">{r.bookings}</td><td className="num">{r.booked_seats}</td>
                <td className="num">{r.arrived_groups} / {r.arrived_people}</td><td className="num">{r.cancelled_groups}</td><td className="num">{r.no_show_groups}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Источники переходов (UTM)</h2>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Источник</th><th>Просмотры</th><th>Брони</th><th>Мест</th></tr></thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.source}><td>{s.source}</td><td className="num">{s.views}</td><td className="num">{s.bookings}</td><td className="num">{s.seats}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Аналитика обезличена: имена и телефоны в отчёты и рекламные системы не передаются.</p>
    </>
  );
}

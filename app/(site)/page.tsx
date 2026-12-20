import Link from "next/link";
import { Suspense } from "react";
import { listUpcoming, getMenu, type EventCard } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { Poster, type PosterItem } from "@/components/Poster";
import { EventRow } from "@/components/EventRow";
import { DateChip } from "@/components/DateChip";
import { RailControls } from "@/components/RailControls";
import { SPORTS, localYmd, localDayRange, addDaysYmd, fmtDate, fmtWeekday, fmtMoney } from "@/lib/format";

function buildPosters(events: EventCard[]): PosterItem[] {
  const byTournament = new Map<number, EventCard[]>();
  for (const e of events) {
    if (e.tournament_id && e.status !== "cancelled") byTournament.set(e.tournament_id, [...(byTournament.get(e.tournament_id) ?? []), e]);
  }
  const used = new Set<number>();
  const items: (PosterItem & { sort: number; at: number })[] = [];
  for (const e of events) {
    if (used.has(e.id) || e.status === "cancelled") continue;
    const group = e.tournament_id ? byTournament.get(e.tournament_id)! : [e];
    if (group.length >= 2) {
      group.forEach((g) => used.add(g.id));
      items.push({
        kind: "tournament",
        slug: e.tournament_slug!,
        name: e.tournament_name!,
        sport: e.sport,
        poster: e.tournament_poster,
        events: group,
        isDemo: group.some((g) => g.is_demo),
        sort: Math.min(...group.map((g) => g.poster_order)),
        at: new Date(group[0].starts_at).getTime(),
      });
    } else {
      used.add(e.id);
      items.push({ kind: "event", event: e, sort: e.poster_order, at: new Date(e.starts_at).getTime() });
    }
  }
  // Порядок задаёт маркетолог (sort_order), при равенстве — по времени
  return items.sort((a, b) => a.sort - b.sort || a.at - b.at).slice(0, 12);
}

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const today = localYmd(new Date());
  const tomorrow = addDaysYmd(today, 1);
  const dayParam = sp.day === "today" ? today : sp.day === "tomorrow" ? tomorrow : sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : null;
  const sport = sp.sport && SPORTS[sp.sport] ? sp.sport : null;

  const [all, settings, menu] = await Promise.all([listUpcoming({ includeCancelled: true }), getSettings(), getMenu()]);
  const posters = buildPosters(all);

  const [from, to] = dayParam ? localDayRange(dayParam) : [undefined, undefined];
  const listed = all.filter(
    (e) =>
      (!from || (new Date(e.starts_at) >= from && new Date(e.starts_at) < to!)) && (!sport || e.sport === sport),
  );
  // Ближайшая дата с трансляциями, если на выбранный день ничего нет
  const nearest = dayParam && listed.length === 0 ? all.find((e) => (!sport || e.sport === sport) && new Date(e.starts_at) >= from!) : null;

  const groups = new Map<string, EventCard[]>();
  for (const e of listed) groups.set(localYmd(e.starts_at), [...(groups.get(localYmd(e.starts_at)) ?? []), e]);
  const sportsPresent = [...new Set(all.map((e) => e.sport))];
  const link = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const day = "day" in p ? p.day : sp.day ?? null;
    const sp2 = "sport" in p ? p.sport : sport;
    if (day) u.set("day", day);
    if (sp2) u.set("sport", sp2);
    const s = u.toString();
    return `/${s ? "?" + s : ""}#schedule`;
  };
  const noon = (ymd: string) => new Date(localDayRange(ymd)[0].getTime() + 12 * 3600e3);

  return (
    <>
      <section className="rail-wrap" id="afisha" aria-label="Афиша">
        <RailControls target="poster-rail" />
        {posters.length ? (
          <div className="rail" id="poster-rail">
            {posters.map((p) => (
              <Poster key={p.kind === "event" ? `e${p.event.id}` : `t${p.slug}`} item={p} />
            ))}
          </div>
        ) : (
          <div className="container">
            <div className="empty">
              Расписание трансляций скоро появится.{" "}
              {settings.whatsapp ? <a href={`https://wa.me/${settings.whatsapp}`}>Спросите в WhatsApp</a> : "Уточните у бара."}
            </div>
          </div>
        )}
      </section>

      <section className="section container" id="schedule" aria-labelledby="schedule-title">
        <h2 className="section-title" id="schedule-title">Расписание</h2>
        <div className="stack" style={{ gap: 8 }}>
          <nav className="chips" aria-label="Дата">
            <Link className="chip" aria-current={!dayParam ? "true" : undefined} href={link({ day: null })} scroll={false}>
              Все
            </Link>
            <Link className="chip" aria-current={dayParam === today ? "true" : undefined} href={link({ day: "today" })} scroll={false}>
              Сегодня
            </Link>
            <Link className="chip" aria-current={dayParam === tomorrow ? "true" : undefined} href={link({ day: "tomorrow" })} scroll={false}>
              Завтра
            </Link>
            <Suspense>
              <DateChip value={dayParam && dayParam !== today && dayParam !== tomorrow ? dayParam : null} min={today} />
            </Suspense>
          </nav>
          <nav className="chips" aria-label="Вид спорта">
            <Link className="chip" aria-current={!sport ? "true" : undefined} href={link({ sport: null })} scroll={false}>
              Все виды
            </Link>
            {["football", "basketball", "tennis", "esports", ...sportsPresent.filter((s) => !["football", "basketball", "tennis", "esports"].includes(s))].map((s) => (
              <Link key={s} className="chip" aria-current={sport === s ? "true" : undefined} href={link({ sport: s })} scroll={false}>
                {SPORTS[s] ?? s}
              </Link>
            ))}
          </nav>
        </div>

        {listed.length === 0 ? (
          <div className="empty" style={{ marginTop: 12 }}>
            {dayParam ? "На этот день трансляций пока нет." : "Подходящих трансляций пока нет."}{" "}
            {nearest ? (
              <Link href={`/?day=${localYmd(nearest.starts_at)}${sport ? `&sport=${sport}` : ""}#schedule`}>
                Ближайшая — {fmtDate(nearest.starts_at)}, {nearest.title}
              </Link>
            ) : settings.whatsapp ? (
              <a href={`https://wa.me/${settings.whatsapp}`}>Спросите о расписании в WhatsApp</a>
            ) : (
              <Link href="/route">Контакты бара</Link>
            )}
          </div>
        ) : (
          [...groups.entries()].map(([ymd, evs]) => (
            <div key={ymd} style={{ marginTop: 16 }}>
              <h3 style={{ margin: "0 0 4px", fontSize: 15, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em" }}>
                {ymd === today ? "Сегодня" : ymd === tomorrow ? "Завтра" : null}
                {ymd === today || ymd === tomorrow ? ", " : ""}
                {fmtDate(noon(ymd))}, {fmtWeekday(noon(ymd))}
              </h3>
              <div className="event-list">
                {evs.map((e) => (
                  <EventRow key={e.id} e={e} />
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      <section className="section container" aria-labelledby="hall-title">
        <h2 className="section-title" id="hall-title">Зал</h2>
        <div className="gallery">
          {settings.hallPhotos.length ? (
            settings.hallPhotos.map((src, i) => (
              <figure key={i} style={{ margin: 0 }}>
                <img src={src} alt={`Зал Tribuna Bar, фото ${i + 1}`} loading="lazy" />
              </figure>
            ))
          ) : (
            <figure style={{ margin: 0 }}>
              <img src="/demo/tribune-mock.svg" alt="Макет трибуны" loading="lazy" />
              <figcaption className="badge badge-demo">Макет — добавьте фото зала</figcaption>
            </figure>
          )}
        </div>
      </section>

      <section className="section container two-col">
        <div className="card stack">
          <h2 className="section-title" style={{ margin: 0 }}>Меню</h2>
          <div className="stack" style={{ gap: 6 }}>
            {menu.slice(0, 4).map((c) => (
              <div key={c.id} className="row-flex" style={{ justifyContent: "space-between" }}>
                <span>{c.name}</span>
                <span className="muted small num">от {fmtMoney(Math.min(...c.items.map((i) => i.price)))}</span>
              </div>
            ))}
          </div>
          <Link href="/menu" className="btn btn-ghost">
            Открыть меню
          </Link>
        </div>
        <div className="card stack">
          <h2 className="section-title" style={{ margin: 0 }}>Как добраться</h2>
          <div>
            <strong>{settings.address}</strong>
            <div className="muted small">{settings.addressNote}</div>
            <div className="muted small">{settings.schedule}</div>
          </div>
          <div className="row-flex">
            <a className="btn btn-primary" href={settings.twoGisUrl} target="_blank" rel="noopener">
              Открыть в 2ГИС
            </a>
            <Link href="/route" className="btn btn-ghost">
              Путь от улицы до двери
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

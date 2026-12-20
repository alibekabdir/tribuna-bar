import Link from "next/link";
import { bookingBadge, type EventCard } from "@/lib/queries";
import { fmtTime, fmtDate, fmtWeekday, isNight, SPORTS } from "@/lib/format";

export type PosterItem =
  | { kind: "event"; event: EventCard }
  | { kind: "tournament"; slug: string; name: string; sport: string; poster: string | null; events: EventCard[]; isDemo: boolean };

function Teams({ a, b, title }: { a: string | null; b: string | null; title: string }) {
  if (a && b)
    return (
      <div className="poster-teams">
        {a}
        <span className="vs">против</span>
        {b}
      </div>
    );
  return <div className="poster-teams">{title}</div>;
}

function WhenLine({ d }: { d: Date }) {
  return (
    <div className="poster-when">
      <span className="poster-time num">{fmtTime(d)}</span>
      <span className="poster-date">
        {isNight(d) ? `ночь на ${fmtDate(d)}, ${fmtWeekday(d)}` : `${fmtDate(d)}, ${fmtWeekday(d)}`}
      </span>
    </div>
  );
}

/** Карточка афиши. Кликабельна целиком. */
export function Poster({ item }: { item: PosterItem }) {
  if (item.kind === "tournament") {
    const first = item.events[0];
    return (
      <Link href={`/t/${item.slug}`} className="poster" aria-label={`${item.name}: ${item.events.length} матча — выбрать матч`}>
        {item.poster ? (
          <div className="poster-bg">
            <img src={item.poster} alt="" />
          </div>
        ) : (
          <div className="poster-pattern" aria-hidden />
        )}
        <div className="poster-top">
          <span className="poster-kicker">{SPORTS[item.sport] ?? item.sport}</span>
          {item.isDemo && <span className="badge badge-demo">Демо</span>}
        </div>
        <div className="poster-body">
          <div className="poster-teams">{item.name}</div>
          <div className="poster-meta">
            {item.events.slice(0, 3).map((e) => (
              <span key={e.id}>
                {e.title} · {isNight(e.starts_at) ? "ночь на " : ""}
                {fmtDate(e.starts_at)}, {fmtTime(e.starts_at)}
              </span>
            ))}
          </div>
          <WhenLine d={first.starts_at} />
          <span className="btn btn-primary poster-cta">Выбрать матч · {item.events.length}</span>
        </div>
      </Link>
    );
  }
  const e = item.event;
  const badge = bookingBadge(e);
  const img = e.poster_url ?? e.tournament_poster;
  return (
    <Link href={`/events/${e.slug}`} className="poster" aria-label={`${e.title}, ${fmtDate(e.starts_at)} ${fmtTime(e.starts_at)} — ${badge.cta}`}>
      {img ? (
        <div className="poster-bg">
          <img src={img} alt="" />
        </div>
      ) : (
        <div className="poster-pattern" aria-hidden />
      )}
      <div className="poster-top">
        <span className="poster-kicker">{e.tournament_name ?? SPORTS[e.sport] ?? e.sport}</span>
        <span className="row-flex" style={{ gap: 6 }}>
          {e.is_demo && <span className="badge badge-demo">Демо</span>}
          <span className={`badge badge-${badge.tone}`}>{badge.label}</span>
        </span>
      </div>
      <div className="poster-body">
        {e.stage && <span className="poster-kicker" style={{ color: "#cfe0d6" }}>{e.stage}</span>}
        <Teams a={e.participant_a} b={e.participant_b} title={e.title} />
        <WhenLine d={e.starts_at} />
        <div className="poster-meta">
          <span>{e.screen}</span>
          <span>{e.sound ? "Со звуком" : "Без звука"}</span>
          {e.status === "postponed" && <span style={{ color: "var(--warn)" }}>Перенесено</span>}
        </div>
        <span className={`btn ${badge.tone === "ok" || badge.tone === "warn" ? "btn-primary" : "btn-ghost"} poster-cta`}>{badge.cta}</span>
      </div>
    </Link>
  );
}

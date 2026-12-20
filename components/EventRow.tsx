import Link from "next/link";
import { bookingBadge, type EventCard } from "@/lib/queries";
import { fmtTime, fmtDate, fmtWeekday, isNight, SPORTS } from "@/lib/format";

export function EventRow({ e }: { e: EventCard }) {
  const badge = bookingBadge(e);
  const night = isNight(e.starts_at);
  return (
    <Link href={`/events/${e.slug}`} className="event-row">
      <div className="event-row-time num">
        {fmtTime(e.starts_at)}
        <small>{night ? "ночь" : fmtWeekday(e.starts_at)}</small>
      </div>
      <div>
        <div className="event-row-title">{e.title}</div>
        <div className="event-row-sub">
          {[e.tournament_name ?? SPORTS[e.sport], e.stage].filter(Boolean).join(" · ")}
        </div>
        <div className="event-row-sub">
          {night ? `Ночь с ${fmtDate(new Date(new Date(e.starts_at).getTime() - 86400e3))} на ${fmtDate(e.starts_at)}` : fmtDate(e.starts_at)} · {e.screen} ·{" "}
          {e.sound ? "со звуком" : "без звука"}
        </div>
      </div>
      <div className="event-row-right">
        <span className={`badge badge-${badge.tone}`}>{badge.label}</span>
        {e.is_demo && <span className="badge badge-demo">Демо</span>}
      </div>
    </Link>
  );
}

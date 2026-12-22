import type { EventCard } from "@/lib/queries";
import { eventWhen, plural } from "@/lib/format";
import { sportStyle } from "@/lib/sports";

type E = Pick<EventCard, "sport" | "poster_url" | "tournament_poster" | "title">;

export function Poster({ e, children, big }: { e: E; children?: React.ReactNode; big?: boolean }) {
  const c = sportStyle(e.sport);
  const img = e.poster_url ?? e.tournament_poster;
  return (
    <div className={`poster ${big ? "big" : ""}`} style={{ "--c1": c.from, "--c2": c.to } as React.CSSProperties}>
      {img && <img src={img} alt="" loading={big ? undefined : "lazy"} />}
      <span className="kind" style={{ background: c.bg, color: c.ink }}>{c.label}</span>
      {children}
    </div>
  );
}

export function SeatsLeft({ e }: { e: Pick<EventCard, "status" | "seating_mode" | "booking_open" | "free_seats"> }) {
  if (e.status === "cancelled") return <span className="left none">Отменено</span>;
  if (e.seating_mode === "free") return <span className="left">Вход без брони</span>;
  if (!e.booking_open) return <span className="left none">Бронь закрыта</span>;
  const n = e.free_seats;
  if (n === 0) return <span className="left none">Все места заняты</span>;
  return <span className={`left ${n <= 15 ? "few" : ""}`}>Осталось {n} {plural(n, "место", "места", "мест")}</span>;
}

export function When({ e }: { e: Pick<EventCard, "starts_at" | "time_known"> }) {
  const w = eventWhen(e);
  return (
    <>
      {w.date}{w.time ? `, ${w.time}` : ""}
      <br />
      <span className="muted">{w.day}</span>
    </>
  );
}

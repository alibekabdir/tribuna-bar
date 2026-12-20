import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getBookingByToken } from "@/lib/booking";
import { getSettings } from "@/lib/settings";
import { fmtWhen, fmtTime, guestsLabel, fmtMoney } from "@/lib/format";
import { TicketActions } from "@/components/TicketActions";

export const metadata: Metadata = { title: "Электронный билет", robots: { index: false, follow: false } };

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Заявка получена", tone: "warn" },
  confirmed: { label: "Подтверждено", tone: "ok" },
  arrived: { label: "Гости в зале", tone: "ok" },
  cancelled: { label: "Отменено", tone: "bad" },
  no_show: { label: "Неявка", tone: "bad" },
};

export default async function TicketPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const data = await getBookingByToken(token);
  if (!data) notFound();
  const { booking, event, seats } = data;
  const s = await getSettings();
  const st = STATUS[booking.status] ?? { label: booking.status, tone: "muted" };
  const rows = [...new Set(seats.map((x) => x.row))];
  const active = ["pending", "confirmed"].includes(booking.status);
  const over = new Date(event.seating_end).getTime() < Date.now();

  return (
    <div className="container">
      {event.status === "cancelled" && (
        <div className="notice notice-bad" style={{ marginTop: 16 }}>
          <strong>Трансляция отменена.</strong> {event.status_note} Администратор свяжется с вами.
        </div>
      )}
      {event.status === "postponed" && (
        <div className="notice notice-warn" style={{ marginTop: 16 }}>
          <strong>Матч перенесён.</strong> Новое время: {fmtWhen(event.starts_at)}. Если время не подходит, отмените бронь.
        </div>
      )}
      {booking.status === "pending" && (
        <div className="notice notice-warn" style={{ marginTop: 16 }}>
          <strong>Заявка получена.</strong> Места удерживаются за вами. {s.manualReplyNote}
        </div>
      )}
      <article className="ticket" aria-label="Электронный билет">
        <div className="ticket-top">
          <div className="ticket-brand">
            <span>{s.barName}</span>
            <span className={`badge badge-${st.tone}`}>{st.label}</span>
          </div>
          {event.is_demo && <span className="badge badge-demo" style={{ marginTop: 10 }}>Демо — не настоящая бронь</span>}
          <div className="ticket-title">{event.title}</div>
          <div className="muted small" style={{ color: "#cfe0d6" }}>
            {[event.tournament, event.stage].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="ticket-perf" aria-hidden />
        <div className="ticket-grid">
          <div className="wide">
            <div className="k">Начало</div>
            <div className="v num" style={{ fontSize: 22 }}>{fmtWhen(event.starts_at)}</div>
          </div>
          <div>
            <div className="k">Приход</div>
            <div className="v num">{fmtTime(event.seating_start)}</div>
          </div>
          <div>
            <div className="k">{rows.length > 1 ? "Ряды" : "Ряд"}</div>
            <div className="v num">{rows.join(", ")}</div>
          </div>
          <div>
            <div className="k">{seats.length > 1 ? "Места" : "Место"}</div>
            <div className="v num">{rows.length > 1 ? seats.map((x) => `${x.row}-${x.number}`).join(", ") : seats.map((x) => x.number).join(", ")}</div>
          </div>
          <div>
            <div className="k">Гости</div>
            <div className="v num">{booking.guests}</div>
          </div>
          <div className="wide">
            <div className="k">Гость</div>
            <div style={{ fontWeight: 700 }}>{booking.name} · {guestsLabel(booking.guests)}</div>
            <div className="small" style={{ color: "#cfe0d6" }}>{event.screen}</div>
            {event.seat_price > 0 && <div className="small" style={{ color: "#cfe0d6" }}>Депозит: {fmtMoney(event.seat_price * seats.length)}</div>}
          </div>
        </div>
        <div className="ticket-code">
          <div>
            <div className="k" style={{ fontSize: 11, letterSpacing: ".1em", color: "#a9c2b5", fontWeight: 700 }}>НОМЕР БРОНИ</div>
            <div className="code">{booking.code}</div>
          </div>
          <div className="barcode" aria-hidden />
        </div>
      </article>
      <TicketActions token={token} canCancel={active && !over} eventSlug={event.slug} isNew={sp.new === "1"} />
      <p className="muted small" style={{ textAlign: "center", marginTop: 16 }}>
        {s.address}. <Link href="/route">Маршрут от улицы до двери</Link>
      </p>
    </div>
  );
}

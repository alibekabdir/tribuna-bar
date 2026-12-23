import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelBooking, Subscribe } from "@/components/BookingActions";
import { Icon } from "@/components/icons";
import { getBookingByToken } from "@/lib/booking";
import { eventWhenLine, fmtMoney, seatLines } from "@/lib/format";
import { currentGuest } from "@/lib/guest";
import { bookingNoticeLink } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { subscriptionState } from "@/lib/subscribe";

export const metadata: Metadata = { title: "Твоя бронь", robots: { index: false, follow: false } };

const TITLE: Record<string, string> = { pending: "Заявка получена", confirmed: "До встречи на трибуне!", arrived: "Ты на трибуне!", cancelled: "Бронь отменена", no_show: "Бронь закрыта" };

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const b = await getBookingByToken((await params).token);
  if (!b) notFound();
  const [s, guest] = await Promise.all([getSettings(), currentGuest()]);
  const active = b.status === "pending" || b.status === "confirmed";
  const own = guest?.phone === b.phone && guest.name.toLowerCase() === b.name.toLowerCase();
  const sub = active && own ? await subscriptionState(guest!) : "none";
  const notice = active && own ? bookingNoticeLink(b) : null;
  return (
    <div className="wrap">
      <div className="ok">
        {active && <Icon name="ok" />}
        <h1>{TITLE[b.status]}</h1>
        {b.status === "confirmed" && <p><b>Место забронировано</b></p>}
        {b.status === "pending" && <p>{s.manualReplyNote}</p>}
        <p>{b.event.title}<br /><span className="muted">{eventWhenLine(b.event)}</span></p>
        <p>{seatLines(b.seats).map((l) => <span key={l}>{l}<br /></span>)}</p>
        {active && b.event.seat_price > 0 && <p style={{ color: "#ffd27d" }}>Депозит: {fmtMoney(b.event.seat_price * b.guests)}, оплачивается в баре</p>}
        {notice && <a className="btn" style={{ width: "100%" }} href={notice} target="_blank" rel="noopener">Отправить бронь в WhatsApp</a>}
        <p className="muted small">Номер брони <span className="num">{b.code}</span></p>
        {notice
          ? <p className="muted">Отправь данные брони администратору: сообщение уже готово, нажми «Отправить» в WhatsApp.</p>
          : b.status === "confirmed" && <p className="muted">Детали отправим в WhatsApp.</p>}
      </div>
      {b.event.status === "cancelled" && <div className="note"><b>Трансляция отменена.</b> {b.event.status_note}</div>}
      {b.event.status === "postponed" && <div className="note"><b>Событие перенесено.</b> Новая дата указана выше.</div>}
      {sub !== "none" && <Subscribe active={sub === "on"} />}
      <Link className={notice ? "btn ghost" : "btn"} href="/my">Мои брони</Link>
      <Link className="btn ghost" href="/menu">Посмотреть меню</Link>
      {active && <a className="btn ghost" href={`/api/bookings/${b.token}/ics`}>Добавить в календарь</a>}
      {active && !own && <CancelBooking token={b.token} />}
    </div>
  );
}

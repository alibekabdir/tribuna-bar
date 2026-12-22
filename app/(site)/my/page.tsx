import type { Metadata } from "next";
import Link from "next/link";
import { CancelBooking, SignOut, Subscribe } from "@/components/BookingActions";
import { LoginForm } from "@/components/LoginForm";
import { getGuestBookings } from "@/lib/booking";
import { eventWhenLine, prettyPhone, seatLines } from "@/lib/format";
import { currentGuest } from "@/lib/guest";
import { subscriptionState } from "@/lib/subscribe";

export const metadata: Metadata = { title: "Мои брони", robots: { index: false } };

export default async function MyPage() {
  const guest = await currentGuest();
  const [list, sub] = guest ? await Promise.all([getGuestBookings(guest), subscriptionState(guest)]) : [[], "none" as const];
  return (
    <div className="wrap">
      <div className="row between">
        <h1>Мои брони</h1>
        {guest && <SignOut />}
      </div>
      {!guest && <LoginForm />}
      {guest && <p className="muted">{guest.name}, <span className="num">{prettyPhone(guest.phone)}</span></p>}
      {list.map((b) => (
        <article key={b.id} className="card">
          <h2 style={{ fontSize: 15 }}><Link href={`/events/${b.event.slug}`} style={{ textDecoration: "none" }}>{b.event.title}</Link></h2>
          <p className="small muted">{eventWhenLine(b.event)}</p>
          {seatLines(b.seats).map((l) => <p key={l}>{l}</p>)}
          {b.event.status === "cancelled" && <span className="tag y">Трансляция отменена</span>}
          {b.event.status === "postponed" && <span className="tag y">Перенесено, проверь дату</span>}
          {b.status === "pending" && <span className="tag y">Ждёт подтверждения</span>}
          {b.status === "arrived" ? <span className="tag g" style={{ justifySelf: "start" }}>Ты на трибуне</span> : <CancelBooking token={b.token} />}
        </article>
      ))}
      {guest && list.length === 0 && (
        <>
          <div className="card"><p>Броней пока нет.</p></div>
          <Link className="btn" href="/afisha">Открыть афишу</Link>
        </>
      )}
      {sub !== "none" && <Subscribe active={sub === "on"} />}
      <Link className="btn ghost" href="/rules">Правила брони</Link>
      <Link className="btn ghost" href="/faq">Вопросы</Link>
    </div>
  );
}

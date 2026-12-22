import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RulesList } from "@/components/Contact";
import { Poster, SeatsLeft } from "@/components/EventBits";
import { TrackView } from "@/components/TrackView";
import { WaitlistForm } from "@/components/WaitlistForm";
import { currentStaff } from "@/lib/auth";
import { getGuestBookings } from "@/lib/booking";
import { eventWhen, eventWhenLine, fmtMoney, seatLines } from "@/lib/format";
import { currentGuest } from "@/lib/guest";
import { getEventBySlug } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await getEventBySlug((await params).slug);
  if (!e) return { title: "Событие не найдено" };
  return { title: e.title, description: `${eventWhenLine(e)}. Займи место на трибуне TRIBUNA BAR.`, robots: e.is_demo ? { index: false } : undefined };
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  // Черновик видят только сотрудники (предпросмотр из панели)
  const e = (await getEventBySlug(slug)) ?? ((await currentStaff()) ? await getEventBySlug(slug, true) : null);
  if (!e) notFound();
  const [s, guest] = await Promise.all([getSettings(), currentGuest()]);
  const mine = guest ? (await getGuestBookings(guest)).filter((b) => b.event.id === e.id) : [];
  const w = eventWhen(e);
  const over = new Date(e.seating_end).getTime() <= Date.now();
  const canBook = e.status !== "cancelled" && !over && e.seating_mode === "seats" && e.booking_open;

  return (
    <div className="wrap">
      <TrackView eventId={e.id} />
      {e.status === "draft" && <div className="note">Предпросмотр черновика. Гости эту страницу не видят.</div>}
      <Poster e={e} big><h1>{e.title}</h1></Poster>
      {e.status === "cancelled" && <div className="note"><b>Трансляция отменена.</b> {e.status_note}</div>}
      {e.status === "postponed" && <div className="note"><b>Событие перенесено.</b> Смотри новую дату ниже. {e.status_note}</div>}
      {e.description && <p>{e.description}</p>}
      <dl className="info">
        {e.stage && <div><dt>Событие</dt><dd>{e.stage}</dd></div>}
        <div><dt>Дата</dt><dd>{w.date}, {w.day}</dd></div>
        {w.time && <div><dt>Время</dt><dd className="num">{w.time}</dd></div>}
        <div><dt>Места</dt><dd><SeatsLeft e={e} /></dd></div>
      </dl>
      {e.seat_price > 0 && (
        <div className="note">
          <b>На это событие действует депозитная система</b>
          <span>{fmtMoney(e.seat_price)} на 1 персону. Оплачивается в баре.</span>
        </div>
      )}
      {mine.length > 0 && (
        <div className="card">
          <span className="tag g" style={{ justifySelf: "start" }}>Твоя бронь</span>
          {mine.flatMap((b) => seatLines(b.seats)).map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
      {over && <div className="note">Событие уже закончилось.</div>}
      {e.seating_mode === "free" && !over && <div className="note"><b>Вход без брони.</b> {e.entry_rules ?? "Приходи заранее, чтобы занять удобное место."}</div>}
      {e.seating_mode === "seats" && (
        <section className="card">
          <h3>Правила брони</h3>
          <RulesList s={s} deposit={e.seat_price > 0} />
        </section>
      )}
      {canBook && e.free_seats > 0 && (
        <Link className="btn" href={`/events/${e.slug}/seats`}>{mine.length ? "Добавить места" : "Забронировать"}</Link>
      )}
      {canBook && e.free_seats === 0 && <WaitlistForm eventId={e.id} />}
    </div>
  );
}

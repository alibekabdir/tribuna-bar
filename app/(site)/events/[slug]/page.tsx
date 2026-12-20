import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { getEventBySlug, getHall, bookingBadge } from "@/lib/queries";
import { getAvailability } from "@/lib/booking";
import { getSettings } from "@/lib/settings";
import { fmtWhen, fmtTime, SPORTS } from "@/lib/format";
import { SeatPicker } from "@/components/SeatPicker";
import { currentStaff } from "@/lib/auth";
import { WaitlistForm } from "@/components/WaitlistForm";
import { TrackView } from "@/components/TrackView";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e) return { title: "Трансляция не найдена" };
  return {
    title: `${e.title} — ${fmtWhen(e.starts_at)}`,
    description: `Трансляция в Tribuna Bar. Выберите место на трибуне и забронируйте онлайн.`,
    openGraph: { title: e.title, description: `${fmtWhen(e.starts_at)} · Tribuna Bar, Астана` },
    robots: e.is_demo ? { index: false } : undefined,
  };
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  // Черновик видят только сотрудники (предпросмотр из панели)
  const e = (await getEventBySlug(slug)) ?? ((await currentStaff()) ? await getEventBySlug(slug, true) : null);
  if (!e) notFound();
  const [settings, hall] = await Promise.all([getSettings(), getHall(e.hall_id)]);
  const owner = (await cookies()).get("tb_owner")?.value;
  const availability = await getAvailability(e.id, owner);
  const badge = bookingBadge(e);
  const ended = new Date(e.seating_end).getTime() <= Date.now();
  const soldOut = e.seating_mode === "seats" && availability.every((s) => s.status !== "free" && s.status !== "held");

  return (
    <div className="container">
      <TrackView eventId={e.id} />
      {e.status === "draft" && (
        <div className="notice notice-warn" style={{ marginTop: 12 }}>
          Предпросмотр черновика — гости эту страницу не видят.
        </div>
      )}
      <div className="event-head">
        <div className="crumbs">
          <Link href="/#afisha">Афиша</Link>
          {e.tournament_slug && (
            <>
              {" / "}
              <Link href={`/t/${e.tournament_slug}`}>{e.tournament_name}</Link>
            </>
          )}
        </div>
        <div className="row-flex" style={{ gap: 6 }}>
          <span className="badge">{SPORTS[e.sport] ?? e.sport}</span>
          {e.stage && <span className="badge">{e.stage}</span>}
          <span className={`badge badge-${badge.tone}`}>{badge.label}</span>
          {e.is_demo && <span className="badge badge-demo">Демо-событие</span>}
        </div>
        <h1>{e.title}</h1>
        <div className="when num">{fmtWhen(e.starts_at)}</div>
        <div className="muted small">
          {e.screen} · {e.sound ? "со звуком" : "без звука"} · посадка с {fmtTime(e.seating_start)}
        </div>
      </div>

      {e.status === "postponed" && (
        <div className="notice notice-warn" style={{ marginBottom: 12 }}>
          <strong>Матч перенесён.</strong> Новое время: {fmtWhen(e.starts_at)}. {e.status_note}
        </div>
      )}

      {e.status === "cancelled" ? (
        <div className="notice notice-bad">
          <strong>Трансляция отменена.</strong> {e.status_note} Если у вас была бронь, администратор свяжется с вами.{" "}
          <Link href="/#afisha">Смотреть другие матчи</Link>
        </div>
      ) : ended ? (
        <div className="notice">Трансляция уже закончилась. <Link href="/#afisha">Ближайшие матчи</Link></div>
      ) : e.seating_mode === "free" ? (
        <div className="stack">
          <div className="notice notice-ok">
            <strong>Вход без брони.</strong> {e.entry_rules ?? "Свободная посадка — приходите заранее, чтобы занять удобное место."}
          </div>
          <Link href="/route" className="btn btn-ghost">Как добраться</Link>
        </div>
      ) : !e.booking_open ? (
        <div className="notice">
          <strong>Онлайн-бронь на этот матч закрыта.</strong> Уточните наличие мест у администратора
          {settings.phone ? <>: <a href={`tel:${settings.phone}`}>{settings.phone}</a></> : null}
          {settings.whatsapp ? <> или в <a href={`https://wa.me/${settings.whatsapp}`}>WhatsApp</a></> : null}.
        </div>
      ) : (
        <>
          {soldOut && (
            <div className="stack" style={{ marginBottom: 16 }}>
              <div className="notice notice-bad">
                <strong>Все места заняты.</strong> Оставьте контакт — если кто-то отменит бронь, администратор предложит место. Схема ниже обновляется сама.
              </div>
              <WaitlistForm eventId={e.id} />
            </div>
          )}
          <SeatPicker
            event={{
              id: e.id,
              slug: e.slug,
              title: e.title,
              whenLabel: fmtWhen(e.starts_at),
              arriveLabel: fmtTime(e.seating_start),
              seatPrice: e.seat_price,
              conditions: e.conditions,
            }}
            hall={hall}
            initial={availability}
            soldOut={soldOut}
            settings={{
              maxGroup: settings.maxGroup,
              rulesText: settings.rulesText,
              privacyText: settings.privacyText,
              confirmationMode: settings.confirmationMode,
              manualReplyNote: settings.manualReplyNote,
            }}
          />
        </>
      )}
    </div>
  );
}

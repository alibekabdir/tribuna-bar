"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { cap, dayWords, fmtDate, fmtTime, isNight, weekdayWord } from "@/lib/format";
import { isWide } from "@/lib/photo";
import type { ScheduleEvent } from "@/lib/queries";
import { sportStyle } from "@/lib/sports";
import { bookingAction } from "./EventBits";

/** Ближайшая трансляция. Когда она закончится, открытая страница сама покажет следующую. */
export function Hero({ e, photo }: { e: ScheduleEvent; photo: string }) {
  const router = useRouter();
  const end = new Date(e.seating_end).getTime();
  useEffect(() => {
    // Чаще раза в час не нужно, реже нельзя: телефон в кармане «усыпляет» длинные таймеры
    const t = setTimeout(() => router.refresh(), Math.min(Math.max(end - Date.now(), 0) + 1500, 3600e3));
    const wake = () => document.visibilityState === "visible" && Date.now() > end && router.refresh();
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", wake);
    };
  });
  const c = sportStyle(e.sport);
  // Фото события, затем обложка турнира, затем общее фото баннера из настроек
  const img = e.poster_url || e.tournament_poster || photo || "/brand/tribuna-hero.webp";
  const act = bookingAction(e);
  const night = e.time_known && isNight(e.starts_at);
  return (
    <section className={`hero ${isWide(img) ? "wide" : ""}`} aria-labelledby="hero-t">
      <img src={img} alt="" fetchPriority="high" />
      <div className="hero-top">
        <b>Ближайшая трансляция</b>
        <span className="kind" style={{ background: c.bg, color: c.ink }}>{c.label}</span>
      </div>
      <div className="hero-b">
        {(e.tournament_name || e.stage) && <p className="hero-l">{[e.tournament_name, e.stage].filter(Boolean).join(" · ")}</p>}
        <h2 id="hero-t">
          <Link href={`/events/${e.slug}`}>
            {e.participant_a && e.participant_b ? <><span>{e.participant_a} —</span> <span>{e.participant_b}</span></> : e.title}
          </Link>
        </h2>
        <div className="hero-w">
          {e.time_known && <b className="hero-t">{fmtTime(e.starts_at)}</b>}
          <p>
            <b>{cap(weekdayWord(e.starts_at))}, {fmtDate(e.starts_at)}</b>
            <br />
            <span>{e.time_known ? (night ? dayWords(e.starts_at) : "по времени Астаны") : "Время уточняется"}</span>
          </p>
        </div>
        <Link className="btn" href={act.href}>{act.kind === "book" ? "Забронировать место" : act.long}</Link>
      </div>
    </section>
  );
}

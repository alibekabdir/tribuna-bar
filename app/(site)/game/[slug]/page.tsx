import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameForm } from "@/components/GameForm";
import { q1 } from "@/lib/db";
import { eventWhenLine } from "@/lib/format";
import { currentGuest } from "@/lib/guest";
import { getEventBySlug } from "@/lib/queries";

export const metadata: Metadata = { title: "Угадай счёт" };

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEventBySlug((await params).slug);
  if (!e?.game_enabled || !e.participant_a || !e.participant_b || e.status === "cancelled") notFound();
  const guest = await currentGuest();
  const p = guest ? await q1<{ score_a: number; score_b: number }>(`SELECT score_a, score_b FROM predictions WHERE event_id = $1 AND phone = $2 AND lower(name) = lower($3)`, [e.id, guest.phone, guest.name]) : null;
  const open = new Date(e.starts_at).getTime() > Date.now();
  return (
    <div className="wrap">
      <h1>Угадай счёт и&nbsp;получи приз</h1>
      <p className="muted">{e.title}<br />{eventWhenLine(e)}</p>
      {open ? (
        <GameForm eventId={e.id} teams={[e.participant_a, e.participant_b]} guest={guest} saved={p ? [p.score_a, p.score_b] : null} />
      ) : (
        <div className="note"><b>Матч начался, прогнозы больше не принимаем.</b>{p && <span>Твой прогноз: {p.score_a} : {p.score_b}</span>}</div>
      )}
      <Link className="btn ghost" href="/menu">Вернуться в меню</Link>
    </div>
  );
}

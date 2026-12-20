import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTournament } from "@/lib/queries";
import { EventRow } from "@/components/EventRow";
import { SPORTS } from "@/lib/format";

export default async function TournamentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = await getTournament(slug);
  if (!t) notFound();
  // Один матч — сразу на схему
  if (t.events.length === 1) redirect(`/events/${t.events[0].slug}`);
  return (
    <div className="container">
      <div className="event-head">
        <div className="crumbs">
          <Link href="/#afisha">Афиша</Link>
        </div>
        <div className="row-flex" style={{ gap: 6 }}>
          <span className="badge">{SPORTS[t.sport] ?? t.sport}</span>
          {t.is_demo && <span className="badge badge-demo">Демо</span>}
        </div>
        <h1>{t.name}</h1>
        <div className="muted">Выберите матч</div>
      </div>
      {t.events.length ? (
        <div className="event-list">
          {t.events.map((e) => (
            <EventRow key={e.id} e={e} />
          ))}
        </div>
      ) : (
        <div className="empty">Матчи турнира пока не опубликованы.</div>
      )}
    </div>
  );
}

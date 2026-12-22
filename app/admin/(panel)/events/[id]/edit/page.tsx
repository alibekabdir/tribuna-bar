import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { q, q1 } from "@/lib/db";
import { currentStaff, hasRole } from "@/lib/auth";
import { EventForm, type EventFormValue } from "@/components/admin/EventForm";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const u = (await currentStaff())!;
  if (!hasRole(u, "marketer")) redirect("/admin");
  const id = Number((await params).id);
  const ev = await q1<EventFormValue & { starts_at: Date; seating_start: Date; seating_end: Date }>(
    `SELECT id, slug, tournament_id, sport, title, participant_a, participant_b, stage, starts_at, seating_start, seating_end, screen, sound,
            entry_rules, conditions, seat_price, seating_mode, booking_open, status, status_note, poster_url, sort_order, description, time_known, game_enabled
       FROM events WHERE id = $1`,
    [id],
  );
  if (!ev) notFound();
  const tournaments = await q<{ id: number; name: string }>(`SELECT id, name FROM tournaments ORDER BY sort_order, name`);
  const initial: EventFormValue = {
    ...ev,
    starts_at: ev.starts_at.toISOString(),
    seating_start: ev.seating_start.toISOString(),
    seating_end: ev.seating_end.toISOString(),
  };
  return (
    <>
      <div className="row-flex" style={{ justifyContent: "space-between" }}>
        <h1>{ev.title}</h1>
        <Link className="btn btn-ghost btn-sm" href={`/admin/events/${id}`}>
          Схема и гости →
        </Link>
      </div>
      <EventForm initial={initial} tournaments={tournaments} />
    </>
  );
}

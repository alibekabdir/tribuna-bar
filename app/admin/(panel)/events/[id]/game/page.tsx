import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ScoreForm } from "@/components/admin/ScoreForm";
import { currentStaff, hasRole } from "@/lib/auth";
import { q, q1 } from "@/lib/db";
import { prettyPhone } from "@/lib/format";

/** «Угадай счёт»: ведущий вписывает итог и видит, кому вручить настойку. */
export default async function GameAdminPage({ params }: { params: Promise<{ id: string }> }) {
  if (!hasRole((await currentStaff())!, "hall_admin", "marketer")) redirect("/admin");
  const id = Number((await params).id);
  const ev = await q1<{ title: string; participant_a: string; participant_b: string; final_a: number | null; final_b: number | null }>(
    `SELECT title, participant_a, participant_b, final_a, final_b FROM events WHERE id = $1 AND game_enabled`,
    [id],
  );
  if (!ev) notFound();
  const list = await q<{ id: number; name: string; phone: string; score_a: number; score_b: number; win: boolean }>(
    `SELECT p.id, p.name, p.phone, p.score_a, p.score_b, COALESCE(p.score_a = e.final_a AND p.score_b = e.final_b, false) AS win
       FROM predictions p JOIN events e ON e.id = p.event_id WHERE p.event_id = $1 ORDER BY win DESC, p.updated_at`,
    [id],
  );
  const winners = list.filter((p) => p.win).length;
  return (
    <>
      <h1>Угадай счёт: {ev.title}</h1>
      <p><Link href={`/admin/events/${id}`}>← К схеме и гостям</Link></p>
      <ScoreForm eventId={id} teams={[ev.participant_a, ev.participant_b]} initial={[ev.final_a, ev.final_b]} />
      <p>Прогнозов: {list.length}{ev.final_a !== null && `, угадали: ${winners}`}</p>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Гость</th><th>Телефон</th><th>Прогноз</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td><td className="num">{prettyPhone(p.phone)}</td><td className="num">{p.score_a} : {p.score_b}</td>
                <td>{p.win && <span className="badge badge-ok">Угадал, приз</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

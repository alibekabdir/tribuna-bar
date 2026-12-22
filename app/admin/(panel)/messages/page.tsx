import { redirect } from "next/navigation";
import { MessageActions } from "@/components/admin/MessageActions";
import { currentStaff, hasRole } from "@/lib/auth";
import { q, q1 } from "@/lib/db";
import { fmtWhen, prettyPhone } from "@/lib/format";

const KIND: Record<string, string> = { confirm: "Подтверждение брони", followup: "На следующий день после визита", subscribe: "Приглашение в рассылку" };

export default async function MessagesPage() {
  if (!hasRole((await currentStaff())!, "hall_admin")) redirect("/admin");
  const due = await q<{ id: number; kind: string; name: string; phone: string; body: string }>(
    `SELECT id, kind, name, phone, body FROM messages WHERE status = 'pending' AND send_after <= now() ORDER BY send_after LIMIT 100`,
  );
  const later = await q<{ id: number; kind: string; name: string; send_after: Date }>(
    `SELECT id, kind, name, send_after FROM messages WHERE status = 'pending' AND send_after > now() ORDER BY send_after LIMIT 50`,
  );
  const n = await q1<{ subs: number }>(`SELECT count(*)::int AS subs FROM subscribers WHERE active`);
  return (
    <>
      <h1>Сообщения WhatsApp</h1>
      <p className="muted small">
        Сервис рассылки ещё не подключён, поэтому сообщения отправляются отсюда: кнопка открывает чат с готовым текстом. Подписчиков на анонсы: {n!.subs}.
      </p>
      <div className="stack">
        {due.map((m) => (
          <article key={m.id} className="booking-card">
            <div className="row-flex" style={{ justifyContent: "space-between" }}>
              <strong>{m.name}, <span className="num">{prettyPhone(m.phone)}</span></strong>
              <span className="badge">{KIND[m.kind]}</span>
            </div>
            <div className="small" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{m.body}</div>
            <MessageActions id={m.id} link={`https://wa.me/${m.phone.replace(/\D/g, "")}?text=${encodeURIComponent(m.body)}`} />
          </article>
        ))}
        {!due.length && <div className="notice">Сейчас отправлять нечего.</div>}
      </div>
      {later.length > 0 && (
        <>
          <h2 style={{ marginTop: 20 }}>Запланированы</h2>
          <ul className="small">{later.map((m) => <li key={m.id}>{fmtWhen(m.send_after)}: {m.name}, {KIND[m.kind].toLowerCase()}</li>)}</ul>
        </>
      )}
    </>
  );
}

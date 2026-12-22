"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi, isoToLocalInput, localInputToIso } from "./api";

type Conflict = { label: string; number: number; other_event: string; booking_code: string | null; name: string | null; phone: string | null; kind: string };

/** Продление матча: меняем время окончания посадки; при конфликте показываем затронутые брони. */
export function ExtendMatch({ eventId, seatingEnd }: { eventId: number; seatingEnd: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [end, setEnd] = useState(isoToLocalInput(seatingEnd));
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const quick = (min: number) => setEnd(isoToLocalInput(new Date(new Date(seatingEnd).getTime() + min * 60e3)));
  const save = async () => {
    setConflicts(null);
    setMsg(null);
    const r = await adminApi<{ conflicts?: Conflict[]; message?: string }>(`/api/admin/events/${eventId}`, "PATCH", { seating_end: localInputToIso(end) });
    if (r.status === 409 && r.data.conflicts) setConflicts(r.data.conflicts);
    else if (!r.ok) setMsg(r.data.message ?? "Ошибка");
    else {
      setMsg("Время окончания обновлено");
      setOpen(false);
      router.refresh();
    }
  };
  if (!open)
    return (
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)} style={{ marginTop: 10 }}>
        Матч затягивается — продлить посадку
      </button>
    );
  return (
    <div className="card stack" style={{ marginTop: 10 }}>
      <div className="row-flex">
        <div className="field">
          <label htmlFor="ext-end">Окончание посадки (время Астаны)</label>
          <input id="ext-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => quick(15)}>+15 мин</button>
        <button className="btn btn-ghost btn-sm" onClick={() => quick(30)}>+30 мин</button>
        <button className="btn btn-ghost btn-sm" onClick={() => quick(60)}>+1 час</button>
      </div>
      <div className="actions">
        <button className="btn btn-primary btn-sm" onClick={save}>Сохранить</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Отмена</button>
      </div>
      {msg && <div className="notice small">{msg}</div>}
      {conflicts && (
        <div className="notice notice-bad small">
          <strong>Не применено: новое время пересекается со следующей посадкой.</strong> Решите вручную — пересадите или свяжитесь с гостями:
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {conflicts.map((c, i) => (
              <li key={i}>
                {c.label}, место {c.number} — «{c.other_event}»:{" "}
                {c.kind === "booking" ? (
                  <>
                    {c.name}, {c.phone} ({c.booking_code})
                  </>
                ) : c.kind === "block" ? (
                  "закрыто администратором"
                ) : (
                  "гость выбирает место"
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

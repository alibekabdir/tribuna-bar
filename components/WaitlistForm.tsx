"use client";
import { useState } from "react";
import { checkContact, ContactFields, post } from "./GuestForm";

/** Все места заняты: гость оставляет контакт, администратор зовёт, если кто-то отменил бронь. */
export function WaitlistForm({ eventId }: { eventId: number }) {
  const [c, setC] = useState({ name: "", phone: "" });
  const [size, setSize] = useState(2);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  if (state === "done") return <div className="note" role="status"><b>Ты в листе ожидания.</b> Если место освободится, администратор напишет тебе.</div>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = checkContact(c);
    if (bad) return setErr(bad);
    setState("busy");
    const r = await post("/api/waitlist", { eventId, name: c.name, phone: `+7${c.phone}`, groupSize: size, consent: true });
    setState(r.ok ? "done" : "idle");
    setErr(r.ok ? null : r.message);
  };
  return (
    <form className="card" style={{ gap: 12 }} onSubmit={submit} noValidate>
      <h3>Все места заняты</h3>
      <p className="muted small">Оставь контакт: если кто-то отменит бронь, администратор предложит место тебе.</p>
      <ContactFields id="wl" value={c} onChange={setC} />
      <div className="row between">
        <span>Сколько вас</span>
        <div className="qty">
          <button type="button" aria-label="Меньше" onClick={() => setSize(Math.max(1, size - 1))}>−</button>
          <b>{size}</b>
          <button type="button" aria-label="Больше" onClick={() => setSize(Math.min(20, size + 1))}>+</button>
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={state === "busy"}>Встать в лист ожидания</button>
      <Consent action="Встать в лист ожидания" />
    </form>
  );
}

export function Consent({ action }: { action: string }) {
  return (
    <p className="muted small">
      Нажимая «{action}», ты соглашаешься на обработку имени и телефона. <a href="/rules#privacy">Подробнее</a>
    </p>
  );
}

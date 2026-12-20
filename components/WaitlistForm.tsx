"use client";
import { useState } from "react";
import Link from "next/link";

export function WaitlistForm({ eventId, defaultSize = 2 }: { eventId: number; defaultSize?: number }) {
  const [f, setF] = useState({ name: "", phone: "", groupSize: defaultSize, comment: "", consent: false });
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!f.consent) return setErr("Нужно согласие на обработку данных");
    setState("busy");
    const r = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId, ...f, consent: true }),
    }).catch(() => null);
    if (r?.ok) setState("done");
    else {
      setState("idle");
      setErr((await r?.json().catch(() => null))?.message ?? "Не удалось отправить. Попробуйте ещё раз.");
    }
  };
  if (state === "done")
    return (
      <div className="notice notice-ok" role="status">
        Вы в листе ожидания. Если место освободится, администратор свяжется с вами по телефону.
      </div>
    );
  return (
    <form className="card stack" onSubmit={submit} id="waitlist">
      <h2 className="section-title" style={{ margin: 0, fontSize: 22 }}>Лист ожидания</h2>
      <div className="field">
        <label htmlFor="wl-name">Имя</label>
        <input id="wl-name" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
      </div>
      <div className="field">
        <label htmlFor="wl-phone">Телефон с кодом страны</label>
        <input id="wl-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+7 701 123 45 67" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
      </div>
      <div className="field">
        <label htmlFor="wl-size">Сколько вас</label>
        <input id="wl-size" type="number" min={1} max={30} value={f.groupSize} onChange={(e) => setF({ ...f, groupSize: Number(e.target.value) })} />
      </div>
      <label className="check">
        <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
        <span>
          Согласен(на) на обработку имени и телефона для связи. <Link href="/rules#privacy">Подробнее</Link>
        </span>
      </label>
      {err && <div className="notice notice-bad small" role="alert">{err}</div>}
      <button className="btn btn-primary" disabled={state === "busy"}>
        {state === "busy" ? "Отправляем…" : "Оставить контакт"}
      </button>
    </form>
  );
}

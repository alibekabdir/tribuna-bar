"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Guest } from "@/lib/guest";
import { checkContact, ContactFields, guestToContact, post } from "./GuestForm";
import { Icon } from "./icons";
import { Consent } from "./WaitlistForm";

export function GameForm({ eventId, teams, guest, saved }: { eventId: number; teams: [string, string]; guest: Guest | null; saved: [number, number] | null }) {
  const router = useRouter();
  const [g, setG] = useState<[number, number]>(saved ?? [0, 0]);
  const [done, setDone] = useState(!!saved);
  const [c, setC] = useState(guestToContact(guest));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const step = (i: 0 | 1, d: number) => setG((p) => p.map((v, k) => (k === i ? Math.max(0, Math.min(15, v + d)) : v)) as [number, number]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = guest ? null : checkContact(c);
    if (bad) return setErr(bad);
    setBusy(true);
    const r = await post("/api/predictions", { eventId, a: g[0], b: g[1], ...(guest ? {} : { name: c.name, phone: `+7${c.phone}` }) });
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setDone(true);
    router.refresh();
  };
  if (done)
    return (
      <>
        <div className="ok" role="status">
          <Icon name="ok" />
          <h2>Прогноз записан</h2>
          <p className="score" style={{ display: "block" }}><span className="big">{g[0]} : {g[1]}</span></p>
          <p className="muted">Итоги объявит ведущий после матча. За точный счёт настойка в подарок.</p>
        </div>
        <button type="button" className="btn ghost" onClick={() => setDone(false)}>Изменить прогноз</button>
      </>
    );
  return (
    <form className="wrap" style={{ padding: 0 }} onSubmit={send} noValidate>
      <div className="card">
        <div className="score">
          {([0, 1] as const).map((i) => (
            <div key={i} style={{ gridColumn: i ? 3 : 1, gridRow: 1 }}>
              <p className="small">{teams[i]}</p>
              <div className="big" aria-live="polite">{g[i]}</div>
              <div className="qty">
                <button type="button" aria-label={`Меньше: ${teams[i]}`} onClick={() => step(i, -1)}>−</button>
                <button type="button" aria-label={`Больше: ${teams[i]}`} onClick={() => step(i, 1)}>+</button>
              </div>
            </div>
          ))}
          <span className="big" style={{ gridColumn: 2, gridRow: 1, paddingBottom: 48 }} aria-hidden>:</span>
        </div>
      </div>
      {!guest && <div className="card" style={{ gap: 12 }}><ContactFields id="gm" value={c} onChange={setC} /></div>}
      <p className="small muted">Прогноз принимаем до начала матча. Можно наугад. Приз за точный счёт: настойка в подарок.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>Отправить прогноз</button>
      {!guest && <Consent action="Отправить прогноз" />}
    </form>
  );
}

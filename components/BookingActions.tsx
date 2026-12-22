"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post } from "./GuestForm";

export function CancelBooking({ token }: { token: string }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cancel = async () => {
    setBusy(true);
    const r = await post(`/api/bookings/${token}/cancel`);
    setBusy(false);
    if (r.ok) router.refresh();
    else setErr(r.message);
  };
  if (!ask) return <button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => setAsk(true)}>Отменить бронь</button>;
  return (
    <>
      <div className="row">
        <button type="button" className="btn sm bad" onClick={cancel} disabled={busy}>Да, отменить</button>
        <button type="button" className="btn sm ghost" onClick={() => setAsk(false)}>Оставить</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </>
  );
}

/** Предложение после второй брони и отключение рассылки в «Мои брони». */
export function Subscribe({ active }: { active: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(active);
  const [err, setErr] = useState<string | null>(null);
  const set = async (v: boolean) => {
    const r = await post("/api/subscribe", undefined, v ? "POST" : "DELETE");
    if (!r.ok) return setErr(r.message);
    setOn(v);
    router.refresh();
  };
  if (on)
    return (
      <div className="row between">
        <p className="small muted">Подписка на анонсы брони включена.</p>
        <button type="button" className="link" onClick={() => set(false)}>Отключить</button>
      </div>
    );
  return (
    <div className="card" style={{ gap: 10 }}>
      <h3>Хочешь узнавать об открытии брони первым?</h3>
      <p className="small muted">Подпишись на рассылку в WhatsApp, и мы будем уведомлять тебя первым. Рассылку можно отключить в любое время.</p>
      <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={() => set(true)}>Подписаться</button>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}

export function SignOut() {
  const router = useRouter();
  return <button type="button" className="link" onClick={async () => { await post("/api/session", undefined, "DELETE"); router.refresh(); }}>Выйти</button>;
}

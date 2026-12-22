"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Guest } from "@/lib/guest";
import type { HallSeat } from "@/lib/queries";
import type { Settings } from "@/lib/settings";
import { fmtMoney, seatLines } from "@/lib/format";
import { AdminContact } from "./Contact";
import { checkContact, ContactFields, guestToContact, post, pretty, requestKey } from "./GuestForm";
import { HallMap, SeatView, ZONES, ZoneTabs, type Zone } from "./HallMap";
import { Sheet } from "./Sheet";
import { Consent } from "./WaitlistForm";

type Status = { id: number; status: "free" | "taken" | "unavailable" | "held" };

export function SeatPicker({ event, seats, initial, guest, s }: {
  event: { id: number; title: string; when: string; deposit: number };
  seats: HallSeat[];
  initial: Status[];
  guest: Guest | null;
  s: Pick<Settings, "maxGroup" | "phone" | "whatsapp" | "zonePhotos">;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(new Set(initial.filter((x) => x.status === "taken" || x.status === "unavailable").map((x) => x.id)));
  const [zone, setZone] = useState<Zone>("trib");
  const [sel, setSel] = useState<number[]>([]);
  const [peek, setPeek] = useState<HallSeat | null>(null);
  const [flash, setFlash] = useState<React.ReactNode>(null);
  const [hold, setHold] = useState<{ id: string; until: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [c, setC] = useState(guestToContact(guest));
  const [edit, setEdit] = useState(!guest);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(false);
  const key = useRef("");
  const tracked = useRef(false);

  const byId = (id: number) => seats.find((x) => x.id === id)!;
  const lines = seatLines(sel.map(byId));

  const apply = useCallback((list: Status[]) => setBusy(new Set(list.filter((x) => x.status === "taken" || x.status === "unavailable").map((x) => x.id))), []);
  // Схема обновляется каждые 10 секунд и при возвращении на вкладку
  useEffect(() => {
    if (hold) return;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await fetch(`/api/events/${event.id}/availability`).catch(() => null);
      if (r?.ok) apply((await r.json()).seats);
    };
    const t = setInterval(load, 10_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, [event.id, hold, apply]);
  // Выбранное место заняли, пока гость выбирал
  useEffect(() => {
    const lost = sel.filter((id) => busy.has(id));
    if (!lost.length || hold) return;
    setSel((x) => x.filter((id) => !busy.has(id)));
    setFlash(`Пока ты выбирал, заняли: ${seatLines(lost.map(byId)).join("; ")}. Выбери другое место.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const n = Math.max(0, Math.round((hold.until - Date.now()) / 1000));
      setLeft(n);
      if (n === 0) {
        setHold(null);
        setFlash("Мы держали места 5 минут, время вышло. Проверь схему и нажми «Продолжить» ещё раз.");
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [hold]);

  const open = (x: HallSeat) => {
    if (!tracked.current) {
      tracked.current = true;
      void post("/api/track", { eventId: event.id, type: "seat_select_start" });
    }
    setFlash(null);
    setPeek(x);
  };
  const toggle = (id: number) => {
    setPeek(null);
    if (sel.includes(id)) return setSel(sel.filter((x) => x !== id));
    if (sel.length >= s.maxGroup) return setFlash(<>За один раз можно забронировать до {s.maxGroup} мест. Компания больше? <AdminContact s={s} /></>);
    setSel([...sel, id]);
  };
  const next = async () => {
    setWait(true);
    const r = await post<{ holdId: string; expiresAt: string; serverNow: string; seats?: Status[] }>("/api/holds", { eventId: event.id, seatIds: sel, guests: sel.length });
    setWait(false);
    if (r.ok) {
      key.current = requestKey();
      setErr(null);
      setFlash(null);
      setHold({ id: r.data.holdId, until: Date.now() + new Date(r.data.expiresAt).getTime() - new Date(r.data.serverNow).getTime() });
      window.scrollTo(0, 0);
    } else if (r.data.seats) apply(r.data.seats);
    else setFlash(r.message);
  };
  const backToMap = () => {
    if (hold) void post(`/api/holds/${hold.id}`, undefined, "DELETE");
    setHold(null);
  };
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = checkContact(c);
    if (bad) return setErr(bad);
    setWait(true);
    const r = await post<{ token: string }>("/api/bookings", { holdId: hold!.id, name: c.name, phone: `+7${c.phone}`, consent: true, idempotencyKey: key.current });
    if (r.ok) return router.replace(`/booking/${r.data.token}?new=1`);
    setWait(false);
    if (r.status === 410) {
      setHold(null);
      setFlash(r.message);
    } else setErr(r.message);
  };

  if (hold)
    return (
      <form className="wrap" onSubmit={confirm} noValidate>
        <h1>Бронь</h1>
        <div className="card">
          <p className="muted small">{event.title}<br />{event.when}</p>
          {lines.map((l) => <p key={l}>{l}</p>)}
          {event.deposit > 0 && <p style={{ color: "#ffd27d" }}>Депозит: {fmtMoney(event.deposit * sel.length)}, оплачивается в баре</p>}
        </div>
        {edit ? (
          <div className="card" style={{ gap: 12 }}>
            <p className="small muted">Для завершения бронирования заполни форму.</p>
            <ContactFields id="bk" value={c} onChange={setC} />
          </div>
        ) : (
          <div className="card">
            <p className="small muted">Бронируем на</p>
            <div className="row between">
              <p><b>{c.name}</b>, <span className="num">+7 {pretty(c.phone)}</span></p>
              <button type="button" className="link" onClick={() => setEdit(true)}>Изменить</button>
            </div>
          </div>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <p className="small muted">Держим места за тобой ещё <b className="num">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>. Бронь действует до начала трансляции.</p>
        <button className="btn" disabled={wait}>{wait ? "Бронируем…" : "Забронировать"}</button>
        <button type="button" className="btn ghost" onClick={backToMap}>Назад к схеме</button>
        <Consent action="Забронировать" />
      </form>
    );

  const photo = s.zonePhotos[zone];
  const zoneName = ZONES.find(([z]) => z === zone)![1];
  return (
    <div className="wrap">
      <div>
        <h1>Выбери место</h1>
        <p className="muted" style={{ marginTop: 6 }}>{event.title}<br />{event.when}</p>
      </div>
      <ZoneTabs zone={zone} onZone={setZone} />
      {photo ? <img className="zphoto" src={photo} alt={`Зал: ${zoneName}`} /> : <div className="zphoto">Место под фото: {zoneName}</div>}
      <HallMap seats={seats} zone={zone} onZone={setZone} onSeat={open} stateOf={(id) => (sel.includes(id) ? "sel" : busy.has(id) ? "taken" : "free")} />
      <div className="legend">
        <span><i />Свободно</span><span><i className="x">✕</i>Занято</span><span><i className="s" />Выбрано</span>
      </div>
      <p className="small muted center">Нажми на место, чтобы посмотреть вид на экран.</p>
      {flash && <div className="note" role="alert"><span>{flash}</span></div>}
      {/* Пока ничего не выбрано, панель не закрывает схему */}
      {sel.length > 0 && <div className="bar" aria-live="polite">
        <div className="small">
          {lines.map((l) => <div key={l}>{l}</div>)}
          {event.deposit > 0 && <div style={{ color: "#ffd27d" }}>Депозит: {fmtMoney(event.deposit * sel.length)}</div>}
        </div>
        <button type="button" className="btn" disabled={wait} onClick={next}>{wait ? "Проверяем места…" : "Продолжить"}</button>
      </div>}
      {peek && (
        <Sheet title={`${peek.label}, место ${peek.number}`} onClose={() => setPeek(null)}>
          <SeatView seat={peek} />
          <p className="small">
            {peek.row !== 21 && peek.distance ? `До экрана примерно ${String(peek.distance).replace(".", ",")} м. ` : ""}
            {peek.note}
          </p>
          {busy.has(peek.id) ? (
            <p className="tag" style={{ justifySelf: "start" }}>Место занято</p>
          ) : (
            <button type="button" className="btn" onClick={() => toggle(peek.id)}>{sel.includes(peek.id) ? "Убрать место" : "Выбрать это место"}</button>
          )}
        </Sheet>
      )}
    </div>
  );
}

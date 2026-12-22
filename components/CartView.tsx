"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { HallSeat, MenuCategory } from "@/lib/queries";
import { fmtMoney } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { post, requestKey } from "./GuestForm";
import { HallMap, ZoneTabs, type Zone } from "./HallMap";
import { Qty } from "./Qty";

export function CartView({ menu, seats, bookedSeat, servicePercent }: { menu: MenuCategory[]; seats: HallSeat[]; bookedSeat: number | null; servicePercent: number }) {
  const router = useRouter();
  const { cart, ready, add, setSeat, clear } = useCart();
  const [zone, setZone] = useState<Zone | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const seat = seats.find((s) => s.id === cart.seat) ?? null;
  // Есть бронь на сегодня — место подставляется само
  useEffect(() => {
    if (ready && !cart.seat && bookedSeat) setSeat(bookedSeat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const lines = Object.entries(cart.items).flatMap(([k, qty]) => {
    const [id, o] = k.split(":").map(Number);
    const i = menu.flatMap((c) => c.items).find((x) => x.id === id);
    const opt = i?.options[o];
    return i && opt ? [{ key: k, id, option: o, qty, name: opt.name ? `${i.name}, ${opt.name}` : i.name, price: opt.price }] : [];
  });
  if (!ready) return <div className="wrap"><h1>Корзина</h1></div>;
  if (!lines.length)
    return (
      <div className="wrap">
        <h1>Корзина</h1>
        <div className="card"><p>В корзине пусто.</p></div>
        <Link className="btn" href="/menu">Открыть меню</Link>
      </div>
    );
  const sub = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const service = Math.round((sub * servicePercent) / 100 / 100) * 100;
  const z = zone ?? seat?.zone ?? "trib";

  const order = async () => {
    if (!seat) return setErr("Выбери своё место на схеме, чтобы официант знал, куда нести заказ.");
    key.current ||= requestKey();
    setBusy(true);
    const r = await post<{ id: number }>("/api/orders", { seatId: seat.id, items: lines.map(({ id, option, qty }) => ({ id, option, qty })), idempotencyKey: key.current });
    if (r.ok) {
      clear();
      return router.replace(`/ordered/${r.data.id}`);
    }
    setBusy(false);
    setErr(r.message);
    if (r.status) key.current = ""; // сервер ответил отказом: следующая попытка — новый заказ
    if (r.status === 409) router.refresh();
  };

  return (
    <div className="wrap">
      <div>
        <h1>Корзина</h1>
        <p className="muted" style={{ marginTop: 6 }}>Закажи здесь, и официант принесёт всё на твоё место.</p>
      </div>
      <div>
        {lines.map((l) => (
          <div key={l.key} className="opt" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
            <div><div>{l.name}</div><span className="price">{fmtMoney(l.price * l.qty)}</span></div>
            <Qty n={l.qty} name={l.name} onAdd={(d) => { key.current = ""; add(l.key, d); }} />
          </div>
        ))}
      </div>
      <div>
        <h2>Выбери место</h2>
        <p className="muted small" style={{ marginTop: 4 }}>Номер места написан на твоём столе</p>
      </div>
      <ZoneTabs zone={z} onZone={setZone} />
      <HallMap seats={seats} zone={z} onZone={setZone} onSeat={(s) => { setErr(null); setSeat(s.id); }} stateOf={(id) => (id === seat?.id ? "sel" : "free")} />
      <p>{seat ? <b>{seat.label}, место {seat.number}</b> : <span className="muted">Нажми на своё место на схеме.</span>}</p>
      <dl className="info num">
        <div><dt>Заказ</dt><dd>{fmtMoney(sub)}</dd></div>
        <div><dt>Обслуживание {servicePercent}%</dt><dd>{fmtMoney(service)}</dd></div>
        <div style={{ border: 0 }}><dt>Итого</dt><dd className="big">{fmtMoney(sub + service)}</dd></div>
      </dl>
      {err && <p className="err" role="alert">{err}</p>}
      <button type="button" className="btn" onClick={order} disabled={busy}>{busy ? "Отправляем…" : "Отправить заказ"}</button>
      <Link className="btn ghost" href="/menu">Вернуться в меню</Link>
    </div>
  );
}

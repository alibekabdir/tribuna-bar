"use client";
import { useCallback, useEffect, useState } from "react";
import type { OrderRow, OrderStatus } from "@/lib/orders";
import { fmtMoney, fmtTime, prettyPhone } from "@/lib/format";
import { adminApi } from "./api";

const RU: Record<OrderStatus, string> = { new: "Новый", accepted: "Принят", done: "Отнесён", cancelled: "Отменён" };

/** Заказы по местам. Список обновляется сам; о новом заказе видно и по заголовку вкладки. */
export function OrdersBoard({ initial }: { initial: OrderRow[] }) {
  const [list, setList] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await adminApi<{ orders: OrderRow[] }>("/api/admin/orders");
    if (r.ok) setList(r.data.orders);
  }, []);
  useEffect(() => {
    const t = setInterval(load, 7000);
    return () => clearInterval(t);
  }, [load]);
  const fresh = list.filter((o) => o.status === "new").length;
  useEffect(() => {
    document.title = fresh ? `(${fresh}) Новый заказ` : "Заказы";
  }, [fresh]);
  const set = async (id: number, status: OrderStatus) => {
    const r = await adminApi("/api/admin/orders", "PATCH", { id, status });
    setErr(r.ok ? null : (r.data.message ?? "Ошибка"));
    await load();
  };
  return (
    <div className="stack">
      {err && <div className="notice notice-bad small">{err}</div>}
      <div className="orders">
        {list.map((o) => (
          <article key={o.id} className={`booking-card ${o.status === "new" ? "focus" : ""}`} style={{ opacity: o.status === "done" || o.status === "cancelled" ? 0.6 : 1 }}>
            <div className="row-flex" style={{ justifyContent: "space-between" }}>
              <strong style={{ fontSize: 18 }}>{o.seat}</strong>
              <span className="muted num">№{o.id} · {fmtTime(o.created_at)}</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {o.items.map((i, k) => <li key={k}>{i.name} × <b>{i.qty}</b></li>)}
            </ul>
            <div className="num">
              Итого <b>{fmtMoney(o.total)}</b> <span className="muted small">(заказ {fmtMoney(o.subtotal)} + обслуживание {fmtMoney(o.service)})</span>
            </div>
            {o.guest_name && <div className="small muted">{o.guest_name}{o.guest_phone && `, ${prettyPhone(o.guest_phone)}`}</div>}
            <div className="actions">
              <span className="badge">{RU[o.status]}</span>
              {o.status === "new" && <button className="btn btn-primary btn-sm" onClick={() => set(o.id, "accepted")}>Принять</button>}
              {o.status === "accepted" && <button className="btn btn-primary btn-sm" onClick={() => set(o.id, "done")}>Отнесли</button>}
              {(o.status === "new" || o.status === "accepted") && <button className="btn btn-danger btn-sm" onClick={() => confirm(`Отменить заказ №${o.id}?`) && set(o.id, "cancelled")}>Отменить</button>}
            </div>
          </article>
        ))}
      </div>
      {!list.length && <div className="notice">За последние сутки заказов не было. Новые появятся здесь сами.</div>}
    </div>
  );
}

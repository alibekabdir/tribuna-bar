import { q, q1, tx } from "./db";
import { AppError, badRequest, isPgCode } from "./errors";
import { getSettings } from "./settings";
import { menuOptions } from "./queries";
import { audit } from "./audit";
import type { Actor } from "./booking";

export type OrderStatus = "new" | "accepted" | "done" | "cancelled";

/** Заказ с места. Цены берутся только из базы, клиент присылает позиции и количество. */
export async function createOrder(input: {
  seatId: number;
  items: { id: number; option: number; qty: number }[];
  owner: string;
  idempotencyKey: string;
  guest: { name: string; phone: string } | null;
}) {
  const s = await getSettings();
  if (!s.ordersEnabled) throw new AppError(409, "orders_off", "Сейчас заказы с сайта не принимаем. Позови официанта.");
  const find = () => q1<{ id: number }>(`SELECT id FROM orders WHERE idempotency_key = $1 AND owner_key = $2`, [input.idempotencyKey, input.owner]);
  const again = await find();
  if (again) return again;
  try {
    return await tx(async (c) => {
      const seat = await q1(`SELECT 1 FROM seats WHERE id = $1 AND active`, [input.seatId], c);
      if (!seat) throw badRequest("Выбери своё место на схеме, чтобы официант знал, куда нести заказ.");
      const rows = await q<{ id: number; name: string; price: number; base_name: string | null; variants: { name: string; price: number }[]; available: boolean }>(
        `SELECT id, name, price, base_name, variants, available FROM menu_items WHERE id = ANY($1::int[]) AND visible`,
        [input.items.map((i) => i.id)],
        c,
      );
      const byId = new Map(rows.map((r) => [r.id, r]));
      const lines = input.items.map((i) => {
        const r = byId.get(i.id);
        const o = r && menuOptions(r)[i.option];
        if (!r || !o) throw new AppError(409, "menu_changed", "Меню обновилось. Проверь корзину.", { itemId: i.id });
        if (!r.available) throw new AppError(409, "stop", `«${r.name}» закончилось. Убери из корзины и отправь ещё раз.`, { itemId: i.id });
        return { id: r.id, name: o.name ? `${r.name}, ${o.name}` : r.name, price: o.price, qty: i.qty };
      });
      const subtotal = lines.reduce((n, l) => n + l.price * l.qty, 0);
      const service = Math.round((subtotal * s.servicePercent) / 100 / 100) * 100; // до целого тенге
      const o = await q1<{ id: number }>(
        `INSERT INTO orders (seat_id, subtotal, service, total, guest_name, guest_phone, owner_key, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [input.seatId, subtotal, service, subtotal + service, input.guest?.name ?? null, input.guest?.phone ?? null, input.owner, input.idempotencyKey],
        c,
      );
      for (const l of lines) await q(`INSERT INTO order_items (order_id, item_id, name, price, qty) VALUES ($1,$2,$3,$4,$5)`, [o!.id, l.id, l.name, l.price, l.qty], c);
      await audit(c, { kind: "guest" }, "order.create", "order", o!.id, { total: subtotal + service });
      return o!;
    });
  } catch (e) {
    if (isPgCode(e, "23505")) {
      const first = await find();
      if (first) return first;
    }
    throw e;
  }
}

export type OrderRow = {
  id: number;
  status: OrderStatus;
  total: number;
  subtotal: number;
  service: number;
  guest_name: string | null;
  guest_phone: string | null;
  created_at: Date;
  seat: string;
  items: { name: string; qty: number; price: number }[];
};
const ORDER = `SELECT o.id, o.status, o.total, o.subtotal, o.service, o.guest_name, o.guest_phone, o.created_at,
    r.label || ', место ' || s.number AS seat,
    (SELECT COALESCE(json_agg(json_build_object('name', i.name, 'qty', i.qty, 'price', i.price) ORDER BY i.id), '[]') FROM order_items i WHERE i.order_id = o.id) AS items
  FROM orders o JOIN seats s ON s.id = o.seat_id JOIN hall_rows r ON r.id = s.row_id`;

/** Заказы за последние сутки: сначала новые. */
export const listOrders = () =>
  q<OrderRow>(`${ORDER} WHERE o.created_at > now() - interval '24 hours'
    ORDER BY CASE o.status WHEN 'new' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, o.created_at DESC LIMIT 200`);

export const getOwnOrder = (id: number, owner: string) => q1<OrderRow>(`${ORDER} WHERE o.id = $1 AND o.owner_key = $2`, [id, owner]);

export async function setOrderStatus(id: number, status: OrderStatus, actor: Actor) {
  const r = await q1(`UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING id`, [id, status]);
  if (!r) throw badRequest("Заказ не найден");
  await audit(undefined, actor, `order.${status}`, "order", id);
}

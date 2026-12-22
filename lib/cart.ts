"use client";
import { useEffect, useState } from "react";

/** Корзина и место живут в браузере гостя. Ключ позиции — «id:вариант». */
type Cart = { items: Record<string, number>; seat: number | null };
const KEY = "tb_cart";
const EMPTY: Cart = { items: {}, seat: null };
const read = (): Cart => {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
};

export function useCart() {
  const [cart, set] = useState<Cart>(EMPTY);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    set(read());
    setReady(true);
  }, []);
  const save = (next: Cart) => {
    set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {} // приватный режим: корзина проживёт до перезагрузки
  };
  return {
    cart,
    ready,
    add: (key: string, d: number) => {
      const items = { ...cart.items };
      const n = Math.min(50, (items[key] ?? 0) + d);
      if (n > 0) items[key] = n;
      else delete items[key];
      save({ ...cart, items });
    },
    setSeat: (seat: number | null) => save({ ...read(), seat }),
    clear: () => save({ ...cart, items: {} }),
  };
}

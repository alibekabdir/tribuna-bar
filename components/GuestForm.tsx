"use client";
import type { Guest } from "@/lib/guest";

export type Contact = { name: string; phone: string };
export const digits = (v: string) => {
  const d = v.replace(/\D/g, "");
  // Вставили номер целиком с +7 или 8: убираем код
  return (d.length >= 11 && /^[78]/.test(d) ? d.slice(1) : d).slice(0, 10);
};
export const pretty = (d: string) => [d.slice(0, 3), d.slice(3, 6), d.slice(6, 8), d.slice(8)].filter(Boolean).join(" ");
export function checkContact(c: Contact): string | null {
  if (c.name.trim().length < 2) return "Напиши имя.";
  if (digits(c.phone).length !== 10) return "Проверь номер: нужно 10 цифр.";
  return null;
}

/** Имя и телефон. Код +7 стоит в поле сам, гость вводит остальные десять цифр. */
export function ContactFields({ value, onChange, id }: { value: Contact; onChange: (c: Contact) => void; id: string }) {
  return (
    <>
      <label className="field" htmlFor={`${id}-n`}>
        Имя
        <input id={`${id}-n`} autoComplete="given-name" maxLength={80} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
      </label>
      <label className="field" htmlFor={`${id}-p`}>
        Телефон
        <span className="tel">
          <b>+7</b>
          <input id={`${id}-p`} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="700 000 00 00" value={pretty(digits(value.phone))} onChange={(e) => onChange({ ...value, phone: digits(e.target.value) })} />
        </span>
      </label>
    </>
  );
}

export const guestToContact = (g: Guest | null): Contact => ({ name: g?.name ?? "", phone: g ? digits(g.phone) : "" });

export async function post<T = Record<string, unknown>>(url: string, body?: unknown, method = "POST") {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  const data = ((await r?.json().catch(() => null)) ?? {}) as T & { message?: string };
  return { ok: !!r?.ok, status: r?.status ?? 0, data, message: r ? (data.message ?? "Что-то пошло не так. Попробуй ещё раз.") : "Нет соединения. Проверь интернет и попробуй ещё раз." };
}

/** Случайный ключ запроса. crypto.randomUUID есть не во всех Safari (только с 15.4 и по HTTPS). */
export const requestKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

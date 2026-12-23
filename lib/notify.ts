import { q, q1 } from "./db";
import { getBookingByToken, type GuestBooking } from "./booking";
import { eventWhenLine, fmtMoney, normalizePhone, prettyPhone, seatLines } from "./format";

/**
 * Данные новой брони — в WhatsApp бара (номер в BOOKING_WHATSAPP).
 * Есть ключи WhatsApp Business API — сообщение уходит само. Нет — гость отправляет его кнопкой на экране брони.
 */
const barNumber = () => normalizePhone(process.env.BOOKING_WHATSAPP ?? "")?.slice(1) ?? null;
const api = () => {
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_ID: phoneId } = process.env;
  return token && phoneId ? { token, phoneId } : null;
};

type Notice = Pick<GuestBooking, "code" | "name" | "phone" | "guests" | "seats" | "event">;
const fields = (b: Notice) => [
  ["Номер брони", b.code],
  ["Имя", b.name],
  ["Телефон", prettyPhone(b.phone)],
  ["Событие", b.event.title],
  ["Дата и время", eventWhenLine(b.event)],
  ["Места", seatLines(b.seats).join("; ") || `${b.guests}`],
  ["Депозит", b.event.seat_price > 0 ? fmtMoney(b.event.seat_price * b.guests) : "нет"],
];

export const bookingNoticeText = (b: Notice) => ["Новая бронь с сайта", ...fields(b).map(([k, v]) => `${k}: ${v}`)].join("\n");

/** Ссылка для кнопки. null — номер не задан или сообщение уходит автоматически. */
export function bookingNoticeLink(b: Notice) {
  const to = barNumber();
  return to && !api() ? `https://wa.me/${to}?text=${encodeURIComponent(bookingNoticeText(b))}` : null;
}

/** Автоотправка через WhatsApp Business API. Сбой не мешает брони: она уже сохранена и видна в панели. */
export async function sendBookingNotice(token: string): Promise<boolean> {
  const [to, key] = [barNumber(), api()];
  if (!to || !key) return false;
  const b = await getBookingByToken(token);
  if (!b) return false;
  const mine = await q1(`UPDATE bookings SET notified_at = now() WHERE id = $1 AND notified_at IS NULL RETURNING id`, [b.id]);
  if (!mine) return false;
  try {
    const r = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || "v27.0"}/${key.phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key.token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: process.env.WHATSAPP_TEMPLATE || "new_booking",
          language: { code: "ru" },
          // В параметрах шаблона нельзя переносы строк и длинные пробелы
          components: [{ type: "body", parameters: fields(b).map(([, v]) => ({ type: "text", text: v.replace(/\s+/g, " ") })) }],
        },
      }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return true;
  } catch (e) {
    await q(`UPDATE bookings SET notified_at = NULL WHERE id = $1`, [b.id]);
    console.error(`WhatsApp: бронь ${b.code} не отправлена —`, (e as Error).message);
    return false;
  }
}

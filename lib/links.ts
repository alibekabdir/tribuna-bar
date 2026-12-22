import type { Settings } from "./settings";

/** Ссылка на чат с готовым текстом: по нему видно, что гость пришёл с сайта. */
export function whatsappLink(s: Pick<Settings, "whatsapp">) {
  const text = encodeURIComponent("Здравствуйте! Пишу с сайта TRIBUNA BAR");
  return `https://wa.me/${s.whatsapp}?text=${text}`;
}

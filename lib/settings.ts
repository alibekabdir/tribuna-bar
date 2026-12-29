import { q, type Db } from "./db";

export type Zone = "trib" | "f1" | "f2";

export type Settings = {
  barName: string;
  confirmationMode: "auto" | "manual";
  holdMinutes: number;
  maxGroup: number;
  address: string;
  addressNote: string;
  schedule: string;
  scheduleNote: string;
  phone: string;
  whatsapp: string; // номер в международном формате без +
  instagram: string; // логин без @
  twoGisUrl: string;
  yandexUrl: string;
  googleUrl: string;
  parking: string;
  heroPhoto: string; // баннер афиши, если у события нет своего фото; пусто — фото трибуны
  mapPhoto: string; // фото или карта на странице «Адрес»
  parkingPhoto: string; // ссылка на схему парковки для сообщения в WhatsApp
  zonePhotos: Record<Zone, string>;
  manualReplyNote: string;
  privacyText: string;
  servicePercent: number;
  /** Приём заказов с мест */
  ordersEnabled: boolean;
};

const PLACE = encodeURIComponent("Астана Байтурсынова 1");

export const DEFAULT_SETTINGS: Settings = {
  barName: "TRIBUNA BAR",
  confirmationMode: "auto",
  holdMinutes: 5,
  maxGroup: 6,
  address: "Байтурсынова 1, блок А",
  addressNote: "Астана, Highvill Astana",
  schedule: "Ежедневно с 17:00 до 02:00",
  scheduleNote: "В дни трансляций работаем до конца матча",
  phone: "",
  whatsapp: "",
  instagram: "",
  twoGisUrl: `https://2gis.kz/astana/search/${encodeURIComponent("Байтурсынова 1")}`,
  yandexUrl: `https://yandex.kz/maps/?text=${PLACE}`,
  googleUrl: `https://www.google.com/maps/search/?api=1&query=${PLACE}`,
  parking: "Через дорогу от бара есть бесплатная парковка по Байтурсынова.",
  heroPhoto: "",
  mapPhoto: "",
  parkingPhoto: "",
  zonePhotos: { trib: "/brand/tribuna.webp", f1: "", f2: "" },
  manualReplyNote: "Администратор подтвердит заявку в ближайшее время.",
  privacyText:
    "Имя и телефон нужны только для связи по брони и заказу. Мы не передаём их третьим лицам и рекламным системам.",
  servicePercent: 10,
  ordersEnabled: true,
};

export async function getSettings(db?: Db): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>("SELECT key, value FROM settings", [], db);
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s as Settings;
}

export async function saveSettings(patch: Partial<Settings>, db?: Db) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    await q(
      "INSERT INTO settings(key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [k, JSON.stringify(v)],
      db,
    );
  }
}

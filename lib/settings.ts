import { q, type Db } from "./db";

export type Settings = {
  barName: string;
  confirmationMode: "auto" | "manual";
  holdMinutes: number;
  maxGroup: number;
  address: string;
  addressNote: string;
  schedule: string;
  phone: string;
  whatsapp: string; // номер в международном формате без +
  instagram: string; // логин без @
  twoGisUrl: string;
  parking: string;
  routeSteps: { text: string; photo?: string }[];
  entrancePhoto?: string;
  hallPhotos: string[];
  manualReplyNote: string; // срок ответа в ручном режиме
  rulesText: string;
  privacyText: string;
  /** Этап Б (заказ и оплата в зале) — пока выключен */
  ordersEnabled: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  barName: "Tribuna Bar",
  confirmationMode: "auto",
  holdMinutes: 5,
  maxGroup: 8,
  address: "Астана, ул. Байтурсынова, 1, ЖК Highvill, блок А",
  addressNote: "Вход через холл блока А",
  schedule: "Ежедневно 17:00–02:00 и до конца матча",
  phone: "",
  whatsapp: "",
  instagram: "",
  twoGisUrl: "https://2gis.kz/astana/search/Байтурсынова%201",
  parking: "Уточняется",
  routeSteps: [
    { text: "Зайдите в ЖК Highvill со стороны ул. Байтурсынова, блок А." },
    { text: "Пройдите через холл прямо до лифтов." },
    { text: "Дверь Tribuna Bar — слева от лифтов, по табличке." },
  ],
  hallPhotos: [],
  manualReplyNote: "Администратор подтвердит заявку в ближайшее время.",
  rulesText:
    "Бронь действует до начала трансляции. Если вы опаздываете больше чем на 15 минут, предупредите бар — иначе места могут быть отданы другим гостям. Отменить бронь можно по личной ссылке.",
  privacyText:
    "Имя и телефон используются только для связи по брони и не передаются третьим лицам и в рекламные системы.",
  ordersEnabled: false,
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

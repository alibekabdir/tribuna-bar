// Отображение времени — Asia/Almaty (совпадает с временем Астаны). Хранение — UTC.
export const TZ = "Asia/Almaty";

const dateFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, day: "numeric", month: "long" });
const weekdayFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, weekday: "short" });
const timeFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const ymdFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false });

export function toDate(d: Date | string): Date {
  return d instanceof Date ? d : new Date(d);
}

/** «21 декабря» */
export function fmtDate(d: Date | string) {
  return dateFmt.format(toDate(d));
}
/** «21:45» */
export function fmtTime(d: Date | string) {
  return timeFmt.format(toDate(d));
}
/** «вс» */
export function fmtWeekday(d: Date | string) {
  return weekdayFmt.format(toDate(d)).replace(".", "");
}
/** «2026-12-21» в часовом поясе бара */
export function localYmd(d: Date | string) {
  return ymdFmt.format(toDate(d));
}
export function localHour(d: Date | string) {
  return Number(hourFmt.format(toDate(d)));
}

/** Ночная игра (00:00–05:59) — пишем полную дату с днём недели и пометкой «ночь с … на …». */
export function isNight(d: Date | string) {
  return localHour(d) < 6;
}

/** Полная подпись даты и времени, понятная для ночных игр. */
export function fmtWhen(d: Date | string) {
  const date = toDate(d);
  if (isNight(date)) {
    const prev = new Date(date.getTime() - 24 * 3600 * 1000);
    return `ночь с ${fmtDate(prev)} на ${fmtDate(date)} (${fmtWeekday(date)}), ${fmtTime(date)}`;
  }
  return `${fmtDate(date)} (${fmtWeekday(date)}), ${fmtTime(date)}`;
}

/** Тиыны → «12 500 ₸» */
export function fmtMoney(tiyn: number) {
  const tenge = tiyn / 100;
  return (
    new Intl.NumberFormat("ru-RU", { maximumFractionDigits: tenge % 1 === 0 ? 0 : 2 }).format(tenge) + " ₸"
  );
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function guestsLabel(n: number) {
  return `${n} ${plural(n, "гость", "гостя", "гостей")}`;
}

export { SPORTS } from "./sports";

/** Нормализует телефон: оставляет + и цифры. Казахстанские 8XXXXXXXXXX → +7XXXXXXXXXX. */
export function normalizePhone(raw: string): string | null {
  let s = raw.replace(/[^\d+]/g, "");
  if (/^8\d{10}$/.test(s)) s = "+7" + s.slice(1);
  if (/^7\d{10}$/.test(s)) s = "+" + s;
  if (!s.startsWith("+")) s = "+" + s;
  return /^\+\d{10,15}$/.test(s) ? s : null;
}

/** С 1 марта 2024 года весь Казахстан живёт по UTC+5 без перехода на летнее время. */
export const TZ_OFFSET_HOURS = 5;

/** Границы местных суток [начало, конец) в UTC для даты «YYYY-MM-DD». */
export function localDayRange(ymd: string): [Date, Date] {
  const [y, m, d] = ymd.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d) - TZ_OFFSET_HOURS * 3600e3);
  return [start, new Date(start.getTime() + 86400e3)];
}

export function addDaysYmd(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

// ---- Дата события словами, раздел 4 ТЗ: «ночь со среды на четверг»
const DAY = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const FROM = ["с воскресенья", "с понедельника", "со вторника", "со среды", "с четверга", "с пятницы", "с субботы"];
const TO = ["на воскресенье", "на понедельник", "на вторник", "на среду", "на четверг", "на пятницу", "на субботу"];

export function dayWords(d: Date | string) {
  const w = new Date(toDate(d).getTime() + TZ_OFFSET_HOURS * 3600e3).getUTCDay();
  return isNight(d) ? `ночь ${FROM[(w + 6) % 7]} ${TO[w]}` : DAY[w];
}

/** «среда» — календарный день недели, без пометки про ночь */
export const weekdayWord = (d: Date | string) => DAY[new Date(toDate(d).getTime() + TZ_OFFSET_HOURS * 3600e3).getUTCDay()];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- Месяцы расписания, «YYYY-MM»
const MONTH = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MONTH_IN = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
export const monthName = (ym: string) => `${MONTH[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const monthIn = (ym: string) => `в ${MONTH_IN[Number(ym.slice(5, 7)) - 1]}`;
export const addMonths = (ym: string, n: number) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
/** Дни месяца для календаря: пустые клетки до первого числа, неделя с понедельника */
export function monthGrid(ym: string): (string | null)[] {
  const [y, m] = ym.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
}

/** Части даты события. Если время ещё неизвестно — только дата и день недели. */
export function eventWhen(e: { starts_at: Date | string; time_known: boolean }) {
  return { date: fmtDate(e.starts_at), time: e.time_known ? fmtTime(e.starts_at) : null, day: dayWords(e.starts_at) };
}
export function eventWhenLine(e: { starts_at: Date | string; time_known: boolean }) {
  const w = eventWhen(e);
  return [w.date, w.time, w.day].filter(Boolean).join(", ");
}

/** «+7 701 123 45 67» */
export function prettyPhone(p: string) {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(p);
  return m ? `+7 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : p;
}

/** Список мест построчно: «Трибуна, ряд 2, места 4 и 5» */
export function seatLines(seats: { label: string; number: number }[]) {
  const by = new Map<string, number[]>();
  for (const s of seats) by.set(s.label, [...(by.get(s.label) ?? []), s.number]);
  return [...by].map(([label, n]) => {
    n.sort((a, b) => a - b);
    const list = n.length === 1 ? String(n[0]) : `${n.slice(0, -1).join(", ")} и ${n[n.length - 1]}`;
    return `${label}, ${n.length === 1 ? "место" : "места"} ${list}`;
  });
}

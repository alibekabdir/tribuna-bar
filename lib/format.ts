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

/** «Ряд 2 · места 5 и 6» */
export function seatsLabel(seats: { row: number; number: number }[]) {
  if (seats.length === 0) return "";
  const byRow = new Map<number, number[]>();
  for (const s of [...seats].sort((a, b) => a.row - b.row || a.number - b.number)) {
    byRow.set(s.row, [...(byRow.get(s.row) ?? []), s.number]);
  }
  return [...byRow.entries()]
    .map(([row, nums]) => {
      const list = nums.length === 1 ? String(nums[0]) : nums.slice(0, -1).join(", ") + " и " + nums[nums.length - 1];
      return `Ряд ${row} · ${nums.length === 1 ? "место" : "места"} ${list}`;
    })
    .join("; ");
}

export const SPORTS: Record<string, string> = {
  football: "Футбол",
  basketball: "Баскетбол",
  tennis: "Теннис",
  esports: "Киберспорт",
  mma: "Единоборства",
  hockey: "Хоккей",
  other: "Другое",
};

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

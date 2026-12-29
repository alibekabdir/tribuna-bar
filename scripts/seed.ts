import "./env";
import crypto from "node:crypto";
import { Pool, type PoolClient } from "pg";
import bcrypt from "bcryptjs";
import { onBooked } from "../lib/messages";
import { DEMO_MENU } from "./demo-menu";

/**
 * Демонстрационные данные для тестового стенда.
 * Все события помечены is_demo и показываются гостям с плашкой «Демо».
 * Не запускать на рабочей базе: скрипт требует ALLOW_DEMO_SEED=1.
 */

/** Меняется при каждом изменении состава демоданных: стенд перезагрузит их при старте. */
export const SEED_VERSION = "2026-12-29";

// ---- Зал по ТЗ от 14.12.2026: 53 места в трёх зонах ---------------------------
// Координаты — план для схемы администратора. Точное расположение мест нужно
// согласовать с руководством бара (раздел 5 ТЗ).
const SCHEME_W = 1000;
const SCHEME_H = 840;
type Row = { number: number; zone: "trib" | "f1" | "f2"; label: string; short: string; seats: { n: number; x: number; y: number; d: number; note: string }[] };

export function hallPlan(): Row[] {
  const rows: Row[] = [];
  for (let r = 1; r <= 6; r++)
    rows.push({
      number: r, zone: "trib", label: `Трибуна, ряд ${r}`, short: String(r),
      seats: [1, 2, 3, 4, 5].map((n) => ({
        n, x: 520 + (n - 1) * 90, y: 270 + (r - 1) * 88, d: 3 + r,
        note: (n === 1 ? "Слева стена с экранами. " : n === 5 ? "Справа проход. " : "Середина ряда. ") + "Перед местом столик во всю длину ряда." +
          (r === 6 ? " Верхний ряд: обзор поверх всего зала." : r === 1 ? " Первый ряд: перед тобой только столы." : ""),
      })),
    });
  for (let t = 1; t <= 3; t++)
    rows.push({
      number: 10 + t, zone: "f1", label: `Стол ${t}`, short: `С${t}`,
      seats: [1, 2].map((n) => ({ n, x: 505 + (t - 1) * 165 + (n - 1) * 62, y: 160, d: 2.5, note: "Ближе всех к экрану, перед трибуной. Стол на двоих." })),
    });
  rows.push({
    number: 21, zone: "f1", label: "Барная стойка, 1 этаж", short: "Бар",
    seats: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, x: 385, y: 230 + (n - 1) * 78, d: 3 + Math.ceil(n * 0.75), note: "Барная стойка у стены сбоку от трибуны. Напротив места свой небольшой экран." })),
  });
  rows.push({
    number: 31, zone: "f2", label: "Балкон, 2 этаж", short: "Балк.",
    seats: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
      n > 5
        ? { n, x: 70 + (n - 6) * 66, y: 270, d: 5, note: "У перил лицом к экрану, вид сверху. Бар за спиной." }
        : { n, x: 268, y: 270 + n * 78, d: 6 + n * 0.5, note: "У перил вдоль трибуны, вид сверху и под углом. Рядом бар второго этажа." },
    ),
  });
  return rows;
}

function qr() {
  return crypto.randomBytes(5).toString("base64url").replace(/[-_]/g, "x");
}

type Ev = { slug: string; sport: string; title: string; stage: string; start: Date; text: string; duration?: number; deposit?: number; game?: boolean; noTime?: boolean; busy: number };

/** Добавляет события и занимает в них часть мест демо-гостями. from — сдвиг номера, чтобы коды и телефоны не повторялись. */
async function addEvents(c: PoolClient, hall: number, ids: number[], evs: Ev[], from = 0) {
  const firstBookings: number[] = [];
  for (const [k0, e] of evs.entries()) {
    const n = from + k0;
    const teams = e.sport === "football" ? e.title.split(" — ") : [];
    const start = new Date(e.start.getTime() - 45 * 60e3);
    const end = new Date(e.start.getTime() + (e.duration ?? 150) * 60e3);
    const ev = (
      await c.query(
        `INSERT INTO events (slug, hall_id, sport, title, participant_a, participant_b, stage, starts_at, seating_start, seating_end,
           seat_price, status, is_demo, description, time_known, game_enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'published',true,$12,$13,$14)
         ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [e.slug, hall, e.sport, e.title, teams[0] ?? null, teams[1] ?? null, e.stage, e.start, start, end, (e.deposit ?? 0) * 100, e.text, !e.noTime, !!e.game],
      )
    ).rows[0]?.id as number | undefined;
    if (!ev) continue; // такое событие уже есть
    // Места, занятые в это же время в другом событии, не трогаем
    const busy = new Set((await c.query(`SELECT seat_id FROM seat_claims WHERE period && tstzrange($1,$2,'[)')`, [start, end])).rows.map((r) => r.seat_id as number));
    // Занятые места: демо-гости по 1–3 места
    const taken = ids.filter((id, i) => !busy.has(id) && (i * 37 + (n + 1) * 101 + (i % 7) * 13) % 100 < e.busy * 100);
    for (let i = 0, k = 1; i < taken.length; k++) {
      const part = taken.slice(i, (i += 1 + (k % 3)));
      const b = (
        await c.query(
          `INSERT INTO bookings (code, token, event_id, name, phone, guests, status, channel) VALUES ($1,$2,$3,$4,$5,$6,'confirmed',$7) RETURNING id`,
          [`TB-D${n}${String(k).padStart(2, "0")}${crypto.randomBytes(1).toString("hex").toUpperCase()}`, crypto.randomBytes(24).toString("base64url"), ev, `Демо Гость ${k}`,
            `+7700000${String(n).padStart(2, "0")}${String(k).padStart(2, "0")}`, part.length, ["site", "whatsapp", "phone"][k % 3]],
        )
      ).rows[0].id as number;
      if (n === 0 && k <= 3) firstBookings.push(b);
      await c.query(`INSERT INTO booking_seats SELECT $1, unnest($2::int[])`, [b, part]);
      await c.query(`INSERT INTO seat_claims (seat_id, event_id, period, kind, booking_id) SELECT unnest($1::int[]), $2, tstzrange($3,$4,'[)'), 'booking', $5`, [part, ev, start, end, b]);
    }
  }
  return firstBookings;
}

/** Ещё 15 примеров с постоянными датами в январе 2027. Дописываются к событиям стенда, ничего не стирая. */
export async function addJanuary(c: PoolClient) {
  const jan = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2027, 0, day, hh - 5, mm));
  const evs: Ev[] = [
    { slug: "milan-juventus", sport: "football", title: "Милан — Ювентус", stage: "Серия А, 18-й тур", start: jan(2, 17, 30), duration: 120, busy: 0.2, text: "Итальянская классика открывает субботний вечер." },
    { slug: "khl-salavat-avangard", sport: "hockey", title: "Салават Юлаев — Авангард", stage: "КХЛ, регулярный чемпионат", start: jan(5, 20), busy: 0.2, text: "Хоккейный вечер на главном экране." },
    { slug: "ps-turnir-pary", sport: "playstation", title: "Турнир по PlayStation: пары", stage: "Мероприятие TRIBUNA BAR", start: jan(7, 19), busy: 0.34, text: "Играем двое на двое на большом экране. Запись команд у администратора." },
    { slug: "atletico-sevilla", sport: "football", title: "Атлетико — Севилья", stage: "Ла Лига, 19-й тур", start: jan(9, 22), busy: 0.34, text: "Субботний вечер с испанским футболом." },
    { slug: "dota-match-day", sport: "esports", title: "Dota 2: матч дня", stage: "Групповой этап", start: jan(12, 19), busy: 0.2, text: "Главный матч игрового дня на большом экране." },
    { slug: "napoli-roma", sport: "football", title: "Наполи — Рома", stage: "Кубок Италии, 1/4 финала", start: jan(14, 1), busy: 0.34, text: "Кубковый матч: проигравший вылетает." },
    { slug: "euroleague-real-olympiacos", sport: "basketball", title: "Реал Мадрид — Олимпиакос", stage: "Евролига, регулярный сезон", start: jan(15, 20), busy: 0.2, text: "Европейский баскетбол высшего уровня." },
    { slug: "boxing-night", sport: "mma", title: "Вечер бокса: главный бой", stage: "Главный кард", start: jan(17, 21), busy: 0.62, deposit: 10000, text: "Большой боксёрский вечер. Начинаем с боёв андеркарда." },
    { slug: "khl-barys-traktor", sport: "hockey", title: "Барыс — Трактор", stage: "КХЛ, регулярный чемпионат", start: jan(19, 19), busy: 0.34, text: "Болеем за столичную команду всей трибуной." },
    { slug: "quiz-sport", sport: "bar", title: "Большой спортивный квиз", stage: "Мероприятие TRIBUNA BAR", start: jan(20, 20), busy: 0.2, text: "Футбол, хоккей и единоборства в одной игре. Команды до шести человек." },
    { slug: "lyon-ajax", sport: "football", title: "Лион — Аякс", stage: "Лига Европы, 7-й тур", start: jan(22, 1), busy: 0.2, text: "Ночь еврокубков. Работаем до конца матча." },
    { slug: "juventus-inter", sport: "football", title: "Ювентус — Интер", stage: "Серия А, 21-й тур", start: jan(24, 22, 30), busy: 0.34, game: true, text: "Дерби Италии на главном экране." },
    { slug: "ps-turnir-ufc", sport: "playstation", title: "Турнир по UFC на PlayStation", stage: "Мероприятие TRIBUNA BAR", start: jan(26, 19), busy: 0.2, text: "Бои один на один, победитель остаётся на арене. Запись у администратора." },
    { slug: "barca-psg", sport: "football", title: "Барселона — ПСЖ", stage: "Лига чемпионов, 8-й тур", start: jan(28, 1), busy: 0.75, deposit: 10000, game: true, text: "Последний тур этапа лиги и главная вывеска ночи." },
    { slug: "bayern-dortmund", sport: "football", title: "Бавария — Боруссия Дортмунд", stage: "Бундеслига, 20-й тур", start: jan(30, 22, 30), busy: 0.62, text: "Главный матч немецкого футбола." },
  ].filter((e) => e.start.getTime() > Date.now());
  const hall = (await c.query(`SELECT id FROM halls ORDER BY id LIMIT 1`)).rows[0]?.id as number | undefined;
  if (!hall) return;
  const ids = (await c.query(`SELECT id FROM seats WHERE hall_id = $1 ORDER BY id`, [hall])).rows.map((r) => r.id as number);
  await addEvents(c, hall, ids, evs, 40);
  // Отметка, чтобы удалённые в панели примеры не возвращались после перезапуска
  await c.query(`INSERT INTO settings (key, value) VALUES ('demoJanuary', 'true') ON CONFLICT (key) DO NOTHING`);
}

async function seed(c: PoolClient) {
  // Очистка только демо-сущностей и справочников стенда
  await c.query(`TRUNCATE order_items, orders, predictions, messages, subscribers, guest_sessions, seat_claims, holds, booking_seats, bookings, waitlist, analytics_events, audit_log RESTART IDENTITY CASCADE`);
  await c.query(`TRUNCATE events, tournaments, seat_markers, hall_photos, seats, hall_rows, halls, menu_items, menu_categories RESTART IDENTITY CASCADE`);

  const layout = {
    screen: { x: 480, y: 30, w: 440, h: 40, label: "ЭКРАН" },
    entrance: { x: 330, y: 30, w: 110, h: 40, label: "ВХОД" },
  };
  const hall = (
    await c.query(`INSERT INTO halls (name, scheme_width, scheme_height, scheme_layout) VALUES ('TRIBUNA BAR',$1,$2,$3) RETURNING id`, [SCHEME_W, SCHEME_H, JSON.stringify(layout)])
  ).rows[0].id as number;
  const seatIds = new Map<string, number>(); // «ряд-место», номера рядов — из hallPlan
  for (const r of hallPlan()) {
    const row = (await c.query(`INSERT INTO hall_rows (hall_id, number, label, zone, short) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [hall, r.number, r.label, r.zone, r.short])).rows[0].id;
    for (const s of r.seats) {
      const id = (
        await c.query(`INSERT INTO seats (hall_id, row_id, number, scheme_x, scheme_y, qr_code, distance, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [hall, row, s.n, s.x, s.y, qr(), s.d, s.note])
      ).rows[0].id;
      seatIds.set(`${r.number}-${s.n}`, id);
    }
  }

  // ---- События относительно текущей даты (время Астаны, UTC+5) -------------
  const nowUtc = new Date();
  const local = new Date(nowUtc.getTime() + 5 * 3600e3);
  const baseUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 5 * 3600e3; // полночь Астаны сегодня
  const at = (dayOffset: number, hh: number, mm = 0) => new Date(baseUtc + dayOffset * 86400e3 + (hh * 60 + mm) * 60e3);

  // Примеры событий из прототипа. Даты сдвинуты к текущему дню, поэтому все помечены is_demo.
  const evs: Ev[] = [
    { slug: "khl-barys-akbars", sport: "hockey", title: "Барыс — Ак Барс", stage: "КХЛ, регулярный чемпионат", start: at(1, 19), busy: 0.34, text: "Домашний матч столичной команды на главном экране." },
    { slug: "inter-liverpool", sport: "football", title: "Интер — Ливерпуль", stage: "Лига чемпионов, 7-й тур", start: at(2, 1), busy: 0.62, text: "Два клуба с большой европейской историей решают, кто пойдёт дальше напрямую." },
    { slug: "mu-bayern", sport: "football", title: "Манчестер Юнайтед — Бавария", stage: "Лига чемпионов, 7-й тур", start: at(3, 1), busy: 0.62, deposit: 10000, game: true, text: "Главная вывеска тура. За 30 минут до начала ведущий заводит трибуну и проводит розыгрыш по номерам мест." },
    { slug: "ps-turnir", sport: "playstation", title: "Турнир по PlayStation", stage: "Мероприятие TRIBUNA BAR", start: at(3, 19), busy: 0.34, text: "Двое играют на большом экране, трибуна болеет, ведущий комментирует. Победитель забирает пивной сет на команду. Запись игроков у администратора." },
    { slug: "ufc-main-card", sport: "mma", title: "UFC: главный бой вечера", stage: "Главный кард", start: at(4, 21), busy: 1, text: "Большой вечер единоборств на главном экране." },
    { slug: "arsenal-newcastle", sport: "football", title: "Арсенал — Ньюкасл", stage: "АПЛ, 22-й тур", start: at(5, 22, 30), duration: 135, busy: 0.34, text: "Вечер с английским футболом. Первый показ дня." },
    { slug: "brighton-city", sport: "football", title: "Брайтон — Манчестер Сити", stage: "АПЛ, 22-й тур", start: at(6, 1, 30), busy: 0.34, text: "Второй показ. Работаем до конца матча." },
    { slug: "mu-liverpool", sport: "football", title: "Манчестер Юнайтед — Ливерпуль", stage: "АПЛ, 22-й тур", start: at(6, 21, 30), busy: 0.75, game: true, noTime: true, text: "Главное дерби английского футбола. Мест на такие матчи хватает не всем, бронируй заранее." },
    { slug: "quiz", sport: "bar", title: "Футбольный квиз", stage: "Мероприятие TRIBUNA BAR", start: at(8, 20), busy: 0.2, text: "Собирай команду до шести человек. Вопросы про матчи, игроков и трибуны." },
    { slug: "psg-galatasaray", sport: "football", title: "ПСЖ — Галатасарай", stage: "Лига чемпионов, 8-й тур", start: at(10, 1), busy: 0.34, text: "Последний тур этапа лиги: все матчи начинаются одновременно. На главном экране этот матч, счёт остальных показываем рядом." },
    { slug: "iem-cs2", sport: "esports", title: "IEM Kraków: Counter-Strike 2", stage: "Групповой этап", start: at(10, 19), busy: 0.34, noTime: true, text: "Крупный турнир по CS2 на большом экране. Ставим матч дня после объявления сетки." },
    { slug: "liverpool-everton", sport: "football", title: "Ливерпуль — Эвертон", stage: "АПЛ, 23-й тур", start: at(12, 17, 30), busy: 0.34, text: "Мерсисайдское дерби открывает тур. Начинаем сразу с открытия бара." },
    { slug: "city-arsenal", sport: "football", title: "Манчестер Сити — Арсенал", stage: "АПЛ, 23-й тур", start: at(13, 21, 30), busy: 0.62, game: true, text: "Матч за верх таблицы." },
    { slug: "nba-lakers-celtics", sport: "basketball", title: "Лейкерс — Бостон", stage: "НБА, регулярный чемпионат", start: at(15, 8), busy: 0.2, text: "Классика НБА за завтраком." },
    { slug: "real-barca", sport: "football", title: "Реал Мадрид — Барселона", stage: "Суперкубок Испании, финал", start: at(18, 0), busy: 0.62, deposit: 10000, text: "Эль-Класико в финале." },
    { slug: "tennis-final", sport: "tennis", title: "Финал мужского турнира", stage: "Теннис, серия ATP", start: at(20, 14), busy: 0.2, text: "Большой теннис на большом экране." },
    { slug: "chelsea-tottenham", sport: "football", title: "Челси — Тоттенхэм", stage: "АПЛ, 24-й тур", start: at(23, 21, 30), busy: 0.34, text: "Лондонское дерби." },
    { slug: "ufc-fight-night", sport: "mma", title: "UFC Fight Night", stage: "Главный кард", start: at(27, 21), busy: 0.34, text: "Вечер единоборств на главном экране." },
  ];
  const firstBookings = await addEvents(c, hall, [...seatIds.values()], evs);
  await addJanuary(c);
  for (const b of firstBookings) await onBooked(c, b); // чтобы в очереди WhatsApp было что показать

  // ---- Меню ------------------------------------------------------------------
  let order = 0;
  for (const [ci, sec] of DEMO_MENU.entries()) {
    const cid = (await c.query(`INSERT INTO menu_categories (name, sort_order) VALUES ($1,$2) RETURNING id`, [sec.name, ci])).rows[0].id;
    for (const [group, items] of sec.groups)
      for (const [name, comp, price, marks = "", opt] of items) {
        const [base, ...rest] = opt ?? [null];
        await c.query(
          `INSERT INTO menu_items (category_id, group_name, name, composition, price, base_name, variants, sort_order, recommended, spicy)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [cid, group, name, comp || null, price * 100, base, JSON.stringify(rest.map((v) => ({ ...v, price: v.price * 100 }))), order++, marks.includes("*"), marks.includes("h")],
        );
      }
  }
  await c.query(`INSERT INTO settings (key, value) VALUES ('demoSeedVersion', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(SEED_VERSION)]);

  // ---- Демо-сотрудники стенда ----------------------------------------------
  // На публичном стенде пароль задаётся переменной DEMO_PASSWORD (общий для демо-входов).
  // Без неё — простые пароли только для локальной разработки.
  const shared = process.env.DEMO_PASSWORD;
  if (!shared && process.env.NODE_ENV === "production") throw new Error("Задайте DEMO_PASSWORD для демо-стенда");
  const demoStaff: [string, string, string[], string][] = [
    ["admin", "Управляющий (демо)", ["manager"], shared ?? "admin12345"],
    ["hall", "Администратор зала (демо)", ["hall_admin", "staff"], shared ?? "hall12345"],
    ["marketing", "Маркетолог (демо)", ["marketer"], shared ?? "market12345"],
    ["menu", "Редактор меню (демо)", ["menu_editor"], shared ?? "menu12345"],
  ];
  for (const [login, name, roles, pass] of demoStaff) {
    await c.query(
      `INSERT INTO staff (login, name, password_hash, roles) VALUES ($1,$2,$3,$4)
       ON CONFLICT (login) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, roles = EXCLUDED.roles, active = true`,
      [login, name, bcrypt.hashSync(pass, 10), roles],
    );
  }
  return demoStaff;
}

async function main() {
  if (process.env.ALLOW_DEMO_SEED !== "1") {
    console.error("Отказано: демоданные загружаются только при ALLOW_DEMO_SEED=1 (тестовый стенд).");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const staff = await seed(c);
    await c.query("COMMIT");
    console.log("Демоданные загружены. Входы в /admin (только для стенда):");
    for (const [login, , roles, pass] of staff)
      console.log(`  ${login} / ${process.env.DEMO_PASSWORD ? "(пароль из DEMO_PASSWORD)" : pass}  — ${roles.join(", ")}`);
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("seed.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

export { seed };

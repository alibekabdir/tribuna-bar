import "./env";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Pool, type PoolClient } from "pg";
import bcrypt from "bcryptjs";

/**
 * Демонстрационные данные для тестового стенда.
 * Все события помечены is_demo и показываются гостям с плашкой «Демо».
 * Не запускать на рабочей базе: скрипт требует ALLOW_DEMO_SEED=1.
 */

// ---- Геометрия демо-зала (замените на фактический план бара) -----------------
// Схема — вид сверху, экран сверху. Нумерация мест слева направо, если смотреть на экран.
export const DEMO_ROWS = [
  { number: 1, seats: 10, aisleAfter: 5 },
  { number: 2, seats: 10, aisleAfter: 5 },
  { number: 3, seats: 12, aisleAfter: 6 },
  { number: 4, seats: 12, aisleAfter: 6 },
];
const SCHEME_W = 1000;
const SCHEME_H = 720;
const SEAT_GAP = 66;
const AISLE = 70;

function schemeLayout() {
  const seats: { row: number; number: number; block: number; x: number; y: number }[] = [];
  DEMO_ROWS.forEach((r, ri) => {
    const width = (r.seats - 1) * SEAT_GAP + AISLE;
    const x0 = (SCHEME_W - width) / 2;
    const y = 230 + ri * 110;
    for (let n = 1; n <= r.seats; n++) {
      const block = n > r.aisleAfter ? 2 : 1;
      const x = x0 + (n - 1) * SEAT_GAP + (block === 2 ? AISLE : 0);
      seats.push({ row: r.number, number: n, block, x, y });
    }
  });
  return seats;
}

// ---- Макет «фото трибуны от экрана» -------------------------------------------
// С экрана гость смотрит на трибуну лицом к лицу, поэтому место 1 (слева для гостя)
// на снимке оказывается справа. Ряд 1 ближе к экрану — он внизу и крупнее.
const PHOTO_W = 1600;
const PHOTO_H = 1000;

function photoLayout() {
  const out: { row: number; number: number; x: number; y: number; scale: number }[] = [];
  DEMO_ROWS.forEach((r, ri) => {
    const depth = ri; // 0 — ближний ряд
    const scale = 1 - depth * 0.14;
    const y = 800 - depth * 165;
    const gap = 108 * scale;
    const aisle = 120 * scale;
    const width = (r.seats - 1) * gap + aisle;
    const x0 = (PHOTO_W - width) / 2;
    for (let n = 1; n <= r.seats; n++) {
      const block = n > r.aisleAfter ? 2 : 1;
      const xLeft = x0 + (n - 1) * gap + (block === 2 ? aisle : 0);
      const x = PHOTO_W - xLeft; // зеркально
      out.push({ row: r.number, number: n, x, y, scale });
    }
  });
  return out;
}

function mockPhotoSvg() {
  const seats = photoLayout();
  const chairs = seats
    .sort((a, b) => a.y - b.y)
    .map((s) => {
      const w = 84 * s.scale;
      const h = 92 * s.scale;
      return `<g transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})">
  <rect x="${-w / 2}" y="${-h * 0.95}" width="${w}" height="${h * 0.7}" rx="${10 * s.scale}" fill="#2c4a3b" stroke="#16261e" stroke-width="3"/>
  <rect x="${-w / 2 - 4}" y="${-h * 0.3}" width="${w + 8}" height="${h * 0.42}" rx="${8 * s.scale}" fill="#335a47" stroke="#16261e" stroke-width="3"/>
</g>`;
    })
    .join("\n");
  const steps = DEMO_ROWS.map((_, ri) => {
    const y = 800 - ri * 165 + 40 * (1 - ri * 0.14);
    return `<rect x="0" y="${y.toFixed(0)}" width="${PHOTO_W}" height="${(160 - ri * 18).toFixed(0)}" fill="${["#3a3d40", "#34373a", "#2f3134", "#2a2c2f"][ri]}"/>`;
  })
    .reverse()
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PHOTO_W} ${PHOTO_H}" width="${PHOTO_W}" height="${PHOTO_H}">
<defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1d1f"/><stop offset="1" stop-color="#26292b"/></linearGradient>
  <radialGradient id="glow" cx="0.5" cy="1.1" r="0.9"><stop offset="0" stop-color="#4f8a6b" stop-opacity="0.35"/><stop offset="1" stop-color="#4f8a6b" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${PHOTO_W}" height="${PHOTO_H}" fill="url(#wall)"/>
${steps}
<rect width="${PHOTO_W}" height="${PHOTO_H}" fill="url(#glow)"/>
<rect x="60" y="300" width="70" height="520" fill="#202224"/>
<text x="95" y="560" fill="#6f7a74" font-family="Arial" font-size="28" transform="rotate(-90 95 560)" text-anchor="middle">ПРОХОД / ВХОД</text>
${chairs}
<rect x="380" y="34" width="840" height="74" rx="10" fill="#000" fill-opacity="0.55"/>
<text x="800" y="84" fill="#f2c94c" font-family="Arial" font-weight="700" font-size="34" text-anchor="middle">МАКЕТ · замените на фото трибуны со стороны экрана</text>
</svg>`;
}

function qr() {
  return crypto.randomBytes(5).toString("base64url").replace(/[-_]/g, "x");
}

async function seed(c: PoolClient) {
  // Очистка только демо-сущностей и справочников стенда
  await c.query(`TRUNCATE seat_claims, holds, booking_seats, bookings, waitlist, analytics_events, audit_log RESTART IDENTITY CASCADE`);
  await c.query(`TRUNCATE events, tournaments, seat_markers, hall_photos, seats, hall_rows, halls, menu_items, menu_categories RESTART IDENTITY CASCADE`);

  const layout = {
    screen: { x: 220, y: 40, w: 560, h: 46, label: "ЭКРАН" },
    aisles: [{ x: 466, y: 180, w: 70, h: 440, label: "проход" }],
    entrance: { x: 30, y: 640, w: 150, h: 50, label: "ВХОД" },
    bar: { x: 760, y: 650, w: 210, h: 50, label: "Барная стойка" },
  };
  const hall = (
    await c.query(`INSERT INTO halls (name, scheme_width, scheme_height, scheme_layout) VALUES ($1,$2,$3,$4) RETURNING id`, [
      "Трибуна",
      SCHEME_W,
      SCHEME_H,
      JSON.stringify(layout),
    ])
  ).rows[0].id as number;

  const rowIds = new Map<number, number>();
  for (const r of DEMO_ROWS) {
    const id = (await c.query(`INSERT INTO hall_rows (hall_id, number, label) VALUES ($1,$2,$3) RETURNING id`, [hall, r.number, `Ряд ${r.number}`]))
      .rows[0].id;
    rowIds.set(r.number, id);
  }
  const seatIds = new Map<string, number>();
  for (const s of schemeLayout()) {
    const id = (
      await c.query(
        `INSERT INTO seats (hall_id, row_id, number, block, scheme_x, scheme_y, qr_code) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [hall, rowIds.get(s.row), s.number, s.block, s.x, s.y, qr()],
      )
    ).rows[0].id;
    seatIds.set(`${s.row}-${s.number}`, id);
  }

  // Макет фото + разметка
  const dir = path.join(process.cwd(), "public", "demo");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "tribune-mock.svg"), mockPhotoSvg());
  const photo = (
    await c.query(
      `INSERT INTO hall_photos (hall_id, url, width, height, is_mockup, published) VALUES ($1,'/demo/tribune-mock.svg',$2,$3,true,true) RETURNING id`,
      [hall, PHOTO_W, PHOTO_H],
    )
  ).rows[0].id;
  for (const p of photoLayout()) {
    await c.query(`INSERT INTO seat_markers (photo_id, seat_id, x, y) VALUES ($1,$2,$3,$4)`, [
      photo,
      seatIds.get(`${p.row}-${p.number}`),
      (p.x / PHOTO_W).toFixed(5),
      ((p.y - 30 * p.scale) / PHOTO_H).toFixed(5),
    ]);
  }

  // ---- События относительно текущей даты (время Астаны, UTC+5) -------------
  const nowUtc = new Date();
  const local = new Date(nowUtc.getTime() + 5 * 3600e3);
  const baseUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 5 * 3600e3; // полночь Астаны сегодня
  const at = (dayOffset: number, hh: number, mm = 0) => new Date(baseUtc + dayOffset * 86400e3 + (hh * 60 + mm) * 60e3);

  const ucl = (
    await c.query(`INSERT INTO tournaments (slug, name, sport, sort_order, is_demo) VALUES ('demo-ucl','Лига чемпионов','football',1,true) RETURNING id`)
  ).rows[0].id;
  await c.query(`INSERT INTO tournaments (slug, name, sport, sort_order, is_demo) VALUES ('demo-euroleague','Евролига','basketball',3,true)`);

  type Ev = {
    slug: string;
    tournament?: number | null;
    sport: string;
    title: string;
    a?: string;
    b?: string;
    stage?: string;
    start: Date;
    before?: number;
    duration?: number;
    screen?: string;
    sound?: boolean;
    mode?: "seats" | "free";
    price?: number;
    sort?: number;
  };
  const evs: Ev[] = [
    { slug: "demo-kairat-astana", sport: "football", title: "Кайрат — Астана", a: "Кайрат", b: "Астана", stage: "Суперкубок Казахстана", start: at(1, 20, 0), price: 500000, sort: 0 },
    { slug: "demo-real-city", tournament: ucl, sport: "football", title: "Реал Мадрид — Манчестер Сити", a: "Реал Мадрид", b: "Манчестер Сити", stage: "1/8 финала", start: at(2, 0, 0), price: 500000, sort: 1 },
    { slug: "demo-bayern-arsenal", tournament: ucl, sport: "football", title: "Бавария — Арсенал", a: "Бавария", b: "Арсенал", stage: "1/8 финала", start: at(3, 0, 0), price: 500000, sort: 1 },
    // Параллельная трансляция на втором экране, перекрывает «Кайрат — Астана» по посадке
    { slug: "demo-fenerbahce-real", sport: "basketball", title: "Фенербахче — Реал", a: "Фенербахче", b: "Реал Мадрид", stage: "Евролига, тур 18", start: at(1, 22, 30), screen: "Второй экран", price: 0, sort: 3 },
    { slug: "demo-ao-final", sport: "tennis", title: "Финал: Бублик — Рублёв", a: "Бублик", b: "Рублёв", stage: "Турнир ATP 500", start: at(1, 18, 0), mode: "free", price: 0, sort: 4, duration: 180 },
    { slug: "demo-ufc", sport: "mma", title: "UFC: главный бой вечера", a: "Чемпион", b: "Претендент", stage: "Главный кард", start: at(4, 21, 0), sound: true, price: 0, sort: 5 },
    { slug: "demo-navi-spirit", sport: "esports", title: "NAVI — Spirit", a: "NAVI", b: "Team Spirit", stage: "CS2 · Плей-офф", start: at(2, 19, 0), price: 0, sort: 6, duration: 180 },
  ];
  const evIds = new Map<string, number>();
  for (const e of evs) {
    const before = e.before ?? 45;
    const duration = e.duration ?? 150;
    const id = (
      await c.query(
        `INSERT INTO events (slug, tournament_id, hall_id, sport, title, participant_a, participant_b, stage, starts_at,
           seating_start, seating_end, screen, sound, entry_rules, conditions, seat_price, seating_mode, booking_open, status, sort_order, is_demo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,true,'published',$18,true) RETURNING id`,
        [
          e.slug,
          e.tournament ?? null,
          hall,
          e.sport,
          e.title,
          e.a ?? null,
          e.b ?? null,
          e.stage ?? null,
          e.start,
          new Date(e.start.getTime() - before * 60e3),
          new Date(e.start.getTime() + duration * 60e3),
          e.screen ?? "Главный экран",
          e.sound ?? true,
          e.mode === "free" ? "Свободная посадка, места не бронируются." : "Приходите за 30 минут до начала.",
          e.price ? "Депозит на заказ меню за каждое место. Оплачивается в баре, предоплата не нужна." : "Бронь бесплатная.",
          e.price ?? 0,
          e.mode ?? "seats",
          e.sort ?? 0,
        ],
      )
    ).rows[0].id;
    evIds.set(e.slug, id);
  }

  // Демо-брони и закрытия мест
  const book = async (slug: string, seats: string[], name: string, phone: string, status = "confirmed") => {
    const ev = (await c.query(`SELECT * FROM events WHERE slug = $1`, [slug])).rows[0];
    const ids = seats.map((s) => seatIds.get(s)!);
    const b = (
      await c.query(
        `INSERT INTO bookings (code, token, event_id, name, phone, guests, status, channel)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'phone') RETURNING id`,
        ["TB-DEMO" + crypto.randomBytes(2).toString("hex").toUpperCase(), crypto.randomBytes(24).toString("base64url"), ev.id, name, phone, ids.length, status],
      )
    ).rows[0].id;
    for (const sid of ids) {
      await c.query(`INSERT INTO booking_seats VALUES ($1,$2)`, [b, sid]);
      await c.query(
        `INSERT INTO seat_claims (seat_id, event_id, period, kind, booking_id) VALUES ($1,$2,tstzrange($3,$4,'[)'),'booking',$5)`,
        [sid, ev.id, ev.seating_start, ev.seating_end, b],
      );
    }
  };
  await book("demo-kairat-astana", ["2-3", "2-4"], "Демо Гость", "+77000000001");
  await book("demo-kairat-astana", ["3-7", "3-8", "3-9"], "Демо Компания", "+77000000002");
  await book("demo-real-city", ["1-5"], "Демо Гость", "+77000000003");
  await book("demo-fenerbahce-real", ["4-1", "4-2"], "Демо Баскетбол", "+77000000004");
  // Все места на UFC заняты — демонстрация «Все места заняты» и листа ожидания
  const ufcSeats = schemeLayout().map((s) => `${s.row}-${s.number}`);
  for (let i = 0; i < ufcSeats.length; i += 4) await book("demo-ufc", ufcSeats.slice(i, i + 4), `Демо Группа ${i / 4 + 1}`, "+770000001" + String(i).padStart(2, "0"));
  // Ряд 1, места 9–10 закрыты под частное мероприятие на «Кайрат — Астана»
  const kairat = (await c.query(`SELECT * FROM events WHERE slug='demo-kairat-astana'`)).rows[0];
  for (const s of ["1-9", "1-10"]) {
    await c.query(
      `INSERT INTO seat_claims (seat_id, event_id, period, kind, block_reason) VALUES ($1,$2,tstzrange($3,$4,'[)'),'block','Частное мероприятие')`,
      [seatIds.get(s), kairat.id, kairat.seating_start, kairat.seating_end],
    );
  }

  // ---- Меню (демо: заменить на актуальное меню с ценами) ---------------------
  const cats: [string, [string, string, string, number, { name: string; price: number; portion?: string }[]?][]][] = [
    [
      "Закуски",
      [
        ["Куриные крылья баффало", "Крылья, соус баффало, сельдерей, соус блю-чиз", "350 г", 3900],
        ["Луковые кольца", "Кольца в пивном кляре, соус ранч", "200 г", 2200],
        ["Начос с сыром", "Кукурузные чипсы, сырный соус, халапеньо, сальса", "280 г", 2900],
      ],
    ],
    [
      "Боксы на компанию",
      [
        ["Бокс «Дерби»", "Крылья, стрипсы, колбаски, картофель фри, 4 соуса", "1,6 кг · на 4", 14900],
        ["Бокс «Овертайм»", "Бургеры-слайдеры ×6, картофель по-деревенски, соусы", "1,2 кг · на 3", 11900],
      ],
    ],
    [
      "Горячее",
      [
        ["Бургер «Трибуна»", "Говяжья котлета, чеддер, бекон, соленья, соус BBQ", "380 г", 3900, [{ name: "Двойная котлета", price: 5200, portion: "530 г" }]],
        ["Стейк фланк", "Говядина, соус чимичурри, картофель", "250 г", 6900],
      ],
    ],
    [
      "Безалкогольные напитки",
      [
        ["Лимонад домашний", "Цитрус, мята", "0,4 л", 1500, [{ name: "Кувшин", price: 3900, portion: "1 л" }]],
        ["Кола", "", "0,33 л", 900],
        ["Чай чёрный", "", "0,6 л", 1200],
      ],
    ],
    [
      "Бар",
      [
        ["Пиво разливное светлое", "", "0,5 л", 1900, [{ name: "Пинта", price: 2100, portion: "0,568 л" }, { name: "Башня", price: 8900, portion: "3 л" }]],
        ["Сидр", "", "0,5 л", 2300],
      ],
    ],
  ];
  let co = 0;
  for (const [name, items] of cats) {
    const cid = (await c.query(`INSERT INTO menu_categories (name, sort_order) VALUES ($1,$2) RETURNING id`, [name, co++])).rows[0].id;
    let io = 0;
    for (const [n, comp, portion, tenge, variants] of items) {
      await c.query(
        `INSERT INTO menu_items (category_id, name, composition, portion, price, variants, sort_order, available) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [cid, n, comp || null, portion, tenge * 100, JSON.stringify((variants ?? []).map((v) => ({ ...v, price: v.price * 100 }))), io++, n !== "Стейк фланк"],
      );
    }
  }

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

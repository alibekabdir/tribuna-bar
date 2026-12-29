/**
 * Проверка сайта на разных телефонах: npm run devices [-- --url=https://… --only=iphone]
 *
 * iPhone и iPad проверяются движком WebKit (как Safari), Android — движком Chromium (как Chrome).
 * Если WebKit не установлен, iOS-модели эмулируются в Chromium, и отчёт прямо об этом говорит.
 * Результат: device-report/report.md, report.json и снимки экранов.
 * С ADMIN_LOGIN и ADMIN_PASSWORD в окружении проверяется и панель администратора.
 * Код выхода 1 — есть ошибки.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, devices, webkit } from "playwright";

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const URL_ = arg("url", process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const ONLY = arg("only", "").toLowerCase();
const OUT = path.resolve(arg("out", "device-report"));

const iphone = (name, w, h, dpr = 3) => ({ name, os: "iOS", d: { ...devices["iPhone 13"], viewport: { width: w, height: h }, screen: { width: w, height: h + 180 }, deviceScaleFactor: dpr } });
const android = (name, w, h, dpr = 3) => ({ name, os: "Android", d: { ...devices["Pixel 7"], viewport: { width: w, height: h }, screen: { width: w, height: h + 120 }, deviceScaleFactor: dpr } });
// Размеры — видимая область браузера с раскрытыми панелями, в CSS-пикселях
export const MATRIX = [
  iphone("iPhone SE 1 (самый узкий)", 320, 454, 2),
  iphone("iPhone SE 3", 375, 553, 2),
  iphone("iPhone 13 mini", 375, 629),
  iphone("iPhone 15", 393, 659),
  iphone("iPhone 16 Pro", 402, 681),
  iphone("iPhone 16 Pro Max", 440, 763),
  { ...iphone("iPhone 15, альбомная", 734, 343) },
  { name: "iPad mini", os: "iOS", d: devices["iPad Mini"] },
  android("Galaxy Z Fold, внешний экран", 344, 740, 2.6),
  android("Galaxy S24", 360, 640),
  android("Galaxy A15", 384, 700, 2.8),
  android("Redmi Note 13", 393, 720, 2.75),
  android("Pixel 8 Pro", 448, 830, 2.6),
];

/** Проверки внутри страницы. */
function audit() {
  const out = [];
  const add = (level, rule, text) => out.push({ level, rule, text });
  const W = document.documentElement.clientWidth;
  const name = (e) => `<${e.tagName.toLowerCase()}${typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/).join(".") : ""}> «${(e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40)}»`;
  const seen = (e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && !e.closest(".vh");
  };
  const scroller = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX)) return true;
    return false;
  };
  if (document.documentElement.scrollWidth > W + 1) add("error", "Горизонтальная прокрутка", `страница шире экрана: ${document.documentElement.scrollWidth} > ${W}`);
  const all = [...document.body.querySelectorAll("*")].filter(seen);
  for (const e of all) {
    const r = e.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !scroller(e) && !e.closest("svg")) add("error", "За краем экрана", `${name(e)} ${Math.round(r.left)}…${Math.round(r.right)} при ширине ${W}`);
    const ownText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const s = getComputedStyle(e);
    if (ownText && s.overflowX === "hidden" && e.scrollWidth > e.clientWidth + 1) add("error", "Обрезан текст", name(e));
    if (ownText && !e.closest("svg")) {
      // Текст вылезает из собственного блока (длинное слово в узкой кнопке)
      const range = document.createRange();
      range.selectNodeContents(e);
      const t = range.getBoundingClientRect();
      if (s.display !== "inline" && t.right > r.right + 2 && !scroller(e)) add("error", "Текст вылезает из блока", `${name(e)} на ${Math.round(t.right - r.right)} px`);
      if (parseFloat(s.fontSize) < 12) add("warn", "Мелкий текст", `${name(e)} ${s.fontSize}`);
      const c = contrast(e, s);
      const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
      if (c && c < (big ? 3 : 4.5) && !e.closest(":disabled")) add("error", "Слабый контраст", `${name(e)} ${c.toFixed(1)}:1`);
    }
  }
  for (const e of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary")) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect();
    const inline = getComputedStyle(e).display === "inline"; // ссылка внутри текста
    if (!inline && Math.min(r.width, r.height) < 24) add("error", "Слишком мелкая кнопка", `${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    else if (!inline && Math.min(r.width, r.height) < 36) add("warn", "Кнопка меньше 36 px", `${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) add("error", "iPhone приблизит страницу при вводе", `${name(e)}: шрифт поля меньше 16 px`);
  }
  for (const i of document.images) if (i.complete && !i.naturalWidth && seen(i)) add("error", "Не загрузилась картинка", i.src);
  const vp = document.querySelector("meta[name=viewport]")?.content ?? "";
  if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\D|$)/.test(vp)) add("error", "Запрещён масштаб", vp);
  return out;

  function rgb(v) {
    const m = v.match(/[\d.]+/g)?.map(Number);
    return m && { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 };
  }
  function lum({ r, g, b }) {
    const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrast(e, s) {
    let bg = null;
    for (let p = e; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.backgroundImage !== "none" || (p !== e && getComputedStyle(p, "::after").backgroundImage !== "none" && ps.position === "relative")) return null; // поверх картинки или градиента — смотреть на снимке
      const c = rgb(ps.backgroundColor);
      if (c && c.a > 0.95) { bg = c; break; }
      if (c && c.a > 0.05) return null;
    }
    const fg = rgb(s.color);
    if (!bg || !fg || fg.a < 1) return null;
    const [a, b] = [lum(bg), lum(fg)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }
}

/** Последняя кнопка страницы не должна оставаться под нижней панелью. */
async function reachable(page) {
  return page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 150));
    const nav = document.querySelector(".nav");
    const els = [...document.querySelectorAll("main a[href], main button, main input")].filter((e) => e.getBoundingClientRect().height > 1);
    const last = els.at(-1);
    if (!nav || !last || document.querySelector(".sheet")) return null; // шторка лежит поверх панели
    const r = last.getBoundingClientRect(), n = nav.getBoundingClientRect();
    return r.bottom > n.top + 1 ? `${last.textContent.trim().slice(0, 40)}: низ ${Math.round(r.bottom)}, панель с ${Math.round(n.top)}` : null;
  });
}

async function visit(ctx, dev, slugs, report) {
  const page = await ctx.newPage();
  const dir = path.join(OUT, dev.name.replace(/[^\p{L}\d]+/gu, "-"));
  fs.mkdirSync(dir, { recursive: true });
  let step = "";
  const push = (level, rule, text) => report.push({ device: dev.name, os: dev.os, step, level, rule, text });
  page.on("pageerror", (e) => push("error", "Ошибка скрипта", e.message));
  // Safari не принимает Secure-cookie по http://localhost (Chrome принимает). На сайте защита остаётся,
  // а в проверке кладём ту же cookie в браузер сами. По HTTPS этот обход не включается.
  if (URL_.startsWith("http://localhost")) {
    await page.route("**/api/**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const res = await route.fetch();
      for (const h of res.headersArray().filter((x) => x.name.toLowerCase() === "set-cookie")) {
        const [, name, value] = h.value.match(/^([^=]+)=([^;]*)/) ?? [];
        if (name && value) await page.context().addCookies([{ name, value: decodeURIComponent(value), url: URL_, httpOnly: true, secure: false, sameSite: "Lax" }]);
      }
      await route.fulfill({ response: res });
    });
  }
  page.on("console", (m) => m.type() === "error" && !/net::ERR_ABORTED|Failed to fetch RSC payload/.test(m.text()) && push("error", "Ошибка в консоли", `${m.text().slice(0, 200)} ${m.location().url ?? ""}`));
  page.on("response", (r) => r.status() >= 500 && push("error", "Ошибка сервера", `${r.status()} ${r.url()}`));
  let n = 0;
  const look = async (label, full = true) => {
    step = label;
    await page.waitForTimeout(250);
    for (const i of await page.evaluate(audit)) push(i.level, i.rule, i.text);
    await page.screenshot({ path: path.join(dir, `${String(++n).padStart(2, "0")}-${label.replace(/[^\p{L}\d]+/gu, "-")}.jpg`), type: "jpeg", quality: 70, scale: "css", fullPage: full });
    const r = await reachable(page);
    if (r) push("error", "Кнопка под нижней панелью", r);
    await page.evaluate(() => window.scrollTo(0, 0));
  };
  const go = async (url, label, full) => {
    step = label;
    const r = await page.goto(URL_ + url, { waitUntil: "load" });
    if (!r?.ok()) push("error", "Страница не открылась", `${url}: ${r?.status()}`);
    await look(label, full);
  };
  try {
    await go("/", "Главная");
    await go("/afisha", "Афиша");
    await page.locator(".calb").tap();
    await look("Афиша, календарь", false);
    if (!(await page.locator(".cal button:not([disabled])").count())) await page.locator(".sheet .arr").nth(1).tap();
    await page.locator(".cal button:not([disabled])").first().tap();
    await page.locator("text=Весь месяц").tap();
    await page.locator(".sch-nav .arr").nth(1).tap();
    await look("Афиша, следующий месяц");
    await go(`/events/${slugs.event}`, "Событие");
    if (slugs.full) await go(`/events/${slugs.full}`, "Все места заняты");
    // Сквозная бронь
    await go(`/events/${slugs.event}/seats`, "Схема, трибуна");
    for (const z of ["1 этаж", "2 этаж"]) {
      await page.locator(".chip", { hasText: z }).tap();
      await look(`Схема, ${z}`);
    }
    await page.locator(".chip", { hasText: "Трибуна" }).tap();
    await page.locator(".seat.free").first().tap();
    await page.locator(".sheet .btn").waitFor();
    await look("Вид с места", false);
    await page.locator(".sheet .btn").tap();
    await page.locator(".bar .btn").tap();
    await page.locator("#bk-n").waitFor();
    await look("Форма брони");
    await page.fill("#bk-n", "Проверка Экрана");
    await page.fill("#bk-p", "7000000001");
    await page.locator("button", { hasText: "Забронировать" }).tap();
    await page.waitForURL("**/booking/**");
    await look("Бронь готова");
    await go("/my", "Мои брони");
    // Всё, что создали, отменяем
    for (let i = 0; i < 5 && (await page.locator("text=Отменить бронь").count()); i++) {
      const before = await page.locator("article").count();
      await page.locator("text=Отменить бронь").first().tap();
      await page.locator("text=Да, отменить").tap();
      await page.waitForFunction((k) => document.querySelectorAll("article").length < k, before);
    }
    await page.locator("text=Выйти").tap();
    await page.locator("#lg-n").waitFor();
    await look("Вход в мои брони");
    await go("/menu", "Меню");
    await page.locator(".pic").first().tap();
    await look("Карточка блюда", false);
    await page.locator(".sheet .link").tap();
    await page.locator(".chip", { hasText: "На компанию" }).tap();
    await look("Меню, на компанию");
    await page.locator(".qty .add").first().tap();
    await page.locator("a", { hasText: "Корзина" }).tap();
    await page.waitForURL("**/cart");
    await page.locator(".seat").nth(7).tap();
    await look("Корзина"); // заказ не отправляем: проверка не должна беспокоить бар
    if (slugs.game) await go(`/game/${slugs.game}`, "Угадай счёт");
    for (const [u, l] of [["/address", "Адрес"], ["/rules", "Правила"], ["/faq", "Вопросы"], ["/admin/login", "Вход в панель"]]) await go(u, l);
    // Панель: официанты и администратор работают с телефона. Нужны ADMIN_LOGIN и ADMIN_PASSWORD
    if (process.env.ADMIN_PASSWORD) {
      await page.goto(`${URL_}/admin/login`);
      await page.fill("#l", process.env.ADMIN_LOGIN ?? "admin");
      await page.fill("#p", process.env.ADMIN_PASSWORD);
      await page.locator("button", { hasText: "Войти" }).tap();
      await page.waitForURL("**/admin");
      await look("Панель, матчи");
      await go("/admin/orders", "Панель, заказы");
      await go("/admin/messages", "Панель, WhatsApp");
      await page.goto(`${URL_}/admin`);
      await go(await page.locator("a", { hasText: "Схема и гости" }).first().getAttribute("href"), "Панель, схема и гости");
    }
  } catch (e) {
    push("error", "Сценарий прервался", e.message.split("\n")[0]);
    await page.screenshot({ path: path.join(dir, "99-сбой.jpg"), type: "jpeg", quality: 70 }).catch(() => {});
  }
  await page.close();
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const chrome = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const safari = await webkit.launch().catch(() => null);

  // Какие события есть на сайте: берём первое со свободными местами, заполненное и с игрой
  const p = await chrome.newPage();
  await p.goto(`${URL_}/afisha`, { waitUntil: "load" });
  const evs = [];
  for (let m = 0; m < 12; m++) {
    evs.push(...(await p.$$eval(".sch-d > .day .tk", (a) => a.map((e) => ({ slug: e.querySelector("h4 a").getAttribute("href").split("/").pop(), text: e.textContent })))));
    const next = p.locator(".sch-nav .arr").nth(1);
    if (await next.isDisabled()) break;
    await next.click();
  }
  const event = (evs.find((e) => /Осталось/.test(e.text) && /Депозит/.test(e.text)) ?? evs.find((e) => /Осталось/.test(e.text)))?.slug;
  if (!event) throw new Error("В афише нет события со свободными местами — проверять бронь не на чем");
  await p.goto(`${URL_}/menu`, { waitUntil: "load" });
  const game = await p.locator(".game a").getAttribute("href", { timeout: 2000 }).catch(() => null);
  await p.close();
  const slugs = { event, full: evs.find((e) => /Все места заняты/.test(e.text))?.slug, game: game?.split("/").pop() };

  const report = [];
  const list = MATRIX.filter((m) => !ONLY || `${m.name} ${m.os}`.toLowerCase().includes(ONLY));
  for (const dev of list) {
    const browser = dev.os === "iOS" && safari ? safari : chrome;
    const { defaultBrowserType: _d, ...d } = dev.d;
    const ctx = await browser.newContext({ ...d, hasTouch: true, locale: "ru-RU", timezoneId: "Asia/Almaty" });
    ctx.setDefaultTimeout(15000);
    const before = report.length;
    await visit(ctx, dev, slugs, report);
    await ctx.close();
    const mine = report.slice(before);
    console.log(`${dev.name.padEnd(32)} ${dev.os.padEnd(8)} ошибок: ${mine.filter((x) => x.level === "error").length}, замечаний: ${mine.filter((x) => x.level === "warn").length}`);
  }
  await chrome.close();
  await safari?.close();

  // Одинаковые находки сводим вместе: правило + экран + текст → список устройств
  const groups = new Map();
  for (const r of report) {
    const k = [r.level, r.rule, r.step, r.text.replace(/\d+/g, "#")].join("|");
    const g = groups.get(k) ?? { ...r, devices: [] };
    if (!g.devices.includes(r.device)) g.devices.push(r.device);
    groups.set(k, g);
  }
  const rows = [...groups.values()].sort((a, b) => a.level.localeCompare(b.level) || b.devices.length - a.devices.length);
  const errors = rows.filter((r) => r.level === "error");
  const engine = safari ? "iOS — WebKit (движок Safari), Android — Chromium." : "**WebKit не установлен: iOS-модели проверены только по размерам экрана в Chromium. Особенности Safari этим прогоном не подтверждены.**";
  const md = [`# Проверка на телефонах`, ``, `Адрес: ${URL_}. Устройств: ${list.length}. ${engine}`, ``, `Ошибок: **${errors.length}**, замечаний: ${rows.length - errors.length}.`, ``,
    ...rows.map((r) => `- ${r.level === "error" ? "❌" : "⚠️"} **${r.rule}**, экран «${r.step}»: ${r.text}\n  Устройства: ${r.devices.join(", ")}`)].join("\n");
  fs.writeFileSync(path.join(OUT, "report.md"), md + "\n");
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ url: URL_, webkit: !!safari, devices: list.map((d) => d.name), findings: rows }, null, 2));
  console.log(fs.readFileSync(path.join(OUT, "report.md"), "utf8"));
  console.log(`\n${safari ? "WebKit: да" : "WebKit: НЕТ, iOS только по размерам"}. Ошибок: ${errors.length}, замечаний: ${rows.length - errors.length}. Отчёт: ${path.join(OUT, "report.md")}`);
  process.exitCode = errors.length ? 1 : 0;
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});

import { afterAll, describe, expect, it } from "vitest";
import { getPool, q, resetDemo } from "./helpers";
import { addMonths, localDayRange, localYmd, monthGrid, monthName, weekdayWord } from "@/lib/format";
import { listSchedule, pickHero } from "@/lib/queries";

afterAll(() => getPool().end());

describe("афиша", () => {
  it("главное событие: идёт до конца трансляции, затем сменяется следующим", async () => {
    await resetDemo();
    const at = (slug: string, from: number, to: number, set = "") =>
      q(`UPDATE events SET seating_start = now() + $2 * interval '1 min', starts_at = now() + $2 * interval '1 min', seating_end = now() + $3 * interval '1 min' ${set} WHERE slug = $1`, [slug, from, to]);
    await at("demo-kairat-astana", -60, 60);
    await at("demo-real-city", 90, 200, ", status = 'cancelled'");
    await at("demo-fenerbahce-real", 100, 220, ", sport = 'bar'");
    await at("demo-ao-final", 120, 240);
    const hero = async () => pickHero(await listSchedule(localYmd(new Date())))?.slug;
    expect(await hero()).toBe("demo-kairat-astana");
    await at("demo-kairat-astana", -180, -1);
    expect(await hero()).toBe("demo-ao-final"); // отменённое и вечер бара пропущены
  });
  it("прошедшие этого месяца помечены, старых месяцев в расписании нет", async () => {
    await resetDemo();
    const today = localYmd(new Date());
    const [start] = localDayRange(`${today.slice(0, 7)}-01`);
    const move = (slug: string, d: Date) => q(`UPDATE events SET seating_start = $2, starts_at = $2, seating_end = $2::timestamptz + interval '1 second' WHERE slug = $1`, [slug, d]);
    await move("demo-kairat-astana", start);
    await move("demo-real-city", new Date(start.getTime() - 60e3));
    const list = await listSchedule(today);
    expect(list.find((e) => e.slug === "demo-kairat-astana")?.over).toBe(true);
    expect(list.some((e) => e.slug === "demo-real-city")).toBe(false);
    expect(list.find((e) => e.slug === "demo-ufc")?.over).toBe(false);
  });
  it("месяцы и календарь", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(monthName("2027-01")).toBe("Январь 2027");
    const g = monthGrid("2027-01"); // 1 января 2027 — пятница
    expect(g.indexOf("2027-01-01")).toBe(4);
    expect(g.filter(Boolean)).toHaveLength(31);
    expect(weekdayWord("2026-12-31T20:00:00Z")).toBe("пятница"); // уже 1 января по Астане
  });
});

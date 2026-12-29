import type { Metadata } from "next";
import { Hero } from "@/components/Hero";
import { Schedule } from "@/components/Schedule";
import { localYmd } from "@/lib/format";
import { listSchedule, pickHero } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Афиша" };

/** Баннер ближайшей трансляции и расписание по месяцам — замечания заказчика, docs/afisha-2026-12-29.txt */
export default async function AfishaPage() {
  const today = localYmd(new Date());
  const [events, s] = await Promise.all([listSchedule(today), getSettings()]);
  const hero = pickHero(events);
  return (
    <div className="afisha">
      <h1 className="vh">Афиша</h1>
      {hero && <Hero key={hero.id} e={hero} photo={s.heroPhoto} />}
      <Schedule events={events} today={today} />
    </div>
  );
}

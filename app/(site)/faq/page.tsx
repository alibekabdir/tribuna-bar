import type { Metadata } from "next";
import Link from "next/link";
import { AdminContact } from "@/components/Contact";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Вопросы" };

export default async function FaqPage() {
  const s = await getSettings();
  const list: [string, React.ReactNode][] = [
    ["До скольки вы работаете?", `${s.schedule}. ${s.scheduleNote}, даже если он заканчивается позже.`],
    ["Нужна ли бронь?", "На крупные события лучше бронировать: мест около пятидесяти. В обычные дни можно прийти без брони."],
    ["Будет ли звук матча?", "Да. Звук в зале один, и он отдан главному экрану."],
    ["Видно ли экран с моего места?", "Экран большой, трибуна поднимается рядами. На схеме зала можно нажать на любое место и посмотреть вид с него."],
    ["Что заказать, если не пью пиво?", "В меню есть сидр, коктейли, чай, кофе, салаты и десерты."],
    ["Можно ли с детьми?", "Бар рассчитан на взрослых болельщиков, детской зоны в заведении нет."],
    ...(s.parking ? ([["Где парковка?", s.parking]] as [string, React.ReactNode][]) : []),
    ["Как добраться?", <>{s.addressNote}, {s.address}. <a href={s.twoGisUrl} target="_blank" rel="noopener">Открыть в 2ГИС</a></>],
    ["Как связаться?", <><AdminContact s={s} />{s.instagram && <>. Instagram: <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener">@{s.instagram}</a></>}</>],
  ];
  return (
    <div className="wrap">
      <h1>Вопросы</h1>
      <div>{list.map(([t, a]) => <details key={t}><summary>{t}</summary><p>{a}</p></details>)}</div>
      <Link className="btn ghost" href="/rules">Правила брони</Link>
    </div>
  );
}

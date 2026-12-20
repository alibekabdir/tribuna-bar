import type { Metadata } from "next";
import Link from "next/link";
import { getMenu, getEventBySlug } from "@/lib/queries";
import { MenuView } from "@/components/MenuView";
import { HoldBanner } from "@/components/HoldBanner";

export const metadata: Metadata = { title: "Меню" };

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const sp = await searchParams;
  const [menu, ev] = await Promise.all([getMenu(), sp.event ? getEventBySlug(sp.event) : null]);
  return (
    <>
      <HoldBanner />
      <div className="container">
        <div className="event-head">
          {ev && (
            <div className="crumbs">
              <Link href={`/events/${ev.slug}`}>← Вернуться к матчу «{ev.title}»</Link>
            </div>
          )}
          <h1>Меню</h1>
          <div className="muted small">Цены в тенге. Сборы и обслуживание — по правилам бара.</div>
        </div>
        <MenuView menu={menu} />
      </div>
    </>
  );
}

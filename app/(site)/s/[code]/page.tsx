import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MenuView } from "@/components/MenuView";
import { getGameEvent, getMenu, getSeatByQr } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Меню", robots: { index: false } };

/** QR-код на месте: меню с уже указанным местом. */
export default async function SeatMenuPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) notFound();
  const [seat, menu, game, s] = await Promise.all([getSeatByQr(code), getMenu(), getGameEvent(), getSettings()]);
  if (!seat) notFound();
  return (
    <MenuView menu={menu} game={game && { slug: game.slug }} seat={{ id: seat.id, label: `${seat.label}, место ${seat.number}` }} orders={s.ordersEnabled} servicePercent={s.servicePercent} />
  );
}

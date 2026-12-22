import type { Metadata } from "next";
import { MenuView } from "@/components/MenuView";
import { getGameEvent, getMenu } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Меню" };

export default async function MenuPage() {
  const [menu, game, s] = await Promise.all([getMenu(), getGameEvent(), getSettings()]);
  return <MenuView menu={menu} game={game && { slug: game.slug }} orders={s.ordersEnabled} servicePercent={s.servicePercent} />;
}

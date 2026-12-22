import type { Metadata } from "next";
import { CartView } from "@/components/CartView";
import { getGuestBookings } from "@/lib/booking";
import { currentGuest } from "@/lib/guest";
import { getHall, getMenu } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Корзина", robots: { index: false } };

export default async function CartPage() {
  const [menu, hall, guest, s] = await Promise.all([getMenu(), getHall(), currentGuest(), getSettings()]);
  // Бронь, по которой гость сейчас в баре: посадка уже началась и ещё не закончилась
  const now = Date.now();
  const today = guest ? (await getGuestBookings(guest)).find((b) => Date.parse(b.event.seating_start) <= now && now < Date.parse(b.event.seating_end)) : null;
  return <CartView menu={menu} seats={hall.seats} bookedSeat={today?.seats[0]?.id ?? null} servicePercent={s.servicePercent} />;
}

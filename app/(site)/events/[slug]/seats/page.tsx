import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { SeatPicker } from "@/components/SeatPicker";
import { getAvailability } from "@/lib/booking";
import { eventWhenLine } from "@/lib/format";
import { currentGuest } from "@/lib/guest";
import { getEventBySlug, getHall } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Выбор места", robots: { index: false } };

export default async function SeatsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e) notFound();
  if (e.status === "cancelled" || e.seating_mode !== "seats" || !e.booking_open || new Date(e.seating_end) <= new Date()) redirect(`/events/${slug}`);
  const owner = (await cookies()).get("tb_owner")?.value;
  const [hall, availability, guest, s] = await Promise.all([getHall(e.hall_id), getAvailability(e.id, owner), currentGuest(), getSettings()]);
  return (
    <SeatPicker
      event={{ id: e.id, title: e.title, when: eventWhenLine(e), deposit: e.seat_price }}
      seats={hall.seats}
      initial={availability}
      guest={guest}
      s={{ maxGroup: s.maxGroup, phone: s.phone, whatsapp: s.whatsapp, zonePhotos: s.zonePhotos }}
    />
  );
}

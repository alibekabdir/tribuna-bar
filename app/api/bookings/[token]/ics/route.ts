import { getBookingByToken } from "@/lib/booking";
import { getSettings } from "@/lib/settings";
import { seatLines } from "@/lib/format";

const stamp = (d: Date | string) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n");

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const booking = await getBookingByToken(token);
  if (!booking) return new Response("Не найдено", { status: 404 });
  const s = await getSettings();
  const { event, seats } = booking;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tribuna Bar//RU",
    "BEGIN:VEVENT",
    `UID:${booking.code}@tribuna-bar`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(event.seating_start)}`,
    `DTEND:${stamp(event.seating_end)}`,
    `SUMMARY:${esc(`${event.title} — ${s.barName}`)}`,
    `LOCATION:${esc(s.address)}`,
    `DESCRIPTION:${esc(`Бронь ${booking.code}. ${seatLines(seats).join("; ")}. Гостей: ${booking.guests}.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="tribuna-${booking.code}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}

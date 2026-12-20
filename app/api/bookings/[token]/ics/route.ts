import { getBookingByToken } from "@/lib/booking";
import { getSettings } from "@/lib/settings";
import { seatsLabel } from "@/lib/format";

const stamp = (d: Date) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n");

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const data = await getBookingByToken(token);
  if (!data) return new Response("Не найдено", { status: 404 });
  const s = await getSettings();
  const { booking, event, seats } = data;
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
    `DESCRIPTION:${esc(`Бронь ${booking.code}. ${seatsLabel(seats)}. Гостей: ${booking.guests}.`)}`,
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

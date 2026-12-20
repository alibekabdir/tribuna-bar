import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { staffCreateBooking, getAvailability } from "@/lib/booking";
import { staffActor } from "@/lib/auth";
import { AppError, badRequest } from "@/lib/errors";

const Body = z.object({
  eventId: z.number().int(),
  seatIds: z.array(z.number().int()).min(1).max(60),
  name: z.string().max(80),
  phone: z.string().max(30),
  comment: z.string().max(500).nullable().optional(),
  guests: z.number().int().min(1).max(60).optional(),
  channel: z.enum(["whatsapp", "phone", "walk_in", "site"]),
  arrived: z.boolean().optional(),
});

/** Ручная бронь: заявки из WhatsApp, звонки и гости с улицы — та же проверка, что и на сайте. */
export async function POST(req: Request) {
  return adminRoute(["hall_admin"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Проверьте поля");
    const d = parsed.data;
    try {
      return await staffCreateBooking({
        eventId: d.eventId,
        seatIds: d.seatIds,
        contact: { name: d.name, phone: d.phone, comment: d.comment },
        guests: d.guests,
        channel: d.channel,
        actor: staffActor(u),
        status: d.arrived ? "arrived" : "confirmed",
      });
    } catch (e) {
      if (e instanceof AppError && e.status === 409) e.extra.seats = await getAvailability(d.eventId);
      throw e;
    }
  });
}

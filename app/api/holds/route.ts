import { z } from "zod";
import { createHold, getAvailability } from "@/lib/booking";
import { AppError, badRequest } from "@/lib/errors";
import { guestKeys, json, errorResponse, readJson } from "@/lib/http";
import { track } from "@/lib/analytics";

const Body = z.object({
  eventId: z.number().int().positive(),
  seatIds: z.array(z.number().int().positive()).min(1).max(30),
  guests: z.number().int().min(1).max(30),
});

export async function POST(req: Request) {
  let eventId: number | null = null;
  try {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверные данные");
    eventId = parsed.data.eventId;
    const { owner, visitor, source } = await guestKeys();
    if (!owner) throw new AppError(400, "no_cookie", "Включите cookie в браузере, чтобы забронировать места");
    const hold = await createHold({ ...parsed.data, ownerKey: owner });
    await track(undefined, { eventId, type: "hold", visitor, source, qty: parsed.data.seatIds.length });
    return json(hold);
  } catch (e) {
    // При конфликте возвращаем 409 и актуальные места
    if (e instanceof AppError && e.status === 409 && eventId) {
      const { owner } = await guestKeys();
      e.extra.seats = await getAvailability(eventId, owner);
    }
    return errorResponse(e);
  }
}

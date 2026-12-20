import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { blockSeats, unblockSeats } from "@/lib/booking";
import { staffActor } from "@/lib/auth";
import { badRequest } from "@/lib/errors";

const Body = z.object({
  eventId: z.number().int(),
  seatIds: z.array(z.number().int()).min(1).max(500),
  action: z.enum(["block", "unblock"]),
  reason: z.string().max(120).optional(),
});

/** Закрыть/открыть места, ряд или всю трибуну. */
export async function POST(req: Request) {
  return adminRoute(["hall_admin"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверные данные");
    const d = parsed.data;
    return d.action === "block"
      ? blockSeats(d.eventId, d.seatIds, d.reason ?? "Закрыто", staffActor(u))
      : unblockSeats(d.eventId, d.seatIds, staffActor(u));
  });
}

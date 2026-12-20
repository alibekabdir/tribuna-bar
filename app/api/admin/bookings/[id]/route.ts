import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { cancelBooking, setBookingStatus, reseatBooking } from "@/lib/booking";
import { hasRole, staffActor } from "@/lib/auth";
import { badRequest, forbidden } from "@/lib/errors";

const Body = z.union([
  z.object({ status: z.enum(["confirmed", "arrived", "no_show", "cancelled"]) }),
  z.object({ seatIds: z.array(z.number().int()).min(1).max(60) }),
]);

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["hall_admin", "staff"], async (u) => {
    const id = Number((await ctx.params).id);
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверное действие");
    const d = parsed.data;
    const actor = staffActor(u);
    // Сотрудник зала может только отметить приход
    if (!hasRole(u, "hall_admin") && !("status" in d && d.status === "arrived")) throw forbidden("Действие доступно администратору зала");
    if ("seatIds" in d) return reseatBooking(id, d.seatIds, actor);
    if (d.status === "cancelled") return cancelBooking({ id }, actor);
    return setBookingStatus(id, d.status, actor);
  });
}

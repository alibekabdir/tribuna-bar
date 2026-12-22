import { z } from "zod";
import { staffActor } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { adminRoute, readJson } from "@/lib/http";
import { listOrders, setOrderStatus } from "@/lib/orders";

const Body = z.object({ id: z.number().int(), status: z.enum(["new", "accepted", "done", "cancelled"]) });

export async function GET() {
  return adminRoute(["hall_admin", "staff"], async () => ({ orders: await listOrders() }));
}
export async function PATCH(req: Request) {
  return adminRoute(["hall_admin", "staff"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Неверные данные");
    await setOrderStatus(parsed.data.id, parsed.data.status, staffActor(u));
    return { ok: true };
  });
}

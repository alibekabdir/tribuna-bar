import { z } from "zod";
import { badRequest } from "@/lib/errors";
import { currentGuest } from "@/lib/guest";
import { guestKeys, readJson, route } from "@/lib/http";
import { createOrder } from "@/lib/orders";
import { limit } from "@/lib/rate";

const Body = z.object({
  seatId: z.number().int().positive(),
  items: z.array(z.object({ id: z.number().int().positive(), option: z.number().int().min(0).max(20), qty: z.number().int().min(1).max(50) })).min(1).max(40),
  idempotencyKey: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  return route(async () => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Проверь корзину и место.");
    const { owner } = await guestKeys();
    if (!owner) throw badRequest("Включи cookie в браузере");
    limit(`order:${owner}`, 10, 10 * 60e3);
    return createOrder({ ...parsed.data, owner, guest: await currentGuest() });
  });
}

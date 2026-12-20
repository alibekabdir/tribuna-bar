import { z } from "zod";
import { confirmHold } from "@/lib/booking";
import { badRequest } from "@/lib/errors";
import { guestKeys, route, readJson } from "@/lib/http";

const Body = z.object({
  holdId: z.string().uuid(),
  name: z.string().max(80),
  phone: z.string().max(30),
  comment: z.string().max(500).optional().nullable(),
  consent: z.literal(true),
  idempotencyKey: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  return route(async () => {
    const raw = await readJson<Record<string, unknown>>(req);
    if (raw.consent !== true) throw badRequest("Нужно согласие на обработку данных");
    const parsed = Body.safeParse(raw);
    if (!parsed.success) throw badRequest("Проверьте имя и телефон");
    const { owner, visitor, source } = await guestKeys();
    if (!owner) throw badRequest("Включите cookie в браузере");
    const b = await confirmHold({
      holdId: parsed.data.holdId,
      ownerKey: owner,
      contact: { name: parsed.data.name, phone: parsed.data.phone, comment: parsed.data.comment },
      idempotencyKey: parsed.data.idempotencyKey,
      source,
      visitor,
    });
    return { code: b.code, token: b.token, status: b.status };
  });
}

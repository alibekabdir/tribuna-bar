import { after } from "next/server";
import { z } from "zod";
import { confirmHold } from "@/lib/booking";
import { badRequest } from "@/lib/errors";
import { guestKeys, route, readJson } from "@/lib/http";
import { signInGuest } from "@/lib/guest";
import { normalizePhone } from "@/lib/format";
import { sendBookingNotice } from "@/lib/notify";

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
    if (!parsed.success) throw badRequest("Проверь имя и телефон");
    const { owner, visitor, source } = await guestKeys();
    if (!owner) throw badRequest("Включи cookie в браузере");
    const b = await confirmHold({
      holdId: parsed.data.holdId,
      ownerKey: owner,
      contact: { name: parsed.data.name, phone: parsed.data.phone, comment: parsed.data.comment },
      idempotencyKey: parsed.data.idempotencyKey,
      source,
      visitor,
    });
    // Имя и телефон запоминаются: при следующих бронях подставятся сами, а «Мои брони» откроются без входа
    await signInGuest({ name: parsed.data.name.trim(), phone: normalizePhone(parsed.data.phone)! });
    after(() => sendBookingNotice(b.token)); // гость ответа WhatsApp не ждёт
    return { code: b.code, token: b.token, status: b.status };
  });
}

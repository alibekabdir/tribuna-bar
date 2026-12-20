import { z } from "zod";
import { addToWaitlist } from "@/lib/booking";
import { badRequest } from "@/lib/errors";
import { route, readJson } from "@/lib/http";

const Body = z.object({
  eventId: z.number().int().positive(),
  name: z.string().max(80),
  phone: z.string().max(30),
  groupSize: z.number().int().min(1).max(30),
  comment: z.string().max(500).optional().nullable(),
  consent: z.literal(true),
});

export async function POST(req: Request) {
  return route(async () => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Проверьте имя, телефон и согласие на обработку данных");
    const d = parsed.data;
    await addToWaitlist({ eventId: d.eventId, contact: { name: d.name, phone: d.phone, comment: d.comment }, groupSize: d.groupSize });
    return { ok: true };
  });
}

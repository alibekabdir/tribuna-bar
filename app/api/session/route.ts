import { z } from "zod";
import { q1 } from "@/lib/db";
import { AppError, badRequest } from "@/lib/errors";
import { normalizePhone } from "@/lib/format";
import { signInGuest, signOutGuest } from "@/lib/guest";
import { readJson, route } from "@/lib/http";
import { clientIp, limit } from "@/lib/rate";

const Body = z.object({ name: z.string().trim().min(2).max(80), phone: z.string().max(30) });

/** Вход в «Мои брони» по имени и телефону из первой брони. Перебор ограничен по адресу и по номеру. */
export async function POST(req: Request) {
  return route(async () => {
    const parsed = Body.safeParse(await readJson(req));
    const phone = parsed.success ? normalizePhone(parsed.data.phone) : null;
    if (!parsed.success || !phone) throw badRequest("Проверь имя и номер: после +7 нужно 10 цифр.");
    limit(`login-ip:${clientIp(req)}`, 20, 10 * 60e3);
    limit(`login-phone:${phone}`, 5, 10 * 60e3);
    const b = await q1<{ name: string }>(`SELECT name FROM bookings WHERE phone = $1 AND lower(name) = lower($2) ORDER BY id DESC LIMIT 1`, [phone, parsed.data.name]);
    if (!b) throw new AppError(404, "not_found", "Броней с таким именем и номером нет. Проверь, как ты указал их при брони.");
    await signInGuest({ name: b.name, phone });
    return { ok: true };
  });
}

export async function DELETE() {
  return route(async () => {
    await signOutGuest();
    return { ok: true };
  });
}

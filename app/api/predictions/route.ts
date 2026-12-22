import { z } from "zod";
import { q, q1 } from "@/lib/db";
import { AppError, badRequest } from "@/lib/errors";
import { normalizePhone } from "@/lib/format";
import { currentGuest } from "@/lib/guest";
import { readJson, route } from "@/lib/http";
import { clientIp, limit } from "@/lib/rate";

const score = z.number().int().min(0).max(15);
const Body = z.object({ eventId: z.number().int().positive(), a: score, b: score, name: z.string().trim().max(80).optional(), phone: z.string().max(30).optional() });

export async function POST(req: Request) {
  return route(async () => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest("Проверь счёт");
    const d = parsed.data;
    limit(`pred:${clientIp(req)}`, 60, 10 * 60e3);
    const guest = await currentGuest();
    const name = guest?.name ?? d.name ?? "";
    const phone = guest?.phone ?? normalizePhone(d.phone ?? "");
    if (name.length < 2) throw badRequest("Напиши имя");
    if (!phone) throw badRequest("Проверь номер: нужно 10 цифр после +7");
    const ev = await q1<{ open: boolean }>(`SELECT starts_at > now() AS open FROM events WHERE id = $1 AND game_enabled AND status IN ('published','postponed')`, [d.eventId]);
    if (!ev) throw new AppError(404, "not_found", "На этот матч игра не включена");
    if (!ev.open) throw new AppError(409, "started", "Матч начался, прогнозы больше не принимаем.");
    // Чужой прогноз без входа не перезаписываем
    const r = await q1(
      `INSERT INTO predictions (event_id, name, phone, score_a, score_b) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (event_id, phone) DO UPDATE SET score_a = EXCLUDED.score_a, score_b = EXCLUDED.score_b, updated_at = now()
         WHERE lower(predictions.name) = lower(EXCLUDED.name) RETURNING id`,
      [d.eventId, name, phone, d.a, d.b],
    );
    if (!r) throw new AppError(409, "exists", "С этого номера уже есть прогноз на матч.");
    return { ok: true };
  });
}

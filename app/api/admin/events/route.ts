import { EventBody } from "@/lib/schemas";
import { adminRoute, readJson } from "@/lib/http";
import { q1 } from "@/lib/db";
import { badRequest, isPgCode } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";



export async function POST(req: Request) {
  return adminRoute(["marketer"], async (u) => {
    const parsed = EventBody.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Проверьте поля");
    const d = parsed.data;
    if (new Date(d.seating_end) <= new Date(d.seating_start)) throw badRequest("Окончание посадки должно быть позже начала");
    const hall = await q1<{ id: number }>(`SELECT id FROM halls ORDER BY id LIMIT 1`);
    try {
      const row = await q1<{ id: number }>(
        `INSERT INTO events (slug, tournament_id, hall_id, sport, title, participant_a, participant_b, stage, starts_at, seating_start, seating_end,
           screen, sound, entry_rules, conditions, seat_price, seating_mode, booking_open, status, status_note, poster_url, sort_order, description, time_known, game_enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25) RETURNING id`,
        [d.slug, d.tournament_id, hall!.id, d.sport, d.title, d.participant_a, d.participant_b, d.stage, d.starts_at, d.seating_start, d.seating_end,
          d.screen, d.sound, d.entry_rules, d.conditions, d.seat_price, d.seating_mode, d.booking_open, d.status, d.status_note, d.poster_url, d.sort_order, d.description, d.time_known, d.game_enabled],
      );
      await audit(undefined, staffActor(u), "event.create", "event", row!.id, { title: d.title });
      return { id: row!.id };
    } catch (e) {
      if (isPgCode(e, "23505")) throw badRequest("Такой адрес события уже есть — измените его");
      throw e;
    }
  });
}

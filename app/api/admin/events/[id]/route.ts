import { adminRoute, readJson } from "@/lib/http";
import { q, q1 } from "@/lib/db";
import { badRequest, notFound, isPgCode } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";
import { changeEventPeriod } from "@/lib/booking";
import { EventBody } from "@/lib/schemas";
import { json } from "@/lib/http";

/** Изменение события. Смена времени идёт через проверку конфликтов с бронями других событий. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(["marketer", "hall_admin"], async (u) => {
    const id = Number((await ctx.params).id);
    const raw = await readJson<Record<string, unknown>>(req);
    const ev = await q1<{ starts_at: Date; seating_start: Date; seating_end: Date; status: string }>(
      `SELECT starts_at, seating_start, seating_end, status FROM events WHERE id = $1`,
      [id],
    );
    if (!ev) throw notFound();
    // Администратор зала может менять только время окончания (продление матча)
    const isMarketer = u.roles.includes("manager") || u.roles.includes("marketer");
    const parsed = (isMarketer ? EventBody.partial() : EventBody.pick({ seating_end: true })).safeParse(raw);
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Проверьте поля");
    const d = parsed.data as Partial<Record<string, unknown>>;

    const newStart = d.seating_start ? new Date(String(d.seating_start)) : new Date(ev.seating_start);
    const newEnd = d.seating_end ? new Date(String(d.seating_end)) : new Date(ev.seating_end);
    const newKick = d.starts_at ? new Date(String(d.starts_at)) : new Date(ev.starts_at);
    const periodChanged =
      newStart.getTime() !== new Date(ev.seating_start).getTime() ||
      newEnd.getTime() !== new Date(ev.seating_end).getTime() ||
      newKick.getTime() !== new Date(ev.starts_at).getTime();
    if (periodChanged) {
      const res = await changeEventPeriod(
        id,
        { startsAt: newKick, seatingStart: newStart, seatingEnd: newEnd, postponed: raw.postpone === true, note: (d.status_note as string) ?? null },
        staffActor(u),
      );
      if (!res.ok) return json({ error: "period_conflict", message: "Новое время пересекается с бронями другого события", conflicts: res.conflicts }, 409);
    }
    // Время уже применено выше; при переносе статус ставит changeEventPeriod
    const fields = Object.keys(d).filter(
      (k) => !["starts_at", "seating_start", "seating_end"].includes(k) && !(raw.postpone === true && k === "status"),
    );
    if (fields.length) {
      if (d.status === "cancelled") throw badRequest("Для отмены используйте кнопку «Отменить трансляцию»");
      const sets = fields.map((k, i) => `${k} = $${i + 2}`).join(", ");
      try {
        await q(`UPDATE events SET ${sets} WHERE id = $1`, [id, ...fields.map((k) => d[k])]);
      } catch (e) {
        if (isPgCode(e, "23505")) throw badRequest("Такой адрес события уже есть");
        throw e;
      }
      await audit(undefined, staffActor(u), "event.update", "event", id, Object.fromEntries(fields.map((k) => [k, d[k]])));
    }
    return { ok: true };
  });
}

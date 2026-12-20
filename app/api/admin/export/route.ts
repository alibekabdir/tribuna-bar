import { requireStaff } from "@/lib/auth";
import { report } from "@/lib/analytics";
import { getBoard, csv } from "@/lib/admin";
import { q1 } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { fmtWhen, localDayRange } from "@/lib/format";
import { audit } from "@/lib/audit";
import { staffActor } from "@/lib/auth";

/**
 * CSV-выгрузки:
 *  ?kind=report&from=YYYY-MM-DD&to=YYYY-MM-DD — обезличенный отчёт (без имён и телефонов);
 *  ?kind=guests&event=ID — список гостей матча для связи при переносе/отмене (только администратор зала).
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const kind = url.searchParams.get("kind");
    const file = (name: string, body: string) =>
      new Response(body, {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" },
      });
    if (kind === "guests") {
      const u = await requireStaff("hall_admin");
      const id = Number(url.searchParams.get("event"));
      const ev = await q1<{ title: string; slug: string }>(`SELECT title, slug FROM events WHERE id = $1`, [id]);
      const board = await getBoard(id);
      if (!ev || !board) return new Response("Не найдено", { status: 404 });
      await audit(undefined, staffActor(u), "guests.export", "event", id);
      const rows = [["Номер", "Имя", "Телефон", "Гостей", "Места", "Статус", "Канал", "Комментарий"]];
      for (const b of board.bookings)
        rows.push([b.code, b.name, b.phone, String(b.guests), b.seats.map((s) => `${s.row}-${s.number}`).join(" "), b.status, b.channel, b.comment ?? ""]);
      rows.push([]);
      rows.push(["Лист ожидания"]);
      for (const w of board.waitlist) rows.push(["", w.name, w.phone, String(w.group_size), "", w.status, "", w.comment ?? ""]);
      return file(`guests-${ev.slug}.csv`, csv(rows));
    }
    await requireStaff("marketer");
    const from = url.searchParams.get("from")!;
    const to = url.searchParams.get("to")!;
    const data = await report(localDayRange(from)[0], localDayRange(to)[1]);
    const rows: (string | number)[][] = [
      ["Матч", "Начало", "Просмотры", "Посетители", "Начали выбор мест", "Брони (группы)", "Забронировано мест (люди)", "Пришло групп", "Пришло людей", "Отмены (группы)", "Неявки (группы)"],
    ];
    for (const r of data)
      rows.push([r.title, fmtWhen(r.starts_at), r.views, r.visitors, r.select_start, r.bookings, r.booked_seats, r.arrived_groups, r.arrived_people, r.cancelled_groups, r.no_show_groups]);
    return file(`report-${from}-${to}.csv`, csv(rows));
  } catch (e) {
    return errorResponse(e);
  }
}

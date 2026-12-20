import { q, type Db } from "./db";

export type TrackType = "view" | "seat_select_start" | "hold" | "booking" | "arrived" | "cancelled" | "no_show";

/** Разрешённые поля источника — только метки, без персональных данных. */
const SOURCE_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src", "channel", "ref"];

export function cleanSource(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of SOURCE_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "string" && v.length > 0) out[k] = v.slice(0, 100);
  }
  return out;
}

export async function track(
  db: Db | undefined,
  e: { eventId: number | null; type: TrackType; visitor?: string | null; source?: unknown; qty?: number },
) {
  await q(
    `INSERT INTO analytics_events (event_id, type, visitor, source, qty) VALUES ($1,$2,$3,$4,$5)`,
    [e.eventId, e.type, e.visitor ?? null, JSON.stringify(cleanSource(e.source)), e.qty ?? 1],
    db,
  );
}

export type ReportRow = {
  event_id: number;
  title: string;
  starts_at: Date;
  views: number;
  visitors: number;
  select_start: number;
  bookings: number;
  booked_seats: number;
  arrived_groups: number;
  arrived_people: number;
  cancelled_groups: number;
  no_show_groups: number;
};

/** Отчёт за период по матчам. Группы (брони) и люди (места) считаются отдельно. */
export async function report(from: Date, to: Date, eventId?: number) {
  return q<ReportRow>(
    `SELECT e.id AS event_id, e.title, e.starts_at,
       count(*) FILTER (WHERE a.type = 'view')::int AS views,
       count(DISTINCT a.visitor) FILTER (WHERE a.type = 'view')::int AS visitors,
       count(DISTINCT a.visitor) FILTER (WHERE a.type = 'seat_select_start')::int AS select_start,
       count(*) FILTER (WHERE a.type = 'booking')::int AS bookings,
       COALESCE(sum(a.qty) FILTER (WHERE a.type = 'booking'), 0)::int AS booked_seats,
       count(*) FILTER (WHERE a.type = 'arrived')::int AS arrived_groups,
       COALESCE(sum(a.qty) FILTER (WHERE a.type = 'arrived'), 0)::int AS arrived_people,
       count(*) FILTER (WHERE a.type = 'cancelled')::int AS cancelled_groups,
       count(*) FILTER (WHERE a.type = 'no_show')::int AS no_show_groups
     FROM events e
     LEFT JOIN analytics_events a ON a.event_id = e.id
     WHERE e.starts_at >= $1 AND e.starts_at < $2 AND ($3::int IS NULL OR e.id = $3)
     GROUP BY e.id ORDER BY e.starts_at`,
    [from, to, eventId ?? null],
  );
}

export async function sourceReport(from: Date, to: Date) {
  return q<{ source: string; views: number; bookings: number; seats: number }>(
    `SELECT COALESCE(a.source->>'utm_source', a.source->>'src', a.source->>'channel', 'direct') AS source,
       count(*) FILTER (WHERE a.type = 'view')::int AS views,
       count(*) FILTER (WHERE a.type = 'booking')::int AS bookings,
       COALESCE(sum(a.qty) FILTER (WHERE a.type = 'booking'), 0)::int AS seats
     FROM analytics_events a JOIN events e ON e.id = a.event_id
     WHERE e.starts_at >= $1 AND e.starts_at < $2
     GROUP BY 1 ORDER BY bookings DESC, views DESC`,
    [from, to],
  );
}

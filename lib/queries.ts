import { q, q1 } from "./db";

export type EventCard = {
  id: number;
  slug: string;
  title: string;
  participant_a: string | null;
  participant_b: string | null;
  stage: string | null;
  sport: string;
  starts_at: Date;
  seating_start: Date;
  seating_end: Date;
  screen: string;
  sound: boolean;
  seating_mode: "seats" | "free";
  booking_open: boolean;
  status: "draft" | "published" | "postponed" | "cancelled";
  status_note: string | null;
  poster_url: string | null;
  tournament_id: number | null;
  tournament_slug: string | null;
  tournament_name: string | null;
  tournament_poster: string | null;
  is_demo: boolean;
  seat_price: number;
  sort_order: number;
  poster_order: number;
  total_seats: number;
  free_seats: number;
};

const CARD_SELECT = `
  SELECT e.id, e.slug, e.title, e.participant_a, e.participant_b, e.stage, e.sport, e.starts_at, e.seating_start, e.seating_end,
         e.screen, e.sound, e.seating_mode, e.booking_open, e.status, e.status_note, e.poster_url, e.tournament_id,
         t.slug AS tournament_slug, t.name AS tournament_name, t.poster_url AS tournament_poster, e.is_demo, e.seat_price,
         e.sort_order, COALESCE(t.sort_order, e.sort_order) AS poster_order,
         (SELECT count(*) FROM seats s WHERE s.hall_id = e.hall_id AND s.active)::int AS total_seats,
         (SELECT count(*) FROM seats s WHERE s.hall_id = e.hall_id AND s.active AND NOT EXISTS (
            SELECT 1 FROM seat_claims c WHERE c.seat_id = s.id
              AND c.period && tstzrange(e.seating_start, e.seating_end, '[)')
              AND (c.kind <> 'hold' OR c.expires_at > now())))::int AS free_seats
    FROM events e LEFT JOIN tournaments t ON t.id = e.tournament_id`;

/** Опубликованные трансляции, которые ещё не закончились. Перенесённые и отменённые тоже видны по ссылке. */
export async function listUpcoming(opts: { from?: Date; to?: Date; sport?: string; includeCancelled?: boolean } = {}) {
  return q<EventCard>(
    `${CARD_SELECT}
     WHERE e.status IN ('published','postponed'${opts.includeCancelled ? ",'cancelled'" : ""})
       AND e.seating_end > now()
       AND ($1::timestamptz IS NULL OR e.starts_at >= $1)
       AND ($2::timestamptz IS NULL OR e.starts_at < $2)
       AND ($3::text IS NULL OR e.sport = $3)
     ORDER BY e.starts_at, e.sort_order`,
    [opts.from ?? null, opts.to ?? null, opts.sport ?? null],
  );
}

export async function getEventBySlug(slug: string, includeDraft = false) {
  return q1<EventCard & { hall_id: number; entry_rules: string | null; conditions: string | null }>(
    `${CARD_SELECT.replace("SELECT e.id,", "SELECT e.hall_id, e.entry_rules, e.conditions, e.id,")}
     WHERE e.slug = $1 ${includeDraft ? "" : "AND e.status <> 'draft'"}`,
    [slug],
  );
}

export async function getTournament(slug: string) {
  const t = await q1<{ id: number; slug: string; name: string; sport: string; poster_url: string | null; is_demo: boolean }>(
    `SELECT id, slug, name, sport, poster_url, is_demo FROM tournaments WHERE slug = $1`,
    [slug],
  );
  if (!t) return null;
  const events = await q<EventCard>(
    `${CARD_SELECT} WHERE e.tournament_id = $1 AND e.status IN ('published','postponed','cancelled') AND e.seating_end > now()
     ORDER BY e.starts_at`,
    [t.id],
  );
  return { ...t, events };
}

export type HallSeat = { id: number; row: number; number: number; block: number; x: number; y: number };
export type HallData = {
  id: number;
  width: number;
  height: number;
  layout: {
    screen?: { x: number; y: number; w: number; h: number; label: string };
    aisles?: { x: number; y: number; w: number; h: number; label?: string }[];
    entrance?: { x: number; y: number; w: number; h: number; label: string };
    bar?: { x: number; y: number; w: number; h: number; label: string };
  };
  seats: HallSeat[];
  photo: { id: number; url: string; width: number; height: number; isMockup: boolean; markers: Record<number, { x: number; y: number }> } | null;
};

/** Схема зала и опубликованное фото с разметкой. Режим фото скрывается, если разметка неполная. */
export async function getHall(hallId: number): Promise<HallData> {
  const hall = await q1<{ id: number; scheme_width: number; scheme_height: number; scheme_layout: HallData["layout"] }>(
    `SELECT id, scheme_width, scheme_height, scheme_layout FROM halls WHERE id = $1`,
    [hallId],
  );
  const seats = await q<HallSeat>(
    `SELECT s.id, r.number AS row, s.number, s.block, s.scheme_x::float AS x, s.scheme_y::float AS y
       FROM seats s JOIN hall_rows r ON r.id = s.row_id WHERE s.hall_id = $1 AND s.active ORDER BY r.number, s.number`,
    [hallId],
  );
  const photo = await q1<{ id: number; url: string; width: number; height: number; is_mockup: boolean }>(
    `SELECT id, url, width, height, is_mockup FROM hall_photos WHERE hall_id = $1 AND published ORDER BY created_at DESC LIMIT 1`,
    [hallId],
  );
  let photoData: HallData["photo"] = null;
  if (photo) {
    const markers = await q<{ seat_id: number; x: number; y: number }>(
      `SELECT seat_id, x::float AS x, y::float AS y FROM seat_markers WHERE photo_id = $1`,
      [photo.id],
    );
    const map: Record<number, { x: number; y: number }> = {};
    for (const m of markers) map[m.seat_id] = { x: m.x, y: m.y };
    const complete = seats.every((s) => map[s.id]);
    if (complete) photoData = { id: photo.id, url: photo.url, width: photo.width, height: photo.height, isMockup: photo.is_mockup, markers: map };
  }
  return { id: hall!.id, width: hall!.scheme_width, height: hall!.scheme_height, layout: hall!.scheme_layout, seats, photo: photoData };
}

export type MenuCategory = {
  id: number;
  name: string;
  items: {
    id: number;
    name: string;
    composition: string | null;
    portion: string | null;
    price: number;
    photo_url: string | null;
    variants: { name: string; price: number; portion?: string }[];
    available: boolean;
  }[];
};

export async function getMenu(includeHidden = false): Promise<MenuCategory[]> {
  const cats = await q<{ id: number; name: string }>(
    `SELECT id, name FROM menu_categories ${includeHidden ? "" : "WHERE visible"} ORDER BY sort_order, id`,
  );
  const items = await q<MenuCategory["items"][number] & { category_id: number }>(
    `SELECT id, category_id, name, composition, portion, price, photo_url, variants, available FROM menu_items
      ${includeHidden ? "" : "WHERE visible"} ORDER BY sort_order, id`,
  );
  return cats
    .map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) }))
    .filter((c) => includeHidden || c.items.length > 0);
}

export async function getSeatByQr(code: string) {
  return q1<{ id: number; row: number; number: number }>(
    `SELECT s.id, r.number AS row, s.number FROM seats s JOIN hall_rows r ON r.id = s.row_id WHERE s.qr_code = $1 AND s.active`,
    [code],
  );
}

/** Статус брони для карточки события. */
export function bookingBadge(e: Pick<EventCard, "status" | "seating_mode" | "booking_open" | "free_seats" | "total_seats">) {
  if (e.status === "cancelled") return { label: "Отменено", tone: "bad" as const, cta: "Подробнее" };
  if (e.seating_mode === "free") return { label: "Вход без брони", tone: "info" as const, cta: "Подробнее" };
  if (!e.booking_open) return { label: "Бронь закрыта", tone: "muted" as const, cta: "Подробнее" };
  if (e.free_seats === 0) return { label: "Все места заняты", tone: "bad" as const, cta: "Лист ожидания" };
  if (e.free_seats <= Math.max(4, Math.round(e.total_seats * 0.15)))
    return { label: `Осталось ${e.free_seats}`, tone: "warn" as const, cta: "Выбрать места" };
  return { label: "Есть места", tone: "ok" as const, cta: "Выбрать места" };
}

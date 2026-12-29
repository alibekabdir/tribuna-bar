import { q, q1 } from "./db";
import { localDayRange } from "./format";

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
  description: string | null;
  time_known: boolean;
  game_enabled: boolean;
  sort_order: number;
  poster_order: number;
  total_seats: number;
  free_seats: number;
};

const CARD_SELECT = `
  SELECT e.id, e.slug, e.title, e.participant_a, e.participant_b, e.stage, e.sport, e.starts_at, e.seating_start, e.seating_end,
         e.screen, e.sound, e.seating_mode, e.booking_open, e.status, e.status_note, e.poster_url, e.tournament_id,
         t.slug AS tournament_slug, t.name AS tournament_name, t.poster_url AS tournament_poster, e.is_demo, e.seat_price,
         e.description, e.time_known, e.game_enabled,
         e.sort_order, COALESCE(t.sort_order, e.sort_order) AS poster_order,
         (SELECT count(*) FROM seats s WHERE s.hall_id = e.hall_id AND s.active)::int AS total_seats,
         (SELECT count(*) FROM seats s WHERE s.hall_id = e.hall_id AND s.active AND NOT EXISTS (
            SELECT 1 FROM seat_claims c WHERE c.seat_id = s.id
              AND c.period && tstzrange(e.seating_start, e.seating_end, '[)')
              AND (c.kind <> 'hold' OR c.expires_at > now())))::int AS free_seats
    FROM events e LEFT JOIN tournaments t ON t.id = e.tournament_id`;

export type ScheduleEvent = EventCard & { over: boolean };

/** Расписание: все предстоящие события и прошедшие с начала текущего месяца (по Астане). Отменённые видны с пометкой. */
export async function listSchedule(today: string) {
  const monthStart = localDayRange(`${today.slice(0, 7)}-01`)[0];
  return q<ScheduleEvent>(
    `${CARD_SELECT.replace("SELECT e.id,", "SELECT e.seating_end <= now() AS over, e.id,")}
     WHERE e.status IN ('published','postponed','cancelled') AND (e.seating_end > now() OR e.starts_at >= $1)
     ORDER BY e.starts_at, e.sort_order`,
    [monthStart],
  );
}

/** Главное событие афиши: ближайшая незавершённая трансляция. Квизы и турниры бара — не трансляции, их берём, только если больше нечего показать. */
export function pickHero<T extends Pick<ScheduleEvent, "over" | "status" | "sport">>(events: T[]): T | undefined {
  const next = events.filter((e) => !e.over && e.status !== "cancelled");
  return next.find((e) => e.sport !== "bar" && e.sport !== "playstation") ?? next[0];
}

export async function getEventBySlug(slug: string, includeDraft = false) {
  return q1<EventCard & { hall_id: number; entry_rules: string | null; conditions: string | null }>(
    `${CARD_SELECT.replace("SELECT e.id,", "SELECT e.hall_id, e.entry_rules, e.conditions, e.id,")}
     WHERE e.slug = $1 ${includeDraft ? "" : "AND e.status <> 'draft'"}`,
    [slug],
  );
}

export type HallSeat = {
  id: number;
  zone: "trib" | "f1" | "f2";
  row: number;
  number: number;
  label: string; // «Трибуна, ряд 2»
  distance: number | null;
  note: string | null;
};
export type HallData = { id: number; seats: HallSeat[] };

const SEAT_FIELDS = `s.id, r.zone, r.number AS row, s.number, r.label, s.distance::float AS distance, s.note`;

export async function getHall(hallId?: number): Promise<HallData> {
  const id = hallId ?? (await q1<{ id: number }>(`SELECT id FROM halls ORDER BY id LIMIT 1`))!.id;
  const seats = await q<HallSeat>(
    `SELECT ${SEAT_FIELDS} FROM seats s JOIN hall_rows r ON r.id = s.row_id
      WHERE s.hall_id = $1 AND s.active ORDER BY r.number, s.number`,
    [id],
  );
  return { id, seats };
}

export async function getSeatByQr(code: string) {
  return q1<HallSeat>(
    `SELECT ${SEAT_FIELDS} FROM seats s JOIN hall_rows r ON r.id = s.row_id WHERE s.qr_code = $1 AND s.active`,
    [code],
  );
}

export type MenuOption = { name: string | null; price: number };
export type MenuItem = {
  id: number;
  group_name: string | null;
  name: string;
  composition: string | null;
  portion: string | null;
  photo_url: string | null;
  recommended: boolean;
  spicy: boolean;
  available: boolean;
  /** Варианты цены: первый — основной */
  options: MenuOption[];
};
export type MenuCategory = { id: number; name: string; items: MenuItem[] };

type MenuRow = Omit<MenuItem, "options"> & { category_id: number; price: number; base_name: string | null; variants: { name: string; price: number }[] };

export const menuOptions = (r: { price: number; base_name: string | null; variants: { name: string; price: number }[] }): MenuOption[] => [
  { name: r.base_name, price: r.price },
  ...r.variants.map((v) => ({ name: v.name, price: v.price })),
];

export async function getMenu(): Promise<MenuCategory[]> {
  const cats = await q<{ id: number; name: string }>(`SELECT id, name FROM menu_categories WHERE visible ORDER BY sort_order, id`);
  const items = await q<MenuRow>(
    `SELECT id, category_id, group_name, name, composition, portion, price, base_name, photo_url, variants, available, recommended, spicy
       FROM menu_items WHERE visible ORDER BY sort_order, id`,
  );
  return cats
    .map((c) => ({
      ...c,
      items: items
        .filter((i) => i.category_id === c.id)
        .map(({ category_id: _c, price, base_name, variants, ...i }) => ({ ...i, options: menuOptions({ price, base_name, variants }) })),
    }))
    .filter((c) => c.items.length > 0);
}

/** Матч, на который сейчас включена игра «Угадай счёт»: ближайший из ещё не начавшихся. */
export async function getGameEvent() {
  return q1<EventCard>(
    `${CARD_SELECT} WHERE e.game_enabled AND e.status IN ('published','postponed') AND e.starts_at > now()
       AND e.participant_a IS NOT NULL AND e.participant_b IS NOT NULL
     ORDER BY e.starts_at LIMIT 1`,
  );
}

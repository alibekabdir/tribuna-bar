-- Tribuna Bar: первая версия схемы.
-- Время хранится в UTC (timestamptz), отображается в Asia/Almaty.
-- Цены — целые числа в тиынах (1 ₸ = 100 тиын).

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE settings (
  key   text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE staff (
  id            serial PRIMARY KEY,
  login         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  roles         text[] NOT NULL DEFAULT '{}',
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_sessions (
  token_hash text PRIMARY KEY,
  staff_id   int NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- Зал, ряды, места. Нумерация совпадает с табличками в зале.
CREATE TABLE halls (
  id     serial PRIMARY KEY,
  name   text NOT NULL,
  -- размеры полотна схемы в условных единицах
  scheme_width  int NOT NULL DEFAULT 1000,
  scheme_height int NOT NULL DEFAULT 700,
  -- элементы схемы (экран, проходы, вход) для отрисовки
  scheme_layout jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE hall_rows (
  id      serial PRIMARY KEY,
  hall_id int NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  number  int NOT NULL,
  label   text NOT NULL,
  UNIQUE (hall_id, number)
);

CREATE TABLE seats (
  id        serial PRIMARY KEY,
  hall_id   int NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  row_id    int NOT NULL REFERENCES hall_rows(id) ON DELETE CASCADE,
  number    int NOT NULL,
  -- номер блока между проходами: соседние места — одинаковый block в одном ряду
  block     int NOT NULL DEFAULT 1,
  scheme_x  numeric NOT NULL,
  scheme_y  numeric NOT NULL,
  -- постоянный код для QR-таблички на месте
  qr_code   text NOT NULL UNIQUE,
  active    boolean NOT NULL DEFAULT true,
  UNIQUE (row_id, number)
);

CREATE TABLE hall_photos (
  id         serial PRIMARY KEY,
  hall_id    int NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  url        text NOT NULL,
  width      int NOT NULL,
  height     int NOT NULL,
  is_mockup  boolean NOT NULL DEFAULT false,
  published  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Положение метки места на фото в долях ширины/высоты исходника
CREATE TABLE seat_markers (
  photo_id int NOT NULL REFERENCES hall_photos(id) ON DELETE CASCADE,
  seat_id  int NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
  x        numeric NOT NULL CHECK (x >= 0 AND x <= 1),
  y        numeric NOT NULL CHECK (y >= 0 AND y <= 1),
  PRIMARY KEY (photo_id, seat_id)
);

CREATE TABLE tournaments (
  id         serial PRIMARY KEY,
  slug       text NOT NULL UNIQUE,
  name       text NOT NULL,
  sport      text NOT NULL,
  poster_url text,
  sort_order int NOT NULL DEFAULT 0,
  is_demo    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE events (
  id            serial PRIMARY KEY,
  slug          text NOT NULL UNIQUE,
  tournament_id int REFERENCES tournaments(id) ON DELETE SET NULL,
  hall_id       int NOT NULL REFERENCES halls(id),
  sport         text NOT NULL,
  title         text NOT NULL,          -- напр. «Реал — Барселона»
  participant_a text,
  participant_b text,
  stage         text,                    -- «1/4 финала», «Тур 12»
  starts_at     timestamptz NOT NULL,
  -- период посадки: на это время место занято за гостем
  seating_start timestamptz NOT NULL,
  seating_end   timestamptz NOT NULL,
  screen        text NOT NULL DEFAULT 'Главный экран',
  sound         boolean NOT NULL DEFAULT true,
  entry_rules   text,
  conditions    text,                    -- условия брони, видны перед подтверждением
  seat_price    int NOT NULL DEFAULT 0,  -- депозит/мин. заказ за место, тиын (0 — без суммы)
  -- seats — бронь мест, free — вход без брони
  seating_mode  text NOT NULL DEFAULT 'seats' CHECK (seating_mode IN ('seats','free')),
  booking_open  boolean NOT NULL DEFAULT true,
  -- draft — не видно гостям; published; postponed — перенесено (новое время в starts_at); cancelled
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','postponed','cancelled')),
  status_note   text,
  poster_url    text,
  sort_order    int NOT NULL DEFAULT 0,
  is_demo       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (seating_end > seating_start)
);
CREATE INDEX events_starts_idx ON events (starts_at);

-- Временное удержание мест (5 минут). owner_key — секрет из httpOnly-cookie гостя
-- или идентификатор сотрудника.
CREATE TABLE holds (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   int NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  owner_key  text NOT NULL,
  guests     int NOT NULL CHECK (guests > 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bookings (
  id              serial PRIMARY KEY,
  code            text NOT NULL UNIQUE,       -- номер брони для гостя и поиска
  token           text NOT NULL UNIQUE,       -- непредсказуемый токен личной ссылки
  event_id        int NOT NULL REFERENCES events(id),
  name            text NOT NULL,
  phone           text NOT NULL,
  comment         text,
  guests          int NOT NULL CHECK (guests > 0),
  -- pending — заявка (ручной режим), confirmed, arrived, cancelled, no_show
  status          text NOT NULL CHECK (status IN ('pending','confirmed','arrived','cancelled','no_show')),
  channel         text NOT NULL DEFAULT 'site', -- site, whatsapp, phone, walk_in
  source          jsonb NOT NULL DEFAULT '{}',  -- utm и источник перехода
  idempotency_key text UNIQUE,
  created_by      int REFERENCES staff(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  cancelled_at    timestamptz,
  arrived_at      timestamptz
);
CREATE INDEX bookings_event_idx ON bookings (event_id);
CREATE INDEX bookings_phone_idx ON bookings (phone);

CREATE TABLE booking_seats (
  booking_id int NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id    int NOT NULL REFERENCES seats(id),
  PRIMARY KEY (booking_id, seat_id)
);

-- Активные притязания на физическое место: удержание, бронь или закрытие администратором.
-- Ограничение EXCLUDE не даёт двум записям на одно место пересечься по периоду посадки —
-- даже при параллельных трансляциях и ручном вводе. Границы '[)' — стык интервалов допустим.
CREATE TABLE seat_claims (
  id         bigserial PRIMARY KEY,
  seat_id    int NOT NULL REFERENCES seats(id),
  event_id   int NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  period     tstzrange NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('hold','booking','block')),
  hold_id    uuid REFERENCES holds(id) ON DELETE CASCADE,
  booking_id int REFERENCES bookings(id) ON DELETE CASCADE,
  block_reason text,
  expires_at timestamptz,   -- только для hold
  CHECK ((kind = 'hold') = (hold_id IS NOT NULL)),
  CHECK ((kind = 'booking') = (booking_id IS NOT NULL)),
  EXCLUDE USING gist (seat_id WITH =, period WITH &&)
);
CREATE INDEX seat_claims_event_idx ON seat_claims (event_id);

CREATE TABLE waitlist (
  id         serial PRIMARY KEY,
  event_id   int NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name       text NOT NULL,
  phone      text NOT NULL,
  group_size int NOT NULL CHECK (group_size > 0),
  comment    text,
  status     text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','offered','booked','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE menu_categories (
  id         serial PRIMARY KEY,
  name       text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  visible    boolean NOT NULL DEFAULT true
);

CREATE TABLE menu_items (
  id          serial PRIMARY KEY,
  category_id int NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name        text NOT NULL,
  composition text,
  portion     text,                 -- вес или объём, напр. «350 г», «0,5 л»
  price       int NOT NULL,         -- тиын
  photo_url   text,
  variants    jsonb NOT NULL DEFAULT '[]', -- [{name, price, portion}]
  available   boolean NOT NULL DEFAULT true, -- false — в стоп-листе
  visible     boolean NOT NULL DEFAULT true,
  sort_order  int NOT NULL DEFAULT 0
);

-- Журнал изменений: брони, события, меню, роли
CREATE TABLE audit_log (
  id        bigserial PRIMARY KEY,
  staff_id  int REFERENCES staff(id),
  actor     text NOT NULL,            -- 'guest', 'staff:<login>', 'system'
  action    text NOT NULL,
  entity    text NOT NULL,
  entity_id text,
  data      jsonb NOT NULL DEFAULT '{}',
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_entity_idx ON audit_log (entity, entity_id);

-- Обезличенная аналитика воронки. Без имён и телефонов.
CREATE TABLE analytics_events (
  id         bigserial PRIMARY KEY,
  event_id   int REFERENCES events(id) ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('view','seat_select_start','hold','booking','arrived','cancelled','no_show')),
  visitor    text,              -- случайный id посетителя из cookie
  source     jsonb NOT NULL DEFAULT '{}',
  qty        int NOT NULL DEFAULT 1, -- для booking — число мест
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analytics_events_idx ON analytics_events (event_id, type, at);

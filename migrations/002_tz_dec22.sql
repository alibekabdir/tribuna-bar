-- ТЗ от 14.12.2026: зал из трёх зон, заказы с мест, «Угадай счёт», вход гостя, очередь WhatsApp.

-- Ряд — это ряд трибуны, стол, барная стойка или балкон. label — для гостя, short — для схемы администратора.
ALTER TABLE hall_rows ADD COLUMN zone  text NOT NULL DEFAULT 'trib' CHECK (zone IN ('trib','f1','f2'));
ALTER TABLE hall_rows ADD COLUMN short text NOT NULL DEFAULT '';
UPDATE hall_rows SET short = number::text WHERE short = '';

ALTER TABLE seats ADD COLUMN distance numeric;  -- до экрана, м
ALTER TABLE seats ADD COLUMN note     text;     -- короткое описание места

ALTER TABLE events ADD COLUMN description  text;
ALTER TABLE events ADD COLUMN time_known   boolean NOT NULL DEFAULT true;  -- false — показываем только дату
ALTER TABLE events ADD COLUMN game_enabled boolean NOT NULL DEFAULT false; -- «Угадай счёт и получи приз»
ALTER TABLE events ADD COLUMN final_a int CHECK (final_a BETWEEN 0 AND 99);
ALTER TABLE events ADD COLUMN final_b int CHECK (final_b BETWEEN 0 AND 99);

ALTER TABLE menu_items ADD COLUMN group_name  text;                          -- подраздел: «Горячие», «Хрустящие»
ALTER TABLE menu_items ADD COLUMN base_name   text;                          -- название основного варианта цены
ALTER TABLE menu_items ADD COLUMN recommended boolean NOT NULL DEFAULT false;
ALTER TABLE menu_items ADD COLUMN spicy       boolean NOT NULL DEFAULT false;

-- Гость узнаётся по имени и телефону (раздел 5 ТЗ). Токен хранится только хешем.
CREATE TABLE guest_sessions (
  token_hash text PRIMARY KEY,
  name       text NOT NULL,
  phone      text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE subscribers (
  phone      text PRIMARY KEY,
  name       text NOT NULL,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id          serial PRIMARY KEY,
  seat_id     int NOT NULL REFERENCES seats(id),
  status      text NOT NULL DEFAULT 'new' CHECK (status IN ('new','accepted','done','cancelled')),
  subtotal    int NOT NULL CHECK (subtotal >= 0),  -- тиын
  service     int NOT NULL CHECK (service >= 0),
  total       int NOT NULL CHECK (total >= 0),
  guest_name  text,
  guest_phone text,
  owner_key   text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_created_idx ON orders (created_at DESC);

CREATE TABLE order_items (
  id       serial PRIMARY KEY,
  order_id int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id  int REFERENCES menu_items(id) ON DELETE SET NULL,
  name     text NOT NULL,   -- название и цена на момент заказа
  price    int NOT NULL,
  qty      int NOT NULL CHECK (qty BETWEEN 1 AND 50)
);

CREATE TABLE predictions (
  id         serial PRIMARY KEY,
  event_id   int NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name       text NOT NULL,
  phone      text NOT NULL,
  score_a    int NOT NULL CHECK (score_a BETWEEN 0 AND 15),
  score_b    int NOT NULL CHECK (score_b BETWEEN 0 AND 15),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, phone)
);

-- Очередь сообщений WhatsApp. Пока сервис рассылки не подключён, администратор
-- отправляет их из панели одной кнопкой; потом ту же очередь разбирает сервис.
CREATE TABLE messages (
  id         serial PRIMARY KEY,
  booking_id int REFERENCES bookings(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('confirm','followup','subscribe')),
  name       text NOT NULL,
  phone      text NOT NULL,
  body       text NOT NULL,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','skipped')),
  send_after timestamptz NOT NULL DEFAULT now(),
  sent_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, kind)
);
CREATE INDEX messages_due_idx ON messages (status, send_after);

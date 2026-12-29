-- Фото из панели хранятся в базе: на хостинге без постоянного диска файлы пропадают при перезапуске
CREATE TABLE uploads (
  name       text PRIMARY KEY,
  type       text NOT NULL,
  data       bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

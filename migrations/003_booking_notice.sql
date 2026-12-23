-- Когда бар получил автоматическое сообщение о брони (защита от повторной отправки)
ALTER TABLE bookings ADD COLUMN notified_at timestamptz;

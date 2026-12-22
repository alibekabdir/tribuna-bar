import { AppError } from "./errors";

const hits = new Map<string, number[]>();

/** Простое ограничение частоты в памяти процесса: не больше max обращений за окно. */
export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if ((v.at(-1) ?? 0) < now - 3600e3) hits.delete(k);
  const list = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
  if (list.length >= max) throw new AppError(429, "too_many", "Слишком много попыток. Подожди несколько минут.");
  list.push(now);
  hits.set(key, list);
}

export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();

import { login } from "@/lib/auth";
import { json, readJson } from "@/lib/http";

const attempts = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
  const body = await readJson<{ login?: string; password?: string }>(req).catch(() => ({}) as { login?: string; password?: string });
  const key = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0] + ":" + (body.login ?? "");
  const a = attempts.get(key);
  if (a && a.n >= 5 && a.until > Date.now()) return json({ error: "too_many", message: "Слишком много попыток. Подождите 5 минут." }, 429);
  const id = body.login && body.password ? await login(body.login, body.password) : null;
  if (!id) {
    attempts.set(key, { n: (a && a.until > Date.now() ? a.n : 0) + 1, until: Date.now() + 5 * 60e3 });
    return json({ error: "bad_login", message: "Неверный логин или пароль" }, 401);
  }
  attempts.delete(key);
  return json({ ok: true });
}

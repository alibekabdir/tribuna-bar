import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { q, q1 } from "./db";
import { AppError } from "./errors";

export const ROLES = {
  manager: "Управляющий",
  marketer: "Маркетолог",
  hall_admin: "Администратор зала",
  menu_editor: "Редактор меню",
  staff: "Сотрудник зала",
} as const;
export type Role = keyof typeof ROLES;

export type StaffUser = { id: number; login: string; name: string; roles: Role[] };

const COOKIE = "tb_staff";
const SESSION_DAYS = 14;

let dummyHash: string | undefined;
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function hashPassword(p: string) {
  return bcrypt.hash(p, 11);
}

export async function login(loginName: string, password: string) {
  const u = await q1<{ id: number; password_hash: string; active: boolean }>(
    `SELECT id, password_hash, active FROM staff WHERE lower(login) = lower($1)`,
    [loginName.trim()],
  );
  // Одинаковое время ответа для существующих и несуществующих логинов
  dummyHash ??= bcrypt.hashSync("not-a-password", 11);
  const ok = await bcrypt.compare(password, u?.password_hash ?? dummyHash);
  if (!u || !u.active || !ok) return null;
  const token = crypto.randomBytes(32).toString("base64url");
  await q(`INSERT INTO staff_sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`, [
    sha(token),
    u.id,
    SESSION_DAYS,
  ]);
  await q(`DELETE FROM staff_sessions WHERE expires_at < now()`);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return u.id;
}

export async function logout() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await q(`DELETE FROM staff_sessions WHERE token_hash = $1`, [sha(t)]);
  jar.delete(COOKIE);
}

export async function currentStaff(): Promise<StaffUser | null> {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (!t) return null;
  return q1<StaffUser>(
    `SELECT s.id, s.login, s.name, s.roles FROM staff_sessions ss JOIN staff s ON s.id = ss.staff_id
      WHERE ss.token_hash = $1 AND ss.expires_at > now() AND s.active`,
    [sha(t)],
  );
}

/** Управляющий имеет все права. */
export function hasRole(u: StaffUser, ...roles: Role[]) {
  return u.roles.includes("manager") || roles.some((r) => u.roles.includes(r));
}

export async function requireStaff(...roles: Role[]): Promise<StaffUser> {
  const u = await currentStaff();
  if (!u) throw new AppError(401, "unauthorized", "Войдите в панель управления");
  if (roles.length && !hasRole(u, ...roles)) throw new AppError(403, "forbidden", "Недостаточно прав");
  return u;
}

export function staffActor(u: StaffUser) {
  return { kind: "staff" as const, id: u.id, login: u.login };
}

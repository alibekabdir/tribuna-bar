import crypto from "node:crypto";
import { cookies } from "next/headers";
import { q, q1 } from "./db";

export type Guest = { name: string; phone: string };
const COOKIE = "tb_guest";
const DAYS = 180;
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function currentGuest(): Promise<Guest | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  return q1<Guest>(`SELECT name, phone FROM guest_sessions WHERE token_hash = $1 AND expires_at > now()`, [sha(t)]);
}

export async function signInGuest(g: Guest) {
  const token = crypto.randomBytes(32).toString("base64url");
  await q(`INSERT INTO guest_sessions (token_hash, name, phone, expires_at) VALUES ($1,$2,$3, now() + make_interval(days => $4))`, [sha(token), g.name, g.phone, DAYS]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400 });
}

export async function signOutGuest() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await q(`DELETE FROM guest_sessions WHERE token_hash = $1`, [sha(t)]);
  jar.delete(COOKIE);
}

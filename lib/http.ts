import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "./errors";

export const OWNER_COOKIE = "tb_owner";
export const VISITOR_COOKIE = "tb_vid";
export const SOURCE_COOKIE = "tb_src";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(e: unknown) {
  if (e instanceof AppError) {
    return json({ error: e.code, message: e.message, ...e.extra }, e.status);
  }
  console.error(e);
  return json({ error: "server_error", message: "Что-то пошло не так. Попробуйте ещё раз или позвоните в бар." }, 500);
}

export async function route<T>(fn: () => Promise<T>) {
  try {
    const out = await fn();
    return out instanceof Response ? out : json(out);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function guestKeys() {
  const jar = await cookies();
  let src: Record<string, string> = {};
  try {
    src = JSON.parse(jar.get(SOURCE_COOKIE)?.value ?? "{}");
  } catch {}
  return {
    owner: jar.get(OWNER_COOKIE)?.value ?? null,
    visitor: jar.get(VISITOR_COOKIE)?.value ?? null,
    source: src,
  };
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new AppError(400, "bad_json", "Неверный запрос");
  }
}

import type { Role, StaffUser } from "./auth";

/** Обработчик админского API: проверка роли + единый формат ошибок. */
export async function adminRoute<T>(roles: Role[], fn: (u: StaffUser) => Promise<T>) {
  const { requireStaff } = await import("./auth");
  return route(async () => fn(await requireStaff(...roles)));
}

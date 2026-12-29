"use client";

export async function adminApi<T = Record<string, unknown>>(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: T & { message?: string } = {} as T & { message?: string };
  try {
    data = await res.json();
  } catch {}
  if (res.status === 401) window.location.href = "/admin/login";
  return { ok: res.ok, status: res.status, data };
}

/** Перевод времени Астаны (datetime-local) в ISO и обратно. */
export function localInputToIso(v: string) {
  return v ? `${v}:00+05:00` : "";
}
export function isoToLocalInput(d: string | Date) {
  return new Date(new Date(d).getTime() + 5 * 3600e3).toISOString().slice(0, 16);
}

export async function uploadImage(file: File): Promise<{ url: string; width: number | null; height: number | null } | { error: string }> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { error: data.message ?? "Не удалось загрузить" };
}

/** Форма открывается вверху списка: прокручиваем к ней, иначе с телефона её не видно. */
export const toForm = (el: HTMLElement | null) => el?.scrollIntoView({ block: "start" });

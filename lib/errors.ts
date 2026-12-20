export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const conflict = (message: string, extra: Record<string, unknown> = {}) =>
  new AppError(409, "conflict", message, extra);
export const badRequest = (message: string, extra: Record<string, unknown> = {}) =>
  new AppError(400, "bad_request", message, extra);
export const notFound = (message = "Не найдено") => new AppError(404, "not_found", message);
export const forbidden = (message = "Нет доступа") => new AppError(403, "forbidden", message);

/** Код ошибки PostgreSQL при нарушении EXCLUDE-ограничения */
export const PG_EXCLUSION_VIOLATION = "23P01";

export function isPgCode(e: unknown, code: string) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === code;
}

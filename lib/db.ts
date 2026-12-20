import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __tribunaPool: Pool | undefined;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL не задан");
  // Все вычисления дат на сервере БД — в UTC
  return new Pool({ connectionString, max: 10, options: "-c TimeZone=UTC" });
}

export function getPool(): Pool {
  if (!globalThis.__tribunaPool) globalThis.__tribunaPool = createPool();
  return globalThis.__tribunaPool;
}

/** Позволяет тестам подставить свой пул. */
export function setPool(pool: Pool) {
  globalThis.__tribunaPool = pool;
}

export type Db = Pick<PoolClient, "query">;

export async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
  db: Db = getPool(),
): Promise<T[]> {
  const r = await db.query<T>(text, params);
  return r.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
  db: Db = getPool(),
): Promise<T | null> {
  const rows = await q<T>(text, params, db);
  return rows[0] ?? null;
}

/**
 * Транзакция. При конфликте сериализации/взаимоблокировке повторяет попытку.
 */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>, retries = 3): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      const code = (e as { code?: string }).code;
      if ((code === "40001" || code === "40P01") && attempt < retries) continue;
      throw e;
    } finally {
      client.release();
    }
  }
}

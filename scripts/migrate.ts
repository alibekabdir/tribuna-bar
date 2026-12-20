import "./env";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

export async function migrate(connectionString: string, log = true) {
  const pool = new Pool({ connectionString });
  const c = await pool.connect();
  try {
    await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Set((await c.query<{ name: string }>(`SELECT name FROM schema_migrations`)).rows.map((r) => r.name));
    const dir = path.join(process.cwd(), "migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = fs.readFileSync(path.join(dir, f), "utf8");
      await c.query("BEGIN");
      try {
        await c.query(sql);
        await c.query(`INSERT INTO schema_migrations(name) VALUES ($1)`, [f]);
        await c.query("COMMIT");
        if (log) console.log(`✓ ${f}`);
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      }
    }
    if (log) console.log("Миграции применены.");
  } finally {
    c.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("migrate.ts")) {
  migrate(process.env.DATABASE_URL!).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

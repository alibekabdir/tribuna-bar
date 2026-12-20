import fs from "node:fs";
import { Pool } from "pg";

export default async function setup() {
  for (const f of [".env.local", ".env"]) if (fs.existsSync(f)) process.loadEnvFile(f);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL не задан");
  // Пересоздаём схему тестовой базы с нуля
  const pool = new Pool({ connectionString: url });
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await pool.end();
  const { migrate } = await import("../scripts/migrate");
  await migrate(url, false);
}

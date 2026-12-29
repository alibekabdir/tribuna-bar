import "./env";
import { Pool } from "pg";
import { addJanuary, seed, SEED_VERSION } from "./seed";

/**
 * Для демо-стенда: если база пустая или демо-матчи почти все прошли — загружает
 * демоданные заново с датами от текущего дня. На рабочей базе ничего не делает.
 */
async function main() {
  if (process.env.ALLOW_DEMO_SEED !== "1") {
    console.log("demo:refresh — пропущено (ALLOW_DEMO_SEED != 1)");
    return;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const r = await pool.query<{ total: number; upcoming: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE seating_end > now() + interval '1 day')::int AS upcoming
         FROM events`,
    );
    const { total, upcoming } = r.rows[0];
    const jan = await pool.query(`SELECT 1 FROM settings WHERE key = 'demoJanuary'`);
    if (total > 0 && !jan.rowCount) {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await addJanuary(c);
        await c.query("COMMIT");
        console.log("demo:refresh — добавлены примеры на январь");
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    }
    const v = await pool.query<{ value: string }>(`SELECT value FROM settings WHERE key = 'demoSeedVersion'`);
    if (total > 0 && upcoming >= 4 && v.rows[0]?.value === SEED_VERSION) {
      console.log(`demo:refresh — актуально (впереди матчей: ${upcoming})`);
      return;
    }
    // Бар уже внёс своё: событие или фото. Стирать нельзя, даже если примеры устарели
    const own = await pool.query(
      `SELECT 1 FROM events WHERE NOT is_demo OR poster_url LIKE '/uploads/%'
       UNION ALL SELECT 1 FROM tournaments WHERE poster_url LIKE '/uploads/%'
       UNION ALL SELECT 1 FROM menu_items WHERE photo_url LIKE '/uploads/%' LIMIT 1`,
    );
    if (own.rowCount) {
      console.log("demo:refresh — пропущено: в базе есть события или фото бара");
      return;
    }
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await seed(c);
      await c.query("COMMIT");
      console.log("demo:refresh — демоданные загружены заново");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

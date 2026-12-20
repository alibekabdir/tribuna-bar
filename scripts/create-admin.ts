import "./env";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";

// Создание управляющего: npm run admin:create -- <логин> "<Имя>"
// Пароль запрашивается интерактивно и не попадает в историю команд.
async function main() {
  const [login, name] = process.argv.slice(2);
  if (!login) {
    console.log('Использование: npm run admin:create -- <логин> "<Имя>"');
    process.exit(1);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const password = (await rl.question("Пароль (не короче 10 символов): ")).trim();
  rl.close();
  if (password.length < 10) throw new Error("Пароль слишком короткий");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(
    `INSERT INTO staff (login, name, password_hash, roles) VALUES ($1, $2, $3, '{manager}')
     ON CONFLICT (login) DO UPDATE SET password_hash = EXCLUDED.password_hash, roles = '{manager}', active = true`,
    [login, name || login, await bcrypt.hash(password, 11)],
  );
  await pool.end();
  console.log(`Управляющий «${login}» создан.`);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

import fs from "node:fs";
// Загружаем переменные окружения для CLI-скриптов (.env.local приоритетнее .env)
for (const f of [".env.local", ".env"]) {
  if (fs.existsSync(f)) process.loadEnvFile(f);
}

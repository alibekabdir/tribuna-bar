import crypto from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { q } from "./db";
import { badRequest } from "./errors";

/** Старые файлы с диска. Новые фото хранятся в таблице uploads и попадают в резервную копию базы. */
export function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
}

/** Больше телефону не нужно: на самых чётких экранах баннер занимает около 1450×2300 точек. */
const MAX_SIDE = 2400;

/** Поворачивает снимок с телефона, убирает геометку, уменьшает и сохраняет. Размер пишется в имя: по нему сайт выбирает вид баннера. */
export async function storeImage(buf: Buffer) {
  let out;
  try {
    const img = sharp(buf, { limitInputPixels: 60_000_000 });
    const { format } = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) throw new Error("format");
    out = await img.rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw badRequest("Не получилось прочитать фото. Нужен файл JPEG, PNG или WebP до 60 мегапикселей");
  }
  const { width, height } = out.info;
  const name = `${crypto.randomBytes(12).toString("hex")}-${width}x${height}.webp`;
  await q(`INSERT INTO uploads (name, type, data) VALUES ($1, 'image/webp', $2)`, [name, out.data]);
  return { url: `/uploads/${name}`, width, height };
}

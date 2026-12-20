import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { adminRoute } from "@/lib/http";
import { badRequest } from "@/lib/errors";
import { uploadDir, IMAGE_TYPES, imageSize } from "@/lib/uploads";

const MAX = 10 * 1024 * 1024;

export async function POST(req: Request) {
  return adminRoute(["marketer", "menu_editor"], async () => {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw badRequest("Нет файла");
    if (file.size > MAX) throw badRequest("Файл больше 10 МБ");
    const type = IMAGE_TYPES[file.type];
    const buf = Buffer.from(await file.arrayBuffer());
    if (!type || !type.magic(buf)) throw badRequest("Нужен JPEG, PNG или WebP");
    const name = `${new Date().toISOString().slice(0, 7)}/${crypto.randomBytes(12).toString("hex")}.${type.ext}`;
    const full = path.join(uploadDir(), name);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buf);
    const size = imageSize(buf);
    return { url: `/uploads/${name}`, width: size?.width ?? null, height: size?.height ?? null };
  });
}

import { badRequest } from "@/lib/errors";
import { adminRoute } from "@/lib/http";
import { storeImage } from "@/lib/uploads";

const MAX = 15 * 1024 * 1024;

export async function POST(req: Request) {
  return adminRoute(["marketer", "menu_editor"], async () => {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) throw badRequest("Нет файла");
    if (file.size > MAX) throw badRequest("Файл больше 15 МБ");
    return storeImage(Buffer.from(await file.arrayBuffer()));
  });
}

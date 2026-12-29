import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { getPool, q1 } from "./helpers";
import { isWide } from "@/lib/photo";
import { storeImage } from "@/lib/uploads";
import { GET } from "@/app/uploads/[...path]/route";

const photo = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#1b4f2e" } });
afterAll(() => getPool().end());

describe("фото из панели", () => {
  it("большое фото уменьшается, хранится в базе и отдаётся по ссылке", async () => {
    const r = await storeImage(await photo(4000, 3000).jpeg().toBuffer());
    expect([r.width, r.height]).toEqual([2400, 1800]);
    expect(isWide(r.url)).toBe(true);
    const name = r.url.split("/").pop()!;
    const res = await GET(new Request("http://x"), { params: Promise.resolve({ path: [name] }) });
    expect(res.status).toBe(200);
    expect((await sharp(Buffer.from(await res.arrayBuffer())).metadata()).width).toBe(2400);
  });
  it("снимок с телефона поворачивается, геометка и модель удаляются, маленькое не растягивается", async () => {
    const r = await storeImage(await photo(800, 600).withExif({ IFD0: { Model: "Phone" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer());
    expect([r.width, r.height]).toEqual([600, 800]);
    expect(isWide(r.url)).toBe(false);
    const f = await q1<{ data: Buffer }>(`SELECT data FROM uploads WHERE name = $1`, [r.url.split("/").pop()]);
    expect((await sharp(f!.data).metadata()).exif).toBeUndefined();
  });
  it("не картинка и SVG отклоняются", async () => {
    await expect(storeImage(Buffer.from("<html>"))).rejects.toMatchObject({ status: 400 });
    await expect(storeImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'))).rejects.toMatchObject({ status: 400 });
  });
});

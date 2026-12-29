import fs from "node:fs/promises";
import path from "node:path";
import { q1 } from "@/lib/db";
import { uploadDir } from "@/lib/uploads";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  if (parts.some((p) => !/^[A-Za-z0-9._-]+$/.test(p) || p.startsWith("."))) return new Response("Not found", { status: 404 });
  if (parts.length === 1) {
    const f = await q1<{ type: string; data: Buffer }>(`SELECT type, data FROM uploads WHERE name = $1`, [parts[0]]);
    if (f) return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  }
  const root = uploadDir();
  const full = path.resolve(root, ...parts);
  if (!full.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });
  const ext = full.split(".").pop() ?? "";
  if (!TYPES[ext]) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(full);
    return new Response(data, { headers: { "Content-Type": TYPES[ext], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

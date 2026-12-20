import { z } from "zod";
import { track } from "@/lib/analytics";
import { guestKeys, route, readJson } from "@/lib/http";
import { q1 } from "@/lib/db";

const Body = z.object({ eventId: z.number().int().positive(), type: z.enum(["view", "seat_select_start"]) });

export async function POST(req: Request) {
  return route(async () => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) return { ok: false };
    const ev = await q1(`SELECT 1 FROM events WHERE id = $1 AND status <> 'draft'`, [parsed.data.eventId]);
    if (!ev) return { ok: false };
    const { visitor, source } = await guestKeys();
    await track(undefined, { ...parsed.data, visitor, source });
    return { ok: true };
  });
}

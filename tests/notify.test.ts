import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eventId, getPool, resetDemo, seat } from "./helpers";
import { confirmHold, createHold, getBookingByToken } from "@/lib/booking";
import { bookingNoticeLink, sendBookingNotice } from "@/lib/notify";

async function book() {
  const h = await createHold({ eventId: await eventId("demo-navi-spirit"), seatIds: [await seat(2, 4)], guests: 1, ownerKey: "owner-notify" });
  return confirmHold({ holdId: h.holdId, ownerKey: "owner-notify", contact: { name: "Гость & Ко", phone: "87000000002" }, idempotencyKey: "notify-key-1" });
}
beforeEach(resetDemo);
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
afterAll(() => getPool().end());

describe("бронь в WhatsApp бара", () => {
  it("без ключей: ссылка на номер бара со всеми данными, автоотправки нет", async () => {
    vi.stubEnv("BOOKING_WHATSAPP", "8 700 000 00 09");
    const b = (await getBookingByToken((await book()).token))!;
    const u = new URL(bookingNoticeLink(b)!);
    expect(u.pathname).toBe("/77000000009");
    const t = u.searchParams.get("text")!;
    for (const x of [b.code, "Гость & Ко", "+7 700 000 00 02", b.event.title, "ряд 2, место 4"]) expect(t).toContain(x);
    expect(await sendBookingNotice(b.token)).toBe(false);
  });
  it("номер не задан: ссылки нет", async () => {
    vi.stubEnv("BOOKING_WHATSAPP", "");
    expect(bookingNoticeLink((await getBookingByToken((await book()).token))!)).toBeNull();
  });
  it("с ключами: уходит один раз, после сбоя можно повторить", async () => {
    vi.stubEnv("BOOKING_WHATSAPP", "87000000009");
    vi.stubEnv("WHATSAPP_TOKEN", "test");
    vi.stubEnv("WHATSAPP_PHONE_ID", "1");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 500 })).mockImplementation(async () => new Response("{}"));
    vi.stubGlobal("fetch", f);
    const { token } = await book();
    expect(bookingNoticeLink((await getBookingByToken(token))!)).toBeNull();
    expect(await sendBookingNotice(token)).toBe(false);
    expect(await sendBookingNotice(token)).toBe(true);
    expect(await sendBookingNotice(token)).toBe(false);
    expect(f).toHaveBeenCalledTimes(2);
    const body = JSON.parse(f.mock.calls[1][1].body);
    expect(body.to).toBe("77000000009");
    expect(body.template.components[0].parameters).toHaveLength(7);
  });
});

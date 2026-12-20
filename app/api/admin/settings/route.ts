import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { saveSettings, getSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { hasRole, staffActor } from "@/lib/auth";
import { badRequest, forbidden } from "@/lib/errors";

const Body = z
  .object({
    barName: z.string().max(60),
    confirmationMode: z.enum(["auto", "manual"]),
    holdMinutes: z.number().int().min(2).max(30),
    maxGroup: z.number().int().min(1).max(60),
    address: z.string().max(200),
    addressNote: z.string().max(200),
    schedule: z.string().max(200),
    phone: z.string().max(30),
    whatsapp: z.string().regex(/^\d{0,15}$/, "WhatsApp: только цифры номера"),
    instagram: z.string().regex(/^[A-Za-z0-9._]{0,30}$/, "Instagram: логин без @"),
    twoGisUrl: z.string().max(500),
    parking: z.string().max(500),
    routeSteps: z.array(z.object({ text: z.string().max(300), photo: z.string().max(300).optional() })).max(10),
    entrancePhoto: z.string().max(300).optional(),
    hallPhotos: z.array(z.string().max(300)).max(12),
    manualReplyNote: z.string().max(300),
    rulesText: z.string().max(4000),
    privacyText: z.string().max(4000),
  })
  .partial();

const BOOKING_KEYS = ["confirmationMode", "holdMinutes", "maxGroup"];

export async function PATCH(req: Request) {
  return adminRoute(["marketer"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Проверьте поля");
    // Правила брони меняет только управляющий
    if (Object.keys(parsed.data).some((k) => BOOKING_KEYS.includes(k)) && !hasRole(u, "manager") && !u.roles.includes("manager"))
      throw forbidden("Правила брони меняет управляющий");
    await saveSettings(parsed.data);
    await audit(undefined, staffActor(u), "settings.update", "settings", null, { keys: Object.keys(parsed.data) });
    return getSettings();
  });
}

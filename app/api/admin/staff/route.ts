import { z } from "zod";
import { adminRoute, readJson } from "@/lib/http";
import { q, q1 } from "@/lib/db";
import { badRequest, isPgCode } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { hashPassword, staffActor, ROLES } from "@/lib/auth";

const RoleEnum = z.enum(Object.keys(ROLES) as [keyof typeof ROLES, ...(keyof typeof ROLES)[]]);
const Body = z.object({
  id: z.number().int().optional(),
  login: z.string().regex(/^[a-zA-Z0-9._-]{3,40}$/, "Логин: латиница, цифры, точка, дефис"),
  name: z.string().min(2).max(80),
  roles: z.array(RoleEnum).min(1),
  active: z.boolean(),
  password: z.string().min(10, "Пароль — не короче 10 символов").max(200).optional(),
});

export async function POST(req: Request) {
  return adminRoute(["manager"], async (u) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Проверьте поля");
    const d = parsed.data;
    if (d.id === u.id && (!d.active || !d.roles.includes("manager"))) throw badRequest("Нельзя снять с себя роль управляющего или отключить себя");
    try {
      let id = d.id;
      if (id) {
        await q(`UPDATE staff SET login=$2, name=$3, roles=$4, active=$5 WHERE id=$1`, [id, d.login, d.name, d.roles, d.active]);
        if (d.password) await q(`UPDATE staff SET password_hash=$2 WHERE id=$1`, [id, await hashPassword(d.password)]);
        if (!d.active || d.password) await q(`DELETE FROM staff_sessions WHERE staff_id = $1`, [id]);
      } else {
        if (!d.password) throw badRequest("Задайте пароль");
        id = (await q1<{ id: number }>(`INSERT INTO staff (login, name, roles, active, password_hash) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [d.login, d.name, d.roles, d.active, await hashPassword(d.password)]))!.id;
      }
      await audit(undefined, staffActor(u), d.id ? "staff.update" : "staff.create", "staff", id, { login: d.login, roles: d.roles, active: d.active, passwordChanged: !!d.password });
      return { id };
    } catch (e) {
      if (isPgCode(e, "23505")) throw badRequest("Такой логин уже есть");
      throw e;
    }
  });
}

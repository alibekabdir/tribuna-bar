import { q, type Db } from "./db";
import type { Actor } from "./booking";

export async function audit(
  db: Db | undefined,
  actor: Actor,
  action: string,
  entity: string,
  entityId: string | number | null,
  data: Record<string, unknown> = {},
) {
  await q(
    `INSERT INTO audit_log (staff_id, actor, action, entity, entity_id, data) VALUES ($1,$2,$3,$4,$5,$6)`,
    [
      actor.kind === "staff" ? actor.id : null,
      actor.kind === "staff" ? `staff:${actor.login}` : actor.kind,
      action,
      entity,
      entityId === null ? null : String(entityId),
      JSON.stringify(data),
    ],
    db,
  );
}

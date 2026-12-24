import "server-only";
import { type Db, sql } from "./db";

export type AuditActor = { id: string; email: string } | null;
export const audit = (db: Db, actor: AuditActor, action: string, entity: string, entityId: string | null, detail: Record<string, unknown> = {}) =>
  db.run(sql`INSERT INTO audit_logs (actor_id, actor_email, action, entity, entity_id, detail)
             VALUES (${actor?.id ?? null}, ${actor?.email ?? "system"}, ${action}, ${entity}, ${entityId}, ${JSON.stringify(detail)}::jsonb)`);
export const notify = (db: Db, userId: string, title: string, body: string, href: string | null = null) =>
  db.run(sql`INSERT INTO notifications (user_id, title, body, href) VALUES (${userId}, ${title}, ${body}, ${href})`);

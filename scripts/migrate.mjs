import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnv, ownerClient, root } from "./lib.mjs";

/** Applies pending SQL files in order, then makes sure the restricted application role exists. */
export async function migrate(log = console.log) {
  const db = await ownerClient();
  try {
    await db.query("SELECT pg_advisory_lock(7245)");
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await db.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
    for (const name of readdirSync(join(root, "db/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await db.query("BEGIN");
      try {
        await db.query(readFileSync(join(root, "db/migrations", name), "utf8"));
        await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await db.query("COMMIT");
        log(`applied ${name}`);
      } catch (e) {
        await db.query("ROLLBACK");
        throw new Error(`${name}: ${e.message}`);
      }
    }
    await ensureAppRole(db);
  } finally {
    await db.end();
  }
}

async function ensureAppRole(db) {
  const { DATABASE_URL, DATABASE_ADMIN_URL } = process.env;
  if (DATABASE_ADMIN_URL && DATABASE_URL) {
    const app = new URL(DATABASE_URL);
    const role = decodeURIComponent(app.username).split(".")[0];
    const owner = (await db.query("SELECT current_user AS u")).rows[0].u;
    if (role !== owner) {
      const ident = db.escapeIdentifier(role);
      const pass = db.escapeLiteral(decodeURIComponent(app.password));
      const exists = (await db.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role])).rowCount;
      await db.query(`${exists ? "ALTER" : "CREATE"} ROLE ${ident} LOGIN PASSWORD ${pass}`);
      await db.query(`GRANT USAGE ON SCHEMA public TO ${ident}`);
      await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ident}`);
      await db.query(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${ident}`);
      await db.query(`REVOKE UPDATE, DELETE ON audit_logs FROM ${ident}`);
      await db.query(`REVOKE ALL ON schema_migrations FROM ${ident}`);
    }
  }
}

if (process.argv[1]?.endsWith("migrate.mjs")) {
  loadEnv();
  await migrate();
  console.log("database is up to date");
}

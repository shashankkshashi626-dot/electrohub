import { existsSync } from "node:fs";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { root } from "./lib.mjs";

/** Runs a private PostgreSQL inside .data/, so nothing has to be installed on the machine. */
export async function startLocalDb({ dir = ".data/postgres", port = 54329, password = "local-dev-owner" } = {}) {
  const databaseDir = join(root, dir);
  const server = new EmbeddedPostgres({
    databaseDir, port, user: "owner", password, persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C", "--lc-messages=C"],
    createPostgresUser: process.getuid?.() === 0,
    onLog: (m) => { if (process.env.DEBUG_DB) console.log(m); }, onError: (e) => { if (process.env.DEBUG_DB) console.error(e); },
  });
  if (!existsSync(join(databaseDir, "PG_VERSION"))) await server.initialise();
  await server.start();
  await server.createDatabase("electrohub").catch(() => {});
  return server;
}

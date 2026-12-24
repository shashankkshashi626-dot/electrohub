// npm run local: starts a private PostgreSQL, applies migrations and seed data, then runs the dev server.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnv, root } from "./lib.mjs";

const envPath = join(root, ".env");
if (!existsSync(envPath)) {
  const secret = () => randomBytes(32).toString("hex");
  writeFileSync(envPath, [
    "# Created by npm run local. See .env.example for every option.",
    "APP_URL=http://localhost:3000",
    "ADMIN_URL=http://admin.localhost:3000",
    "SELLER_URL=http://seller.localhost:3000",
    `DATABASE_ADMIN_URL=postgres://owner:local-dev-owner@127.0.0.1:54329/electrohub`,
    `DATABASE_URL=postgres://electrohub_app:${randomBytes(12).toString("hex")}@127.0.0.1:54329/electrohub`,
    `APP_ENCRYPTION_KEY=${secret()}`,
    `CRON_SECRET=${secret()}`,
    "",
  ].join("\n"));
  console.log("created .env with fresh local secrets");
}
loadEnv();
const { startLocalDb } = await import("./local-db.mjs");
const db = await startLocalDb().catch(() => {
  console.error("PostgreSQL could not start. Another copy may be running on port 54329: close it and try again. For details run with DEBUG_DB=1.");
  process.exit(1);
});
console.log("PostgreSQL is running on port 54329 (data in .data/postgres)");
const { migrate } = await import("./migrate.mjs");
const { seed } = await import("./seed.mjs");
await migrate();
await seed();
if (process.env.ADMIN_URL && process.env.SELLER_URL) console.log(`Shop: ${process.env.APP_URL}\nAdmin: ${process.env.ADMIN_URL}\nSellers: ${process.env.SELLER_URL}`);
const mode = process.argv[2] === "start" ? "start" : "dev";
const next = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), mode, "-p", process.env.PORT ?? "3000"], { cwd: root, stdio: "inherit", env: process.env });
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  next.kill();
  await db.stop().catch(() => {});
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", stop);

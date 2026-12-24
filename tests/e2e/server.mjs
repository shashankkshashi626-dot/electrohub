import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { root } from "../../scripts/lib.mjs";

const port = 54332;
rmSync(join(root, ".data/e2e-postgres"), { recursive: true, force: true });
mkdirSync(join(root, ".data"), { recursive: true });
Object.assign(process.env, {
  DATABASE_ADMIN_URL: `postgres://owner:local-dev-owner@127.0.0.1:${port}/electrohub`, DATABASE_URL: `postgres://electrohub_app:e2epass@127.0.0.1:${port}/electrohub`,
  APP_ENCRYPTION_KEY: "cd".repeat(32), APP_URL: "http://localhost:3100", ADMIN_URL: "", SELLER_URL: "", UPLOAD_DIR: ".data/e2e-uploads", MAIL_TO_CONSOLE: "true", CRON_SECRET: "e2e", RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "", SMTP_URL: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
});
const { startLocalDb } = await import("../../scripts/local-db.mjs");
const db = await startLocalDb({ dir: ".data/e2e-postgres", port });
await (await import("../../scripts/migrate.mjs")).migrate();
await (await import("../../scripts/seed.mjs")).seed();
await new Promise((ok) => spawn(process.execPath, ["scripts/create-admin.mjs", "admin@e2e.example"], { cwd: root, stdio: "inherit", env: { ...process.env, ADMIN_PASSWORD: "administrator-pass" } }).on("exit", ok));
const next = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "start", "-p", "3100"], { cwd: root, env: process.env });
// Messages that would be emailed are printed by the app. The tests read links from this file.
const log = createWriteStream(join(root, ".data/e2e.log"));
next.stdout.pipe(log); next.stderr.pipe(log);
const stop = async () => { next.kill(); await db.stop().catch(() => {}); process.exit(0); };
process.on("SIGTERM", stop); process.on("SIGINT", stop);

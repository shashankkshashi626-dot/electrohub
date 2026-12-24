import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { root } from "../../scripts/lib.mjs";

const port = 54332;
// A stand-in for online file storage. Like the real ones, it refuses an upload that does not say how large it is.
const stored = new Map();
const storage = createServer((q, r) => {
  const parts = [];
  q.on("data", (d) => parts.push(d));
  q.on("end", () => {
    const end = (code, body) => { r.statusCode = code; r.end(body); };
    if (!q.headers.authorization?.startsWith("AWS4-HMAC-SHA256")) return end(403);
    if (q.method === "PUT") { if (!q.headers["content-length"]) return end(501); stored.set(q.url, Buffer.concat(parts)); return end(200); }
    if (q.method === "DELETE") { stored.delete(q.url); return end(204); }
    return stored.has(q.url) ? end(200, stored.get(q.url)) : end(404);
  });
});
await new Promise((ok) => storage.listen(0, "127.0.0.1", ok));
rmSync(join(root, ".data/e2e-postgres"), { recursive: true, force: true });
mkdirSync(join(root, ".data"), { recursive: true });
Object.assign(process.env, {
  DATABASE_ADMIN_URL: `postgres://owner:local-dev-owner@127.0.0.1:${port}/electrohub`, DATABASE_URL: `postgres://electrohub_app:e2epass@127.0.0.1:${port}/electrohub`,
  APP_ENCRYPTION_KEY: "cd".repeat(32), APP_URL: "http://localhost:3100", ADMIN_URL: "", SELLER_URL: "", UPLOAD_DIR: ".data/e2e-uploads", S3_ENDPOINT: `http://127.0.0.1:${storage.address().port}`, S3_REGION: "test", S3_BUCKET: "files", S3_ACCESS_KEY_ID: "test", S3_SECRET_ACCESS_KEY: "test", MAIL_TO_CONSOLE: "true", CRON_SECRET: "e2e", RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "", SMTP_URL: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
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
const stop = async () => { next.kill(); storage.close(); await db.stop().catch(() => {}); process.exit(0); };
process.on("SIGTERM", stop); process.on("SIGINT", stop);

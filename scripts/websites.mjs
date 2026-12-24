// npm run websites: runs the three saved websites together. Starts the database too, unless the main project already did.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { loadEnv, root } from "./lib.mjs";
import { addressOf, WEBSITES } from "./save-websites.mjs";

const missing = WEBSITES.filter((w) => !existsSync(join(root, "websites", w.folder, "package.json")));
if (missing.length) { console.error("The website folders are missing. Run this first: npm run websites:save"); process.exit(1); }

// Each website reads its own .env. Only the keys of connected services come from the main project, so they are entered once.
const clean = { ...process.env };
loadEnv();
for (const [k, v] of Object.entries(process.env)) if (v && /^(GOOGLE|RAZORPAY|SMTP|MAIL|S3)_/.test(k)) clean[k] = v;
const running = await new Promise((done) => {
  const s = connect(54329, "127.0.0.1", () => { s.destroy(); done(true); });
  s.on("error", () => done(false));
});
let db = null;
if (!running) {
  db = await (await import("./local-db.mjs")).startLocalDb();
  await (await import("./migrate.mjs")).migrate();
}
const next = join(root, "node_modules/next/dist/bin/next");
const children = WEBSITES.map((w) => spawn(process.execPath, [next, "dev", "-p", String(w.port)], { cwd: join(root, "websites", w.folder), stdio: "inherit", env: clean }));
for (const w of WEBSITES) console.log(`${w.title}: ${addressOf(w)}`);
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  await db?.stop().catch(() => {});
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const c of children) c.on("exit", stop);

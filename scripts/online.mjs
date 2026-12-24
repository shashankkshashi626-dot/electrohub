// npm run online: prepares the hosted database and file storage, then writes .env.vercel to paste into Vercel.
// The first run creates .env.online with blanks to fill in. Safe to run again: it only adds what is missing.
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AwsClient } from "aws4fetch";
import { loadEnv, root } from "./lib.mjs";

const file = join(root, ".env.online"), secret = (n) => randomBytes(n).toString("hex");
if (!existsSync(file)) {
  writeFileSync(file, `# Private settings for the public website. Never share this file. Git ignores it.

# 1. Neon: Connect > turn "Connection pooling" OFF > copy the address that starts with postgresql://
NEON_URL=

# 2. Neon: create a private bucket named ohmnest, then Connect > Storage > copy the lines that start with AWS_ and paste them here

S3_BUCKET=ohmnest

# 3. The three website addresses on Vercel, and the email for the owner login
APP_URL=https://ohmnest.vercel.app
ADMIN_URL=https://ohmnest-admin.vercel.app
SELLER_URL=https://ohmnest-seller.vercel.app
ADMIN_EMAIL=

# Made for you. Do not change these after the first run.
APP_DB_PASSWORD=${secret(24)}
APP_ENCRYPTION_KEY=${secret(32)}
CRON_SECRET=${secret(32)}
`);
  console.log("Created .env.online. Fill in the blanks, save it, then run this again: npm run online");
  process.exit(0);
}

const stop = (message) => { console.error(message); process.exit(1); };
loadEnv(".env.online");
const env = process.env;
// Neon's names for the storage settings. Any other S3-compatible service can use the S3_ names directly.
const storage = { S3_ENDPOINT: "AWS_ENDPOINT_URL_S3", S3_REGION: "AWS_REGION", S3_ACCESS_KEY_ID: "AWS_ACCESS_KEY_ID", S3_SECRET_ACCESS_KEY: "AWS_SECRET_ACCESS_KEY" };
for (const [ours, neon] of Object.entries(storage)) env[ours] ||= env[neon] ?? "";
const missing = ["NEON_URL", ...Object.keys(storage), "S3_BUCKET", "APP_URL", "ADMIN_URL", "SELLER_URL", "ADMIN_EMAIL", "APP_DB_PASSWORD", "APP_ENCRYPTION_KEY", "CRON_SECRET"].filter((k) => !env[k]);
if (missing.length) stop(`Still blank in .env.online: ${missing.map((k) => storage[k] ?? k).join(", ")}`);
if (!URL.canParse(env.NEON_URL) || !/^postgres(ql)?:$/.test(new URL(env.NEON_URL).protocol)) stop("NEON_URL must be the address that starts with postgresql://");

// Setup uses the direct address. The website uses the pooled one, with a restricted login.
const owner = new URL(env.NEON_URL);
owner.hostname = owner.hostname.replace("-pooler.", ".");
if (!owner.searchParams.has("sslmode")) owner.searchParams.set("sslmode", "require");
const app = new URL(owner);
app.username = "electrohub_app";
app.password = env.APP_DB_PASSWORD;
if (app.hostname.endsWith(".neon.tech")) app.hostname = app.hostname.replace(/^([^.]+)/, "$1-pooler");
env.DATABASE_ADMIN_URL = owner.toString();
env.DATABASE_URL = app.toString();

console.log("Checking file storage...");
const files = new AwsClient({ accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, region: env.S3_REGION, service: "s3" });
const object = `${env.S3_ENDPOINT.replace(/\/$/, "")}/${env.S3_BUCKET}/setup-check-${randomUUID()}`;
const put = await files.fetch(object, { method: "PUT", body: "ok" }).catch((e) => stop(`File storage could not be reached: ${e.message}`));
if (!put.ok) stop(`File storage refused the test file (status ${put.status}). ${put.status === 404 ? `Check that a bucket named ${env.S3_BUCKET} exists.` : "Check that the keys were copied whole and can read and write."}`);
const back = await files.fetch(object);
if ((await back.text()) !== "ok") stop(`File storage saved the test file but could not read it back (status ${back.status}). The keys need permission to read.`);
await files.fetch(object, { method: "DELETE" });

console.log("Setting up the database...");
const { migrate } = await import("./migrate.mjs");
const { seed } = await import("./seed.mjs");
await migrate();
await seed();
if (spawnSync(process.execPath, [join(root, "scripts/create-admin.mjs"), env.ADMIN_EMAIL], { stdio: "inherit", env }).status) stop("The owner login was not created. Run this again.");

// Google, Razorpay and email keys come from .env. The owner's database address is left out on purpose.
loadEnv();
const names = ["APP_URL", "ADMIN_URL", "SELLER_URL", "DATABASE_URL", "APP_ENCRYPTION_KEY", "CRON_SECRET", "S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY",
  "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "RAZORPAY_LIVE", "SMTP_URL", "MAIL_FROM"].filter((k) => env[k]);
writeFileSync(join(root, ".env.vercel"), [...names.map((k) => `${k}=${/[\s#"]/.test(env[k]) ? `'${env[k]}'` : env[k]}`), "DATABASE_POOL_SIZE=3", ""].join("\n"));
console.log("Done. Copy everything in .env.vercel into Vercel > Environment Variables.");

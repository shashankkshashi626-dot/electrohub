import { rmSync } from "node:fs";
import { join } from "node:path";

/** Starts a throwaway PostgreSQL with the real migrations, restricted role and seed data. */
export default async function setup() {
  const port = 54331, dir = ".data/test-postgres";
  rmSync(join(process.cwd(), dir), { recursive: true, force: true });
  Object.assign(process.env, {
    DATABASE_ADMIN_URL: `postgres://owner:local-dev-owner@127.0.0.1:${port}/electrohub`, DATABASE_URL: `postgres://electrohub_app:testpass@127.0.0.1:${port}/electrohub`,
    APP_ENCRYPTION_KEY: "ab".repeat(32), APP_URL: "http://localhost:3100", UPLOAD_DIR: ".data/test-uploads", RAZORPAY_KEY_ID: "rzp_test_unit", RAZORPAY_KEY_SECRET: "unit-secret", RAZORPAY_WEBHOOK_SECRET: "hook-secret",
  });
  const { startLocalDb } = await import("../scripts/local-db.mjs");
  const db = await startLocalDb({ dir, port });
  const { migrate } = await import("../scripts/migrate.mjs"), { seed } = await import("../scripts/seed.mjs");
  await migrate(() => {});
  await seed(() => {});
  return () => db.stop();
}

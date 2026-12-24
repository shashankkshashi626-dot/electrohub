// npm run admin:create -- you@example.com
// Prompts for a password. An existing account with that email is promoted instead of duplicated.
import { createInterface } from "node:readline/promises";
import { hash } from "@node-rs/argon2";
import { loadEnv, ownerClient } from "./lib.mjs";

loadEnv();
const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Usage: npm run admin:create -- you@example.com");
  process.exit(1);
}
const db = await ownerClient();
const existing = (await db.query("SELECT id FROM users WHERE email = $1", [email])).rows[0];
let id = existing?.id;
if (!id) {
  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question("Choose a password (12 characters or more, shown as you type): ");
    rl.close();
  }
  if (password.length < 12) {
    console.error("The password needs at least 12 characters.");
    await db.end();
    process.exit(1);
  }
  id = (await db.query("INSERT INTO users (email, password_hash, role, email_verified_at) VALUES ($1,$2,'admin',now()) RETURNING id", [email, await hash(password)])).rows[0].id;
  await db.query("INSERT INTO user_profiles (user_id, full_name) VALUES ($1, 'Administrator')", [id]);
} else {
  await db.query("UPDATE users SET role = 'admin', email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1", [id]);
}
await db.query("INSERT INTO audit_logs (actor_email, action, entity, entity_id) VALUES ('command line', 'admin.granted', 'user', $1)", [id]);
await db.end();
console.log(`${email} is now an administrator. Log in at /login, then open /admin.`);

import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { asSystem, type Db, sql } from "./db";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import { UserError } from "./errors";
import { sendMail } from "./mail";
import { audit } from "./audit";

// Verified against when an email is unknown, so response time does not reveal which emails exist.
let decoy: Promise<string> | undefined;

export async function registerUser(input: { name: string; email: string; password: string; phone: string | null }) {
  const passwordHash = await hash(input.password);
  return asSystem(async (db) => {
    const user = await db.maybe<{ id: string }>(sql`INSERT INTO users (email, password_hash) VALUES (${input.email}, ${passwordHash}) ON CONFLICT (email) DO NOTHING RETURNING id`);
    if (!user) throw new UserError("An account with this email already exists. Log in or reset your password.", { email: "This email is already registered." });
    await db.run(sql`INSERT INTO user_profiles (user_id, full_name, phone) VALUES (${user.id}, ${input.name}, ${input.phone})`);
    return user.id;
  });
}
export async function checkPassword(email: string, password: string): Promise<string | null> {
  const user = await asSystem((db) => db.maybe<{ id: string; password_hash: string; status: string }>(sql`SELECT id, password_hash, status FROM users WHERE email = ${email}`));
  decoy ??= hash(randomToken());
  const ok = await verify(user?.password_hash ?? (await decoy), password);
  return ok && user?.status === "active" ? user.id : null;
}
async function issueToken(db: Db, userId: string, purpose: "verify_email" | "reset_password", minutes: number) {
  const token = randomToken();
  await db.run(sql`DELETE FROM auth_tokens WHERE user_id = ${userId} AND purpose = ${purpose}`);
  await db.run(sql`INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at) VALUES (${sha256(token)}, ${userId}, ${purpose}, now() + make_interval(mins => ${minutes}))`);
  return token;
}
const consume = (db: Db, token: string, purpose: string) => db.maybe<{ user_id: string }>(sql`
  UPDATE auth_tokens SET used_at = now() WHERE token_hash = ${sha256(token)} AND purpose = ${purpose} AND used_at IS NULL AND expires_at > now() RETURNING user_id`);

export async function sendVerification(userId: string) {
  const { token, email } = await asSystem(async (db) => ({
    token: await issueToken(db, userId, "verify_email", 60 * 24),
    email: (await db.one<{ email: string }>(sql`SELECT email FROM users WHERE id = ${userId}`)).email,
  }));
  return sendMail(email, "Confirm your email for Ohmnest", `Open this link to confirm your email address. It works for 24 hours.\n\n${env.appUrl}/verify-email?token=${token}\n\nIf you did not create an Ohmnest account, you can ignore this message.`);
}
export const verifyEmail = (token: string) => asSystem(async (db) => {
  const t = await consume(db, token, "verify_email");
  if (t) await db.run(sql`UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = ${t.user_id}`);
  return !!t;
});
export async function requestReset(email: string) {
  const token = await asSystem(async (db) => {
    const u = await db.maybe<{ id: string }>(sql`SELECT id FROM users WHERE email = ${email} AND status = 'active'`);
    return u && issueToken(db, u.id, "reset_password", 30);
  });
  if (token) await sendMail(email, "Reset your Ohmnest password", `Open this link to choose a new password. It works for 30 minutes and only once.\n\n${env.appUrl}/reset-password?token=${token}\n\nIf you did not ask for this, your password has not changed.`);
}
/** Ends every session, so a stolen one stops working. */
export async function resetPassword(token: string, password: string) {
  const passwordHash = await hash(password);
  return asSystem(async (db) => {
    const t = await consume(db, token, "reset_password");
    if (!t) throw new UserError("This link has expired or was already used. Ask for a new one.");
    await db.run(sql`UPDATE users SET password_hash = ${passwordHash}, email_verified_at = coalesce(email_verified_at, now()) WHERE id = ${t.user_id}`);
    await db.run(sql`DELETE FROM sessions WHERE user_id = ${t.user_id}`);
    await audit(db, null, "password.reset", "user", t.user_id);
  });
}
export async function changePassword(userId: string, email: string, current: string, next: string) {
  if ((await checkPassword(email, current)) !== userId) throw new UserError("Your current password is not correct.", { current: "This password is not correct." });
  const passwordHash = await hash(next);
  await asSystem(async (db) => {
    await db.run(sql`UPDATE users SET password_hash = ${passwordHash} WHERE id = ${userId}`);
    await db.run(sql`DELETE FROM sessions WHERE user_id = ${userId}`);
    await audit(db, { id: userId, email }, "password.changed", "user", userId);
  });
}

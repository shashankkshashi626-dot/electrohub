"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { changePassword, checkPassword, registerUser, requestReset, resetPassword, sendVerification } from "@/server/auth";
import { asActor, asSystem, sql } from "@/server/db";
import { UserError } from "@/server/errors";
import { limit } from "@/server/rate-limit";
import { createSession, currentActor, destroySession, mergeGuestCart, requireUser, safeNext } from "@/server/session";
import { addressSchema, checked, email, gstin, id, optional, optionalPhone, password, text } from "@/lib/schemas";

const enter = (userId: string) => asSystem(async (db) => { await createSession(db, userId); await mergeGuestCart(db, userId); });

export async function register(_: FormState, fd: FormData) {
  return run(fd, z.object({ name: text("your name", 120), email, phone: optionalPhone, password, next: z.string().optional() }), async (d) => {
    await limit("register", 10, 3600);
    const userId = await registerUser(d);
    await sendVerification(userId);
    await enter(userId);
    redirect(safeNext(d.next));
  });
}
export async function login(_: FormState, fd: FormData) {
  return run(fd, z.object({ email, password: z.string().min(1, "Enter your password.").max(200), next: z.string().optional() }), async (d) => {
    await limit("login-ip", 50, 900);
    await limit("login", 8, 900, d.email);
    const userId = await checkPassword(d.email, d.password);
    if (!userId) throw new UserError("The email or password is not correct.");
    await enter(userId);
    redirect(safeNext(d.next));
  });
}
/** Login for the administrator and seller sites. The account type is checked only after the password, so nothing is revealed. */
export async function portalLogin(_: FormState, fd: FormData) {
  return run(fd, z.object({ email, password: z.string().min(1, "Enter your password.").max(200), next: z.string().optional(), site: z.enum(["admin", "seller"]) }), async (d) => {
    await limit("login-ip", 50, 900);
    await limit("login", 8, 900, d.email);
    const userId = await checkPassword(d.email, d.password);
    if (!userId) throw new UserError("The email or password is not correct.");
    const u = await asSystem((db) => db.one<{ role: string; seller: boolean }>(sql`SELECT role, EXISTS (SELECT 1 FROM sellers WHERE user_id = ${userId}) AS seller FROM users WHERE id = ${userId}`));
    if (d.site === "admin" && u.role !== "admin") throw new UserError("This is not an administrator account.");
    if (d.site === "seller" && !u.seller) throw new UserError("This account has no seller profile. Apply to sell on Ohmnest first.");
    await destroySession();
    await enter(userId);
    redirect(safeNext(d.next, `/${d.site}`));
  });
}
export async function logout(fd: FormData) { await destroySession(); redirect(safeNext(fd.get("next"), "/")); }
export async function forgot(_: FormState, fd: FormData) {
  return run(fd, z.object({ email }), async (d) => {
    await limit("forgot-ip", 20, 3600);
    await limit("forgot", 5, 3600, d.email);
    await requestReset(d.email);
    return "If an account uses this email, a reset link is on its way. It works for 30 minutes.";
  });
}
export async function reset(_: FormState, fd: FormData) {
  return run(fd, z.object({ token: z.string().min(20).max(100), password }), async (d) => {
    await limit("reset", 20, 3600);
    await resetPassword(d.token, d.password);
    redirect("/login?reset=1");
  });
}
export async function resendVerification(): Promise<FormState> {
  const { user } = await requireUser();
  return run(new FormData(), z.object({}), async () => {
    if (user.verified) return "Your email is already confirmed.";
    await limit("verify", 5, 3600, user.id);
    return (await sendVerification(user.id)) ? "Confirmation email sent." : "This website cannot send email yet, so no message was sent.";
  });
}
export async function saveProfile(_: FormState, fd: FormData) {
  return run(fd, z.object({ name: text("your name", 120), phone: optionalPhone, organisation: optional(160), gstin }), async (d) => {
    const { user } = await requireUser();
    await asActor(await currentActor(), (db) => db.run(sql`UPDATE user_profiles SET full_name = ${d.name}, phone = ${d.phone}, organisation = ${d.organisation}, gstin = ${d.gstin}, updated_at = now() WHERE user_id = ${user.id}`));
    revalidatePath("/account", "layout");
    return "Profile saved.";
  });
}
export async function savePassword(_: FormState, fd: FormData) {
  return run(fd, z.object({ current: z.string().min(1, "Enter your current password."), password }), async (d) => {
    const { user } = await requireUser();
    await limit("password", 10, 3600, user.id);
    await changePassword(user.id, user.email, d.current, d.password);
    await asSystem((db) => createSession(db, user.id));
    return "Password changed. Other devices have been logged out.";
  });
}
export async function logoutEverywhere() {
  const { user } = await requireUser();
  await asSystem((db) => db.run(sql`DELETE FROM sessions WHERE user_id = ${user.id}`));
  redirect("/login");
}
export async function saveAddress(_: FormState, fd: FormData) {
  return run(fd, addressSchema.extend({ id: z.union([z.literal(""), id]).default(""), isDefault: checked }), async (d) => {
    const { user } = await requireUser();
    await asActor(await currentActor(), async (db) => {
      const { n } = await db.one<{ n: number }>(sql`SELECT count(*) AS n FROM addresses WHERE user_id = ${user.id}`);
      if (!d.id && n >= 20) throw new UserError("You can save up to 20 addresses. Delete one first.");
      const def = d.isDefault || n === 0;
      if (def) await db.run(sql`UPDATE addresses SET is_default = false WHERE user_id = ${user.id}`);
      if (d.id) await db.run(sql`UPDATE addresses SET label = ${d.label}, full_name = ${d.fullName}, phone = ${d.phone}, line1 = ${d.line1}, line2 = ${d.line2}, city = ${d.city}, state = ${d.state}, pin = ${d.pin}, is_default = is_default OR ${def} WHERE id = ${d.id} AND user_id = ${user.id}`);
      else await db.run(sql`INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, pin, is_default) VALUES (${user.id}, ${d.label}, ${d.fullName}, ${d.phone}, ${d.line1}, ${d.line2}, ${d.city}, ${d.state}, ${d.pin}, ${def})`);
    });
    revalidatePath("/", "layout");
    redirect("/account/addresses");
  });
}
/** Used by "Deliver to" in the header. The chosen address becomes the default, so checkout starts with it too. */
export async function chooseAddress(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => {
    const { user } = await requireUser();
    await asActor(await currentActor(), async (db) => {
      if (!(await db.run(sql`SELECT 1 FROM addresses WHERE id = ${d.id} AND user_id = ${user.id}`)).rowCount) throw new UserError("This address was deleted. Choose another one.");
      await db.run(sql`UPDATE addresses SET is_default = (id = ${d.id}) WHERE user_id = ${user.id}`);
    });
    revalidatePath("/", "layout");
  });
}
export async function deleteAddress(_: FormState, fd: FormData) {
  return run(fd, z.object({ id }), async (d) => {
    const { user } = await requireUser();
    await asActor(await currentActor(), (db) => db.run(sql`DELETE FROM addresses WHERE id = ${d.id} AND user_id = ${user.id}`));
    revalidatePath("/", "layout");
  });
}
export async function readNotifications() {
  const { user } = await requireUser();
  await asActor(await currentActor(), (db) => db.run(sql`UPDATE notifications SET read_at = now() WHERE user_id = ${user.id} AND read_at IS NULL`));
  revalidatePath("/", "layout");
}
export async function contact(_: FormState, fd: FormData) {
  return run(fd, z.object({ name: text("your name", 120), email, topic: z.enum(["An order", "A product or specification", "Selling on Ohmnest", "Something else"], { error: "Choose a topic." }), message: text("your message", 4000, 10) }), async (d) => {
    await limit("contact", 6, 3600);
    await asSystem((db) => db.run(sql`INSERT INTO contact_messages (name, email, topic, message) VALUES (${d.name}, ${d.email}, ${d.topic}, ${d.message})`));
    return "Message sent. We will reply to the email address you gave.";
  });
}

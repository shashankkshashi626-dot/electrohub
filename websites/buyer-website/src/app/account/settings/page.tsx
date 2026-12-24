import { cookies } from "next/headers";
import Link from "next/link";
import { requireUser } from "@/server/session";
import { logoutEverywhere, resendVerification, savePassword } from "@/actions/account";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata = { title: "Account settings" };
export default async function Page() {
  const { user } = await requireUser(), theme = (await cookies()).get("eh_theme")?.value ?? "light";
  return <><h1>Account settings</h1>
    <section className="panel narrow"><h2>Email</h2><p>{user.email} {user.verified ? <span className="pill good">Confirmed</span> : <span className="pill warn">Not confirmed</span>}</p>{!user.verified && <ActionForm action={resendVerification} className="inline"><Submit small tone="plain">Send confirmation email</Submit></ActionForm>}</section>
    <section className="panel narrow"><h2>Change password</h2><p className="muted" style={{ marginBottom: 12 }}>Signed up with Google? <Link href="/forgot-password">Set a password by email</Link> first.</p><ActionForm action={savePassword} resetOnSuccess><Field name="current" label="Current password" type="password" autoComplete="current-password" /><Field name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters. Other devices will be logged out." /><div><Submit>Change password</Submit></div></ActionForm></section>
    <section className="panel narrow"><h2>Devices</h2><p style={{ marginBottom: 12 }}>End every session, including this one.</p><form action={logoutEverywhere}><button className="btn danger">Log out everywhere</button></form></section>
    <section className="panel narrow"><h2>Appearance</h2><p>Your theme is set to {theme}. Change it at the bottom of any page.</p></section></>;
}

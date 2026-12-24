import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { register } from "@/actions/account";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { GoogleButton } from "@/components/google-button";
import { getSession, safeNext } from "@/server/session";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  return (
    <div className="wrap page"><div className="panel auth stack"><h1>Create an account</h1>
      <GoogleButton next={next} />
      <ActionForm action={register}><Hidden next={next} /><Field name="name" label="Full name" autoComplete="name" /><Field name="email" label="Email" type="email" autoComplete="email" /><Field name="phone" label="Mobile number" type="tel" autoComplete="tel" required={false} /><Field name="password" label="Password" type="password" autoComplete="new-password" minLength={10} hint="At least 10 characters." /><Submit>Create account</Submit></ActionForm>
      <p className="small muted">Read our <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.</p><p>Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></p></div></div>
  );
}

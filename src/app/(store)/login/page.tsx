import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/actions/account";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";
import { GoogleButton } from "@/components/google-button";
import { GOOGLE_ERRORS } from "@/server/google";
import { getSession, safeNext } from "@/server/session";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; google?: string }> }) {
  const sp = await searchParams, next = safeNext(sp.next);
  if (await getSession()) redirect(next);
  const problem = Object.entries(GOOGLE_ERRORS).find(([k]) => k === sp.google)?.[1];
  return (
    <div className="wrap page"><div className="panel auth stack"><h1>Log in</h1>{sp.reset && <p className="notice good">Password changed. Log in with your new password.</p>}
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <GoogleButton next={next} />
      <ActionForm action={login}><Hidden next={next} /><Field name="email" label="Email" type="email" autoComplete="email" /><Field name="password" label="Password" type="password" autoComplete="current-password" /><Submit>Log in</Submit></ActionForm>
      <p><Link href="/forgot-password">Forgot your password?</Link></p><p>New to Ohmnest? <Link href={`/register?next=${encodeURIComponent(next)}`}>Create an account</Link></p></div></div>
  );
}

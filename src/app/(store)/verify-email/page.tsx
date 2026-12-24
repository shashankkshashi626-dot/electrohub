import type { Metadata } from "next";
import Link from "next/link";
import { confirmEmail } from "@/actions/verify";
import { ActionForm, Hidden, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false }, referrer: "no-referrer" };
/** Needs a click, so mail scanners that open links do not use up the token. */
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <div className="wrap page"><div className="panel auth stack"><h1>Confirm your email</h1>{token ? <ActionForm action={confirmEmail}><Hidden token={token} /><Submit>Confirm email address</Submit></ActionForm> : <p>This link is incomplete. Ask for a new one in your account settings.</p>}<p><Link href="/account">Go to your account</Link></p></div></div>;
}

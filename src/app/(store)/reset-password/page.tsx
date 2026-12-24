import type { Metadata } from "next";
import Link from "next/link";
import { reset } from "@/actions/account";
import { ActionForm, Field, Hidden, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <div className="wrap page"><div className="panel auth stack"><h1>Choose a new password</h1>{token ? <ActionForm action={reset}><Hidden token={token} /><Field name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters. You will be logged out on every device." /><Submit>Change password</Submit></ActionForm> : <p>This link is incomplete. <Link href="/forgot-password">Ask for a new one</Link>.</p>}</div></div>;
}

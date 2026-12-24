import type { Metadata } from "next";
import Link from "next/link";
import { forgot } from "@/actions/account";
import { ActionForm, Field, Submit } from "@/components/form";
import { mailConfigured } from "@/server/mail";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };
export default function Page() {
  return <div className="wrap page"><div className="panel auth stack"><h1>Reset your password</h1><p>Enter your account email and we will send a link to choose a new password.</p>{!mailConfigured() && <p className="notice warn">Email sending is not set up on this server.{process.env.NODE_ENV !== "production" && " In development, the reset link is printed in the terminal."}</p>}
    <ActionForm action={forgot}><Field name="email" label="Email" type="email" autoComplete="email" /><Submit>Send reset link</Submit></ActionForm><p><Link href="/login">Back to log in</Link></p></div></div>;
}

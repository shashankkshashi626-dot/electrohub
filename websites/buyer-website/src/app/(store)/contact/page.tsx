import type { Metadata } from "next";
import { contact } from "@/actions/account";
import { ActionForm, Area, Field, Select, Submit } from "@/components/form";
import { getSettings } from "@/server/settings";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Contact and support", description: "Ask about an order, a product or selling on Ohmnest.", alternates: { canonical: "/contact" } };
export default async function Page({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const [s, session, { topic }] = await Promise.all([getSettings(), getSession(), searchParams]);
  return (
    <div className="wrap page stack narrow"><div><h1>Contact and support</h1><p className="lead" style={{ marginTop: 8 }}>For an order, include the order number so we can find it.</p></div>
      {(s.supportEmail || s.supportPhone || s.businessAddress) && <dl className="facts">{s.supportEmail && <><dt>Email</dt><dd><a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a></dd></>}{s.supportPhone && <><dt>Phone</dt><dd>{s.supportPhone}</dd></>}{s.businessAddress && <><dt>Address</dt><dd>{s.businessAddress}</dd></>}</dl>}
      <div className="panel"><ActionForm action={contact} resetOnSuccess><div className="cols"><Field name="name" label="Your name" autoComplete="name" defaultValue={session?.user.name} /><Field name="email" label="Email" type="email" autoComplete="email" defaultValue={session?.user.email} /></div>
        <Select name="topic" label="Topic" defaultValue={topic === "order" ? "An order" : topic === "selling" ? "Selling on Ohmnest" : ""} options={["An order", "A product or specification", "Selling on Ohmnest", "Something else"]} /><Area name="message" label="Message" rows={6} /><div><Submit>Send message</Submit></div></ActionForm></div></div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { asPublic, sql } from "@/server/db";
import { getCategories } from "@/server/catalogue";
import { getSession } from "@/server/session";
import { percent } from "@/lib/format";
import { siteLink } from "@/lib/sites";

export const metadata: Metadata = { title: "Become a supplier", description: "Sell electronic components to engineers, students and businesses across India on Ohmnest.", alternates: { canonical: "/become-a-supplier" } };
export default async function Page() {
  const [categories, session, rate] = await Promise.all([getCategories(), getSession(), asPublic((db) => db.maybe<{ rate_bps: number }>(sql`SELECT rate_bps FROM commission_rules WHERE category_id IS NULL`))]);
  const cta = session?.seller ? <Link className="btn" href={session.seller.status === "approved" ? siteLink("/seller") : "/seller/verification"}>{session.seller.status === "approved" ? "Open the seller site" : "View your application"}</Link> : <Link className="btn" href="/seller/register">Register as a supplier</Link>;
  const faq: [string, string][] = [
    ["Who can apply?", "Component distributors, manufacturers, retailers, authorised suppliers and makers of development boards, robotics or automation products based in India."],
    ["Is approval automatic?", "No. An administrator reviews every application and its documents. If something is missing, you see the reason and can send it again."],
    ["Do I need a GSTIN?", "Enter it if your business is registered for GST. If you are not registered, leave it empty and speak to a tax adviser about what applies to online sales."],
    ["What does it cost to sell?", rate ? `The standard commission is ${percent(rate.rate_bps)} of the item price. Some categories may differ.` : "The marketplace has not published its commission yet. You will see the rate before you list a product."],
    ["What if my product is already in the catalogue?", "Choose it from the list and add your price and stock. You do not need to enter the specifications again."],
    ["Who ships the order?", "You do. You set your own delivery methods and charges, then add the carrier and tracking number when you ship."],
  ];
  return (
    <>
      <section className="hero"><div className="wrap" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}><div className="copy"><h1 style={{ maxWidth: "18ch" }}>Grow Your Electronics Business with Electrohub.</h1><p className="lead">Reach engineers, students, makers and companies who search by part number, voltage and package.</p><div className="row">{cta}<Link className="btn plain" href="/contact?topic=selling">Ask a question</Link></div></div></div></section>
      <div className="wrap page stack" style={{ gap: 44 }}>
        <section className="split"><div><h2>What you get</h2><ul className="list" style={{ marginTop: 12 }}>
          <li><b>A shared technical catalogue.</b> Your offer sits next to documented specifications, so buyers can check fit before they order.</li>
          <li><b>Your own price, stock and delivery.</b> Change them at any time from your dashboard.</li>
          <li><b>Order handling in one place.</b> Accept, pack, ship and add tracking, one order at a time.</li>
          <li><b>Clear records.</b> Sales, commission and payouts are calculated from your actual orders.</li></ul></div>
          <div><h2>What you can sell</h2><ul className="list" style={{ marginTop: 12 }}>{categories.map((c) => <li key={c.id}><b>{c.name}.</b> {c.description}</li>)}</ul></div></section>
        <section className="split"><div><h2>How to start</h2><ol className="timeline" style={{ marginTop: 14 }}>{[["Create an account", "Use your business email."], ["Send your application", "Business details, categories and documents."], ["Wait for review", "An administrator checks the details and approves the application or tells you what to fix."], ["Set delivery methods and add listings", "New listings are reviewed once before they go live."], ["Receive orders", "You are notified for each order that contains your products."]].map(([t, d]) => <li key={t}><b>{t}</b><p className="muted">{d}</p></li>)}</ol></div>
          <div><h2>What we check</h2><ul className="list" style={{ marginTop: 12 }}><li>Business name, contact person, phone number and address</li><li>GSTIN, where your business is registered</li><li>At least one document that proves the business exists, such as a GST certificate, incorporation certificate, Udyam registration or shop licence</li><li>Authorisation letters, if you present yourself as an authorised distributor</li></ul><p className="muted small" style={{ marginTop: 12 }}>Documents are stored privately. Only you and marketplace administrators can open them.</p></div></section>
        <section><h2>Frequently asked questions</h2><ul className="list" style={{ marginTop: 12, maxWidth: "80ch" }}>{faq.map(([question, answer]) => <li key={question}><details><summary><b>{question}</b></summary><p style={{ paddingTop: 8 }}>{answer}</p></details></li>)}</ul></section>
        <div>{cta}</div>
      </div></>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { portalLogin } from "@/actions/account";
import { getSession, safeNext } from "@/server/session";
import { ActionForm, Field, Hidden, Submit } from "./form";
import { GoogleButton } from "./google-button";
import { GOOGLE_ERRORS } from "@/server/google";
import { Logo } from "./logo";
import type { Site } from "./workspace";
import { siteLink } from "@/lib/sites";

const TEXT = {
  admin: { title: "Administrator log in", lead: "Run the marketplace: approve sellers, review products and follow every order.", wrong: "is not an administrator" },
  seller: { title: "Seller log in", lead: "List your parts, set prices and stock, and ship your orders.", wrong: "has no seller profile" },
} as const;

export const portalMetadata = (site: Site): Metadata => ({ title: { absolute: `${TEXT[site].title} | Ohmnest ${site === "admin" ? "Admin" : "Seller"}` }, robots: { index: false } });

/** A login page for one site only. The action refuses accounts that do not belong to it. */
export async function PortalLogin({ site, next: wanted, google }: { site: Site; next?: string; google?: string }) {
  const t = TEXT[site], home = `/${site}`, path = safeNext(wanted, home);
  const next = path === home || (path.startsWith(`${home}/`) && !path.startsWith(`${home}/login`)) ? path : home;
  const s = await getSession();
  if (s && (site === "admin" ? s.user.role === "admin" : s.seller)) redirect(next);
  const problem = Object.entries(GOOGLE_ERRORS).find(([k]) => k === google)?.[1];
  return (
    <div className={`gate ${site}`}>
      <div className="gate-side"><Link href={siteLink("/")} className="logo"><Logo /></Link><p>{t.lead}</p><Link href={siteLink("/")}>Go to the store</Link></div>
      <main id="main" tabIndex={-1} className="gate-main"><div className="stack">
        <h1>{t.title}</h1>
        {s && <p className="notice warn">You are logged in as {s.user.email}, which {t.wrong}. Logging in here replaces that login.</p>}
        {problem && <p className="notice bad" role="alert">{problem}</p>}
        {site === "seller" && <GoogleButton next={next} portal="seller" />}
        <ActionForm action={portalLogin}><Hidden next={next} site={site} /><Field name="email" label="Email" type="email" autoComplete="email" /><Field name="password" label="Password" type="password" autoComplete="current-password" /><Submit>Log in</Submit></ActionForm>
        <p><Link href={siteLink("/forgot-password")}>Forgot your password?</Link></p>
        {site === "seller" && <p>New seller? <Link href={siteLink("/become-a-supplier")}>Apply to sell on Ohmnest</Link></p>}
      </div></main>
    </div>
  );
}

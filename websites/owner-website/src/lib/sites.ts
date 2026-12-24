/** The shop, the administrator site and the seller site can each have their own address: set ADMIN_URL and SELLER_URL.
 *  Cookies belong to one address, so logins are separate too. Without those variables everything is served from APP_URL. */
export type SiteName = "shop" | "admin" | "seller";

const clean = (v: string | undefined) => (v ?? "").trim().replace(/\/$/, "");
const urls = (): Record<SiteName, string> => ({ shop: clean(process.env.APP_URL) || "http://localhost:3000", admin: clean(process.env.ADMIN_URL), seller: clean(process.env.SELLER_URL) });
export const separateSites = () => { const u = urls(); return !!u.admin && !!u.seller; };
export const siteUrl = (site: SiteName) => (separateSites() ? urls()[site] : urls().shop);

/** The site a request's Host header belongs to. */
export function siteOfHost(host: string | null): SiteName {
  if (!separateSites() || !host) return "shop";
  const u = urls(), is = (url: string) => new URL(url).host === host.toLowerCase();
  return is(u.admin) ? "admin" : is(u.seller) ? "seller" : "shop";
}
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`);
/** Applications are made in the shop, before someone is a seller. */
const siteOfPath = (path: string): SiteName => (under(path, "/admin") ? "admin" : under(path, "/seller") && !under(path, "/seller/register") ? "seller" : "shop");
/** Applicants follow their review in the shop, approved sellers on their own site. */
const shared = (path: string) => under(path, "/seller/verification");

/** Where a request must go instead, or null when this site serves the path itself. */
export function otherSite(path: string, here: SiteName): string | null {
  if (!separateSites()) return null;
  if (here !== "shop" && (path === "/" || path.startsWith("/?"))) return `${siteUrl(here)}/${here}`;
  if (here !== "shop" && under(path, "/login")) return `${siteUrl(here)}/${here}/login`;
  const owner = siteOfPath(path);
  return owner === here || (here === "shop" && shared(path)) ? null : siteUrl(owner) + path;
}
/** A link that works from every site. */
export const siteLink = (path: string) => (separateSites() && path.startsWith("/") && !shared(path) ? siteUrl(siteOfPath(path)) + path : path);

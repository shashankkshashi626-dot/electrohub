import { separateSites, type SiteName } from "./sites";

/** The login page for a protected path. Applying to become a seller uses the customer login. */
export function loginPath(path: string, here?: SiteName) {
  let site = /^\/admin(?=[/?]|$)/.test(path) ? "/admin" : /^\/seller(?=[/?]|$)/.test(path) && !path.startsWith("/seller/register") ? "/seller" : "";
  if (separateSites() && here === "shop") site = "";
  return `${site}/login?next=${encodeURIComponent(path)}`;
}
export const isLoginPage = (pathname: string) => /^(\/admin|\/seller)?\/login\/?$/.test(pathname);

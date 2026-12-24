import { PortalLogin, portalMetadata } from "@/components/portal-login";

// Kept outside src/app/admin, whose layout only opens for administrators.
export const metadata = portalMetadata("admin");
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLogin site="admin" next={(await searchParams).next} />;
}

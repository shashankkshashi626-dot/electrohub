import { PortalLogin, portalMetadata } from "@/components/portal-login";

export const metadata = portalMetadata("seller");
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLogin site="seller" next={(await searchParams).next} />;
}

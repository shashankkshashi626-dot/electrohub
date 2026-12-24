import { PortalLogin, portalMetadata } from "@/components/portal-login";

export const metadata = portalMetadata("seller");
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; google?: string }> }) {
  const { next, google } = await searchParams;
  return <PortalLogin site="seller" next={next} google={google} />;
}

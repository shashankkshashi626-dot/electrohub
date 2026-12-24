import { ContentPage, contentMetadata } from "@/components/content-page";

export const generateMetadata = () => contentMetadata("shipping-policy");
export default function Page() { return <ContentPage slug="shipping-policy" />; }

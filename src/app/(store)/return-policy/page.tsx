import { ContentPage, contentMetadata } from "@/components/content-page";

export const generateMetadata = () => contentMetadata("return-policy");
export default function Page() { return <ContentPage slug="return-policy" />; }

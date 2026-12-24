import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "Ohmnest: electronic components for India", template: "%s | Ohmnest" },
  description: "Find, compare and buy development boards, sensors, processors and electronic components from multiple suppliers, with documented specifications.",
  openGraph: { siteName: "Ohmnest", type: "website", locale: "en_IN" },
};
export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("eh_theme")?.value;
  return (
    <html lang="en-IN" data-theme={theme && ["light", "dark", "system"].includes(theme) ? theme : "light"}>
      <body>{children}</body>
    </html>
  );
}

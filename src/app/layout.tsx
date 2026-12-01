import type { Metadata } from "next";
import { PageSplashLoader } from "@/components/shared/page-splash-loader";
import { getPublicAppConfig } from "@/lib/config/env";
import "./globals.css";

const { appName } = getPublicAppConfig();

export const metadata: Metadata = {
  title: {
    default: appName,
    template: `%s | ${appName}`,
  },
  description:
    "Platform asesmen psikotes internal perusahaan yang aman, terstruktur, dan profesional.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-background text-foreground selection:bg-navy-100 selection:text-navy-900">
        <PageSplashLoader platformName={appName}>{children}</PageSplashLoader>
      </body>
    </html>
  );
}

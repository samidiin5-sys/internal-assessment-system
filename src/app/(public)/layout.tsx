import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { getPlatformBranding } from "@/lib/services/platform-settings";
import { ParticipantSessionProvider } from "@/lib/state/participant-session-context";

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const branding = await getPlatformBranding();
  const currentYear = new Date().getFullYear();

  return (
    <ParticipantSessionProvider>
      <div className="flex min-h-screen flex-col overflow-x-hidden bg-background">
        <header className="sticky top-0 z-30 border-b border-border/80 bg-white/95 backdrop-blur-sm">
          <div className="container flex h-16 items-center justify-between gap-4">
            <Link
              href="/"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <BrandLogo
                name={branding.platformName}
                logoUrl={branding.logoUrl}
              />
            </Link>

            <span className="hidden rounded-full border border-navy-100 bg-navy-50 px-3 py-1 text-xs font-medium text-navy-800 sm:inline-flex">
              Employee Assessment
            </span>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-border/80 bg-secondary/60">
          <div className="container flex flex-col items-center justify-between gap-2 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
            <p>
              &copy; {currentYear} {branding.platformName}. Seluruh data
              assessment dikelola secara rahasia oleh tim internal perusahaan.
            </p>
            <p className="text-muted-foreground/80">
              Internal Assessment Platform
            </p>
          </div>
        </footer>
      </div>
    </ParticipantSessionProvider>
  );
}

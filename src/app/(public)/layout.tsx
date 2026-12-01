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
        <header className="sticky top-0 z-30 border-b border-border/75 bg-white/85 backdrop-blur-md">
          <div className="container flex h-16 items-center justify-between gap-4">
            <Link
              href="/"
              className="group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <BrandLogo
                name={branding.platformName}
                logoUrl={branding.logoUrl}
              />
            </Link>

            <span className="hidden items-center gap-2 rounded-full border border-navy-200/80 bg-navy-50/90 px-3.5 py-1 text-xs font-medium text-navy-800 shadow-subtle sm:inline-flex">
              <span
                className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20"
                aria-hidden="true"
              />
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
            <p className="font-medium text-navy-700/70">
              Internal Assessment Platform
            </p>
          </div>
        </footer>
      </div>
    </ParticipantSessionProvider>
  );
}

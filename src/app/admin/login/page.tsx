import type { Metadata } from "next";
import Link from "next/link";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { BrandLogo } from "@/components/shared/brand-logo";
import { isSupabasePublicConfigured } from "@/lib/config/env";
import { getPlatformBranding } from "@/lib/services/platform-settings";

export const metadata: Metadata = {
  title: "Masuk Administrator",
};

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const [branding, params] = await Promise.all([
    getPlatformBranding(),
    searchParams,
  ]);
  const supabaseConfigured = isSupabasePublicConfigured();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-secondary/50 bg-hero-mesh px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-dot-pattern opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_78%)]"
      />
      <div className="relative z-10 flex w-full flex-col items-center animate-fade-up">
        <Link
          href="/"
          className="group mb-7 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <BrandLogo name={branding.platformName} logoUrl={branding.logoUrl} />
        </Link>
        <AdminLoginForm
          supabaseConfigured={supabaseConfigured}
          reason={params.reason}
        />
      </div>
    </div>
  );
}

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-secondary/60 px-4 py-12">
      <Link
        href="/"
        className="mb-6 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <BrandLogo name={branding.platformName} logoUrl={branding.logoUrl} />
      </Link>
      <AdminLoginForm
        supabaseConfigured={supabaseConfigured}
        reason={params.reason}
      />
    </div>
  );
}

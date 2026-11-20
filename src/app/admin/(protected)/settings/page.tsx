import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/settings-form";
import { getPlatformBranding } from "@/lib/services/platform-settings";

export const metadata: Metadata = {
  title: "Pengaturan Platform",
};

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const branding = await getPlatformBranding();
  return <SettingsForm initialBranding={branding} />;
}

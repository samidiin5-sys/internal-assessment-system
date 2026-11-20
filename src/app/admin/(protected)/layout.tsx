import { AdminShell } from "@/components/admin/admin-shell";
import { requireAuthenticatedAdmin } from "@/lib/auth/admin";
import { getAdminNotifications } from "@/lib/services/admin-notifications";
import { getPlatformBranding } from "@/lib/services/platform-settings";

export const dynamic = "force-dynamic";

export default async function AdminProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const admin = await requireAuthenticatedAdmin();
  const [branding, notifications] = await Promise.all([
    getPlatformBranding(),
    getAdminNotifications(admin.id),
  ]);

  return (
    <AdminShell
      admin={{
        id: admin.id,
        name: admin.name,
        email: admin.email,
      }}
      branding={{
        platformName: branding.platformName,
        logoUrl: branding.logoUrl,
      }}
      initialNotifications={notifications.items}
      initialUnreadCount={notifications.unreadCount}
    >
      {children}
    </AdminShell>
  );
}

import "server-only";

import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type { AdminNotificationType } from "@/types/database";

export interface AdminNotificationItem {
  id: string;
  notificationType: AdminNotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export async function getAdminNotifications(adminId: string): Promise<{
  items: AdminNotificationItem[];
  unreadCount: number;
}> {
  const supabase = createSupabasePrivilegedClient();

  const { data, error } = await supabase
    .from("admin_notifications")
    .select("*")
    .eq("admin_id", adminId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) {
    return { items: [], unreadCount: 0 };
  }

  const items: AdminNotificationItem[] = data.map((row) => ({
    id: row.id,
    notificationType: row.notification_type,
    title: row.title,
    message: row.message,
    isRead: row.is_read,
    createdAt: row.created_at,
  }));

  const unreadCount = items.filter((item) => !item.isRead).length;
  return { items, unreadCount };
}

export async function markNotificationRead(params: {
  adminId: string;
  notificationId?: string;
  markAll?: boolean;
}): Promise<void> {
  const supabase = createSupabasePrivilegedClient();

  if (params.markAll) {
    const { error } = await supabase
      .from("admin_notifications")
      .update({ is_read: true })
      .eq("admin_id", params.adminId)
      .eq("is_read", false);

    if (error) {
      throw new Error(`Gagal menandai notifikasi: ${error.message}`);
    }
    return;
  }

  if (params.notificationId) {
    const { error } = await supabase
      .from("admin_notifications")
      .update({ is_read: true })
      .eq("id", params.notificationId)
      .eq("admin_id", params.adminId);

    if (error) {
      throw new Error(`Gagal menandai notifikasi: ${error.message}`);
    }
  }
}

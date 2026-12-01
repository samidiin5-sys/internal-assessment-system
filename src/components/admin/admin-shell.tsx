"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AdminNotificationItem } from "@/lib/services/admin-notifications";

interface AdminShellProps {
  admin: {
    id: string;
    name: string;
    email: string;
  };
  branding: {
    platformName: string;
    logoUrl: string | null;
  };
  initialNotifications: AdminNotificationItem[];
  initialUnreadCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  {
    href: "/admin",
    label: "Dashboard",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/admin/assessments",
    label: "Assessment & Bank Soal",
    icon: ClipboardList,
    exact: false,
  },
  {
    href: "/admin/participants",
    label: "Peserta",
    icon: Users,
    exact: false,
  },
  {
    href: "/admin/reports",
    label: "Laporan",
    icon: FileSpreadsheet,
    exact: false,
  },
  {
    href: "/admin/settings",
    label: "Pengaturan",
    icon: Settings,
    exact: false,
  },
] as const;

function buildBreadcrumbs(pathname: string): Array<{ label: string; href: string }> {
  const crumbs: Array<{ label: string; href: string }> = [
    { label: "Dashboard", href: "/admin" },
  ];

  if (pathname.startsWith("/admin/assessments")) {
    crumbs.push({ label: "Assessment & Bank Soal", href: "/admin/assessments" });
    if (pathname.includes("/preview")) {
      crumbs.push({ label: "Preview", href: pathname });
    } else if (pathname.includes("/edit")) {
      crumbs.push({ label: "Editor Bank Soal", href: pathname });
    } else if (pathname !== "/admin/assessments") {
      crumbs.push({ label: "Detail Assessment", href: pathname });
    }
  } else if (pathname.startsWith("/admin/participants")) {
    crumbs.push({ label: "Peserta", href: "/admin/participants" });
    if (pathname !== "/admin/participants") {
      crumbs.push({ label: "Detail Peserta", href: pathname });
    }
  } else if (pathname.startsWith("/admin/reports")) {
    crumbs.push({ label: "Laporan", href: "/admin/reports" });
  } else if (pathname.startsWith("/admin/settings")) {
    crumbs.push({ label: "Pengaturan", href: "/admin/settings" });
  }

  return crumbs;
}

function formatShortTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminShell({
  admin,
  branding,
  initialNotifications,
  initialUnreadCount,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [sidebarHidden, setSidebarHidden] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [notifications, setNotifications] =
    React.useState<AdminNotificationItem[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("admin_sidebar_hidden");
      if (saved === "true") {
        setSidebarHidden(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleDesktopSidebar = () => {
    setSidebarHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("admin_sidebar_hidden", String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const notifRef = React.useRef<HTMLDivElement>(null);
  const profileRef = React.useRef<HTMLDivElement>(null);

  const refreshNotifications = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: AdminNotificationItem[];
        unreadCount: number;
      };
      setNotifications(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Silent fallback on transient network issue
    }
  }, []);

  // Periodic lightweight refresh for dashboard notifications
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshNotifications();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refreshNotifications]);

  // Close popovers on outside click
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkRead = async (notificationId?: string, markAll = false) => {
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId, markAll }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: AdminNotificationItem[];
        unreadCount: number;
      };
      setNotifications(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Ignore transient error
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const breadcrumbs = buildBreadcrumbs(pathname);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Navigasi utama admin" className="space-y-1.5 px-3 py-5">
      <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-navy-300/75">
        Menu Utama
      </p>
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
              isActive
                ? "bg-white text-navy-950 shadow-card"
                : "text-navy-100/80 hover:translate-x-0.5 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon
              className={cn(
                "h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-105",
                isActive ? "text-navy-800" : "text-navy-300 group-hover:text-white",
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-secondary/55 text-foreground">
      {/* Desktop Sidebar — Sticky Viewport Height + Smooth Hide/Show */}
      <aside
        aria-hidden={sidebarHidden}
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 overflow-hidden bg-gradient-to-b from-navy-900 via-navy-900 to-navy-950 text-white shadow-elevated transition-all duration-300 ease-out lg:flex lg:flex-col",
          sidebarHidden
            ? "w-0 border-r-0 opacity-0 pointer-events-none"
            : "w-64 border-r border-navy-950/60 opacity-100",
        )}
      >
        <div className="flex h-full w-64 flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4">
            <Link
              href="/admin"
              className="group min-w-0 flex-1 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <BrandLogo
                name={branding.platformName}
                logoUrl={branding.logoUrl}
                variant="light"
                className="w-full min-w-0"
              />
            </Link>
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              title="Sembunyikan sidebar"
              aria-label="Sembunyikan sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-navy-200/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">{renderNavLinks()}</div>

          <div className="shrink-0 border-t border-white/10 p-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 backdrop-blur-sm">
              <p className="truncate text-xs font-semibold text-white">
                {admin.name}
              </p>
              <p className="truncate text-[11px] text-navy-200/75">
                {admin.email}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              disabled={loggingOut}
              className="mt-2 w-full justify-start text-navy-200 hover:bg-red-500/20 hover:text-red-200"
            >
              <LogOut className="h-4 w-4" />
              {loggingOut ? "Keluar..." : "Keluar"}
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-navy-950/55 backdrop-blur-[2px] animate-in fade-in-0 duration-200"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-gradient-to-b from-navy-900 via-navy-900 to-navy-950 text-white shadow-elevated">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <BrandLogo
                name={branding.platformName}
                logoUrl={branding.logoUrl}
                variant="light"
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu navigasi"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-navy-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderNavLinks(() => setMobileMenuOpen(false))}
            </div>
            <div className="border-t border-white/10 p-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                disabled={loggingOut}
                className="w-full justify-start text-red-200 hover:bg-red-500/20 hover:text-red-100"
              >
                <LogOut className="h-4 w-4" />
                {loggingOut ? "Keluar..." : "Keluar"}
              </Button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/75 bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-white text-foreground shadow-subtle transition-colors hover:bg-secondary lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleDesktopSidebar}
              title={sidebarHidden ? "Tampilkan sidebar" : "Sembunyikan sidebar"}
              aria-label={
                sidebarHidden ? "Tampilkan sidebar" : "Sembunyikan sidebar"
              }
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-border bg-white text-foreground shadow-subtle transition-all duration-200 hover:border-navy-200 hover:bg-navy-50/70 hover:text-navy-900 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
            >
              {sidebarHidden ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-navy-900 lg:hidden">
                {branding.platformName}
              </p>
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-1 text-xs text-muted-foreground"
              >
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb.href}>
                    {idx > 0 ? (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                    ) : null}
                    {idx === breadcrumbs.length - 1 ? (
                      <span className="truncate font-semibold text-navy-900">
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        href={crumb.href}
                        className="truncate transition-colors hover:text-navy-900"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </React.Fragment>
                ))}
              </nav>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notifications Bell Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                aria-label={`Notifikasi administrator (${unreadCount} belum dibaca)`}
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                  void refreshNotifications();
                }}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-white text-foreground shadow-subtle transition-all duration-200 hover:border-navy-200 hover:bg-navy-50/70 hover:text-navy-900 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white shadow-sm ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="animate-scale-in absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border/90 bg-white shadow-elevated sm:w-96">
                  <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">
                        Notifikasi Dashboard
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {unreadCount} belum dibaca
                      </p>
                    </div>
                    {unreadCount > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleMarkRead(undefined, true)}
                        className="h-7 px-2 text-xs"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Tandai semua dibaca
                      </Button>
                    ) : null}
                  </div>

                  <div className="max-h-80 divide-y divide-border/70 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                        Belum ada notifikasi dari sistem.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div
                          key={item.id}
                          className={cn(
                            "px-4 py-3 transition-colors",
                            item.isRead ? "bg-white" : "bg-navy-50/50",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-navy-900">
                              {item.title}
                            </p>
                            {!item.isRead ? (
                              <Badge
                                variant="default"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                Baru
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {item.message}
                          </p>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-[11px] text-muted-foreground">
                              {formatShortTime(item.createdAt)} WIB
                            </span>
                            {!item.isRead ? (
                              <button
                                type="button"
                                onClick={() => void handleMarkRead(item.id)}
                                className="text-[11px] font-medium text-navy-700 hover:underline"
                              >
                                Tandai dibaca
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Admin Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-border bg-white px-2.5 py-1.5 text-left shadow-subtle transition-all duration-200 hover:border-navy-200 hover:bg-navy-50/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-navy-700 to-navy-900 text-white shadow-subtle">
                  <UserCheck className="h-3.5 w-3.5" />
                </div>
                <div className="hidden sm:block">
                  <p className="max-w-[140px] truncate text-xs font-semibold text-navy-900">
                    {admin.name}
                  </p>
                  <p className="max-w-[140px] truncate text-[11px] text-muted-foreground">
                    Administrator
                  </p>
                </div>
              </button>

              {profileOpen ? (
                <div className="animate-scale-in absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-border/90 bg-white p-2 shadow-elevated">
                  <div className="border-b border-border/80 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-navy-900">
                      {admin.name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {admin.email}
                    </p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <Link
                      href="/admin/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Pengaturan Platform
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-destructive hover:bg-red-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {loggingOut ? "Keluar..." : "Keluar"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

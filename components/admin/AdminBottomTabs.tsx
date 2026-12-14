"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, QrCode, Users, FileSpreadsheet, MoreHorizontal, LogOut, Calendar, UserCheck } from "lucide-react";
import { getCachedAdminIdentity, clearCachedAdminIdentity } from "@/lib/admin/client-auth-cache";

export const AdminBottomTabs: React.FC = () => {
  const pathname = usePathname();
  const [role, setRole] = React.useState<"super_admin" | "organizer" | "scanner" | null>(null);

  React.useEffect(() => {
    if (pathname === "/admin/login") {
      clearCachedAdminIdentity();
      return;
    }
    if (role !== null) return;
    let cancelled = false;
    getCachedAdminIdentity().then((data) => {
      if (cancelled) return;
      if (data.role) setRole(data.role);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, role]);

  if (pathname === "/admin/login") {
    return null;
  }

  const handleLogout = async () => {
    clearCachedAdminIdentity();
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } catch {}
    window.location.href = "/admin/login";
  };

  const tabs = role === "scanner"
    ? [{ label: "Scan QR", href: "/admin/scanner", icon: QrCode }]
    : [
        { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
        { label: "Verify", href: "/admin/pending-verification", icon: UserCheck },
        { label: "Regs", href: "/admin/registrations", icon: Users },
        { label: "Events", href: "/admin/events", icon: Calendar },
        { label: "Reports", href: "/admin/reports", icon: FileSpreadsheet },
        { label: "Scan", href: "/admin/scanner", icon: QrCode },
        { label: "Settings", href: "/admin/settings", icon: MoreHorizontal },
      ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-bg-surface/95 backdrop-blur-md border-t border-border-default px-3 py-2 flex items-center justify-around shadow-elevated">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = pathname === tab.href;

        return (
          <Link
            key={tab.label}
            href={tab.href}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-lg text-[10px] font-semibold transition-all ${
              isActive
                ? "text-accent-primary"
                : "text-content-muted hover:text-content-secondary"
            }`}
          >
            <Icon className={`w-5 h-5 ${isActive ? "text-accent-primary" : "text-content-muted"}`} />
            <span>{tab.label}</span>
          </Link>
        );
      })}

      {role === "scanner" && (
        <button
          type="button"
          onClick={handleLogout}
          className="flex flex-col items-center gap-1 py-1 px-3 rounded-lg text-[10px] font-semibold text-semantic-danger/90 hover:text-semantic-danger transition-colors"
        >
          <LogOut className="w-5 h-5" />
          <span>Sign Out</span>
        </button>
      )}
    </nav>
  );
};

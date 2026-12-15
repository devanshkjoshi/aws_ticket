"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  QrCode,
  FileSpreadsheet,
  Settings,
  LogOut,
  ExternalLink,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Mail,
  Upload,
} from "lucide-react";
import { Logo } from "../common/Logo";
import { getCachedAdminIdentity, clearCachedAdminIdentity } from "@/lib/admin/client-auth-cache";

interface SubItem {
  label: string;
  href: string;
}

interface MenuGroup {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
  href?: string;
  children?: SubItem[];
}

export const AdminSidebar: React.FC = () => {
  const pathname = usePathname();
  const [role, setRole] = useState<"super_admin" | "organizer" | "scanner" | null>(null);
  const [username, setUsername] = useState<string>("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (pathname === "/admin/login") {
      clearCachedAdminIdentity();
      return;
    }
    if (role !== null) return;
    let cancelled = false;
    getCachedAdminIdentity().then((data) => {
      if (cancelled) return;
      if (data.role) setRole(data.role);
      if (data.username) setUsername(data.username);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, role]);

  const menuItems: MenuGroup[] =
    role === "scanner"
      ? [{ id: "scanner", label: "QR Scanner", href: "/admin/scanner", icon: QrCode }]
      : [
          { id: "dashboard", label: "Dashboard", href: "/admin", icon: LayoutDashboard },
          { id: "events", label: "Events", href: "/admin/events", icon: Calendar },
          {
            id: "registrations",
            label: "Registrations",
            icon: ClipboardList,
            children: [
              { label: "All Registrations", href: "/admin/registrations" },
              { label: "Pending Verification", href: "/admin/pending-verification" },
              { label: "Verified", href: "/admin/verified" },
              { label: "Rejected", href: "/admin/rejected" },
              { label: "Approval Queue", href: "/admin/approvals" },
            ],
          },
          {
            id: "emails",
            label: "Tickets & Emails",
            icon: Mail,
            children: [
              { label: "Mail Sent", href: "/admin/mail-sent" },
              { label: "Failed Emails", href: "/admin/failed-emails" },
              { label: "Email Templates", href: "/admin/email-templates" },
              { label: "Certificates Studio", href: "/admin/certificates" },
            ],
          },
          {
            id: "sync",
            label: "Sync & Import",
            icon: Upload,
            children: [
              { label: "Google Forms Sync", href: "/admin/google-forms" },
              { label: "CSV Import", href: "/admin/csv-import" },
              { label: "Reports & Exports", href: "/admin/reports" },
              { label: "Sales Analytics", href: "/admin/sales" },
            ],
          },
          {
            id: "scanner",
            label: "QR Scanner & Entry",
            icon: QrCode,
            children: [
              { label: "Scan QR (Gate)", href: "/admin/scanner" },
              { label: "Live Entry Data", href: "/admin/entries" },
            ],
          },
          {
            id: "settings",
            label: "Settings",
            icon: Settings,
            children: [
              { label: "Admin Settings", href: "/admin/settings" },
              { label: "Audit Logs", href: "/admin/audit-logs" },
            ],
          },
        ];

  // Auto-expand only the submenu containing the active route (closing any other opened category)
  useEffect(() => {
    const activeParent = menuItems.find((item) =>
      item.children?.some((c) => pathname === c.href)
    );
    setOpenMenuId(activeParent ? activeParent.id : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const toggleMenu = (id: string) => {
    setOpenMenuId((prev) => (prev === id ? null : id));
  };

  const portalBadge =
    role === "scanner"
      ? "Gate Scanner Team"
      : role === "super_admin"
        ? "Super Admin"
        : "Organizer Admin";
  const portalHome = role === "scanner" ? "/admin/scanner" : "/admin";

  return (
    <aside className="hidden lg:flex flex-col w-64 h-screen sticky top-0 bg-bg-secondary border-r border-border-default p-4 justify-between overflow-y-auto shrink-0">
      <div>
        <div className="pb-4 px-2 border-b border-border-subtle">
          <Logo size="sm" showWordmark={true} href={portalHome} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-accent-primary/20 text-[#B45309] text-[10px] font-bold uppercase tracking-wider">
              {portalBadge}
            </span>
            {username && (
              <span className="text-[10px] font-mono text-content-muted truncate max-w-[90px]" title={username}>
                @{username}
              </span>
            )}
          </div>
        </div>

        <nav className="mt-4 flex flex-col gap-1">
          {menuItems.map((item) => {
            const Icon = item.icon;

            if (item.href) {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setOpenMenuId(null)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-input text-xs font-bold transition-all ${
                    isActive
                      ? "bg-accent-primary-soft text-[#B45309] border border-accent-primary/30 shadow-sm"
                      : "text-content-secondary hover:text-content-primary hover:bg-bg-elevated"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-accent-primary" : "text-content-muted"}`} />
                  <span>{item.label}</span>
                </Link>
              );
            }

            const hasActiveChild = Boolean(item.children?.some((c) => pathname === c.href));
            const isOpen = openMenuId === item.id;

            return (
              <div key={item.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleMenu(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-input text-xs font-bold transition-all ${
                    hasActiveChild
                      ? "text-[#B45309] bg-accent-primary-soft/60"
                      : "text-content-secondary hover:text-content-primary hover:bg-bg-elevated"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 shrink-0 ${hasActiveChild ? "text-accent-primary" : "text-content-muted"}`} />
                    <span>{item.label}</span>
                  </span>
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-content-muted" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-content-muted" />
                  )}
                </button>

                {isOpen && item.children && (
                  <div className="ml-5 pl-3 border-l border-border-default flex flex-col gap-0.5 py-0.5">
                    {item.children.map((sub) => {
                      const subActive = pathname === sub.href;
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            subActive
                              ? "bg-accent-primary-soft text-[#B45309] font-bold"
                              : "text-content-secondary hover:text-content-primary hover:bg-bg-elevated"
                          }`}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 mt-4 border-t border-border-subtle flex flex-col gap-1.5">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between px-3 py-2 rounded-input text-xs font-medium text-content-muted hover:text-content-primary hover:bg-bg-elevated transition-colors"
        >
          <span>View Public Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 py-2 rounded-input text-xs font-medium text-semantic-danger/90 hover:text-semantic-danger hover:bg-bg-surface transition-colors w-full text-left"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};

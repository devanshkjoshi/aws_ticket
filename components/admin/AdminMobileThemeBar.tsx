"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/common/Logo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export const AdminMobileThemeBar: React.FC = () => {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;

  return (
    <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 bg-bg-secondary/90 backdrop-blur-xl border-b border-border-subtle transition-colors duration-300">
      <Logo size="sm" showWordmark={true} href="/admin" />
      <ThemeToggle />
    </div>
  );
};
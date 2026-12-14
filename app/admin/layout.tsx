import React from "react";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminBottomTabs } from "@/components/admin/AdminBottomTabs";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-bg-primary text-content-primary min-h-screen flex flex-col lg:flex-row">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {children}
      </div>
      <AdminBottomTabs />
    </div>
  );
}

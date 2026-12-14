"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  Mail,
  BarChart3,
} from "lucide-react";

export default function ReportsExportsPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState("ALL");

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  const datasets = [
    {
      id: "registrations",
      title: "All Registrations (CSV)",
      desc: "Complete export of Google Form, CSV Import, and Direct registrations with payment, ticket, and email status.",
      icon: FileSpreadsheet,
      color: "text-accent-primary",
      href: `/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&dataset=registrations&format=csv`,
    },
    {
      id: "verified",
      title: "Verified Payments & Tickets (CSV)",
      desc: "All manually verified registrations including verifier username, verification timestamp, and unique Ticket ID.",
      icon: CheckCircle2,
      color: "text-emerald-600",
      href: `/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&dataset=verified&format=csv`,
    },
    {
      id: "pending",
      title: "Pending Verification Queue (CSV)",
      desc: "Registrations awaiting manual payment verification or clarification with UPI transaction references.",
      icon: Clock,
      color: "text-amber-600",
      href: `/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&dataset=pending&format=csv`,
    },
    {
      id: "rejected",
      title: "Rejected Registrations (CSV)",
      desc: "Declined payment verification records for reconciliation.",
      icon: XCircle,
      color: "text-red-600",
      href: `/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&dataset=rejected&format=csv`,
    },
    {
      id: "email_logs",
      title: "Email Delivery Logs (CSV)",
      desc: "Full SMTP & webhook delivery history including message IDs, delivery status, and failure reasons.",
      icon: Mail,
      color: "text-accent-secondary",
      href: `/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&dataset=email_logs&format=csv`,
    },
    {
      id: "sales_xlsx",
      title: "Confirmed Sales & Gate Workbook (.xlsx)",
      desc: "Multi-sheet formatted Excel workbook with revenue breakdowns and entry scan tracking.",
      icon: BarChart3,
      color: "text-emerald-700",
      href: `/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&format=xlsx`,
    },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-accent-primary" />
            <span>Reports &amp; Exports</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Download event-isolated CSV and Excel reports. All CSV exports are protected against spreadsheet formula injection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold"
          >
            <option value="ALL">All Events</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          <Link
            href="/admin/sales"
            className="px-3.5 py-2 rounded-input bg-bg-elevated border border-border-default text-xs font-bold text-content-primary"
          >
            Live Sales Analytics &rarr;
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {datasets.map((d) => {
          const Icon = d.icon;
          return (
            <div
              key={d.id}
              className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Icon className={`w-5 h-5 ${d.color}`} />
                  <h2 className="text-sm font-black text-content-primary">{d.title}</h2>
                </div>
                <p className="text-xs text-content-secondary leading-relaxed">{d.desc}</p>
              </div>
              <div className="flex justify-end">
                <a
                  href={d.href}
                  className="px-4 py-2 rounded-input bg-content-primary hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

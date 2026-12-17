"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ArrowRight,
  RefreshCw,
  Users,
  FileSpreadsheet,
  Download,
  Clock,
  CheckCircle2,
  XCircle,
  Ticket,
  MailCheck,
  MailWarning,
  Upload,
} from "lucide-react";
import { StatCard } from "@/components/admin/StatCard";
import { PaymentStatusBadge } from "@/components/admin/StatusBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";

interface DashboardStats {
  totalRegistrations: number;
  pendingPayments: number;
  verifiedPayments: number;
  rejectedPayments: number;
  ticketsGenerated: number;
  emailsSent: number;
  emailsPending: number;
  failedEmails: number;
  totalRevenue: number;
  totalPassesIssued?: number;
  scannedPasses?: number;
  notScannedPasses?: number;
  swagClaimed?: number;
  lunchClaimed?: number;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [eventBreakdown, setEventBreakdown] = useState<any[]>([]);
  const [dailySeries, setDailySeries] = useState<Array<{ date: string; total: number; verified: number }>>([]);
  const [sourceBreakdown, setSourceBreakdown] = useState<Record<string, number>>({});
  const [todayRegistrations, setTodayRegistrations] = useState<any[]>([]);
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);

  const fetchDashboardStats = async (targetEventId = selectedEventId, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const q = targetEventId && targetEventId !== "ALL" ? `?eventId=${encodeURIComponent(targetEventId)}` : "";
      const res = await fetch(`/api/admin/stats${q}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setStats(data.stats);
        setEventBreakdown(data.eventBreakdown || []);
        setDailySeries(data.dailySeries || []);
        setSourceBreakdown(data.sourceBreakdown || {});
        setTodayRegistrations(data.todayRegistrations || []);
      }
    } catch {
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.events) setEventsList(data.events);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchDashboardStats(selectedEventId, false);
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchDashboardStats(selectedEventId, true);
      }
    }, 15000);
    return () => clearInterval(id);
  }, [selectedEventId]);

  const maxDaily = Math.max(1, ...dailySeries.map((d) => d.total));
  const totalSources = Object.values(sourceBreakdown).reduce((a, b) => a + b, 0) || 1;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary">
            Event Ticket &amp; QR Control Center
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Excel Import &rarr; Admin Confirm &amp; Send Mail &rarr; Auto QR Ticket &rarr; Scan Entry, Food &amp; Goodies
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="bg-white border border-border-default rounded-input px-3 py-2 text-xs font-semibold text-content-primary"
          >
            <option value="ALL">All Events</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          <Link
            href="/admin/csv-import"
            className="px-3 py-2 rounded-input bg-white border border-border-default hover:border-accent-primary text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5 text-accent-secondary" />
            <span>Excel / CSV Import</span>
          </Link>
          <Link
            href="/admin/pending-verification"
            className="px-3.5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Confirm &amp; Send ({stats?.pendingPayments ?? 0})</span>
          </Link>
          <button
            onClick={() => fetchDashboardStats(selectedEventId)}
            disabled={loading}
            className="p-2 rounded-input bg-white border border-border-default text-content-muted hover:text-content-primary"
            aria-label="Refresh stats"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
          </button>
        </div>
      </div>

      {/* Simple 4-Step Workflow Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          href="/admin/csv-import"
          className="bg-white border border-border-subtle hover:border-accent-primary rounded-card p-4 transition-colors flex flex-col justify-between gap-1"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-accent-secondary">Step 1</span>
          <span className="text-sm font-black text-content-primary">Import Excel / CSV</span>
          <span className="text-[11px] text-content-muted">Upload attendee list (.xlsx or .csv)</span>
        </Link>
        <Link
          href="/admin/pending-verification"
          className="bg-white border border-border-subtle hover:border-accent-primary rounded-card p-4 transition-colors flex flex-col justify-between gap-1"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Step 2 (Admin Only)</span>
          <span className="text-sm font-black text-content-primary">Confirm &amp; Send Mail</span>
          <span className="text-[11px] text-content-muted">Approve tickets, auto-generate QR &amp; send email</span>
        </Link>
        <Link
          href="/admin/email-templates"
          className="bg-white border border-border-subtle hover:border-accent-primary rounded-card p-4 transition-colors flex flex-col justify-between gap-1"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">Step 3 (Admin Only)</span>
          <span className="text-sm font-black text-content-primary">Edit Email Theme</span>
          <span className="text-[11px] text-content-muted">Customize colors, header &amp; mail content</span>
        </Link>
        <Link
          href="/admin/scanner"
          className="bg-white border border-border-subtle hover:border-emerald-500 rounded-card p-4 transition-colors flex flex-col justify-between gap-1"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 4</span>
          <span className="text-sm font-black text-content-primary">Scan QR at Gate</span>
          <span className="text-[11px] text-content-muted">Mark Entry, Food &amp; Goodies done</span>
        </Link>
      </div>

      {/* 8 Requested Dashboard Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Total Registrations"
          value={stats?.totalRegistrations ?? 0}
          dotColor="blue"
          loading={loading && !stats}
        />
        <StatCard
          label="Pending Payments"
          value={stats?.pendingPayments ?? 0}
          dotColor="amber"
          loading={loading && !stats}
        />
        <StatCard
          label="Verified Payments"
          value={stats?.verifiedPayments ?? 0}
          dotColor="green"
          loading={loading && !stats}
        />
        <StatCard
          label="Rejected Payments"
          value={stats?.rejectedPayments ?? 0}
          dotColor="red"
          loading={loading && !stats}
        />
        <StatCard
          label="Tickets Generated"
          value={stats?.ticketsGenerated ?? 0}
          dotColor="blue"
          loading={loading && !stats}
        />
        <StatCard
          label="Emails Sent"
          value={stats?.emailsSent ?? 0}
          dotColor="green"
          loading={loading && !stats}
        />
        <StatCard
          label="Emails Pending"
          value={stats?.emailsPending ?? 0}
          dotColor="amber"
          loading={loading && !stats}
        />
        <StatCard
          label="Failed Emails"
          value={stats?.failedEmails ?? 0}
          dotColor="red"
          loading={loading && !stats}
        />
      </div>

      {/* Live Gate Entry Progress Banner */}
      <div className="bg-gradient-to-r from-emerald-50/80 via-white to-white border border-emerald-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-content-secondary">
              Live Gate Entry Status
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-4">
            <span className="text-lg sm:text-xl font-black font-display text-emerald-700">
              {stats?.scannedPasses ?? 0} Entered
            </span>
            <span className="text-sm font-bold text-content-secondary">
              {stats?.notScannedPasses ?? 0} Remaining
            </span>
            <span className="text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
              {stats?.swagClaimed ?? 0} Goodies
            </span>
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              {stats?.lunchClaimed ?? 0} Food
            </span>
            <span className="text-xs text-content-muted">
              ({stats?.totalPassesIssued ?? 0} total issued)
            </span>
          </div>
          <div className="w-full max-w-md h-2 bg-bg-elevated rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{
                width: `${
                  stats?.totalPassesIssued
                    ? Math.round(((stats.scannedPasses ?? 0) / stats.totalPassesIssued) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        <Link
          href="/admin/entries"
          className="px-4 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
        >
          <span>View Live Entry Data</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Revenue + Quick Links Banner */}
      <div className="bg-white border border-border-default rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <span className="text-xs text-content-secondary font-medium block">
            Verified Revenue
          </span>
          <span className="text-2xl sm:text-3xl font-black font-display text-content-primary tracking-tight mt-0.5 block">
            ₹{(stats?.totalRevenue ?? 0).toLocaleString("en-IN")}
          </span>
          <span className="text-[11px] text-emerald-700 font-semibold mt-0.5 block">
            ✓ Calculated strictly from manually verified &amp; confirmed transactions
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/google-forms"
            className="px-3.5 py-2 rounded-xl bg-bg-elevated border border-border-default text-xs font-bold text-content-primary"
          >
            Google Forms Sync
          </Link>
          <Link
            href="/admin/failed-emails"
            className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <MailWarning className="w-3.5 h-3.5" />
            <span>Failed Emails ({stats?.failedEmails ?? 0})</span>
          </Link>
          <a
            href={`/api/admin/reports/export?eventId=${encodeURIComponent(selectedEventId)}&format=xlsx`}
            className="px-3.5 py-2 rounded-xl bg-accent-primary/20 border border-accent-primary/40 text-[#B45309] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Report</span>
          </a>
        </div>
      </div>

      {/* Charts Row: Daily Registrations + Source Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-content-primary">Daily Registration &amp; Verification Trend</h2>
            <div className="flex items-center gap-3 text-[11px] text-content-muted">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-accent-secondary inline-block" /> Total
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Verified
              </span>
            </div>
          </div>

          {loading && !stats ? (
            <div className="h-44 flex items-end gap-2 pt-4">
              {Array.from({ length: 7 }).map((_, idx) => (
                <div key={idx} className="flex-1 flex flex-col items-center gap-1.5">
                  <Skeleton className="w-full max-w-[32px] h-28 rounded-t" />
                  <Skeleton className="h-2.5 w-8" />
                </div>
              ))}
            </div>
          ) : dailySeries.length === 0 ? (
            <div className="h-40 flex items-center justify-center text-xs text-content-muted">
              No daily registration history yet.
            </div>
          ) : (
            <div className="h-44 flex items-end gap-2 pt-4">
              {dailySeries.map((d) => {
                const totalH = Math.max(8, Math.round((d.total / maxDaily) * 100));
                const verH = Math.round((d.verified / maxDaily) * 100);
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                    <div className="w-full flex items-end justify-center gap-0.5 h-32">
                      <div
                        className="w-3 sm:w-4 bg-accent-secondary/85 rounded-t transition-all"
                        style={{ height: `${totalH}%` }}
                        title={`${d.date}: ${d.total} total`}
                      />
                      <div
                        className="w-3 sm:w-4 bg-emerald-500 rounded-t transition-all"
                        style={{ height: `${verH}%` }}
                        title={`${d.date}: ${d.verified} verified`}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-content-muted truncate">
                      {d.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-4">
          <h2 className="text-sm font-bold text-content-primary">Registration Sources</h2>
          <div className="space-y-3 text-xs">
            {[
              { key: "GOOGLE_FORM", label: "Google Forms Sync", bar: "bg-purple-500" },
              { key: "CSV_IMPORT", label: "CSV Bulk Import", bar: "bg-indigo-500" },
              { key: "DIRECT", label: "Web Registration", bar: "bg-accent-primary" },
              { key: "ADMIN_MANUAL", label: "Admin Manual Entry", bar: "bg-slate-600" },
            ].map((item) => {
              const val = sourceBreakdown[item.key] || 0;
              const pct = Math.round((val / totalSources) * 100);
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>{item.label}</span>
                    <span>{val} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2 bg-bg-elevated rounded-full overflow-hidden">
                    <div className={`h-full ${item.bar}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Event-Wise Statistics Table */}
      <div className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-content-primary flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent-primary" />
            <span>Event-Wise Statistics</span>
          </h2>
          <Link href="/admin/events" className="text-xs font-bold text-accent-secondary hover:underline">
            Manage Events &rarr;
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border-subtle text-[10px] uppercase text-content-muted">
                <th className="py-2.5 px-2">Event</th>
                <th className="py-2.5 px-2">Total</th>
                <th className="py-2.5 px-2">Pending</th>
                <th className="py-2.5 px-2">Verified</th>
                <th className="py-2.5 px-2">Rejected</th>
                <th className="py-2.5 px-2">Tickets</th>
                <th className="py-2.5 px-2">Mail Sent</th>
                <th className="py-2.5 px-2">Failed</th>
                <th className="py-2.5 px-2 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && !stats ? (
                <TableRowsSkeleton rows={3} cols={9} />
              ) : eventBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-content-muted">
                    No event statistics recorded yet.
                  </td>
                </tr>
              ) : (
                eventBreakdown.map((ev) => (
                  <tr key={ev.eventId} className="hover:bg-bg-secondary/50">
                    <td className="py-2.5 px-2 font-bold text-content-primary">{ev.eventTitle}</td>
                    <td className="py-2.5 px-2 font-semibold">{ev.total}</td>
                    <td className="py-2.5 px-2 text-amber-700 font-bold">{ev.pending}</td>
                    <td className="py-2.5 px-2 text-emerald-700 font-bold">{ev.verified}</td>
                    <td className="py-2.5 px-2 text-red-700">{ev.rejected}</td>
                    <td className="py-2.5 px-2">{ev.ticketsGenerated}</td>
                    <td className="py-2.5 px-2 text-blue-700 font-semibold">{ev.emailsSent}</td>
                    <td className="py-2.5 px-2 text-red-700">{ev.failedEmails}</td>
                    <td className="py-2.5 px-2 text-right font-bold">
                      ₹{Number(ev.revenue || 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Today's Registrations */}
      <div className="bg-white border border-border-default rounded-card p-5 shadow-subtle">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-content-primary">Recent Registrations Today</h2>
          <Link
            href="/admin/registrations"
            className="text-xs text-accent-primary hover:underline font-semibold flex items-center gap-1"
          >
            <span>View All Registrations</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {loading && !stats ? (
          <TableRowsSkeleton rows={3} cols={4} asTableRows={false} />
        ) : todayRegistrations.length === 0 ? (
          <div className="py-8 text-center flex flex-col items-center justify-center">
            <Users className="w-6 h-6 text-content-muted mb-2" />
            <p className="text-xs font-semibold text-content-secondary">No registrations recorded today yet</p>
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {todayRegistrations.map((reg) => (
              <div key={reg.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-content-primary">{reg.full_name}</div>
                  <div className="font-mono text-[11px] text-content-muted">
                    {reg.registration_code || reg.enrollment_id} · {reg.events?.title || ""}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold">₹{reg.amount ?? 0}</span>
                  <PaymentStatusBadge status={reg.payment_status || reg.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

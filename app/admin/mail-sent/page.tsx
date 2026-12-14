"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  MailCheck,
  Search,
  RefreshCw,
  Download,
  Send,
  Eye,
  History,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { EmailStatusBadge } from "@/components/admin/StatusBadge";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";
import { Skeleton } from "@/components/ui/Skeleton";

export default function MailSentPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [jobs, setJobs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Email Details / History Modal
  const [detailJob, setDetailJob] = useState<any | null>(null);
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        bucket: "sent",
        eventId,
        search,
        page: String(page),
        pageSize: "25",
      }).toString();
      const res = await fetch(`/api/admin/email-jobs?${q}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setJobs(json.jobs || []);
        setTotal(json.total || 0);
        setTotalPages(json.totalPages || 1);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, [eventId, search, page]);

  useEffect(() => {
    const t = setTimeout(loadJobs, 200);
    return () => clearTimeout(t);
  }, [loadJobs]);

  const openEmailHistory = async (job: any) => {
    setDetailJob(job);
    setHistoryLoading(true);
    setHistoryLogs([]);
    try {
      const res = await fetch(`/api/admin/email-jobs?bookingId=${encodeURIComponent(job.booking_id)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setHistoryLogs(json.logs || []);
      }
    } catch {
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleResend = async (job: any) => {
    if (!window.confirm(`Resend ticket email to ${job.recipient_email}?`)) return;
    setBusyId(job.id);
    setToast(null);
    try {
      const res = await fetch("/api/admin/email-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resend",
          bookingId: job.booking_id,
          jobId: job.id,
        }),
      });
      const json = await res.json();
      setToast({
        type: json.emailSent ? "success" : "error",
        text: json.message || json.error,
      });
      await loadJobs();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <MailCheck className="w-6 h-6 text-emerald-600" />
            <span>Mail Sent</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Only successfully processed ticket emails enter this ledger. Distinguishes SMTP acceptance from webhook-confirmed delivery.
          </p>
        </div>
        <button
          type="button"
          onClick={loadJobs}
          className="p-2 rounded-input bg-white border border-border-default text-content-secondary hover:text-content-primary self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
        </button>
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-card border text-xs font-semibold ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by recipient email..."
            className="w-full pl-9 pr-3 py-2 rounded-input bg-bg-secondary border border-border-default text-xs"
          />
        </div>
        <select
          value={eventId}
          onChange={(e) => {
            setPage(1);
            setEventId(e.target.value);
          }}
          className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold"
        >
          <option value="ALL">All Events</option>
          {eventsList.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-border-subtle rounded-card shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-secondary border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-content-muted">
                <th className="py-3 px-3">Registration ID</th>
                <th className="py-3 px-3">Attendee</th>
                <th className="py-3 px-3">Email Address</th>
                <th className="py-3 px-3">Event</th>
                <th className="py-3 px-3">Ticket ID</th>
                <th className="py-3 px-3">Sent Timestamp</th>
                <th className="py-3 px-3">Delivery Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading && jobs.length === 0 ? (
                <TableRowsSkeleton rows={6} cols={8} />
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-content-muted">
                    No sent ticket emails recorded yet.
                  </td>
                </tr>
              ) : (
                jobs.map((job) => {
                  const booking = job.bookings;
                  const pass = Array.isArray(job.passes) ? job.passes[0] : job.passes;
                  return (
                    <tr key={job.id} className="hover:bg-bg-secondary/60">
                      <td className="py-3 px-3 font-mono font-bold text-accent-secondary text-[11px]">
                        {booking?.registration_code || booking?.enrollment_id || "-"}
                      </td>
                      <td className="py-3 px-3 font-bold text-content-primary">
                        {booking?.full_name || "-"}
                      </td>
                      <td className="py-3 px-3 text-content-secondary">{job.recipient_email}</td>
                      <td className="py-3 px-3 text-content-primary max-w-[180px] truncate">
                        {job.events?.title || "AWS Event"}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-content-primary">
                        {pass?.pass_code || "-"}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-content-muted whitespace-nowrap">
                        {job.sent_at || job.last_attempt_at
                          ? new Date(job.sent_at || job.last_attempt_at).toLocaleString("en-IN")
                          : "-"}
                      </td>
                      <td className="py-3 px-3">
                        <EmailStatusBadge status={job.status} />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEmailHistory(job)}
                            className="px-2.5 py-1.5 rounded-input border border-border-default text-[11px] font-bold inline-flex items-center gap-1 hover:bg-bg-elevated"
                            title="View Email Details & History"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Details</span>
                          </button>
                          {pass?.id && (
                            <a
                              href={`/api/admin/tickets/${pass.id}/pdf`}
                              className="p-1.5 rounded-input border border-border-default hover:bg-bg-elevated"
                              title="Download Ticket PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => handleResend(job)}
                            className="px-2.5 py-1.5 rounded-input bg-accent-secondary text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                            title="Resend Email"
                          >
                            {busyId === job.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Resend</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-border-subtle flex items-center justify-between text-xs text-content-secondary">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} sent)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 rounded-input border border-border-default disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1.5 rounded-input border border-border-default disabled:opacity-40 inline-flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Email Details & History Modal */}
      {detailJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-border-default rounded-card max-w-xl w-full p-6 shadow-elevated space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-content-primary flex items-center gap-2">
                <History className="w-4 h-4 text-accent-secondary" />
                <span>Email Delivery Details &amp; History</span>
              </h3>
              <button
                type="button"
                onClick={() => setDetailJob(null)}
                className="p-1.5 rounded-lg hover:bg-bg-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-bg-secondary border border-border-subtle rounded-input p-3.5 text-xs space-y-1">
              <div><span className="text-content-muted">Recipient:</span> <strong>{detailJob.recipient_email}</strong></div>
              <div><span className="text-content-muted">Status:</span> <EmailStatusBadge status={detailJob.status} /></div>
              <div><span className="text-content-muted">Provider Message ID:</span> <span className="font-mono">{detailJob.provider_message_id || "—"}</span></div>
              <div><span className="text-content-muted">Delivered At:</span> <span>{detailJob.delivered_at ? new Date(detailJob.delivered_at).toLocaleString("en-IN") : "Pending webhook confirmation (SMTP Accepted)"}</span></div>
            </div>

            {detailJob.provider_response && (
              <div>
                <div className="text-[10px] font-bold uppercase text-content-muted mb-1">Provider Response</div>
                <pre className="text-[11px] font-mono bg-slate-900 text-slate-100 p-3 rounded-input overflow-x-auto">
                  {JSON.stringify(detailJob.provider_response, null, 2)}
                </pre>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase text-content-muted">Attempt History</div>
              {historyLoading ? (
                <div className="space-y-2 py-2">
                  <Skeleton className="h-12 w-full rounded-input" />
                  <Skeleton className="h-12 w-full rounded-input" />
                </div>
              ) : historyLogs.length === 0 ? (
                <p className="text-xs text-content-muted">No granular attempt logs recorded.</p>
              ) : (
                historyLogs.map((l) => (
                  <div key={l.id} className="p-2.5 border border-border-subtle rounded-input text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{l.subject}</div>
                      <div className="text-[11px] text-content-muted">
                        Attempt #{l.attempt_number || 1} · {l.delivery_status || l.status}
                      </div>
                    </div>
                    <span className="text-[11px] text-content-muted shrink-0">
                      {new Date(l.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

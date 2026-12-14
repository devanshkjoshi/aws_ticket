"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  MailWarning,
  RefreshCw,
  RotateCw,
  Search,
  Loader2,
  Send,
  AlertCircle,
} from "lucide-react";
import { BulkProgressModal } from "@/components/admin/BulkProgressModal";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";

export default function FailedEmailsPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBookingIds, setSelectedBookingIds] = useState<Set<string>>(new Set());
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [bulkBatchId, setBulkBatchId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  const loadFailed = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        bucket: "failed",
        eventId,
        search,
        pageSize: "50",
      }).toString();
      const res = await fetch(`/api/admin/email-jobs?${q}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setJobs(json.jobs || []);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, [eventId, search]);

  useEffect(() => {
    const t = setTimeout(loadFailed, 200);
    return () => clearTimeout(t);
  }, [loadFailed]);

  const toggleSelect = (bookingId: string) => {
    setSelectedBookingIds((prev) => {
      const next = new Set(prev);
      if (next.has(bookingId)) next.delete(bookingId);
      else next.add(bookingId);
      return next;
    });
  };

  const retrySingle = async (job: any) => {
    setRetryingId(job.id);
    setToast(null);
    try {
      const res = await fetch("/api/admin/email-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retry_single",
          jobId: job.id,
          bookingId: job.booking_id,
          ignoreBackoff: true,
        }),
      });
      const json = await res.json();
      setToast({
        type: json.emailSent ? "success" : "error",
        text: json.message || json.error,
      });
      await loadFailed();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setRetryingId(null);
    }
  };

  const retryBulk = async (action: "retry_selected" | "retry_all_eligible") => {
    const ids = Array.from(selectedBookingIds);
    if (action === "retry_selected" && ids.length === 0) {
      setToast({ type: "error", text: "Select at least one failed email first." });
      return;
    }

    try {
      const res = await fetch("/api/admin/email-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          bookingIds: ids,
          eventId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to start retry batch.");
      setSelectedBookingIds(new Set());
      if (json.batchId) {
        setBulkBatchId(json.batchId);
      } else {
        setToast({ type: "success", text: json.message });
      }
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <MailWarning className="w-6 h-6 text-red-600" />
            <span>Failed Emails</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Failed deliveries are tracked with exponential backoff and retried safely without creating duplicate tickets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={selectedBookingIds.size === 0}
            onClick={() => retryBulk("retry_selected")}
            className="px-3.5 py-2 rounded-input bg-accent-secondary text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Retry Selected ({selectedBookingIds.size})</span>
          </button>
          <button
            type="button"
            onClick={() => retryBulk("retry_all_eligible")}
            className="px-3.5 py-2 rounded-input bg-accent-primary text-[#16191F] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Retry All Eligible</span>
          </button>
          <button
            type="button"
            onClick={loadFailed}
            className="p-2 rounded-input bg-white border border-border-default text-content-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
          </button>
        </div>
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by email or error message..."
            className="w-full pl-9 pr-3 py-2 rounded-input bg-bg-secondary border border-border-default text-xs"
          />
        </div>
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
      </div>

      <div className="bg-white border border-border-subtle rounded-card shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-secondary border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-content-muted">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={jobs.length > 0 && jobs.every((j) => selectedBookingIds.has(j.booking_id))}
                    onChange={() => {
                      if (jobs.length > 0 && jobs.every((j) => selectedBookingIds.has(j.booking_id))) {
                        setSelectedBookingIds(new Set());
                      } else {
                        setSelectedBookingIds(new Set(jobs.map((j) => j.booking_id)));
                      }
                    }}
                  />
                </th>
                <th className="py-3 px-3">Attendee</th>
                <th className="py-3 px-3">Email Address</th>
                <th className="py-3 px-3">Registration ID</th>
                <th className="py-3 px-3">Error Message</th>
                <th className="py-3 px-3">Attempts</th>
                <th className="py-3 px-3">Last Attempt</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading && jobs.length === 0 ? (
                <TableRowsSkeleton rows={6} cols={8} />
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-content-muted">
                    No failed emails! All verified ticket deliveries succeeded.
                  </td>
                </tr>
              ) : (
                jobs.map((job) => {
                  const booking = job.bookings;
                  return (
                    <tr key={job.id} className="hover:bg-bg-secondary/60">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedBookingIds.has(job.booking_id)}
                          onChange={() => toggleSelect(job.booking_id)}
                        />
                      </td>
                      <td className="py-3 px-3 font-bold text-content-primary">
                        {booking?.full_name || "-"}
                      </td>
                      <td className="py-3 px-3 text-content-secondary">{job.recipient_email}</td>
                      <td className="py-3 px-3 font-mono font-bold text-accent-secondary text-[11px]">
                        {booking?.registration_code || booking?.enrollment_id || "-"}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="flex items-start gap-1 text-red-700 text-[11px]">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{job.last_error || "SMTP delivery failed"}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-bold text-content-primary">
                        {job.attempt_count || 1} / {job.max_attempts || 5}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-content-muted whitespace-nowrap">
                        {job.last_attempt_at ? new Date(job.last_attempt_at).toLocaleString("en-IN") : "-"}
                        {job.next_retry_at && (
                          <div className="text-[10px] text-amber-700">
                            Backoff until {new Date(job.next_retry_at).toLocaleTimeString("en-IN")}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          disabled={retryingId === job.id}
                          onClick={() => retrySingle(job)}
                          className="px-3 py-1.5 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          {retryingId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RotateCw className="w-3 h-3" />
                          )}
                          <span>Retry Email</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <BulkProgressModal
        batchId={bulkBatchId}
        onClose={() => setBulkBatchId(null)}
        onCompleted={loadFailed}
      />
    </div>
  );
}

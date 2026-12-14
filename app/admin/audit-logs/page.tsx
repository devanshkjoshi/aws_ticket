"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ShieldAlert, Search, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";

export default function AuditLogsPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        eventId,
        action,
        search,
        page: String(page),
        pageSize: "40",
      }).toString();
      const res = await fetch(`/api/admin/audit-logs?${q}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setLogs(json.logs || []);
        setTotal(json.total || 0);
        setTotalPages(json.totalPages || 1);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, [eventId, action, search, page]);

  useEffect(() => {
    const t = setTimeout(loadLogs, 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-accent-primary" />
            <span>Audit Logs</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Immutable security trail of payment verifications, rejections, ticket issuances, email deliveries, CSV imports, and form syncs.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          className="p-2 rounded-input bg-white border border-border-default text-content-secondary self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
        </button>
      </div>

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
            placeholder="Search by admin username, action, or entity ID..."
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
        <select
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold"
        >
          <option value="ALL">All Actions</option>
          <option value="PAYMENT_VERIFIED">PAYMENT_VERIFIED</option>
          <option value="PAYMENT_REJECTED">PAYMENT_REJECTED</option>
          <option value="TICKET_GENERATED">TICKET_GENERATED</option>
          <option value="TICKET_PDF_REGENERATED">TICKET_PDF_REGENERATED</option>
          <option value="EMAIL_SENT">EMAIL_SENT</option>
          <option value="EMAIL_RESENT">EMAIL_RESENT</option>
          <option value="EMAIL_FAILED">EMAIL_FAILED</option>
          <option value="CSV_IMPORT_COMPLETED">CSV_IMPORT_COMPLETED</option>
          <option value="GOOGLE_FORM_SYNC">GOOGLE_FORM_SYNC</option>
        </select>
      </div>

      <div className="bg-white border border-border-subtle rounded-card shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-bg-secondary border-b border-border-subtle text-[10px] uppercase text-content-muted">
                <th className="py-3 px-3">Timestamp</th>
                <th className="py-3 px-3">Actor</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-3">Entity</th>
                <th className="py-3 px-3">Details / State</th>
                <th className="py-3 px-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && logs.length === 0 ? (
                <TableRowsSkeleton rows={8} cols={6} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-content-muted">
                    No audit records found.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-bg-secondary/50">
                    <td className="py-2.5 px-3 text-[11px] text-content-muted whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] font-bold">
                      @{l.admin_username || l.details?.admin_username || "system"}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-bg-elevated border border-border-subtle font-mono text-[10px] font-bold text-content-primary">
                        {l.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-content-secondary">
                      {l.entity_type} {l.entity_id ? `· ${String(l.entity_id).slice(0, 8)}` : ""}
                    </td>
                    <td className="py-2.5 px-3 max-w-md">
                      <pre className="text-[10px] font-mono text-content-secondary whitespace-pre-wrap break-all">
                        {JSON.stringify(l.after_state || l.details || {})}
                      </pre>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] text-content-muted">
                      {l.ip_address || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-border-subtle flex items-center justify-between text-xs text-content-secondary">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} events)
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
    </div>
  );
}

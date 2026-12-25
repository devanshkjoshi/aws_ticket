"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Download,
  ExternalLink,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Send,
  Mail,
  UserPlus,
  X,
  Zap,
  Image as ImageIcon,
  Trash2,
} from "lucide-react";
import {
  PaymentStatusBadge,
  TicketStatusBadge,
  EmailStatusBadge,
  SourceBadge,
  EntryStatusBadge,
  VolunteerTagBadge,
} from "./StatusBadge";
import { extractVolunteerRole, isVolunteerRecord } from "@/lib/services/volunteer-import";
import { RegistrationDetailDrawer } from "./RegistrationDetailDrawer";
import { BulkProgressModal } from "./BulkProgressModal";
import { TableRowsSkeleton } from "./AdminSkeletons";
import { MediaLightboxModal } from "./DriveMediaPreview";
import { InlineAttendeeNameEditor } from "./InlineAttendeeNameEditor";
import { collectRegistrationMedia, type ResolvedMediaItem } from "@/lib/media/google-drive";
import { formatDripCountdown } from "@/lib/email/drip-scheduler";
import {
  DripPacingControls,
  DripQueueStatusBanner,
  useDripQueue,
  type DripTargetItem,
} from "./DripQueueBar";

interface RegistrationsWorkspaceProps {
  title: string;
  subtitle: string;
  bucket: "all" | "pending_verification" | "verified" | "rejected";
  allowBulkVerify?: boolean;
  allowBulkSendTickets?: boolean;
}

export function RegistrationsWorkspace({
  title,
  subtitle,
  bucket,
  allowBulkVerify = false,
  allowBulkSendTickets = false,
}: RegistrationsWorkspaceProps) {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string; passTypes?: any[] }>>([]);
  const [eventId, setEventId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [emailStatus, setEmailStatus] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [fastVerifyMode, setFastVerifyMode] = useState<boolean>(bucket === "pending_verification");
  const [photoModal, setPhotoModal] = useState<{ reg: any; items: ResolvedMediaItem[] } | null>(null);
  const [bulkBatchId, setBulkBatchId] = useState<string | null>(null);
  const [dripDelaySec, setDripDelaySec] = useState<number>(0);
  const [dripJitter, setDripJitter] = useState<boolean>(true);
  const dripQueue = useDripQueue();
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Manual Entry Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualForm, setManualForm] = useState({
    eventId: "",
    passTypeId: "",
    fullName: "",
    email: "",
    mobileNumber: "",
    enrollmentId: "",
    collegeInstitution: "LJIET",
    department: "Computer Engineering",
    yearSemester: "1st Year",
    passCategory: "Builder Pass",
    numPasses: 1,
    amount: 0,
    paymentMode: "UPI",
    upiTransactionId: "",
    verifyAndSendNow: true,
  });

  useEffect(() => {
    try {
      const qsSource = new URLSearchParams(window.location.search).get("source");
      if (qsSource) {
        setSource(qsSource);
        setShowMoreFilters(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events && d.events.length > 0) {
          setEventsList(d.events);
          const firstEv = d.events[0];
          const firstPt = firstEv.passTypes?.[0];
          setManualForm((prev) => ({
            ...prev,
            eventId: prev.eventId || firstEv.id,
            passTypeId: prev.passTypeId || firstPt?.id || "",
            passCategory: firstPt?.name || prev.passCategory,
            amount: firstPt?.effectivePrice ?? firstPt?.price ?? 0,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        bucket,
        eventId,
        search,
        paymentStatus,
        emailStatus,
        source,
        dateFrom,
        dateTo,
        page: String(page),
        pageSize: "25",
      }).toString();

      const res = await fetch(`/api/admin/registrations?${q}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setRows(json.registrations || []);
        setTotal(json.total || 0);
        setTotalPages(json.totalPages || 1);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [bucket, eventId, search, paymentStatus, emailStatus, source, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!search) {
      loadData();
      return;
    }
    const t = setTimeout(loadData, 180);
    return () => clearTimeout(t);
  }, [loadData, search]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manualForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Manual entry failed.");
      setToast({
        type: json.verifyResult?.emailSent === false ? "error" : "success",
        text: json.message || "Manual registration saved.",
      });
      setShowManualModal(false);
      setManualForm((prev) => ({
        ...prev,
        fullName: "",
        email: "",
        mobileNumber: "",
        enrollmentId: "",
        upiTransactionId: "",
      }));
      await loadData();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setManualSaving(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    if (rows.length > 0 && rows.every((r) => selectedIds.has(r.id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  };

  const handleRowRenameAttendee = async (regId: string, newName: string) => {
    setToast(null);
    const res = await fetch(`/api/admin/registrations/${regId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_name", fullName: newName }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setToast({ type: "error", text: json.error || "Failed to update attendee name." });
      throw new Error(json.error || "Failed to update attendee name.");
    }
    const savedName = json.fullName || newName;
    setRows((prev) =>
      prev.map((row) =>
        row.id === regId
          ? {
              ...row,
              full_name: savedName,
              passes: Array.isArray(row.passes)
                ? row.passes.map((p: any) => ({ ...p, attendee_name: savedName }))
                : row.passes
                ? { ...row.passes, attendee_name: savedName }
                : row.passes,
            }
          : row
      )
    );
    setToast({ type: "success", text: json.message || `Name updated to "${savedName}".` });
  };

  const handleRowDeleteAttendee = async (reg: any) => {
    const ok = window.confirm(
      `Permanently delete attendee "${reg.full_name}" (${reg.registration_code || reg.email})?\n\nThis removes their registration, QR ticket pass, and payment records so they can re-register if needed.`
    );
    if (!ok) return;

    setRowBusyId(reg.id);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/registrations/${reg.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete attendee.");
      }
      setRows((prev) => prev.filter((row) => row.id !== reg.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(reg.id);
        return next;
      });
      if (activeBookingId === reg.id) setActiveBookingId(null);
      setToast({ type: "success", text: json.message || `Deleted "${reg.full_name}".` });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to delete attendee." });
    } finally {
      setRowBusyId(null);
    }
  };

  const handleBulkDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const ok = window.confirm(
      `Permanently delete ${ids.length} selected attendee registration(s) along with their passes and payment records? This cannot be undone.`
    );
    if (!ok) return;

    setToast(null);
    try {
      const res = await fetch("/api/admin/registrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingIds: ids }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete selected attendees.");
      }
      setSelectedIds(new Set());
      setToast({ type: "success", text: json.message || `Deleted ${ids.length} attendee(s).` });
      await loadData();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Bulk delete failed." });
    }
  };

  const handleRowVerifyAndSend = async (reg: any) => {
    if (!fastVerifyMode && !window.confirm(`Verify payment of ₹${reg.amount} for ${reg.full_name} and email ticket?`)) {
      return;
    }
    setRowBusyId(reg.id);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/registrations/${reg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_and_send",
          backgroundEmail: fastVerifyMode,
        }),
      });
      const json = await res.json();
      setToast({
        type: json.emailSent || json.emailQueued ? "success" : "error",
        text: json.message || json.error || "Processed.",
      });
      if (json.verified) {
        setRows((prev) =>
          bucket === "pending_verification"
            ? prev.filter((row) => row.id !== reg.id)
            : prev.map((row) =>
                row.id === reg.id
                  ? {
                      ...row,
                      status: "CONFIRMED",
                      payment_status: "VERIFIED",
                      ticket_status: json.ticketGenerated ? "GENERATED" : row.ticket_status,
                      email_status: json.emailSent
                        ? "SENT"
                        : json.emailQueued
                          ? "PROCESSING"
                          : "FAILED",
                      passes: json.pass ? [json.pass] : row.passes,
                    }
                  : row
              )
        );
      }
      void loadData();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setRowBusyId(null);
    }
  };

  const handleRowReject = async (reg: any) => {
    const reason = window.prompt(`Reject payment for ${reg.full_name}? Enter reason (optional):`, "");
    if (reason === null) return;
    setRowBusyId(reg.id);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/registrations/${reg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", reason }),
      });
      const json = await res.json();
      setToast({
        type: json.success ? "success" : "error",
        text: json.message || json.error,
      });
      await loadData();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setRowBusyId(null);
    }
  };

  const collectDripTargets = async (
    action: "bulk_verify_send" | "bulk_send_tickets",
    selectAllEligible: boolean,
    ids: string[]
  ): Promise<DripTargetItem[]> => {
    if (!selectAllEligible) {
      const idSet = new Set(ids);
      return rows
        .filter((r) => idSet.has(r.id))
        .map((r) => ({ id: r.id, label: r.full_name || r.email, email: r.email }));
    }
    const collected: DripTargetItem[] = [];
    for (let p = 1; p <= 5; p++) {
      const qs = new URLSearchParams({
        page: String(p),
        pageSize: "100",
        eventId,
        bucket,
      });
      if (action === "bulk_send_tickets") {
        qs.set("paymentStatus", "VERIFIED");
      }
      const res = await fetch(`/api/admin/registrations?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) break;
      const json = await res.json();
      const pageRows: any[] = json.registrations || [];
      for (const r of pageRows) {
        if (
          action === "bulk_verify_send" &&
          (r.payment_status === "PENDING_VERIFICATION" ||
            r.payment_status === "CLARIFICATION_REQUESTED")
        ) {
          collected.push({ id: r.id, label: r.full_name || r.email, email: r.email });
        } else if (
          action === "bulk_send_tickets" &&
          r.payment_status === "VERIFIED" &&
          (r.email_status === "NOT_SENT" || r.email_status === "FAILED")
        ) {
          collected.push({ id: r.id, label: r.full_name || r.email, email: r.email });
        }
      }
      if (p >= (json.totalPages || 1)) break;
    }
    return collected;
  };

  const triggerBulk = async (
    action: "bulk_verify_send" | "bulk_reject" | "bulk_send_tickets",
    selectAllEligible = false
  ) => {
    const ids = Array.from(selectedIds);
    if (!selectAllEligible && ids.length === 0) {
      setToast({ type: "error", text: "Select at least one registration first." });
      return;
    }

    if (action !== "bulk_reject" && dripDelaySec > 0) {
      const targets = await collectDripTargets(action, selectAllEligible, ids);
      if (targets.length === 0) {
        setToast({ type: "error", text: "No eligible registrations found for drip queue." });
        return;
      }
      if (
        !window.confirm(
          `Start Anti-Spam Auto-Drip Queue for ${targets.length} registration(s) (1 email every ${formatDripCountdown(dripDelaySec)}${dripJitter ? " +0-3s jitter" : ""})? Keep this tab open until complete.`
        )
      ) {
        return;
      }
      setSelectedIds(new Set());
      setToast(null);
      await dripQueue.start({
        targets,
        delaySeconds: dripDelaySec,
        jitterEnabled: dripJitter,
        sendOne: async (item) => {
          const res = await fetch(`/api/admin/registrations/${item.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              action === "bulk_verify_send"
                ? { action: "verify_and_send", backgroundEmail: false }
                : { action: "resend_email" }
            ),
          });
          const json = await res.json();
          return {
            ok: Boolean(res.ok && json.emailSent),
            error: json.error || json.message || "Email failed",
          };
        },
        onComplete: async (summary) => {
          setToast({
            type: summary.failedCount > 0 && summary.sentCount === 0 ? "error" : "success",
            text: `Auto-Drip ${summary.stoppedEarly ? "stopped" : "completed"}: ${summary.sentCount} ticket email(s) delivered, ${summary.failedCount} failed.`,
          });
          await loadData();
        },
      });
      return;
    }

    let rejectionReason = "";
    if (action === "bulk_reject") {
      const r = window.prompt(
        `Reject ${selectAllEligible ? "all eligible" : ids.length} selected payment(s)? Reason (optional):`,
        ""
      );
      if (r === null) return;
      rejectionReason = r;
    } else {
      const label = selectAllEligible ? "all eligible registrations" : `${ids.length} selected registration(s)`;
      if (!window.confirm(`Start background bulk processing for ${label}?`)) return;
    }

    try {
      const res = await fetch("/api/admin/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          bookingIds: ids,
          selectAllEligible,
          eventId,
          rejectionReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bulk job failed to start.");
      setSelectedIds(new Set());
      if (json.batchId) {
        setBulkBatchId(json.batchId);
      } else {
        setToast({ type: "success", text: json.message });
        await loadData();
      }
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary">
            {title}
          </h1>
          <p className="text-xs text-content-muted mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(bucket === "pending_verification" || bucket === "all") && (
            <button
              type="button"
              onClick={() => setFastVerifyMode((v) => !v)}
              title="Skip confirm popups and send ticket PDFs in the background for rapid-fire verification"
              className={`px-3 py-2 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                fastVerifyMode
                  ? "bg-amber-50 border-amber-300 text-amber-900 shadow-xs"
                  : "bg-white border-border-default text-content-secondary hover:border-accent-primary"
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${fastVerifyMode ? "text-amber-600 fill-amber-500" : "text-content-muted"}`} />
              <span>{fastVerifyMode ? "Fast Queue: 1-Click ON" : "Fast Queue: OFF"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="px-3.5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Manual Entry</span>
          </button>
          <a
            href={`/api/admin/reports/export?eventId=${encodeURIComponent(eventId)}&dataset=${
              bucket === "pending_verification"
                ? "pending"
                : bucket === "verified"
                  ? "verified"
                  : bucket === "rejected"
                    ? "rejected"
                    : "registrations"
            }&format=csv`}
            className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-bold text-content-primary hover:border-accent-primary inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-input bg-white border border-border-default text-content-secondary hover:text-content-primary"
            title="Refresh"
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

      {/* Search & Multi-Filter Bar */}
      <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search name, email, Reg ID, mobile, or UPI Transaction ID..."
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

          {bucket === "all" && (
            <select
              value={paymentStatus}
              onChange={(e) => {
                setPage(1);
                setPaymentStatus(e.target.value);
              }}
              className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold"
            >
              <option value="ALL">All Payment Status</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="CLARIFICATION_REQUESTED">Clarification Requested</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowMoreFilters((v) => !v)}
            className={`px-3 py-2 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 ${
              showMoreFilters || emailStatus !== "ALL" || source !== "ALL" || dateFrom || dateTo
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-white border-border-default text-content-secondary hover:border-accent-primary"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{showMoreFilters ? "Hide Filters" : "More Filters"}</span>
          </button>
        </div>

        {showMoreFilters && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border-subtle">
            <select
              value={emailStatus}
              onChange={(e) => {
                setPage(1);
                setEmailStatus(e.target.value);
              }}
              className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold"
            >
              <option value="ALL">All Email Status</option>
              <option value="NOT_SENT">Not Sent</option>
              <option value="SENT">Sent</option>
              <option value="DELIVERED">Delivered</option>
              <option value="FAILED">Failed</option>
            </select>

            <select
              value={source}
              onChange={(e) => {
                setPage(1);
                setSource(e.target.value);
              }}
              className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold"
            >
              <option value="ALL">All Sources</option>
              <option value="GOOGLE_FORM">Google Form</option>
              <option value="CSV_IMPORT">CSV Import</option>
              <option value="DIRECT">Web Portal</option>
              <option value="ADMIN_MANUAL">Admin Entry</option>
            </select>

            <div className="flex items-center gap-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-content-muted" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setPage(1);
                  setDateFrom(e.target.value);
                }}
                className="px-2 py-1.5 rounded-input border border-border-default text-xs"
                title="From date"
              />
              <span className="text-content-muted">–</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setPage(1);
                  setDateTo(e.target.value);
                }}
                className="px-2 py-1.5 rounded-input border border-border-default text-xs"
                title="To date"
              />
            </div>
          </div>
        )}

        {/* Bulk Action Toolbar */}
        {(allowBulkVerify || allowBulkSendTickets || selectedIds.size > 0) && (
          <div className="pt-2 border-t border-border-subtle space-y-2.5">
            {(allowBulkVerify || allowBulkSendTickets) && (
              <>
                <DripPacingControls
                  delaySeconds={dripDelaySec}
                  onDelayChange={setDripDelaySec}
                  jitterEnabled={dripJitter}
                  onJitterChange={setDripJitter}
                  disabled={dripQueue.isActive}
                  compact={true}
                />
                <DripQueueStatusBanner
                  state={dripQueue.state}
                  onPause={dripQueue.pause}
                  onResume={dripQueue.resume}
                  onStop={dripQueue.stop}
                  onDismiss={dripQueue.reset}
                />
              </>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-content-secondary font-medium">
              <strong>{selectedIds.size}</strong> selected · <span>{total} total matching records</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {allowBulkVerify && (
                <>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || dripQueue.isActive}
                    onClick={() => triggerBulk("bulk_verify_send", false)}
                    className="px-3.5 py-1.5 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {dripDelaySec > 0
                        ? `Drip Verify & Send (${selectedIds.size})`
                        : `Bulk Verify & Send (${selectedIds.size})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={dripQueue.isActive}
                    onClick={() => triggerBulk("bulk_verify_send", true)}
                    className="px-3.5 py-1.5 rounded-input bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {dripDelaySec > 0 ? "Drip Verify All Eligible" : "Verify All Eligible"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || dripQueue.isActive}
                    onClick={() => triggerBulk("bulk_reject", false)}
                    className="px-3.5 py-1.5 rounded-input bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Bulk Reject ({selectedIds.size})</span>
                  </button>
                </>
              )}

              {allowBulkSendTickets && (
                <>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || dripQueue.isActive}
                    onClick={() => triggerBulk("bulk_send_tickets", false)}
                    className="px-3.5 py-1.5 rounded-input bg-accent-secondary text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {dripDelaySec > 0
                        ? `Drip Send Selected (${selectedIds.size})`
                        : `Send Selected Tickets (${selectedIds.size})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={dripQueue.isActive}
                    onClick={() => triggerBulk("bulk_send_tickets", true)}
                    className="px-3.5 py-1.5 rounded-input bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {dripDelaySec > 0 ? "Drip Send All Unsent" : "Send All Unsent Eligible"}
                    </span>
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={selectedIds.size === 0 || dripQueue.isActive}
                onClick={handleBulkDeleteSelected}
                className="px-3.5 py-1.5 rounded-input bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                title="Permanently delete selected attendees"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedIds.size})</span>
              </button>
            </div>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-border-subtle rounded-card shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-secondary border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-content-muted">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && rows.every((r) => selectedIds.has(r.id))}
                    onChange={toggleSelectAllOnPage}
                  />
                </th>
                <th className="py-3 px-3">Reg ID</th>
                <th className="py-3 px-3">Attendee</th>
                <th className="py-3 px-3">Event &amp; Pass</th>
                <th className="py-3 px-3">Payment &amp; TXN</th>
                <th className="py-3 px-3">Payment Status</th>
                <th className="py-3 px-3">Ticket</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading && rows.length === 0 ? (
                <TableRowsSkeleton rows={8} cols={10} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-content-muted">
                    No registrations match the current filters.
                  </td>
                </tr>
              ) : (
                rows.map((reg) => {
                  const pass = Array.isArray(reg.passes) ? reg.passes[0] : reg.passes;
                  const payment = Array.isArray(reg.payments) ? reg.payments[0] : reg.payments;
                  const txnRef = reg.upi_transaction_id || payment?.upi_reference || payment?.provider_payment_id || "-";
                  const isPending =
                    reg.payment_status === "PENDING_VERIFICATION" ||
                    reg.payment_status === "CLARIFICATION_REQUESTED";
                  const mediaItems = collectRegistrationMedia(reg);

                  return (
                    <tr
                      key={reg.id}
                      onClick={() => setActiveBookingId(reg.id)}
                      className="hover:bg-bg-secondary/60 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(reg.id)}
                          onChange={() => toggleSelect(reg.id)}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-accent-secondary text-[11px]">
                          {reg.registration_code || reg.enrollment_id}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <SourceBadge source={reg.registration_source} />
                          {isVolunteerRecord(reg, pass) && (
                            <VolunteerTagBadge role={extractVolunteerRole(reg)} />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <InlineAttendeeNameEditor
                          name={reg.full_name}
                          onSave={(newName) => handleRowRenameAttendee(reg.id, newName)}
                        />
                        <div className="text-[11px] text-content-muted">{reg.email}</div>
                        <div className="text-[11px] text-content-muted">{reg.mobile_number}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-content-primary max-w-[180px] truncate">
                          {reg.events?.title || "AWS Event"}
                        </div>
                        <div className="text-[11px] text-content-muted">
                          {reg.pass_category || reg.pass_types?.name || "Builder Pass"} · {reg.num_passes || 1}x
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-content-primary">₹{Number(reg.amount || 0).toFixed(0)}</div>
                        <div className="font-mono text-[10px] text-content-muted max-w-[140px] truncate" title={txnRef}>
                          {txnRef}
                        </div>
                        {mediaItems.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPhotoModal({ reg, items: mediaItems });
                            }}
                            className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-bold text-accent-secondary hover:bg-blue-100 transition-colors"
                          >
                            <img
                              src={mediaItems[0].thumbnailUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-4 h-4 rounded-xs object-cover bg-white"
                              onError={(ev) => {
                                (ev.currentTarget as HTMLImageElement).style.display = "none";
                              }}
                            />
                            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {mediaItems.length > 1 ? `View Photos (${mediaItems.length})` : "View Photo"}
                            </span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <PaymentStatusBadge status={reg.payment_status} />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <TicketStatusBadge status={reg.ticket_status} />
                          {pass && <EntryStatusBadge status={pass.entry_status} />}
                        </div>
                        {pass?.pass_code && (
                          <div className="font-mono text-[10px] text-content-primary mt-0.5">
                            {pass.pass_code}
                            {pass.entered_at
                              ? ` · In at ${new Date(pass.entered_at).toLocaleTimeString("en-IN", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}`
                              : ""}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <EmailStatusBadge status={reg.email_status} />
                      </td>
                      <td className="py-3 px-3 text-[11px] text-content-muted whitespace-nowrap">
                        {new Date(reg.submitted_at || reg.created_at).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </td>
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-2">
                          {isPending && (
                            <>
                              <button
                                type="button"
                                disabled={rowBusyId === reg.id}
                                onClick={() => handleRowVerifyAndSend(reg)}
                                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                                title="1-Click Verify & Send Ticket"
                              >
                                {rowBusyId === reg.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4" />
                                )}
                                <span>Verify</span>
                              </button>
                              <button
                                type="button"
                                disabled={rowBusyId === reg.id}
                                onClick={() => handleRowReject(reg)}
                                className="p-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                                title="Reject Payment"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {pass && (
                            <a
                              href={`/api/admin/tickets/${pass.id}/pdf`}
                              className="p-2.5 rounded-xl border border-border-default text-content-primary hover:bg-bg-elevated inline-flex items-center"
                              title="Download Ticket PDF"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={rowBusyId === reg.id}
                            onClick={() => handleRowDeleteAttendee(reg)}
                            className="p-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 inline-flex items-center"
                            title="Delete Attendee"
                            aria-label={`Delete ${reg.full_name}`}
                          >
                            <Trash2 className="w-4 h-4" />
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

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-border-subtle flex items-center justify-between text-xs text-content-secondary">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} records)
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

      <RegistrationDetailDrawer
        bookingId={activeBookingId}
        onClose={() => setActiveBookingId(null)}
        onUpdated={loadData}
      />

      <BulkProgressModal
        batchId={bulkBatchId}
        onClose={() => setBulkBatchId(null)}
        onCompleted={loadData}
      />

      {/* Manual Entry Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-border-default rounded-card max-w-xl w-full p-6 shadow-elevated space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-black text-content-primary flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-accent-primary" />
                <span>Manual Registration Entry</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-1.5 rounded-lg hover:bg-bg-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-content-secondary mb-1">Event *</label>
                  <select
                    required
                    value={manualForm.eventId}
                    onChange={(e) => {
                      const ev = eventsList.find((x) => x.id === e.target.value);
                      const pt = ev?.passTypes?.[0];
                      setManualForm((p) => ({
                        ...p,
                        eventId: e.target.value,
                        passTypeId: pt?.id || "",
                        passCategory: pt?.name || p.passCategory,
                        amount: pt?.effectivePrice ?? pt?.price ?? p.amount,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  >
                    <option value="">Select event...</option>
                    {eventsList.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Pass Category</label>
                  <select
                    value={manualForm.passTypeId}
                    onChange={(e) => {
                      const ev = eventsList.find((x) => x.id === manualForm.eventId);
                      const pt = ev?.passTypes?.find((t: any) => t.id === e.target.value);
                      setManualForm((p) => ({
                        ...p,
                        passTypeId: e.target.value,
                        passCategory: pt?.name || p.passCategory,
                        amount: pt?.effectivePrice ?? pt?.price ?? p.amount,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  >
                    {(eventsList.find((x) => x.id === manualForm.eventId)?.passTypes || []).map((pt: any) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.name} (₹{pt.effectivePrice ?? pt.price ?? 0})
                      </option>
                    ))}
                    <option value="">Custom / Default</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={manualForm.fullName}
                    onChange={(e) => setManualForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="Attendee Full Name"
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={manualForm.email}
                    onChange={(e) => setManualForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="student@ljku.edu.in"
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={manualForm.mobileNumber}
                    onChange={(e) => setManualForm((p) => ({ ...p, mobileNumber: e.target.value }))}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Enrollment / ID (Optional)</label>
                  <input
                    type="text"
                    value={manualForm.enrollmentId}
                    onChange={(e) => setManualForm((p) => ({ ...p, enrollmentId: e.target.value }))}
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 rounded-input border border-border-default font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Department / Branch</label>
                  <input
                    type="text"
                    value={manualForm.department}
                    onChange={(e) => setManualForm((p) => ({ ...p, department: e.target.value }))}
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Semester / Year</label>
                  <input
                    type="text"
                    value={manualForm.yearSemester}
                    onChange={(e) => setManualForm((p) => ({ ...p, yearSemester: e.target.value }))}
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={manualForm.amount}
                    onChange={(e) => setManualForm((p) => ({ ...p, amount: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-input border border-border-default"
                  />
                </div>

                <div>
                  <label className="block font-bold text-content-secondary mb-1">Payment Mode &amp; Reference</label>
                  <div className="flex gap-1.5">
                    <select
                      value={manualForm.paymentMode}
                      onChange={(e) => setManualForm((p) => ({ ...p, paymentMode: e.target.value }))}
                      className="px-2 py-2 rounded-input border border-border-default bg-white"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Complimentary">Free</option>
                    </select>
                    <input
                      type="text"
                      value={manualForm.upiTransactionId}
                      onChange={(e) => setManualForm((p) => ({ ...p, upiTransactionId: e.target.value }))}
                      placeholder="UTR / Receipt Ref"
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-input border border-border-default font-mono"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 p-3 rounded-input bg-emerald-50 border border-emerald-200 font-semibold text-emerald-900">
                <input
                  type="checkbox"
                  checked={manualForm.verifyAndSendNow}
                  onChange={(e) => setManualForm((p) => ({ ...p, verifyAndSendNow: e.target.checked }))}
                />
                <span>Verify payment, generate QR ticket &amp; send email immediately (uncheck to save in Pending Verification)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2 rounded-input border border-border-default font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualSaving}
                  className="px-4 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {manualSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{manualForm.verifyAndSendNow ? "Save, Verify & Send Ticket" : "Save as Pending"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {photoModal && (
        <MediaLightboxModal
          items={photoModal.items}
          title={`${photoModal.reg.full_name} — Uploaded Photo`}
          subtitle={`₹${Number(photoModal.reg.amount || 0).toFixed(0)} · Ref: ${
            photoModal.reg.upi_transaction_id || "—"
          } · ${photoModal.reg.events?.title || ""}`}
          canVerify={
            photoModal.reg.payment_status === "PENDING_VERIFICATION" ||
            photoModal.reg.payment_status === "CLARIFICATION_REQUESTED"
          }
          verifying={rowBusyId === photoModal.reg.id}
          onVerify={async () => {
            const target = photoModal.reg;
            setPhotoModal(null);
            await handleRowVerifyAndSend(target);
          }}
          onClose={() => setPhotoModal(null)}
        />
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Send,
  XCircle,
  RefreshCw,
  Loader2,
  Copy,
  Mail,
  UserCheck,
  CreditCard,
  Search,
} from "lucide-react";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";

export default function AdminApprovalsPage() {
  const [queueFilter, setQueueFilter] = useState<"pending_approval" | "approved_unpaid">("pending_approval");
  const [selectedEventId, setSelectedEventId] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: "success" | "error"; text: string; link?: string } | null>(null);

  const loadQueue = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams({
        status: queueFilter,
        eventId: selectedEventId,
        search,
      }).toString();
      const res = await fetch(`/api/admin/attendees?${q}`, { cache: "no-store" });
      const data = await res.json();
      setItems(data.attendees || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(loadQueue, 200);
    return () => clearTimeout(t);
  }, [queueFilter, selectedEventId, search]);

  const handleApprove = async (booking: any) => {
    try {
      setProcessingId(booking.id);
      setBannerMsg(null);
      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          action: "approve_for_payment",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve registration.");

      setBannerMsg({
        type: "success",
        text: data.message,
        link: data.paymentUrl,
      });
      await loadQueue();
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message });
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (booking: any) => {
    const reasonInput = window.prompt(
      `Reject application from ${booking.full_name}?\nOptional reason to include in the email (leave blank for standard message):`,
      ""
    );
    if (reasonInput === null) return;

    try {
      setProcessingId(booking.id);
      setBannerMsg(null);
      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          action: "reject_approval",
          rejectionReason: reasonInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reject application.");
      setBannerMsg({
        type: "success",
        text: data.message || `Application for ${booking.full_name} was rejected and emailed.`,
      });
      await loadQueue();
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-accent-primary" />
            <span>Ticket Approval Queue</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Review attendee requests requiring organizer approval and send 1-click payment links via email.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadQueue}
            className="p-2.5 rounded-input bg-white border border-border-default text-content-secondary hover:text-content-primary"
            title="Refresh Queue"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
          </button>
          <Link
            href="/admin/attendees"
            className="px-3.5 py-2 rounded-input bg-bg-elevated border border-border-default text-xs font-bold text-content-primary hover:bg-bg-soft"
          >
            All Attendees
          </Link>
        </div>
      </div>

      {bannerMsg && (
        <div
          className={`p-4 rounded-card border text-xs space-y-2 ${
            bannerMsg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-semantic-danger-soft border-semantic-danger/30 text-semantic-danger"
          }`}
        >
          <div className="font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMsg.text}</span>
          </div>
          {bannerMsg.link && (
            <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg p-2.5">
              <span className="font-mono text-[11px] truncate text-slate-700">{bannerMsg.link}</span>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(bannerMsg.link!)}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[11px] flex items-center gap-1 shrink-0"
              >
                <Copy className="w-3 h-3" /> Copy Link
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tabs & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQueueFilter("pending_approval")}
            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all ${
              queueFilter === "pending_approval"
                ? "bg-accent-primary text-white shadow-glow"
                : "bg-white border border-border-default text-content-secondary"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Needs Approval</span>
          </button>
          <button
            type="button"
            onClick={() => setQueueFilter("approved_unpaid")}
            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all ${
              queueFilter === "approved_unpaid"
                ? "bg-accent-secondary text-white"
                : "bg-white border border-border-default text-content-secondary"
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Approved · Awaiting Payment</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or ID..."
              className="pl-8 pr-3 py-2 rounded-input bg-white border border-border-default text-xs w-full sm:w-52"
            />
          </div>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold text-content-primary"
          >
            <option value="ALL">All Events ({eventsList.length})</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Queue Cards */}
      {loading && items.length === 0 ? (
        <div className="bg-white border border-border-subtle rounded-card overflow-hidden">
          <TableRowsSkeleton rows={4} cols={4} asTableRows={false} />
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-border-subtle rounded-card p-12 text-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
          <p className="text-sm font-bold text-content-primary">
            {queueFilter === "pending_approval"
              ? "No registrations pending approval!"
              : "No approved registrations awaiting payment."}
          </p>
          <p className="text-xs text-content-muted">
            Enable &quot;Requires Organizer Approval&quot; on any pass tier in Events Catalog to route bookings here first.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const evTitle = item.events?.title || "AWS Event";
            const ptName = item.pass_types?.name || "Pass";
            const customAnswers = item.custom_answers_json || {};
            const paymentUrl = item.approval_token
              ? `${typeof window !== "undefined" ? window.location.origin : ""}/checkout/booking/${item.id}?token=${item.approval_token}`
              : "";

            return (
              <div
                key={item.id}
                className="bg-white border border-border-subtle rounded-card p-4 sm:p-5 shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-accent-primary-soft text-[#B45309] text-[10px] font-bold uppercase">
                      {evTitle}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-bg-elevated text-content-primary text-[10px] font-semibold">
                      {ptName}
                    </span>
                    {item.selected_track && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                        Track: {item.selected_track}
                      </span>
                    )}
                    <span className="text-xs font-black text-content-primary">
                      · ₹{Number(item.amount || 0).toFixed(2)}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-extrabold text-content-primary">
                    {item.full_name}{" "}
                    <span className="font-mono text-xs font-bold text-accent-secondary">
                      ({item.enrollment_id})
                    </span>
                  </h3>

                  <p className="text-xs text-content-secondary">
                    {item.email} · {item.mobile_number} · {item.department}
                    {item.coupon_code ? ` · Coupon: ${item.coupon_code}` : ""}
                  </p>

                  {Object.keys(customAnswers).length > 0 && (
                    <div className="pt-1 flex flex-wrap gap-2">
                      {Object.entries(customAnswers).map(([k, v]) => (
                        <span
                          key={k}
                          className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700"
                        >
                          <strong>{k}:</strong> {String(v)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {queueFilter === "pending_approval" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApprove(item)}
                        disabled={processingId === item.id}
                        className="px-4 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {processingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Approve &amp; Send Mail</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(item)}
                        disabled={processingId === item.id}
                        className="px-3 py-2 rounded-input border border-semantic-danger/30 text-semantic-danger hover:bg-semantic-danger-soft text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {paymentUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(paymentUrl);
                            setBannerMsg({
                              type: "success",
                              text: `Copied payment link for ${item.full_name}!`,
                              link: paymentUrl,
                            });
                          }}
                          className="px-3.5 py-2 rounded-input bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold flex items-center gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Pay Link</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleApprove(item)}
                        disabled={processingId === item.id}
                        className="px-3.5 py-2 rounded-input bg-bg-elevated border border-border-default text-content-primary text-xs font-bold flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Resend Link</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

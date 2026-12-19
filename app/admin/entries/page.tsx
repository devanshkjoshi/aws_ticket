"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Shirt,
  Ticket,
  UserCheck,
  UtensilsCrossed,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { EntryStatusBadge } from "@/components/admin/StatusBadge";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";
import { InlineAttendeeNameEditor } from "@/components/admin/InlineAttendeeNameEditor";

interface EntrySummary {
  totalPasses: number;
  scannedCount: number;
  notScannedCount: number;
  scanRatePercent: number;
  swagClaimedCount?: number;
  lunchClaimedCount?: number;
}

export default function AdminLiveEntriesPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState<string>("ALL");
  const [entryStatus, setEntryStatus] = useState<"ALL" | "ENTERED" | "NOT_ENTERED">("ALL");
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [liveMode, setLiveMode] = useState<boolean>(true);

  const [summary, setSummary] = useState<EntrySummary>({
    totalPasses: 0,
    scannedCount: 0,
    notScannedCount: 0,
    scanRatePercent: 0,
    swagClaimedCount: 0,
    lunchClaimedCount: 0,
  });
  const [passes, setPasses] = useState<any[]>([]);
  const [recentScans, setRecentScans] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyPassId, setBusyPassId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  // Debounce server sync while keeping instant keystroke filtering client-side
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => clearTimeout(t);
  }, [search]);

  const fetchEntries = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({
          eventId,
          entryStatus,
          page: String(page),
          pageSize: "100",
        });
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

        const res = await fetch(`/api/admin/entries?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok) {
          if (data.summary) setSummary(data.summary);
          setPasses(data.passes || []);
          setRecentScans(data.recentScans || []);
          setTotal(data.total || 0);
          setTotalPages(data.totalPages || 1);
          setLastUpdated(
            new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })
          );
        }
      } catch {
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId, entryStatus, page, debouncedSearch]
  );

  useEffect(() => {
    // Only show loading spinner on initial / tab / event switches, not keystrokes
    const isTypingQuery = search !== debouncedSearch || Boolean(debouncedSearch);
    fetchEntries(isTypingQuery && passes.length > 0);
  }, [fetchEntries]);

  // Live auto-refresh every 5 seconds while tab is visible
  useEffect(() => {
    if (!liveMode) return;
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchEntries(true);
      }
    }, 5000);
    return () => clearInterval(id);
  }, [liveMode, fetchEntries]);

  // Instant character-by-character live filter on loaded records
  const visiblePasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return passes;
    return passes.filter((p) => {
      const booking = Array.isArray(p.bookings) ? p.bookings[0] : p.bookings;
      const event = Array.isArray(p.events) ? p.events[0] : p.events;
      const haystack = [
        p.pass_code,
        p.attendee_name,
        p.enrollment_id,
        p.pass_type_name,
        p.event_title,
        booking?.registration_code,
        booking?.full_name,
        booking?.email,
        booking?.mobile_number,
        booking?.department,
        event?.title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [passes, search]);

  const showToastMsg = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const handleRenamePassAttendee = async (passId: string, newName: string) => {
    const res = await fetch("/api/admin/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passId, action: "update_name", attendeeName: newName }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showToastMsg("error", data.error || "Failed to update attendee name.");
      throw new Error(data.error || "Failed to update attendee name.");
    }
    const savedName = data.fullName || newName;
    setPasses((prev) =>
      prev.map((item) =>
        item.id === passId
          ? {
              ...item,
              attendee_name: savedName,
              bookings: Array.isArray(item.bookings)
                ? item.bookings.map((b: any) => ({ ...b, full_name: savedName }))
                : item.bookings
                ? { ...item.bookings, full_name: savedName }
                : item.bookings,
            }
          : item
      )
    );
    showToastMsg("success", data.message || `Name updated to "${savedName}".`);
  };

  const handleDeletePassAttendee = async (pass: any) => {
    const label = pass.attendee_name || pass.pass_code;
    const ok = window.confirm(
      `Permanently delete attendee "${label}" (${pass.pass_code}) and their registration/pass records? This cannot be undone.`
    );
    if (!ok) return;

    setBusyPassId(pass.id);
    try {
      const res = await fetch("/api/admin/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passId: pass.id, action: "delete_attendee" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToastMsg("error", data.error || "Failed to delete attendee.");
        return;
      }
      setPasses((prev) => prev.filter((item) => item.id !== pass.id));
      showToastMsg("success", data.message || `Deleted "${label}".`);
      fetchEntries(true);
    } catch (err: any) {
      showToastMsg("error", err?.message || "Network error deleting attendee.");
    } finally {
      setBusyPassId(null);
    }
  };

  const handleDirectAction = async (
    pass: any,
    action: "mark_entered" | "undo_entry" | "mark_swag" | "undo_swag" | "mark_lunch" | "undo_lunch"
  ) => {
    if (action.startsWith("undo_")) {
      const label =
        action === "undo_entry" ? "Gate Entry" : action === "undo_swag" ? "Swag / Kit" : "Lunch";
      const ok = window.confirm(
        `Reset ${label} status for ${pass.attendee_name || pass.pass_code}?`
      );
      if (!ok) return;
    }

    setBusyPassId(pass.id);
    try {
      const res = await fetch("/api/admin/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passId: pass.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToastMsg("error", data.error || "Failed to update pass status.");
        return;
      }

      if (data.pass) {
        setPasses((prev) =>
          prev.map((item) =>
            item.id === pass.id
              ? {
                  ...item,
                  entry_status: data.pass.entry_status,
                  entered_at: data.pass.entered_at,
                  swag_claimed: data.pass.swag_claimed,
                  swag_claimed_at: data.pass.swag_claimed_at,
                  lunch_claimed: data.pass.lunch_claimed,
                  lunch_claimed_at: data.pass.lunch_claimed_at,
                  status: data.pass.status,
                }
              : item
          )
        );
      }
      showToastMsg("success", data.message || "Updated.");
      fetchEntries(true);
    } catch (err: any) {
      showToastMsg("error", err?.message || "Network error updating status.");
    } finally {
      setBusyPassId(null);
    }
  };

  const exportCsvUrl = `/api/admin/entries?eventId=${encodeURIComponent(eventId)}&entryStatus=${encodeURIComponent(entryStatus)}&search=${encodeURIComponent(search.trim())}&format=csv`;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary">
              Live Entry &amp; Gate Check-In Data
            </h1>
            {liveMode && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 uppercase">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live · 5s
              </span>
            )}
          </div>
          <p className="text-xs text-content-muted mt-0.5">
            Real-time pass check-in tracking &amp; manual direct entry fallback
            {lastUpdated ? ` · Updated ${lastUpdated}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLiveMode((v) => !v)}
            className={`px-3 py-2 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              liveMode
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-white border-border-default text-content-secondary"
            }`}
          >
            {liveMode ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{liveMode ? "Live ON" : "Paused"}</span>
          </button>

          <Link
            href="/admin/scanner"
            className="px-3.5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Open Gate Scanner</span>
          </Link>

          <Link
            href="/admin/events#event-reminders-panel"
            className="px-3 py-2 rounded-input bg-white border border-border-default hover:border-emerald-400 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>Certificates &amp; Feedback Mailer</span>
          </Link>

          <a
            href={exportCsvUrl}
            className="px-3.5 py-2 rounded-input bg-white border border-border-default hover:border-accent-primary text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>

          <button
            type="button"
            onClick={() => fetchEntries(false)}
            className="p-2 rounded-input bg-white border border-border-default text-content-muted hover:text-content-primary"
            aria-label="Refresh entry data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-2.5 rounded-input border text-xs font-semibold flex items-center justify-between ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Entry Summary Cards + Progress Bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
            <span>Total Passes</span>
            <Ticket className="w-4 h-4 text-accent-secondary" />
          </div>
          <p className="text-2xl font-black font-display text-content-primary mt-1">
            {summary.totalPasses}
          </p>
        </div>

        <div className="bg-white border border-emerald-200 rounded-card p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
            <span>Scanned (In)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black font-display text-emerald-700 mt-1">
            {summary.scannedCount}
          </p>
        </div>

        <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
            <span>Not Scanned</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black font-display text-content-primary mt-1">
            {summary.notScannedCount}
          </p>
        </div>

        <div className="bg-white border border-purple-200 rounded-card p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-purple-700 font-semibold">
            <span>Swag Claimed</span>
            <Shirt className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-black font-display text-purple-700 mt-1">
            {summary.swagClaimedCount ?? 0}
          </p>
        </div>

        <div className="bg-white border border-orange-200 rounded-card p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-orange-700 font-semibold">
            <span>Lunch Claimed</span>
            <UtensilsCrossed className="w-4 h-4 text-orange-600" />
          </div>
          <p className="text-2xl font-black font-display text-orange-700 mt-1">
            {summary.lunchClaimedCount ?? 0}
          </p>
        </div>

        <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
            <span>Turnout</span>
            <Activity className="w-4 h-4 text-accent-primary" />
          </div>
          <div className="mt-1">
            <p className="text-2xl font-black font-display text-content-primary">
              {summary.scanRatePercent}%
            </p>
            <div className="w-full h-2 bg-bg-elevated rounded-full overflow-hidden mt-1.5">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${summary.scanRatePercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "ALL", label: `All Passes (${summary.totalPasses})` },
            { key: "ENTERED", label: `Scanned (${summary.scannedCount})` },
            { key: "NOT_ENTERED", label: `Not Scanned (${summary.notScannedCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setEntryStatus(tab.key as any);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-input text-xs font-bold transition-colors ${
                entryStatus === tab.key
                  ? "bg-accent-primary text-[#16191F]"
                  : "bg-bg-elevated text-content-secondary hover:text-content-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Live search name, email, Pass ID, phone..."
              className="pl-8 pr-8 py-1.5 bg-bg-secondary border border-border-default rounded-input text-xs w-64 sm:w-72 focus:outline-none focus:border-accent-primary"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={eventId}
            onChange={(e) => {
              setEventId(e.target.value);
              setPage(1);
            }}
            className="bg-white border border-border-default rounded-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Events</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Grid: Passes Table + Live Scan Log Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pass List */}
        <div className="lg:col-span-8 bg-white border border-border-subtle rounded-card shadow-subtle overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-secondary border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-content-muted">
                  <th className="py-3 px-3">Pass ID</th>
                  <th className="py-3 px-3">Attendee</th>
                  <th className="py-3 px-3">Event &amp; Pass Type</th>
                  <th className="py-3 px-3">Gate Entry</th>
                  <th className="py-3 px-3">Swag / Lunch Counters</th>
                  <th className="py-3 px-3 text-right">Direct Entry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {loading && passes.length === 0 ? (
                  <TableRowsSkeleton rows={7} cols={6} />
                ) : visiblePasses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-content-muted">
                      No passes match &ldquo;{search || "current filters"}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  visiblePasses.map((p) => {
                    const booking = Array.isArray(p.bookings) ? p.bookings[0] : p.bookings;
                    const event = Array.isArray(p.events) ? p.events[0] : p.events;
                    const isEntered = p.entry_status === "ENTERED";
                    const isBusy = busyPassId === p.id;
                    return (
                      <tr key={p.id} className="hover:bg-bg-secondary/50 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-content-primary whitespace-nowrap">
                          {p.pass_code}
                          {booking?.registration_code && (
                            <div className="text-[10px] font-normal text-content-muted mt-0.5">
                              {booking.registration_code}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <InlineAttendeeNameEditor
                            name={p.attendee_name || booking?.full_name || "Attendee"}
                            onSave={(newName) => handleRenamePassAttendee(p.id, newName)}
                          />
                          {booking?.email && (
                            <div className="text-[11px] text-content-muted">{booking.email}</div>
                          )}
                          {(booking?.mobile_number || booking?.department) && (
                            <div className="text-[10px] text-content-muted">
                              {[booking.mobile_number, booking.department].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-content-primary max-w-[160px] truncate">
                            {event?.title || p.event_title || "AWS Event"}
                          </div>
                          <div className="text-[11px] text-content-muted">
                            {p.pass_type_name || booking?.pass_category || "Builder Pass"}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <EntryStatusBadge status={p.entry_status} />
                          {p.entered_at && (
                            <div className="text-[10px] font-medium text-emerald-700 mt-0.5">
                              {new Date(p.entered_at).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleDirectAction(p, p.swag_claimed ? "undo_swag" : "mark_swag")
                              }
                              className={`px-3 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition-colors ${
                                p.swag_claimed
                                  ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                                  : "bg-white border-border-default text-content-secondary hover:border-indigo-400"
                              }`}
                              title={p.swag_claimed ? "Click to reset Goodies claim" : "Click to mark Goodies issued"}
                            >
                              <Shirt className="w-3.5 h-3.5" />
                              <span>{p.swag_claimed ? "Goodies ✓" : "Goodies"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleDirectAction(p, p.lunch_claimed ? "undo_lunch" : "mark_lunch")
                              }
                              className={`px-3 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition-colors ${
                                p.lunch_claimed
                                  ? "bg-amber-600 border-amber-600 text-white shadow-xs"
                                  : "bg-white border-border-default text-content-secondary hover:border-amber-400"
                              }`}
                              title={p.lunch_claimed ? "Click to reset Food claim" : "Click to mark Food issued"}
                            >
                              <UtensilsCrossed className="w-3.5 h-3.5" />
                              <span>{p.lunch_claimed ? "Food ✓" : "Food"}</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {!isEntered ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDirectAction(p, "mark_entered")}
                                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                                title="1-Click Direct Entry without QR scan"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <UserCheck className="w-4 h-4" />
                                )}
                                <span>Direct Entry</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDirectAction(p, "undo_entry")}
                                className="px-3.5 py-2 rounded-xl border border-border-default text-content-muted hover:text-content-primary hover:bg-bg-elevated text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                                title="Reset entry back to Not Scanned"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <RotateCcw className="w-3.5 h-3.5" />
                                )}
                                <span>Undo</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeletePassAttendee(p)}
                              className="p-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 inline-flex items-center"
                              title="Delete Attendee"
                              aria-label={`Delete ${p.attendee_name || p.pass_code}`}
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

          <div className="px-4 py-3 border-t border-border-subtle flex items-center justify-between text-xs text-content-secondary">
            <span>
              Showing <strong>{visiblePasses.length}</strong> of <strong>{total}</strong> passes (Page{" "}
              <strong>{page}</strong> / <strong>{totalPages}</strong>)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-border-default disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-border-default disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Live Gate Activity Feed */}
        <div className="lg:col-span-4 bg-white border border-border-subtle rounded-card p-4 shadow-subtle space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-content-primary">Recent Gate Scans</h2>
            <span className="text-[11px] text-content-muted">{recentScans.length} latest</span>
          </div>

          {recentScans.length === 0 ? (
            <p className="text-xs text-content-muted py-6 text-center">
              No gate scans recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {recentScans.map((log) => {
                const isOk = log.scanResult === "SUCCESS";
                const isDup = log.scanResult === "ALREADY_USED";
                return (
                  <div
                    key={log.id}
                    className={`p-2.5 rounded-input border text-xs ${
                      isOk
                        ? "bg-emerald-50/60 border-emerald-200"
                        : isDup
                        ? "bg-amber-50/70 border-amber-200"
                        : "bg-red-50/60 border-red-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-content-primary truncate">
                        {log.attendeeName || log.passCode || "Unknown Pass"}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                          isOk
                            ? "bg-emerald-100 text-emerald-800"
                            : isDup
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {log.scanResult}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-content-muted mt-1">
                      <span className="font-mono">
                        {log.scanType && log.scanType !== "ENTRY" ? `[${log.scanType}] ` : ""}
                        {log.passCode || log.scannerNote || "Invalid token"}
                      </span>
                      <span>
                        {log.scannedAt
                          ? new Date(log.scannedAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

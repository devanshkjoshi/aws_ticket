"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import type {
  CleanupCounts,
  CleanupScope,
  EventCleanupMode,
  FullCleanupMode,
} from "@/lib/services/database-cleanup";

export function DatabaseCleanupPanel() {
  const [scope, setScope] = useState<CleanupScope>("event");
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [eventMode, setEventMode] = useState<EventCleanupMode>("registrations_only");
  const [fullMode, setFullMode] = useState<FullCleanupMode>("all_activity");
  const [includeAuditLogs, setIncludeAuditLogs] = useState<boolean>(false);
  const [confirmText, setConfirmText] = useState<string>("");

  const [counts, setCounts] = useState<CleanupCounts | null>(null);
  const [loadingCounts, setLoadingCounts] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [resultMsg, setResultMsg] = useState<{
    type: "success" | "error";
    text: string;
    deleted?: Partial<CleanupCounts>;
  } | null>(null);

  const loadEvents = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/events", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        const evs = json.events || [];
        setEventsList(evs);
        if (evs.length > 0) {
          setSelectedEventId((prev) =>
            prev && evs.some((e: any) => e.id === prev) ? prev : evs[0].id
          );
        } else {
          setSelectedEventId("");
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const loadCounts = useCallback(async () => {
    const queryEvent = scope === "event" ? selectedEventId : "ALL";
    if (scope === "event" && !queryEvent) {
      setCounts(null);
      setLoadingCounts(false);
      return;
    }

    setLoadingCounts(true);
    try {
      const res = await fetch(
        `/api/admin/cleanup?eventId=${encodeURIComponent(queryEvent || "ALL")}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        setCounts(json.counts || null);
      }
    } catch {
      // ignore
    } finally {
      setLoadingCounts(false);
    }
  }, [scope, selectedEventId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const expectedPhrase = scope === "event" ? "DELETE EVENT" : "DELETE ALL DATA";
  const isPhraseValid = confirmText.trim().toUpperCase() === expectedPhrase;
  const canExecute =
    !running &&
    isPhraseValid &&
    (scope === "full" || Boolean(selectedEventId));

  const handleCleanup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecute) return;

    const targetLabel =
      scope === "event"
        ? eventsList.find((ev) => ev.id === selectedEventId)?.title || selectedEventId
        : "THE ENTIRE DATABASE";

    if (
      !window.confirm(
        `FINAL CONFIRMATION: Permanently clean up ${
          scope === "event" ? `event "${targetLabel}"` : targetLabel
        }? This cannot be undone.`
      )
    ) {
      return;
    }

    setRunning(true);
    setResultMsg(null);
    try {
      const res = await fetch("/api/admin/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          mode: scope === "event" ? eventMode : fullMode,
          eventId: scope === "event" ? selectedEventId : null,
          includeAuditLogs,
          confirmText,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Cleanup failed.");
      }

      setConfirmText("");
      setResultMsg({
        type: "success",
        text: json.message || "Database cleanup completed successfully.",
        deleted: json.deleted,
      });

      await loadEvents();
      await loadCounts();
    } catch (err: any) {
      setResultMsg({ type: "error", text: err?.message || "Cleanup failed." });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="bg-bg-surface border border-border-default rounded-card p-5 sm:p-6 mb-6 space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border-subtle">
        <div>
          <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
            <Database className="w-5 h-5 text-red-600" />
            <span>Database Cleanup (Event-Specific or Full Reset)</span>
          </h2>
          <p className="text-xs text-content-secondary mt-1">
            Safely remove test registrations, gate scans, and email logs for one event or reset the whole database while preserving admin logins and SMTP credentials.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCounts}
          disabled={loadingCounts}
          className="p-2 rounded-input bg-white border border-border-default text-content-muted hover:text-content-primary self-start sm:self-auto"
          title="Refresh record counts"
        >
          <RefreshCw className={`w-4 h-4 ${loadingCounts ? "animate-spin text-accent-primary" : ""}`} />
        </button>
      </div>

      {/* Scope Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setScope("event");
            setConfirmText("");
            setResultMsg(null);
          }}
          className={`p-4 rounded-xl border text-left transition-all ${
            scope === "event"
              ? "border-amber-400 bg-amber-50/70 ring-1 ring-amber-400"
              : "border-border-default bg-white hover:border-amber-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-content-primary">Event-Specific Cleanup</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
              Single Event
            </span>
          </div>
          <p className="text-[11px] text-content-muted mt-1">
            Target one event only — wipe its test submissions/logs or delete the entire event without touching other events.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setScope("full");
            setConfirmText("");
            setResultMsg(null);
          }}
          className={`p-4 rounded-xl border text-left transition-all ${
            scope === "full"
              ? "border-red-400 bg-red-50/70 ring-1 ring-red-400"
              : "border-border-default bg-white hover:border-red-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-red-900">Full Database Cleanup</span>
            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold uppercase">
              All Data
            </span>
          </div>
          <p className="text-[11px] text-red-800/80 mt-1">
            Reset ALL operational data across every event (or complete factory wipe keeping only Admin Accounts &amp; SMTP).
          </p>
        </button>
      </div>

      {/* Result Banner */}
      {resultMsg && (
        <div
          className={`p-4 rounded-input border text-xs space-y-2 ${
            resultMsg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="font-bold flex items-center gap-2">
            {resultMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{resultMsg.text}</span>
          </div>
          {resultMsg.deleted && (
            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-mono">
              {Object.entries(resultMsg.deleted)
                .filter(([, val]) => Number(val) > 0)
                .map(([k, val]) => (
                  <span key={k} className="px-2 py-0.5 rounded bg-white border border-emerald-200">
                    {k}: {val} removed
                  </span>
                ))}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleCleanup} className="space-y-5 text-xs">
        {/* Event Selector when scope === "event" */}
        {scope === "event" && (
          <div>
            <label className="block font-bold text-content-secondary mb-1.5">
              Select Target Event *
            </label>
            {eventsList.length === 0 ? (
              <div className="p-3 rounded-input bg-bg-secondary border border-border-subtle text-content-muted">
                No events found in database.
              </div>
            ) : (
              <select
                value={selectedEventId}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setConfirmText("");
                }}
                className="w-full sm:max-w-md px-3.5 py-2.5 rounded-input bg-white border border-border-default font-semibold text-content-primary"
              >
                {eventsList.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Live Record Preview */}
        <div className="p-4 rounded-xl bg-bg-secondary border border-border-subtle space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted">
            {scope === "event" ? "Live Event Record Counts" : "Live Global Database Counts"}
          </div>
          {loadingCounts ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="p-2.5 rounded-lg bg-white border border-border-subtle space-y-1.5">
                  <Skeleton className="h-2.5 w-20" />
                  <Skeleton className="h-5 w-10" />
                </div>
              ))}
            </div>
          ) : counts ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: "Registrations", value: counts.bookings },
                { label: "Tickets / Passes", value: counts.passes },
                { label: "Payments", value: counts.payments },
                { label: "Gate Scans", value: counts.entryLogs },
                { label: "Email Jobs & Logs", value: counts.emailJobs + counts.emailLogs },
                { label: "Google Forms / CSV", value: counts.registrationForms + counts.csvImports },
                { label: "Templates & Coupons", value: counts.emailTemplates + counts.discountCoupons },
                { label: scope === "full" ? "Events" : "Audit Logs", value: scope === "full" ? counts.events : counts.auditLogs },
              ].map((stat) => (
                <div key={stat.label} className="p-2.5 rounded-lg bg-white border border-border-subtle">
                  <div className="text-[10px] font-semibold text-content-muted uppercase">{stat.label}</div>
                  <div className="text-base font-black text-content-primary mt-0.5">{stat.value}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-content-muted">Select an event to preview counts.</p>
          )}
        </div>

        {/* Mode Selection */}
        {scope === "event" ? (
          <div className="space-y-2.5">
            <label className="block font-bold text-content-secondary">Cleanup Depth</label>
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border-default bg-white cursor-pointer">
              <input
                type="radio"
                name="eventCleanupMode"
                checked={eventMode === "registrations_only"}
                onChange={() => setEventMode("registrations_only")}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-content-primary">
                  Clear Registrations, Passes, Payments &amp; Email/Scan Logs Only
                </div>
                <div className="text-[11px] text-content-muted mt-0.5">
                  Best for clearing test data before going live. Keeps your Event page, Pass Categories, Coupons, Email Templates, and Google Form webhook connection intact.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-red-200 bg-red-50/40 cursor-pointer">
              <input
                type="radio"
                name="eventCleanupMode"
                checked={eventMode === "entire_event"}
                onChange={() => setEventMode("entire_event")}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-red-800">
                  Delete Entire Event &amp; All Connected Data
                </div>
                <div className="text-[11px] text-red-700/80 mt-0.5">
                  Removes the event itself along with all registrations, tickets, pass categories, Google Form bindings, coupons, and event-specific email templates.
                </div>
              </div>
            </label>
          </div>
        ) : (
          <div className="space-y-2.5">
            <label className="block font-bold text-content-secondary">Full Cleanup Depth</label>
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border-default bg-white cursor-pointer">
              <input
                type="radio"
                name="fullCleanupMode"
                checked={fullMode === "all_activity"}
                onChange={() => setFullMode("all_activity")}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-content-primary">
                  Wipe All Registrations, Tickets, Payments, Scans &amp; Email History
                </div>
                <div className="text-[11px] text-content-muted mt-0.5">
                  Clears every attendee registration &amp; transaction globally while keeping your Events, Google Form configs, Email Templates, Admin Users, and SMTP config.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-red-300 bg-red-50/50 cursor-pointer">
              <input
                type="radio"
                name="fullCleanupMode"
                checked={fullMode === "factory_reset"}
                onChange={() => setFullMode("factory_reset")}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-red-900">
                  Complete Factory Wipe (Also Delete All Events, Forms &amp; Templates)
                </div>
                <div className="text-[11px] text-red-800/80 mt-0.5">
                  Erases ALL events, pass tiers, forms, templates, coupons, registrations, tickets, and logs. Only Admin Logins and SMTP/Site settings are preserved.
                </div>
              </div>
            </label>
          </div>
        )}

        {/* Optional Audit Logs Toggle */}
        <label className="flex items-center gap-2 p-3 rounded-input bg-bg-secondary border border-border-subtle font-semibold text-content-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={includeAuditLogs}
            onChange={(e) => setIncludeAuditLogs(e.target.checked)}
          />
          <span>
            Also clear {scope === "event" ? "audit logs linked to this event" : "all historical audit logs"} (this cleanup itself will still be recorded)
          </span>
        </label>

        {/* Confirmation Guard */}
        <div className="p-4 rounded-xl border border-red-200 bg-red-50/60 space-y-3">
          <div className="flex items-start gap-2 text-red-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Irreversible Action Protection</div>
              <p className="text-[11px] mt-0.5">
                Type <code className="px-1.5 py-0.5 rounded bg-white border border-red-200 font-mono font-bold text-red-900">{expectedPhrase}</code> below to unlock cleanup:
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={expectedPhrase}
              className="flex-1 px-3.5 py-2.5 rounded-input bg-white border border-red-300 font-mono text-xs text-content-primary focus:outline-none focus:border-red-500"
            />
            <button
              type="submit"
              disabled={!canExecute}
              className="px-5 py-2.5 rounded-input bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {running
                  ? "Cleaning Database..."
                  : scope === "event"
                    ? "Run Event Cleanup"
                    : "Run Full Cleanup"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

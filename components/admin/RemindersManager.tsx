"use client";

import React, { useEffect, useState } from "react";
import { Bell, Send, Sparkles, Loader2, CheckCircle2, AlertCircle, Users } from "lucide-react";
import type { AwsEventItem } from "@/lib/event-config";
import { PostEventMailerCard } from "./PostEventMailerCard";

interface RemindersManagerProps {
  events: AwsEventItem[];
  preselectedEventId?: string;
}

export const RemindersManager: React.FC<RemindersManagerProps> = ({
  events,
  preselectedEventId,
}) => {
  const [selectedEventId, setSelectedEventId] = useState<string>(
    preselectedEventId || events[0]?.id || ""
  );
  const [customNote, setCustomNote] = useState("");
  const [counts, setCounts] = useState<{
    ticketHoldersCount: number;
    checkedInHoldersCount: number;
    volunteerHoldersCount: number;
    pastTicketHoldersCount: number;
    attendeesList: any[];
  } | null>(null);
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [sendingType, setSendingType] = useState<
    "event_reminder" | "new_event_broadcast" | null
  >(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (preselectedEventId) {
      setSelectedEventId(preselectedEventId);
    } else if (!selectedEventId && events[0]?.id) {
      setSelectedEventId(events[0].id);
    }
  }, [preselectedEventId, events, selectedEventId]);

  const fetchCounts = async (evId: string) => {
    if (!evId) return;
    try {
      setLoadingCounts(true);
      const res = await fetch(`/api/admin/reminders?eventId=${encodeURIComponent(evId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) {
        setCounts({
          ticketHoldersCount: Number(data.ticketHoldersCount || 0),
          checkedInHoldersCount: Number(data.checkedInHoldersCount || 0),
          volunteerHoldersCount: Number(data.volunteerHoldersCount || 0),
          pastTicketHoldersCount: Number(data.pastTicketHoldersCount || 0),
          attendeesList: Array.isArray(data.attendeesList) ? data.attendeesList : [],
        });
      }
    } catch {
      // ignore
    } finally {
      setLoadingCounts(false);
    }
  };

  useEffect(() => {
    if (selectedEventId) {
      fetchCounts(selectedEventId);
    }
  }, [selectedEventId]);

  const handleBroadcast = async (type: "event_reminder" | "new_event_broadcast") => {
    if (!selectedEventId) return;
    const evTitle = events.find((e) => e.id === selectedEventId)?.title || "this event";
    const targetCount =
      type === "event_reminder"
        ? counts?.ticketHoldersCount ?? 0
        : counts?.pastTicketHoldersCount ?? 0;

    if (
      !window.confirm(
        type === "event_reminder"
          ? `Send an Event Reminder email (with Digital QR Pass link) to ${targetCount} confirmed ticket holder(s) of "${evTitle}"?`
          : `Send a New Event Announcement email for "${evTitle}" to ${targetCount} unique past ticket holder(s)?`
      )
    ) {
      return;
    }

    try {
      setSendingType(type);
      setFeedback(null);
      const res = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          eventId: selectedEventId,
          customNote: customNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send broadcast.");
      setFeedback({ type: "success", text: data.message });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setSendingType(null);
    }
  };

  if (events.length === 0) return null;

  return (
    <section
      id="event-reminders-panel"
      className="bg-white border border-border-default rounded-card p-5 shadow-subtle space-y-4 mt-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h2 className="text-base font-black font-display text-content-primary flex items-center gap-2">
            <Bell className="w-4 h-4 text-accent-primary" />
            <span>One-Click Event Reminders &amp; Past-Attendee Broadcasts</span>
          </h2>
          <p className="text-xs text-content-muted mt-0.5">
            Email all ticket holders of an event with their QR pass, or announce a new event to all past ticket holders.
          </p>
        </div>

        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-bold text-content-primary focus:outline-none focus:border-accent-primary"
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title} ({ev.formattedDate.short})
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-input text-xs font-semibold flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div>
        <label className="text-[11px] font-bold text-content-secondary block mb-1">
          Optional Organizer Message / Note (included in the email)
        </label>
        <input
          type="text"
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder="e.g., Gates open at 8:30 AM! Please bring your college ID & laptop."
          className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 1: Event Reminder to Current Ticket Holders */}
        <div className="p-4 rounded-card bg-bg-elevated/60 border border-border-subtle flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-content-primary flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-accent-primary" />
                Event Reminder to Ticket Holders
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-border-default text-[10px] font-bold text-content-secondary">
                <Users className="w-3 h-3" />
                {loadingCounts ? "..." : `${counts?.ticketHoldersCount ?? 0} holders`}
              </span>
            </div>
            <p className="text-[11px] text-content-muted mt-1 leading-relaxed">
              Sends venue, date, pass code, and direct Digital QR Pass link to every confirmed ticket holder of the selected event.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleBroadcast("event_reminder")}
            disabled={Boolean(sendingType) || loadingCounts || (counts?.ticketHoldersCount ?? 0) === 0}
            className="w-full py-2.5 px-4 rounded-input bg-[#FF9900] hover:bg-[#e88b00] text-[#16191F] text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            {sendingType === "event_reminder" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span>
              {sendingType === "event_reminder"
                ? "Sending Reminders..."
                : "Send Event Reminder in 1 Click"}
            </span>
          </button>
        </div>

        {/* Card 2: New Event Announcement to Past Ticket Holders */}
        <div className="p-4 rounded-card bg-sky-50/60 border border-sky-200/80 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-content-primary flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-accent-secondary" />
                Announce New Event to Past Attendees
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-sky-200 text-[10px] font-bold text-accent-secondary">
                <Users className="w-3 h-3" />
                {loadingCounts ? "..." : `${counts?.pastTicketHoldersCount ?? 0} past attendees`}
              </span>
            </div>
            <p className="text-[11px] text-content-muted mt-1 leading-relaxed">
              Invites unique past ticket holders (excluding anyone already registered for this event) with live offer details and a quick-book link.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleBroadcast("new_event_broadcast")}
            disabled={Boolean(sendingType) || loadingCounts || (counts?.pastTicketHoldersCount ?? 0) === 0}
            className="w-full py-2.5 px-4 rounded-input bg-[#161E2D] hover:bg-[#1E293B] text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            {sendingType === "new_event_broadcast" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#FF9900]" />
            )}
            <span>
              {sendingType === "new_event_broadcast"
                ? "Sending Invites..."
                : "Send New Event Invite in 1 Click"}
            </span>
          </button>
        </div>
      </div>

      {/* Card 3: Merged Attendance-Based Post-Event Mailer (Certificates & Feedback) */}
      <PostEventMailerCard
        eventId={selectedEventId}
        eventTitle={events.find((e) => e.id === selectedEventId)?.title || "Event"}
        checkedInCount={counts?.checkedInHoldersCount ?? 0}
        verifiedCount={counts?.ticketHoldersCount ?? 0}
        volunteerCount={counts?.volunteerHoldersCount ?? 0}
        attendeesList={counts?.attendeesList || []}
        loadingCounts={loadingCounts}
        onVolunteersImported={() => fetchCounts(selectedEventId)}
        onFeedback={setFeedback}
        disabled={Boolean(sendingType)}
      />
    </section>
  );
};

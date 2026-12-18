"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Send, Sparkles, Loader2, CheckCircle2, AlertCircle, Users, Award, MessageSquareHeart } from "lucide-react";
import type { AwsEventItem } from "@/lib/event-config";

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
    pastTicketHoldersCount: number;
  } | null>(null);
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [sendingType, setSendingType] = useState<
    "event_reminder" | "new_event_broadcast" | "post_event_mailer" | null
  >(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Post-Event Mailer State (Certificates & Feedback)
  const [postAudience, setPostAudience] = useState<"checked_in" | "all_verified">("checked_in");
  const [postSubject, setPostSubject] = useState("Thank You for Attending {{event_name}} – Certificate & Feedback");
  const [postBody, setPostBody] = useState(
    [
      "Hello {{attendee_name}},",
      "",
      "Thank you for joining {{event_name}} with AWS Student Builder Group – LJIET!",
      "",
      "We would love your quick 1-minute feedback and you can access your participation certificate below.",
      "",
      "Ticket Reference: {{ticket_id}}",
      "",
      "Regards,",
      "AWS Student Builder Group – LJIET",
    ].join("\n")
  );
  const [feedbackUrl, setFeedbackUrl] = useState("");
  const [certificateUrl, setCertificateUrl] = useState("");
  const [postMailStyle, setPostMailStyle] = useState<"inherit" | "designed" | "normal">("inherit");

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
          pastTicketHoldersCount: Number(data.pastTicketHoldersCount || 0),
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

  const handlePostEventBroadcast = async () => {
    if (!selectedEventId) return;
    const evTitle = events.find((e) => e.id === selectedEventId)?.title || "this event";
    const targetCount =
      postAudience === "checked_in"
        ? counts?.checkedInHoldersCount ?? 0
        : counts?.ticketHoldersCount ?? 0;

    if (
      !window.confirm(
        `Send post-event Certificates / Feedback email for "${evTitle}" to ${targetCount} ${
          postAudience === "checked_in" ? "checked-in attendee(s)" : "confirmed ticket holder(s)"
        }?`
      )
    ) {
      return;
    }

    try {
      setSendingType("post_event_mailer");
      setFeedback(null);
      const res = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "post_event_mailer",
          eventId: selectedEventId,
          audience: postAudience,
          subject: postSubject,
          bodyText: postBody,
          feedbackUrl: feedbackUrl.trim(),
          certificateUrl: certificateUrl.trim(),
          mailStyle: postMailStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send post-event emails.");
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

      {/* Card 3: Attendance-Based Post-Event Mailer (Certificates & Feedback) */}
      <div className="p-4 sm:p-5 rounded-card bg-emerald-50/50 border border-emerald-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200/80 pb-3">
          <div>
            <h3 className="text-xs sm:text-sm font-black text-content-primary flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-700" />
              <span>Attendance-Based Post-Event Mailer (Certificates &amp; Feedback)</span>
            </h3>
            <p className="text-[11px] text-content-muted mt-0.5">
              Target only scanned attendees who actually checked in at the gate, or all verified holders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/admin/certificates"
              className="px-2.5 py-1 rounded-input bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 inline-flex items-center gap-1"
            >
              <Award className="w-3 h-3" />
              Drag &amp; Drop Certificate PDF Studio &rarr;
            </Link>
            <button
              type="button"
              onClick={() => {
                setPostSubject("Your Certificate of Participation – {{event_name}}");
                setPostBody(
                  [
                    "Hello {{attendee_name}},",
                    "",
                    "Thank you for actively participating in {{event_name}}!",
                    "",
                    "You can access your participation certificate using the link below.",
                    "",
                    "Ticket ID: {{ticket_id}}",
                    "",
                    "Keep building,",
                    "AWS Student Builder Group – LJIET",
                  ].join("\n")
                );
              }}
              className="px-2.5 py-1 rounded-input bg-white border border-emerald-200 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"
            >
              <Award className="w-3 h-3" />
              Certificate Preset
            </button>
            <button
              type="button"
              onClick={() => {
                setPostSubject("We Value Your Feedback – {{event_name}}");
                setPostBody(
                  [
                    "Hello {{attendee_name}},",
                    "",
                    "Thank you for attending {{event_name}}! We hope you enjoyed the sessions and hands-on labs.",
                    "",
                    "Please share your quick feedback so we can make our upcoming AWS events even better.",
                    "",
                    "Regards,",
                    "AWS Student Builder Group – LJIET",
                  ].join("\n")
                );
              }}
              className="px-2.5 py-1 rounded-input bg-white border border-sky-200 text-[10px] font-bold text-accent-secondary hover:bg-sky-50 inline-flex items-center gap-1"
            >
              <MessageSquareHeart className="w-3 h-3" />
              Feedback Preset
            </button>
          </div>
        </div>

        {/* Audience Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPostAudience("checked_in")}
            className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              postAudience === "checked_in"
                ? "bg-emerald-600 border-emerald-600 text-white"
                : "bg-white border-border-default text-content-secondary"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              Checked-In Attendees Only ({loadingCounts ? "..." : counts?.checkedInHoldersCount ?? 0})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPostAudience("all_verified")}
            className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              postAudience === "all_verified"
                ? "bg-[#161E2D] border-[#161E2D] text-white"
                : "bg-white border-border-default text-content-secondary"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              All Confirmed Holders ({loadingCounts ? "..." : counts?.ticketHoldersCount ?? 0})
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-bold text-content-secondary block mb-1">
              Certificate Portal / Drive URL (Optional CTA Button)
            </label>
            <input
              type="url"
              value={certificateUrl}
              onChange={(e) => setCertificateUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-content-secondary block mb-1">
              Feedback Form URL (Optional)
            </label>
            <input
              type="url"
              value={feedbackUrl}
              onChange={(e) => setFeedbackUrl(e.target.value)}
              placeholder="https://forms.gle/..."
              className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-content-secondary block mb-1">
              Email Format
            </label>
            <select
              value={postMailStyle}
              onChange={(e) => setPostMailStyle(e.target.value as any)}
              className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs font-semibold"
            >
              <option value="inherit">Use Global Mail Theme</option>
              <option value="designed">Designed Card Mail</option>
              <option value="normal">Normal Text Mail</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="text-[11px] font-bold text-content-secondary block mb-1">
              Email Subject (supports {"{{event_name}}"}, {"{{attendee_name}}"})
            </label>
            <input
              type="text"
              value={postSubject}
              onChange={(e) => setPostSubject(e.target.value)}
              className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-content-secondary block mb-1">
              Message Body (supports {"{{attendee_name}}"}, {"{{event_name}}"}, {"{{ticket_id}}"}, {"{{feedback_url}}"}, {"{{certificate_url}}"})
            </label>
            <textarea
              rows={4}
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handlePostEventBroadcast}
          disabled={
            Boolean(sendingType) ||
            loadingCounts ||
            (postAudience === "checked_in"
              ? (counts?.checkedInHoldersCount ?? 0) === 0
              : (counts?.ticketHoldersCount ?? 0) === 0)
          }
          className="w-full sm:w-auto px-5 py-2.5 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 disabled:opacity-45 transition-colors"
        >
          {sendingType === "post_event_mailer" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>
            {sendingType === "post_event_mailer"
              ? "Dispatching Post-Event Emails..."
              : `Send to ${
                  postAudience === "checked_in"
                    ? `${counts?.checkedInHoldersCount ?? 0} Checked-In Attendees`
                    : `${counts?.ticketHoldersCount ?? 0} Verified Holders`
                }`}
          </span>
        </button>
      </div>
    </section>
  );
};

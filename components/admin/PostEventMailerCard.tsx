"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  FileCheck2,
  ListChecks,
  Loader2,
  MessageSquareHeart,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type { CertificateTemplateConfig } from "@/lib/pdf/certificate-types";
import { formatDripCountdown } from "@/lib/email/drip-scheduler";
import {
  DripPacingControls,
  DripQueueStatusBanner,
  useDripQueue,
} from "./DripQueueBar";
import { VolunteerImportModal } from "./VolunteerImportModal";

export interface CheckedInPreviewAttendee {
  bookingId: string;
  fullName: string;
  email: string;
  passCode: string;
  passCategory?: string;
  entryStatus?: "ENTERED" | "NOT_ENTERED";
  isVolunteer?: boolean;
  volunteerRole?: string;
  certificateEmailStatus?: "SENT" | "FAILED" | "PENDING";
  certificateEmailSentAt?: string | null;
  certificateEmailError?: string | null;
}

interface PostEventMailerCardProps {
  eventId: string;
  eventTitle: string;
  checkedInCount: number;
  verifiedCount: number;
  volunteerCount?: number;
  loadingCounts?: boolean;
  defaultAttachCertificatePdf?: boolean;
  showStudioLink?: boolean;
  certificateTemplate?: CertificateTemplateConfig;
  sampleName?: string;
  checkedInAttendees?: CheckedInPreviewAttendee[];
  attendeesList?: CheckedInPreviewAttendee[];
  initialSubject?: string;
  initialBody?: string;
  onSubjectBodyChange?: (subject: string, body: string) => void;
  onVolunteersImported?: () => void | Promise<void>;
  onFeedback?: (feedback: { type: "success" | "error"; text: string } | null) => void;
  disabled?: boolean;
}

export const PostEventMailerCard: React.FC<PostEventMailerCardProps> = ({
  eventId,
  eventTitle,
  checkedInCount,
  verifiedCount,
  volunteerCount,
  loadingCounts = false,
  defaultAttachCertificatePdf = false,
  showStudioLink = true,
  certificateTemplate,
  sampleName = "Devansh Joshi",
  checkedInAttendees,
  attendeesList,
  initialSubject,
  initialBody,
  onSubjectBodyChange,
  onVolunteersImported,
  onFeedback,
  disabled = false,
}) => {
  const [audience, setAudience] = useState<
    "checked_in" | "all_verified" | "volunteers" | "selective"
  >("checked_in");
  const [showVolunteerModal, setShowVolunteerModal] = useState(false);
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>([]);
  const [attendeeSearch, setAttendeeSearch] = useState("");
  const [entryFilter, setEntryFilter] = useState<
    "all" | "entered" | "not_entered" | "volunteers" | "pending" | "sent"
  >("all");
  const [sendingRowId, setSendingRowId] = useState<string | null>(null);
  const [sentRowIds, setSentRowIds] = useState<Record<string, boolean>>({});
  const [failedRowIds, setFailedRowIds] = useState<Record<string, string>>({});
  const [dripDelaySec, setDripDelaySec] = useState<number>(0);
  const [dripJitter, setDripJitter] = useState<boolean>(true);
  const dripQueue = useDripQueue();
  const [attachCertificatePdf, setAttachCertificatePdf] = useState<boolean>(
    defaultAttachCertificatePdf
  );
  const [feedbackUrl, setFeedbackUrl] = useState("");
  const [certificateUrl, setCertificateUrl] = useState("");
  const [mailStyle, setMailStyle] = useState<"inherit" | "designed" | "normal">("inherit");
  const [subject, setSubject] = useState(
    initialSubject ||
      (defaultAttachCertificatePdf
        ? "Your Certificate of Participation – {{event_name}}"
        : "Thank You for Attending {{event_name}} – Certificate & Feedback")
  );
  const [body, setBody] = useState(
    initialBody ||
      [
        "Hello {{attendee_name}},",
        "",
        "Thank you for joining {{event_name}} with AWS Student Builder Group – LJIET!",
        "",
        defaultAttachCertificatePdf
          ? "Your personalized participation certificate is attached to this email."
          : "We would love your quick 1-minute feedback and you can access your participation updates below.",
        "",
        "Ticket Reference: {{ticket_id}}",
        "",
        "Regards,",
        "AWS Student Builder Group – LJIET",
      ].join("\n")
  );
  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingBatch, setSendingBatch] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const reportFeedback = (next: { type: "success" | "error"; text: string } | null) => {
    setLocalFeedback(next);
    if (onFeedback) onFeedback(next);
  };

  useEffect(() => {
    setSelectedBookingIds([]);
    setSentRowIds({});
    setFailedRowIds({});
    setAttendeeSearch("");
    setEntryFilter("all");
  }, [eventId]);

  const allCandidates = useMemo(
    () => attendeesList ?? checkedInAttendees ?? [],
    [attendeesList, checkedInAttendees]
  );

  const selectedSet = useMemo(() => new Set(selectedBookingIds), [selectedBookingIds]);

  const getEffectiveMailStatus = (a: CheckedInPreviewAttendee): "SENT" | "FAILED" | "PENDING" => {
    if (sentRowIds[a.bookingId]) return "SENT";
    if (failedRowIds[a.bookingId]) return "FAILED";
    return a.certificateEmailStatus || "PENDING";
  };

  const activeAudienceCandidates = useMemo(() => {
    if (audience === "selective") {
      return selectedBookingIds.length > 0
        ? allCandidates.filter((a) => selectedSet.has(a.bookingId))
        : allCandidates;
    }
    if (audience === "volunteers") {
      return allCandidates.filter((a) => Boolean(a.isVolunteer));
    }
    if (audience === "checked_in") {
      return allCandidates.filter(
        (a) => !a.isVolunteer && (a.entryStatus || "ENTERED") === "ENTERED"
      );
    }
    return allCandidates.filter((a) => !a.isVolunteer);
  }, [audience, allCandidates, selectedBookingIds.length, selectedSet]);

  const resolvedVolunteerCount = useMemo(
    () =>
      volunteerCount !== undefined
        ? volunteerCount
        : allCandidates.filter((a) => Boolean(a.isVolunteer)).length,
    [volunteerCount, allCandidates]
  );

  const liveCounts = useMemo(() => {
    let sent = 0;
    let failed = 0;
    let pending = 0;
    for (const a of activeAudienceCandidates) {
      const st = getEffectiveMailStatus(a);
      if (st === "SENT") sent++;
      else if (st === "FAILED") failed++;
      else pending++;
    }
    return {
      total: activeAudienceCandidates.length,
      sent,
      failed,
      pending: pending + failed,
      unsentOnly: pending,
    };
  }, [activeAudienceCandidates, sentRowIds, failedRowIds]);

  const filteredCandidates = useMemo(() => {
    const q = attendeeSearch.trim().toLowerCase();
    return allCandidates.filter((a) => {
      const status = a.entryStatus || "ENTERED";
      const mailStatus = getEffectiveMailStatus(a);
      if (entryFilter === "volunteers" && !a.isVolunteer) return false;
      if (entryFilter === "entered" && status !== "ENTERED") return false;
      if (entryFilter === "not_entered" && status === "ENTERED") return false;
      if (entryFilter === "pending" && mailStatus === "SENT") return false;
      if (entryFilter === "sent" && mailStatus !== "SENT") return false;
      if (!q) return true;
      return (
        String(a.fullName || "").toLowerCase().includes(q) ||
        String(a.email || "").toLowerCase().includes(q) ||
        String(a.passCode || "").toLowerCase().includes(q)
      );
    });
  }, [allCandidates, attendeeSearch, entryFilter, sentRowIds, failedRowIds]);

  const toggleSelectBooking = (bookingId: string) => {
    setSelectedBookingIds((prev) =>
      prev.includes(bookingId) ? prev.filter((id) => id !== bookingId) : [...prev, bookingId]
    );
  };

  const selectFiltered = () => {
    setSelectedBookingIds((prev) => {
      const next = new Set(prev);
      for (const a of filteredCandidates) next.add(a.bookingId);
      return Array.from(next);
    });
  };

  const clearSelection = () => setSelectedBookingIds([]);

  const applyPreset = (preset: "both" | "certificate" | "volunteer" | "feedback") => {
    if (preset === "volunteer") {
      setAudience("volunteers");
      setAttachCertificatePdf(true);
      const nextSub = "Certificate of Appreciation (Volunteer) – {{event_name}}";
      const nextBody = [
        "Hello {{attendee_name}},",
        "",
        "Thank you for volunteering and helping us make {{event_name}} a huge success!",
        "",
        "Your personalized Volunteer Certificate ({{pass_category}}) is attached to this email in appreciation of your efforts.",
        "",
        "Volunteer ID: {{ticket_id}}",
        "",
        "Keep building,",
        "AWS Student Builder Group – LJIET",
      ].join("\n");
      setSubject(nextSub);
      setBody(nextBody);
      onSubjectBodyChange?.(nextSub, nextBody);
    } else if (preset === "both") {
      setAttachCertificatePdf(true);
      const nextSub = "Your Certificate & Feedback – {{event_name}}";
      const nextBody = [
        "Hello {{attendee_name}},",
        "",
        "Thank you for actively participating in {{event_name}}!",
        "",
        "Your personalized PDF Certificate of Participation is attached to this email. Please also take 1 minute to share your feedback below.",
        "",
        "Ticket ID: {{ticket_id}}",
        "",
        "Keep building,",
        "AWS Student Builder Group – LJIET",
      ].join("\n");
      setSubject(nextSub);
      setBody(nextBody);
      onSubjectBodyChange?.(nextSub, nextBody);
    } else if (preset === "certificate") {
      setAttachCertificatePdf(true);
      const nextSub = "Your Certificate of Participation – {{event_name}}";
      const nextBody = [
        "Hello {{attendee_name}},",
        "",
        "Thank you for actively participating in {{event_name}}!",
        "",
        "Your personalized PDF Certificate of Participation is attached to this email.",
        "",
        "Ticket ID: {{ticket_id}}",
        "",
        "Keep building,",
        "AWS Student Builder Group – LJIET",
      ].join("\n");
      setSubject(nextSub);
      setBody(nextBody);
      onSubjectBodyChange?.(nextSub, nextBody);
    } else {
      setAttachCertificatePdf(false);
      const nextSub = "We Value Your Feedback – {{event_name}}";
      const nextBody = [
        "Hello {{attendee_name}},",
        "",
        "Thank you for attending {{event_name}}! We hope you enjoyed the sessions and hands-on labs.",
        "",
        "Please share your quick feedback using the button/link below so we can make our upcoming AWS events even better.",
        "",
        "Regards,",
        "AWS Student Builder Group – LJIET",
      ].join("\n");
      setSubject(nextSub);
      setBody(nextBody);
      onSubjectBodyChange?.(nextSub, nextBody);
    }
  };

  const handleSendTest = async () => {
    if (!eventId || eventId === "DEFAULT") {
      reportFeedback({ type: "error", text: "Select an event first before sending a test email." });
      return;
    }
    if (!testEmail.trim() || !testEmail.includes("@")) {
      reportFeedback({ type: "error", text: "Enter a valid recipient email for the test send." });
      return;
    }
    setSendingTest(true);
    reportFeedback(null);
    try {
      const res = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "post_event_mailer",
          eventId,
          audience,
          subject,
          bodyText: body,
          feedbackUrl: feedbackUrl.trim(),
          certificateUrl: certificateUrl.trim(),
          mailStyle,
          attachCertificatePdf,
          certificateTemplate: certificateTemplate || undefined,
          sampleName,
          testOnly: true,
          testEmail: testEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send test email.");
      reportFeedback({ type: "success", text: data.message });
    } catch (err: any) {
      reportFeedback({ type: "error", text: err?.message || "Test send failed." });
    } finally {
      setSendingTest(false);
    }
  };

  const dispatchSingleAttendee = async (
    bookingId: string
  ): Promise<{ ok: boolean; message?: string; error?: string }> => {
    try {
      const res = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "post_event_mailer",
          eventId,
          audience: "selective",
          selectedBookingIds: [bookingId],
          subject,
          bodyText: body,
          feedbackUrl: feedbackUrl.trim(),
          certificateUrl: certificateUrl.trim(),
          mailStyle,
          attachCertificatePdf,
          certificateTemplate: certificateTemplate || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.sentCount === 0) {
        const errText = data.error || data.message || "Failed to send email.";
        setFailedRowIds((prev) => ({ ...prev, [bookingId]: errText }));
        return {
          ok: false,
          error: errText,
        };
      }
      setSentRowIds((prev) => ({ ...prev, [bookingId]: true }));
      setFailedRowIds((prev) => {
        if (!prev[bookingId]) return prev;
        const copy = { ...prev };
        delete copy[bookingId];
        return copy;
      });
      return { ok: true, message: data.message };
    } catch (err: any) {
      const errText = err?.message || "Failed sending email.";
      setFailedRowIds((prev) => ({ ...prev, [bookingId]: errText }));
      return { ok: false, error: errText };
    }
  };

  const handleSendSingleAttendee = async (attendee: CheckedInPreviewAttendee) => {
    if (!eventId || eventId === "DEFAULT") {
      reportFeedback({ type: "error", text: "Select a specific event first." });
      return;
    }
    setSendingRowId(attendee.bookingId);
    reportFeedback(null);
    try {
      const result = await dispatchSingleAttendee(attendee.bookingId);
      if (!result.ok) {
        throw new Error(result.error || `Failed sending email to ${attendee.email}.`);
      }
      reportFeedback({
        type: "success",
        text: result.message || `Email sent to ${attendee.fullName}.`,
      });
    } catch (err: any) {
      reportFeedback({
        type: "error",
        text: err?.message || `Failed sending email to ${attendee.fullName}.`,
      });
    } finally {
      setSendingRowId(null);
    }
  };

  const handleSendBatch = async () => {
    if (!eventId || eventId === "DEFAULT") {
      reportFeedback({ type: "error", text: "Select a specific event before sending." });
      return;
    }
    if (audience === "selective" && selectedBookingIds.length === 0) {
      reportFeedback({
        type: "error",
        text: "Check at least 1 attendee above — or click Send Now beside any attendee for one-by-one mailing.",
      });
      return;
    }

    // Paced Anti-Spam Auto-Drip Queue (1-by-1 with delay + live countdown)
    if (dripDelaySec > 0) {
      const pool =
        audience === "selective"
          ? allCandidates.filter((a) => selectedSet.has(a.bookingId))
          : audience === "volunteers"
            ? allCandidates.filter((a) => Boolean(a.isVolunteer))
            : audience === "checked_in"
              ? allCandidates.filter(
                  (a) => !a.isVolunteer && (a.entryStatus || "ENTERED") === "ENTERED"
                )
              : allCandidates.filter((a) => !a.isVolunteer);

      const unsentTargets = pool.filter((a) => getEffectiveMailStatus(a) !== "SENT");
      if (unsentTargets.length === 0) {
        reportFeedback({
          type: "error",
          text:
            pool.length > 0
              ? "All matching attendees have already received this email! Use Selective -> Resend if you want to mail someone again."
              : "No loaded attendees match the selected audience.",
        });
        return;
      }

      if (
        !window.confirm(
          `Start Anti-Spam Drip Queue for "${eventTitle}"?\n\nWill send ${unsentTargets.length} email(s) 1-by-1 every ${formatDripCountdown(dripDelaySec)}${dripJitter ? " (+0-3s jitter)" : ""}. Keep this tab open until complete.`
        )
      ) {
        return;
      }

      reportFeedback(null);
      await dripQueue.start({
        targets: unsentTargets.map((a) => ({
          id: a.bookingId,
          label: a.fullName,
          email: a.email,
        })),
        delaySeconds: dripDelaySec,
        jitterEnabled: dripJitter,
        sendOne: (item) => dispatchSingleAttendee(item.id),
        onComplete: (summary) => {
          reportFeedback({
            type: summary.failedCount > 0 && summary.sentCount === 0 ? "error" : "success",
            text: `Drip queue ${summary.stoppedEarly ? "stopped" : "completed"}: ${summary.sentCount} delivered, ${summary.failedCount} failed.`,
          });
        },
      });
      return;
    }

    const targetCount =
      audience === "selective"
        ? selectedBookingIds.length
        : audience === "volunteers"
          ? resolvedVolunteerCount
          : audience === "checked_in"
            ? checkedInCount
            : verifiedCount;
    const summaryParts = [
      attachCertificatePdf ? "personalized PDF certificates" : null,
      feedbackUrl.trim() ? "feedback form link" : null,
    ]
      .filter(Boolean)
      .join(" & ");

    if (
      !window.confirm(
        `Send post-event email${summaryParts ? ` (${summaryParts})` : ""} for "${eventTitle}" to ${targetCount} ${
          audience === "selective"
            ? "selected attendee(s)"
            : audience === "volunteers"
              ? "tagged volunteer(s)"
              : audience === "checked_in"
                ? "checked-in (scanned) attendee(s)"
                : "confirmed ticket holder(s)"
        }?`
      )
    ) {
      return;
    }

    setSendingBatch(true);
    reportFeedback(null);
    try {
      const res = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "post_event_mailer",
          eventId,
          audience,
          selectedBookingIds: audience === "selective" ? selectedBookingIds : undefined,
          subject,
          bodyText: body,
          feedbackUrl: feedbackUrl.trim(),
          certificateUrl: certificateUrl.trim(),
          mailStyle,
          attachCertificatePdf,
          certificateTemplate: certificateTemplate || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send post-event emails.");
      if (Array.isArray(data.sentBookingIds) && data.sentBookingIds.length > 0) {
        setSentRowIds((prev) => {
          const next = { ...prev };
          for (const id of data.sentBookingIds as string[]) next[id] = true;
          return next;
        });
      }
      reportFeedback({ type: "success", text: data.message });
    } catch (err: any) {
      reportFeedback({ type: "error", text: err?.message || "Batch dispatch failed." });
    } finally {
      setSendingBatch(false);
    }
  };

  const targetCount =
    audience === "selective"
      ? selectedBookingIds.length
      : audience === "volunteers"
        ? resolvedVolunteerCount
        : audience === "checked_in"
          ? checkedInCount
          : verifiedCount;
  const busy = disabled || sendingBatch || sendingTest || Boolean(sendingRowId) || dripQueue.isActive;

  return (
    <div className="p-4 sm:p-5 rounded-card bg-emerald-50/50 border border-emerald-200 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200/80 pb-3">
        <div>
          <h3 className="text-xs sm:text-sm font-black text-content-primary flex items-center gap-1.5">
            <Award className="w-4 h-4 text-emerald-700" />
            <span>Attendance-Based Post-Event Mailer (Certificates &amp; Feedback)</span>
          </h3>
          <p className="text-[11px] text-content-muted mt-0.5">
            Send Feedback links and/or Personalized PDF Certificates to scanned attendees who checked in at the gate (or all confirmed holders).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {showStudioLink && (
            <Link
              href="/admin/certificates"
              className="px-2.5 py-1 rounded-input bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 inline-flex items-center gap-1"
            >
              <Award className="w-3 h-3" />
              Edit Certificate Design &rarr;
            </Link>
          )}
          <button
            type="button"
            onClick={() => applyPreset("both")}
            className="px-2.5 py-1 rounded-input bg-white border border-emerald-200 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"
          >
            <FileCheck2 className="w-3 h-3" />
            Certificate + Feedback
          </button>
          <button
            type="button"
            onClick={() => applyPreset("certificate")}
            className="px-2.5 py-1 rounded-input bg-white border border-emerald-200 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"
          >
            <Award className="w-3 h-3" />
            Certificate Preset
          </button>
          <button
            type="button"
            onClick={() => applyPreset("volunteer")}
            className="px-2.5 py-1 rounded-input bg-purple-50 border border-purple-200 text-[10px] font-bold text-purple-800 hover:bg-purple-100 inline-flex items-center gap-1"
          >
            <ShieldCheck className="w-3 h-3" />
            Volunteer Preset
          </button>
          <button
            type="button"
            onClick={() => applyPreset("feedback")}
            className="px-2.5 py-1 rounded-input bg-white border border-sky-200 text-[10px] font-bold text-accent-secondary hover:bg-sky-50 inline-flex items-center gap-1"
          >
            <MessageSquareHeart className="w-3 h-3" />
            Feedback Preset
          </button>
          <button
            type="button"
            onClick={() => setShowVolunteerModal(true)}
            disabled={!eventId || eventId === "DEFAULT"}
            className="px-2.5 py-1 rounded-input bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-extrabold inline-flex items-center gap-1 disabled:opacity-45"
          >
            <UserPlus className="w-3 h-3" />
            + Bulk Import Volunteers
          </button>
        </div>
      </div>

      {!onFeedback && localFeedback && (
        <div
          className={`p-3 rounded-card border text-xs font-semibold ${
            localFeedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {localFeedback.text}
        </div>
      )}

      {/* Audience Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setAudience("checked_in")}
          className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            audience === "checked_in"
              ? "bg-emerald-600 border-emerald-600 text-white"
              : "bg-white border-border-default text-content-secondary"
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>
            Checked-In / Scanned Only ({loadingCounts ? "..." : checkedInCount})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setAudience("all_verified")}
          className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            audience === "all_verified"
              ? "bg-[#161E2D] border-[#161E2D] text-white"
              : "bg-white border-border-default text-content-secondary"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>All Confirmed Holders ({loadingCounts ? "..." : verifiedCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setAudience("volunteers")}
          className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            audience === "volunteers"
              ? "bg-purple-700 border-purple-700 text-white"
              : "bg-white border-purple-200 text-purple-800 hover:bg-purple-50"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Volunteers Only ({loadingCounts ? "..." : resolvedVolunteerCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setAudience("selective")}
          className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            audience === "selective"
              ? "bg-[#FF9900] border-[#FF9900] text-[#16191F]"
              : "bg-white border-border-default text-content-secondary hover:text-content-primary"
          }`}
        >
          <ListChecks className="w-3.5 h-3.5" />
          <span>
            Selective / One-by-One Manual ({selectedBookingIds.length})
          </span>
        </button>
      </div>

      {/* Live Delivery Counter Strip (Total | Sent | Pending | Failed) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 rounded-xl bg-white border border-border-subtle">
          <div className="text-[10px] font-bold uppercase tracking-wider text-content-muted">
            {audience === "selective" && selectedBookingIds.length > 0 ? "Selected Total" : "Audience Total"}
          </div>
          <div className="text-base font-black text-content-primary">
            {loadingCounts ? "..." : liveCounts.total}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Already Sent
          </div>
          <div className="text-base font-black text-emerald-800">
            {loadingCounts ? "..." : liveCounts.sent}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
            Pending (Remaining)
          </div>
          <div className="text-base font-black text-amber-900">
            {loadingCounts ? "..." : liveCounts.pending}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200">
          <div className="text-[10px] font-bold uppercase tracking-wider text-red-700">
            Failed
          </div>
          <div className="text-base font-black text-red-800">
            {loadingCounts ? "..." : liveCounts.failed}
          </div>
        </div>
      </div>

      {/* Personalized PDF Certificate Attachment Checkbox */}
      <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-emerald-200 cursor-pointer hover:border-emerald-400 transition-colors">
        <input
          type="checkbox"
          checked={attachCertificatePdf}
          onChange={(e) => setAttachCertificatePdf(e.target.checked)}
          className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
        />
        <div className="space-y-0.5 text-xs">
          <div className="font-extrabold text-content-primary flex flex-wrap items-center gap-1.5">
            <span>Attach Personalized PDF Certificate to each email</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                attachCertificatePdf
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {attachCertificatePdf ? "Certificate PDF ON" : "Certificate PDF OFF"}
            </span>
          </div>
          <p className="text-[11px] text-content-muted leading-snug">
            When checked, each eligible attendee receives their own named PDF certificate generated from your{" "}
            <Link href="/admin/certificates" className="text-emerald-700 font-semibold underline">
              Certificate Studio layout
            </Link>{" "}
            as an attachment. Uncheck to send only feedback / message emails without PDFs.
          </p>
        </div>
      </label>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
          <span className="text-[10px] text-content-muted mt-0.5 block">
            Adds a placed Feedback button &amp; direct link in every mail automatically.
          </span>
        </div>

        <div>
          <label className="text-[11px] font-bold text-content-secondary block mb-1">
            Certificate Portal / Drive URL (Optional)
          </label>
          <input
            type="url"
            value={certificateUrl}
            onChange={(e) => setCertificateUrl(e.target.value)}
            placeholder="https://drive.google.com/..."
            className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs"
          />
          <span className="text-[10px] text-content-muted mt-0.5 block">
            Optional external certificate folder/portal link alongside or instead of PDF.
          </span>
        </div>

        <div>
          <label className="text-[11px] font-bold text-content-secondary block mb-1">
            Email Format
          </label>
          <select
            value={mailStyle}
            onChange={(e) => setMailStyle(e.target.value as any)}
            className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs font-semibold"
          >
            <option value="inherit">Use Global Mail Theme</option>
            <option value="designed">Designed Card Mail</option>
            <option value="normal">Plain Text Only (0% Template)</option>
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
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              onSubjectBodyChange?.(e.target.value, body);
            }}
            className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs font-semibold"
          />
        </div>
        <div>
          <label className="text-[11px] font-bold text-content-secondary block mb-1">
            Message Body (supports {"{{attendee_name}}"}, {"{{event_name}}"}, {"{{ticket_id}}"}, {"{{feedback_url}}"}, {"{{certificate_url}}"})
          </label>
          <textarea
            rows={4}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              onSubjectBodyChange?.(subject, e.target.value);
            }}
            className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs font-mono"
          />
        </div>
      </div>

      {audience === "selective" ? (
        <div className="p-3.5 rounded-xl bg-white border border-amber-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black text-content-primary flex items-center gap-1.5">
                <ListChecks className="w-4 h-4 text-[#FF9900]" />
                <span>Selective &amp; One-by-One Manual Mailing</span>
              </div>
              <p className="text-[11px] text-content-muted">
                Tick multiple attendees and send below, or click <strong>Send Now</strong> on any single row to email one person immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={selectFiltered}
                disabled={filteredCandidates.length === 0}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-content-primary disabled:opacity-40"
              >
                Select Filtered ({filteredCandidates.length})
              </button>
              <button
                type="button"
                onClick={clearSelection}
                disabled={selectedBookingIds.length === 0}
                className="px-2.5 py-1 rounded-lg bg-white border border-border-default hover:bg-slate-50 font-bold text-content-secondary disabled:opacity-40"
              >
                Clear ({selectedBookingIds.length})
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={attendeeSearch}
                onChange={(e) => setAttendeeSearch(e.target.value)}
                placeholder="Search attendee name, email, or pass code..."
                className="w-full bg-bg-elevated border border-border-default rounded-input pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              {(
                [
                  { id: "all", label: `All (${allCandidates.length})` },
                  {
                    id: "pending",
                    label: `Pending (${allCandidates.filter((a) => getEffectiveMailStatus(a) !== "SENT").length})`,
                  },
                  {
                    id: "sent",
                    label: `Sent (${allCandidates.filter((a) => getEffectiveMailStatus(a) === "SENT").length})`,
                  },
                  {
                    id: "volunteers",
                    label: `Volunteers (${allCandidates.filter((a) => Boolean(a.isVolunteer)).length})`,
                  },
                  {
                    id: "entered",
                    label: `Scanned (${allCandidates.filter((a) => (a.entryStatus || "ENTERED") === "ENTERED").length})`,
                  },
                  {
                    id: "not_entered",
                    label: `Not Scanned (${allCandidates.filter((a) => a.entryStatus === "NOT_ENTERED").length})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setEntryFilter(pill.id)}
                  className={`px-2.5 py-1.5 rounded-lg border font-bold transition-colors ${
                    entryFilter === pill.id
                      ? "bg-[#161E2D] border-[#161E2D] text-white"
                      : "bg-white border-border-default text-content-secondary"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {loadingCounts ? (
            <div className="py-6 text-center text-xs text-content-muted flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading attendees...</span>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <p className="py-4 text-center text-xs text-content-muted">
              No matching confirmed attendees found for this filter.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle border border-border-subtle rounded-lg">
              {filteredCandidates.map((a) => {
                const isChecked = selectedSet.has(a.bookingId);
                const isRowSending = sendingRowId === a.bookingId;
                const mailStatus = getEffectiveMailStatus(a);
                const isRowSent = mailStatus === "SENT";
                const isRowFailed = mailStatus === "FAILED";
                const rowError = failedRowIds[a.bookingId] || a.certificateEmailError || undefined;
                const isScanned = (a.entryStatus || "ENTERED") === "ENTERED";

                return (
                  <div
                    key={a.bookingId}
                    className={`px-3 py-2 flex items-center justify-between gap-2.5 text-xs transition-colors ${
                      isChecked ? "bg-amber-50/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectBooking(a.bookingId)}
                        className="w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-content-primary truncate">
                            {a.fullName}
                          </span>
                          {a.isVolunteer && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 border border-purple-300 text-purple-800 text-[9.5px] font-extrabold uppercase">
                              Volunteer{a.volunteerRole ? ` · ${a.volunteerRole}` : ""}
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                              isScanned
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {isScanned ? "Scanned" : "Not Scanned"}
                          </span>
                          {isRowSent ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-bold">
                              Sent ✓
                            </span>
                          ) : isRowFailed ? (
                            <span
                              title={rowError}
                              className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9.5px] font-bold"
                            >
                              Failed
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-bold">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-content-muted truncate">
                          {a.email} · <span className="font-mono font-semibold text-content-secondary">{a.passCode}</span>
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      disabled={busy || !eventId || eventId === "DEFAULT"}
                      onClick={() => void handleSendSingleAttendee(a)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-45 ${
                        isRowSent
                          ? "bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {isRowSending ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Send className="w-3 h-3" />
                      )}
                      <span>{isRowSending ? "Sending..." : isRowSent ? "Resend" : "Send Now"}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : audience === "volunteers" ? (
        <div className="p-3.5 rounded-xl bg-white border border-purple-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-black text-purple-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-purple-700" />
              <span>Tagged Volunteers ({resolvedVolunteerCount})</span>
            </div>
            <button
              type="button"
              onClick={() => setShowVolunteerModal(true)}
              disabled={!eventId || eventId === "DEFAULT"}
              className="px-3 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-45"
            >
              <UserPlus className="w-3 h-3" /> Bulk Import Volunteers
            </button>
          </div>
          {allCandidates.filter((a) => Boolean(a.isVolunteer)).length === 0 ? (
            <p className="text-xs text-content-muted">
              No volunteers imported for this event yet. Click <strong>+ Bulk Import Volunteers</strong> above (or use Excel/CSV Import) to add &amp; auto-tag your volunteer team!
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-border-subtle border border-border-subtle rounded-lg">
              {allCandidates
                .filter((a) => Boolean(a.isVolunteer))
                .map((v) => {
                  const st = getEffectiveMailStatus(v);
                  return (
                    <div
                      key={v.bookingId}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-content-primary truncate">{v.fullName}</span>
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[9.5px] font-bold uppercase">
                            Volunteer{v.volunteerRole ? ` · ${v.volunteerRole}` : ""}
                          </span>
                          {st === "SENT" ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-bold">
                              Sent ✓
                            </span>
                          ) : st === "FAILED" ? (
                            <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9.5px] font-bold">
                              Failed
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-bold">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="text-content-muted truncate">
                          {v.email} · <span className="font-mono">{v.passCode}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy || !eventId || eventId === "DEFAULT"}
                        onClick={() => void handleSendSingleAttendee(v)}
                        className="px-2.5 py-1 rounded bg-purple-700 hover:bg-purple-800 text-white text-[10.5px] font-bold shrink-0 disabled:opacity-45"
                      >
                        {sendingRowId === v.bookingId ? "Sending..." : st === "SENT" ? "Resend" : "Send Now"}
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        Array.isArray(checkedInAttendees) && (
          <div className="p-3 rounded-xl bg-white border border-border-subtle space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted">
              Scanned Attendees Preview ({checkedInCount})
            </div>
            {checkedInAttendees.length === 0 ? (
              <p className="text-xs text-content-muted">
                No passes have been marked Entered/Scanned for this event yet.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto divide-y divide-border-subtle">
                {checkedInAttendees.map((a) => (
                  <div key={a.bookingId} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="font-bold text-content-primary truncate">{a.fullName}</div>
                      <div className="text-content-muted truncate">{a.email}</div>
                    </div>
                    <span className="font-mono font-bold text-emerald-700 shrink-0">{a.passCode}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}

      {/* Anti-Spam 1-by-1 Drip Controls & Live Progress Banner */}
      <DripPacingControls
        delaySeconds={dripDelaySec}
        onDelayChange={setDripDelaySec}
        jitterEnabled={dripJitter}
        onJitterChange={setDripJitter}
        disabled={busy}
      />

      <DripQueueStatusBanner
        state={dripQueue.state}
        onPause={dripQueue.pause}
        onResume={dripQueue.resume}
        onStop={dripQueue.stop}
        onDismiss={dripQueue.reset}
      />

      {/* Test Email + Primary Send Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 max-w-md">
          <input
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="Send 1 test email to..."
            className="flex-1 bg-white px-3 py-2 rounded-input border border-border-default text-xs"
          />
          <button
            type="button"
            disabled={busy || !eventId || eventId === "DEFAULT"}
            onClick={handleSendTest}
            className="px-3.5 py-2 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 whitespace-nowrap"
          >
            {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Send 1 Test</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleSendBatch}
          disabled={busy || loadingCounts || !eventId || eventId === "DEFAULT" || targetCount === 0}
          className="px-5 py-2.5 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 disabled:opacity-45 transition-colors"
        >
          {sendingBatch ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>
            {sendingBatch
              ? "Dispatching Post-Event Emails..."
              : dripDelaySec > 0
                ? `Start Auto-Drip (Every ${formatDripCountdown(dripDelaySec)} · ${targetCount})`
                : `Send to ${targetCount} ${
                    audience === "selective"
                      ? "Selected Attendees"
                      : audience === "volunteers"
                        ? "Tagged Volunteers"
                        : audience === "checked_in"
                          ? "Scanned Attendees"
                          : "Verified Holders"
                  }${attachCertificatePdf ? " + PDF Cert" : ""}`}
          </span>
        </button>
      </div>

      <VolunteerImportModal
        open={showVolunteerModal}
        eventId={eventId}
        eventTitle={eventTitle}
        onClose={() => setShowVolunteerModal(false)}
        onImported={async (res) => {
          setAudience("volunteers");
          await onVolunteersImported?.();
          reportFeedback({
            type: "success",
            text: `Imported ${res.inserted} volunteer(s) with direct Volunteer tag (${res.skippedDuplicates} skipped). Ready under Volunteers Only!`,
          });
        }}
      />
    </div>
  );
};

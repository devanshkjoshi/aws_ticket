"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  Eye,
  Loader2,
  Save,
  X,
  Download,
} from "lucide-react";
import { CertificateDesigner } from "@/components/admin/CertificateDesigner";
import { PostEventMailerCard } from "@/components/admin/PostEventMailerCard";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  createDefaultCertificateTemplate,
  type CertificateTemplateConfig,
} from "@/lib/pdf/certificate-types";

export default function CertificatesStudioPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("DEFAULT");
  const [template, setTemplate] = useState<CertificateTemplateConfig>(
    createDefaultCertificateTemplate("DEFAULT")
  );
  const [sampleName, setSampleName] = useState<string>("Devansh Joshi");
  const [checkedInCount, setCheckedInCount] = useState<number>(0);
  const [verifiedCount, setVerifiedCount] = useState<number>(0);
  const [volunteerCount, setVolunteerCount] = useState<number>(0);
  const [checkedInAttendees, setCheckedInAttendees] = useState<any[]>([]);
  const [attendeesList, setAttendeesList] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [previewingPdf, setPreviewingPdf] = useState<boolean>(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events && d.events.length > 0) {
          setEventsList(d.events);
          setSelectedEventId((prev) => (prev === "DEFAULT" ? d.events[0].id : prev));
        }
      })
      .catch(() => {});
  }, []);

  const loadCertificateState = useCallback(async (evId: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/certificates?eventId=${encodeURIComponent(evId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.template) setTemplate(json.template);
        setCheckedInCount(Number(json.checkedInCount || 0));
        setVerifiedCount(Number(json.verifiedCount || 0));
        setVolunteerCount(Number(json.volunteerCount || 0));
        setCheckedInAttendees(json.checkedInAttendees || []);
        setAttendeesList(json.attendeesList || json.checkedInAttendees || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCertificateState(selectedEventId);
  }, [selectedEventId, loadCertificateState]);

  const activeEventTitle =
    eventsList.find((e) => e.id === selectedEventId)?.title ||
    "Netflix N Build — Serverless Streaming on AWS";

  const handleSave = async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          eventId: selectedEventId,
          template,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save certificate layout.");
      if (json.template) setTemplate(json.template);
      setToast({ type: "success", text: json.message || "Certificate layout saved!" });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Save failed." });
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewPdf = async () => {
    setPreviewingPdf(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview_pdf",
          eventId: selectedEventId,
          template,
          sampleName,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Failed to render PDF preview.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Preview failed." });
    } finally {
      setPreviewingPdf(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <Award className="w-6 h-6 text-accent-primary" />
            <span>Certificate Customizer &amp; Scanned-Attendee Sender</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Upload your blank certificate image, drag and position attendee name/details, preview PDF, and email personalized certificates exclusively to attendees whose pass was scanned.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="px-3 py-2 rounded-input bg-white border border-border-default text-xs font-semibold text-content-primary"
          >
            <option value="DEFAULT">Shared Default Certificate</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={sampleName}
            onChange={(e) => setSampleName(e.target.value)}
            placeholder="Preview Name"
            className="px-3 py-2 rounded-input bg-white border border-border-default text-xs w-36"
            title="Live sample attendee name"
          />

          <button
            type="button"
            disabled={previewingPdf}
            onClick={handlePreviewPdf}
            className="px-4 py-2.5 rounded-input bg-white border border-border-default hover:border-accent-primary text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
          >
            {previewingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            <span>Preview Exact PDF</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 min-h-[40px]"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Layout</span>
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

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-card" />
          <Skeleton className="h-[440px] w-full rounded-card" />
        </div>
      ) : (
        <CertificateDesigner
          template={template}
          sampleRecipient={{
            attendeeName: sampleName || "Devansh Joshi",
            eventName: activeEventTitle,
            eventDate: "27 Dec 2026",
            passCategory: "Workshop Pass",
            ticketId: "AWS26-L7P8C2",
            registrationId: "REG26-ESWP7W",
            department: "Computer Engineering",
            collegeInstitution: "LJIET, Ahmedabad",
          }}
          onChange={setTemplate}
        />
      )}

      {/* Merged Attendance-Based Post-Event Mailer (Certificates & Feedback) */}
      <PostEventMailerCard
        key={selectedEventId}
        eventId={selectedEventId}
        eventTitle={activeEventTitle}
        checkedInCount={checkedInCount}
        verifiedCount={verifiedCount}
        volunteerCount={volunteerCount}
        loadingCounts={loading}
        defaultAttachCertificatePdf={true}
        showStudioLink={false}
        certificateTemplate={template}
        sampleName={sampleName}
        checkedInAttendees={checkedInAttendees}
        attendeesList={attendeesList}
        initialSubject={template.emailSubject}
        initialBody={template.emailBody}
        onSubjectBodyChange={(emailSubject, emailBody) =>
          setTemplate((t) => ({ ...t, emailSubject, emailBody }))
        }
        onVolunteersImported={() => loadCertificateState(selectedEventId)}
        onFeedback={setToast}
      />
      {/* Inline Rendered PDF Preview Modal */}
      {previewPdfUrl && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewPdfUrl(null)}
        >
          <div
            className="bg-white rounded-2xl border border-border-default shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-3 bg-bg-secondary/60">
              <div className="text-sm font-black text-content-primary">
                Rendered PDF Certificate Preview ({sampleName || "Devansh Joshi"})
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewPdfUrl}
                  download={`Certificate-Preview-${(sampleName || "Sample").replace(/\s+/g, "-")}.pdf`}
                  className="px-3.5 py-2 rounded-input bg-accent-primary text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPdfUrl(null)}
                  className="p-2 rounded-input hover:bg-bg-elevated text-content-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title="Generated Certificate PDF Preview"
              src={previewPdfUrl}
              className="w-full h-[76vh] border-0 bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}

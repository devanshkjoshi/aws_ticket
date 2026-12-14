"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  Eye,
  Loader2,
  Save,
  Send,
  Users,
  X,
  Download,
} from "lucide-react";
import { CertificateDesigner } from "@/components/admin/CertificateDesigner";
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
  const [audience, setAudience] = useState<"checked_in" | "all_verified">("checked_in");
  const [checkedInCount, setCheckedInCount] = useState<number>(0);
  const [verifiedCount, setVerifiedCount] = useState<number>(0);
  const [checkedInAttendees, setCheckedInAttendees] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [previewingPdf, setPreviewingPdf] = useState<boolean>(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [sendingBatch, setSendingBatch] = useState<boolean>(false);
  const [sendingTest, setSendingTest] = useState<boolean>(false);
  const [testEmail, setTestEmail] = useState<string>("");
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
        setCheckedInAttendees(json.checkedInAttendees || []);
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

  const handleSendTest = async () => {
    if (!testEmail.trim() || !testEmail.includes("@")) {
      setToast({ type: "error", text: "Enter a valid email address for the test certificate." });
      return;
    }
    setSendingTest(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_test",
          eventId: selectedEventId,
          template,
          sampleName,
          testEmail: testEmail.trim(),
          subject: template.emailSubject,
          bodyText: template.emailBody,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send test certificate.");
      setToast({ type: "success", text: json.message });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Test send failed." });
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendBatch = async () => {
    if (selectedEventId === "DEFAULT") {
      setToast({ type: "error", text: "Select a specific event above before dispatching certificates." });
      return;
    }
    const targetCount = audience === "checked_in" ? checkedInCount : verifiedCount;
    if (
      !window.confirm(
        `Generate personalized PDF certificates using this exact layout and email them to ${targetCount} ${
          audience === "checked_in" ? "scanned (checked-in) attendees" : "verified ticket holders"
        } of "${activeEventTitle}"?`
      )
    ) {
      return;
    }

    setSendingBatch(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_batch",
          eventId: selectedEventId,
          template,
          audience,
          subject: template.emailSubject,
          bodyText: template.emailBody,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to dispatch certificates.");
      setToast({ type: "success", text: json.message });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Dispatch failed." });
    } finally {
      setSendingBatch(false);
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

      {/* Attendance-Based Certificate Dispatch Section */}
      <div className="bg-white border border-emerald-200 rounded-card p-5 shadow-subtle space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
          <div>
            <h2 className="text-sm font-black text-content-primary flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-600" />
              <span>2. Email Personalized PDF Certificates to Scanned Attendees</span>
            </h2>
            <p className="text-xs text-content-muted mt-0.5">
              Each eligible student receives an individual email with their own named PDF certificate attached, wrapped in your saved Default Mail Theme.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAudience("checked_in")}
              className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 ${
                audience === "checked_in"
                  ? "bg-emerald-600 border-emerald-600 text-white"
                  : "bg-white border-border-default text-content-secondary"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Scanned Passes Only ({checkedInCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setAudience("all_verified")}
              className={`px-3 py-1.5 rounded-input border text-xs font-bold inline-flex items-center gap-1.5 ${
                audience === "all_verified"
                  ? "bg-[#161E2D] border-[#161E2D] text-white"
                  : "bg-white border-border-default text-content-secondary"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>All Verified Holders ({verifiedCount})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">
                Certificate Email Subject
              </label>
              <input
                type="text"
                value={template.emailSubject}
                onChange={(e) => setTemplate((t) => ({ ...t, emailSubject: e.target.value }))}
                className="w-full px-3 py-2 rounded-input border border-border-default font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">
                Email Body Copy (supports {"{{attendee_name}}"}, {"{{event_name}}"}, {"{{ticket_id}}"})
              </label>
              <textarea
                rows={6}
                value={template.emailBody}
                onChange={(e) => setTemplate((t) => ({ ...t, emailBody: e.target.value }))}
                className="w-full px-3 py-2 rounded-input border border-border-default font-mono leading-relaxed"
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-3.5 rounded-xl bg-bg-secondary border border-border-subtle space-y-2">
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

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="Test email address..."
                className="flex-1 px-3 py-2 rounded-input border border-border-default text-xs"
              />
              <button
                type="button"
                disabled={sendingTest}
                onClick={handleSendTest}
                className="px-3.5 py-2 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Send 1 Test</span>
              </button>
            </div>

            <button
              type="button"
              disabled={
                sendingBatch ||
                selectedEventId === "DEFAULT" ||
                (audience === "checked_in" ? checkedInCount === 0 : verifiedCount === 0)
              }
              onClick={handleSendBatch}
              className="w-full py-2.5 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {sendingBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
              <span>
                {sendingBatch
                  ? "Generating & Emailing Certificates..."
                  : `Send Personalized Certificates (${
                      audience === "checked_in" ? checkedInCount : verifiedCount
                    })`}
              </span>
            </button>
          </div>
        </div>
      </div>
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

"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  CheckCircle2,
  XCircle,
  MessageSquareWarning,
  StickyNote,
  Download,
  RefreshCw,
  Mail,
  ExternalLink,
  Loader2,
  Ticket,
  ShieldCheck,
  Clock,
  FileText,
  Trash2,
} from "lucide-react";
import {
  PaymentStatusBadge,
  TicketStatusBadge,
  EmailStatusBadge,
  SourceBadge,
} from "./StatusBadge";
import { DrawerDetailSkeleton } from "./AdminSkeletons";
import { MediaGalleryGrid, MediaLightboxModal } from "./DriveMediaPreview";
import { InlineAttendeeNameEditor } from "./InlineAttendeeNameEditor";
import { collectRegistrationMedia, parseMediaLinks, type ResolvedMediaItem } from "@/lib/media/google-drive";

interface RegistrationDetailDrawerProps {
  bookingId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function RegistrationDetailDrawer({
  bookingId,
  onClose,
  onUpdated,
}: RegistrationDetailDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [noteInput, setNoteInput] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [clarificationMsg, setClarificationMsg] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [showClarifyBox, setShowClarifyBox] = useState(false);
  const [sendRejectEmail, setSendRejectEmail] = useState(false);
  const [previewFieldMedia, setPreviewFieldMedia] = useState<ResolvedMediaItem[] | null>(null);

  const loadDetail = async () => {
    if (!bookingId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/registrations/${bookingId}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (bookingId) {
      setToast(null);
      setShowRejectBox(false);
      setShowClarifyBox(false);
      loadDetail();
    } else {
      setData(null);
    }
  }, [bookingId]);

  if (!bookingId) return null;

  const reg = data?.registration;
  const pass = reg ? (Array.isArray(reg.passes) ? reg.passes[0] : reg.passes) : null;
  const payment = reg ? (Array.isArray(reg.payments) ? reg.payments[0] : reg.payments) : null;
  const rawAnswers = reg?.raw_submission_json || reg?.custom_answers_json || {};
  const mediaItems = reg ? collectRegistrationMedia(reg, data?.responses) : [];

  const runAction = async (action: string, payload: Record<string, any> = {}) => {
    if (!bookingId) return;
    setActionBusy(action);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/registrations/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok && !json.verified) {
        throw new Error(json.error || json.message || "Action failed.");
      }
      setToast({
        type: json.success === false ? "error" : "success",
        text: json.message || "Operation completed.",
      });
      if (action === "add_note") setNoteInput("");
      if (action === "reject") {
        setShowRejectBox(false);
        setRejectReason("");
      }
      if (action === "request_clarification") {
        setShowClarifyBox(false);
        setClarificationMsg("");
      }
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setActionBusy(null);
    }
  };

  const isVerified = reg?.payment_status === "VERIFIED" || reg?.status === "CONFIRMED";
  const isRejected = reg?.payment_status === "REJECTED";

  const handleDeleteAttendee = async () => {
    if (!bookingId || !reg) return;
    const ok = window.confirm(
      `Permanently delete attendee "${reg.full_name}" (${reg.registration_code || reg.email})?\n\nThis removes their registration, QR pass, and payment records permanently.`
    );
    if (!ok) return;

    setActionBusy("delete_attendee");
    setToast(null);
    try {
      const res = await fetch(`/api/admin/registrations/${bookingId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete attendee.");
      }
      onUpdated();
      onClose();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to delete attendee." });
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-end">
      <div className="bg-white w-full max-w-2xl h-full overflow-y-auto shadow-elevated border-l border-border-default flex flex-col">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-border-subtle px-6 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-bold text-accent-secondary">
                {reg?.registration_code || reg?.enrollment_id || "..."}
              </span>
              {reg && <SourceBadge source={reg.registration_source} />}
              {reg && <PaymentStatusBadge status={reg.payment_status} />}
            </div>
            <div className="mt-0.5">
              {reg ? (
                <InlineAttendeeNameEditor
                  name={reg.full_name || ""}
                  onSave={(newName) => runAction("update_name", { fullName: newName })}
                  textClassName="text-lg font-black text-content-primary truncate"
                  inputClassName="px-2.5 py-1.5 rounded-input border border-accent-primary text-sm font-black text-content-primary bg-white w-64 focus:outline-none"
                />
              ) : (
                <h2 className="text-lg font-black text-content-primary truncate">
                  Loading Registration...
                </h2>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-input hover:bg-bg-elevated text-content-muted"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {toast && (
            <div
              className={`p-3.5 rounded-input border text-xs font-semibold ${
                toast.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              {toast.text}
            </div>
          )}

          {loading && !reg ? (
            <DrawerDetailSkeleton />
          ) : reg ? (
            <>
              {/* Quick Actions Bar */}
              <div className="bg-bg-secondary border border-border-subtle rounded-card p-4 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted">
                  Administrative Actions
                </div>
                <div className="flex flex-wrap gap-2">
                  {!isVerified && !isRejected && (
                    <button
                      type="button"
                      disabled={Boolean(actionBusy)}
                      onClick={() => runAction("verify_and_send", { backgroundEmail: true })}
                      className="px-4 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {actionBusy === "verify_and_send" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Verify &amp; Send Ticket</span>
                    </button>
                  )}

                  {isVerified && (
                    <button
                      type="button"
                      disabled={Boolean(actionBusy)}
                      onClick={() => runAction("resend_email")}
                      className="px-4 py-2 rounded-input bg-accent-secondary hover:bg-accent-secondary-hover text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {actionBusy === "resend_email" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Mail className="w-3.5 h-3.5" />
                      )}
                      <span>{reg.email_status === "FAILED" ? "Retry Ticket Email" : "Resend Ticket Email"}</span>
                    </button>
                  )}

                  {!isVerified && !isRejected && (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(actionBusy)}
                        onClick={() => {
                          setShowClarifyBox((v) => !v);
                          setShowRejectBox(false);
                        }}
                        className="px-3.5 py-2 rounded-input bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 text-xs font-bold flex items-center gap-1.5"
                      >
                        <MessageSquareWarning className="w-3.5 h-3.5" />
                        <span>Request Clarification</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(actionBusy)}
                        onClick={() => {
                          setShowRejectBox((v) => !v);
                          setShowClarifyBox(false);
                        }}
                        className="px-3.5 py-2 rounded-input bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-bold flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject Payment</span>
                      </button>
                    </>
                  )}

                  {isRejected && (
                    <button
                      type="button"
                      disabled={Boolean(actionBusy)}
                      onClick={() => runAction("reopen")}
                      className="px-3.5 py-2 rounded-input bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reopen for Verification</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(actionBusy)}
                    onClick={handleDeleteAttendee}
                    className="ml-auto px-3.5 py-2 rounded-input bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    title="Permanently delete this attendee"
                  >
                    {actionBusy === "delete_attendee" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Delete User</span>
                  </button>
                </div>

                {showRejectBox && (
                  <div className="p-3 bg-white border border-red-200 rounded-input space-y-2">
                    <textarea
                      rows={2}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Reason for rejecting payment (e.g. UTR mismatch, insufficient amount)..."
                      className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs text-content-secondary">
                        <input
                          type="checkbox"
                          checked={sendRejectEmail}
                          onChange={(e) => setSendRejectEmail(e.target.checked)}
                        />
                        <span>Notify attendee via email</span>
                      </label>
                      <button
                        type="button"
                        disabled={Boolean(actionBusy)}
                        onClick={() => runAction("reject", { reason: rejectReason, sendNotification: sendRejectEmail })}
                        className="px-3 py-1.5 rounded-input bg-red-600 text-white text-xs font-bold"
                      >
                        Confirm Reject
                      </button>
                    </div>
                  </div>
                )}

                {showClarifyBox && (
                  <div className="p-3 bg-white border border-sky-200 rounded-input space-y-2">
                    <textarea
                      rows={2}
                      value={clarificationMsg}
                      onChange={(e) => setClarificationMsg(e.target.value)}
                      placeholder="Message to attendee asking for clarification (e.g. please reply with clear UPI UTR)..."
                      className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={Boolean(actionBusy) || !clarificationMsg.trim()}
                        onClick={() => runAction("request_clarification", { note: clarificationMsg, sendNotification: true })}
                        className="px-3 py-1.5 rounded-input bg-sky-600 text-white text-xs font-bold disabled:opacity-50"
                      >
                        Send Clarification Request
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Attendee & Event Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-border-subtle rounded-card p-4 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted">
                    Attendee Profile
                  </div>
                  <div className="text-xs space-y-1">
                    <div><span className="text-content-muted">Email:</span> <strong className="text-content-primary">{reg.email}</strong></div>
                    <div><span className="text-content-muted">Mobile:</span> <strong>{reg.mobile_number}</strong></div>
                    <div><span className="text-content-muted">College:</span> <strong>{reg.college_institution || "LJIET"}</strong></div>
                    <div><span className="text-content-muted">Dept / Sem:</span> <strong>{reg.department} · {reg.year_semester}</strong></div>
                    <div><span className="text-content-muted">Enrollment ID:</span> <strong className="font-mono">{reg.enrollment_id}</strong></div>
                  </div>
                </div>

                <div className="border border-border-subtle rounded-card p-4 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted">
                    Event &amp; Payment
                  </div>
                  <div className="text-xs space-y-1">
                    <div><span className="text-content-muted">Event:</span> <strong>{reg.events?.title || "-"}</strong></div>
                    <div><span className="text-content-muted">Pass Category:</span> <strong>{reg.pass_category || reg.pass_types?.name || "Builder Pass"} ({reg.num_passes || 1})</strong></div>
                    <div><span className="text-content-muted">Amount:</span> <strong className="text-sm">₹{Number(reg.amount || 0).toFixed(2)}</strong></div>
                    <div>
                      <span className="text-content-muted">UPI Ref / TXN ID:</span>{" "}
                      <strong className="font-mono text-accent-secondary">
                        {reg.upi_transaction_id || payment?.upi_reference || payment?.provider_payment_id || "—"}
                      </strong>
                    </div>
                    {(reg.payment_screenshot_url || payment?.screenshot_url) && (
                      <div className="pt-1">
                        <a
                          href={reg.payment_screenshot_url || payment?.screenshot_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-accent-secondary hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Payment Screenshot</span>
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Uploaded Payment Proof / Form Photos */}
              {mediaItems.length > 0 && (
                <div className="border border-border-subtle rounded-card p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted">
                      Uploaded Photos &amp; Payment Proof ({mediaItems.length})
                    </div>
                    <span className="text-[10px] text-content-muted">
                      Click any image to zoom
                    </span>
                  </div>
                  <MediaGalleryGrid
                    items={mediaItems}
                    title={`${reg.full_name} — Verification Photo`}
                    subtitle={`₹${Number(reg.amount || 0).toFixed(0)} · Ref: ${
                      reg.upi_transaction_id || payment?.upi_reference || "—"
                    }`}
                  />
                </div>
              )}

              {/* Verification Audit Status */}
              {(reg.verified_by_name || reg.rejected_by || reg.clarification_note) && (
                <div className="border border-border-subtle rounded-card p-4 bg-bg-secondary/60 space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Verification History</span>
                  </div>
                  {reg.verified_by_name && (
                    <div>
                      Verified by <strong>@{reg.verified_by_name}</strong> on{" "}
                      {reg.verified_at ? new Date(reg.verified_at).toLocaleString("en-IN") : "-"}
                    </div>
                  )}
                  {reg.rejected_by && (
                    <div className="text-red-700">
                      Rejected by <strong>@{reg.rejected_by}</strong> — {reg.rejection_reason}
                    </div>
                  )}
                  {reg.clarification_note && (
                    <div className="text-sky-800">
                      Clarification Note: <strong>{reg.clarification_note}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* Ticket Details */}
              <div className="border border-border-subtle rounded-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5 text-accent-primary" />
                    <span>Digital Ticket</span>
                  </div>
                  <TicketStatusBadge status={reg.ticket_status} />
                </div>

                {pass ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-bg-secondary p-3 rounded-input border border-border-subtle">
                    <div className="text-xs space-y-1">
                      <div className="font-mono text-sm font-black text-content-primary">
                        {pass.pass_code}
                      </div>
                      <div className="text-content-muted">
                        Status: <strong>{pass.status}</strong> · Entry: <strong>{pass.entry_status}</strong>
                        {pass.regenerated_count ? ` · PDF Regenerated ${pass.regenerated_count}x` : ""}
                      </div>
                      <div className="font-mono text-[10px] text-content-muted truncate max-w-xs">
                        QR Token: {pass.qr_token?.slice(0, 20)}...
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`/api/admin/tickets/${pass.id}/pdf`}
                        className="px-3 py-1.5 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </a>
                      <a
                        href={`/api/admin/tickets/${pass.id}/pdf?regenerate=true`}
                        className="px-3 py-1.5 rounded-input bg-white border border-border-default text-content-primary text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerate PDF</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-content-muted">
                    No ticket has been generated yet. Click &quot;Verify &amp; Send Ticket&quot; to issue a unique QR ticket.
                  </p>
                )}
              </div>

              {/* Original Form / CSV Responses */}
              <div className="border border-border-subtle rounded-card p-4 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-accent-secondary" />
                  <span>Original Submission Fields</span>
                </div>
                {data?.responses && data.responses.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {data.responses.map((r: any) => {
                      const rowMedia = parseMediaLinks(r.answer_value, { label: r.question_label, allowBareDriveId: true });
                      return (
                        <div key={r.id} className="bg-bg-secondary rounded-input p-2.5 border border-border-subtle text-xs">
                          <div className="text-[10px] font-bold text-content-muted uppercase">{r.question_label}</div>
                          <div className="text-content-primary font-medium break-words mt-0.5">{r.answer_value || "—"}</div>
                          {rowMedia.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setPreviewFieldMedia(rowMedia)}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-accent-secondary hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Preview Photo ({rowMedia.length})</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : Object.keys(rawAnswers).length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(rawAnswers).map(([k, v]) => (
                      <div key={k} className="bg-bg-secondary rounded-input p-2.5 border border-border-subtle text-xs">
                        <div className="text-[10px] font-bold text-content-muted uppercase">{k}</div>
                        <div className="text-content-primary font-medium break-words mt-0.5">{String(v || "—")}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-content-muted">No extra custom form responses recorded.</p>
                )}
              </div>

              {/* Email History */}
              <div className="border border-border-subtle rounded-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-accent-secondary" />
                    <span>Email Delivery History</span>
                  </div>
                  <EmailStatusBadge status={reg.email_status} />
                </div>

                {data?.emailLogs && data.emailLogs.length > 0 ? (
                  <div className="space-y-2">
                    {data.emailLogs.map((log: any) => (
                      <div key={log.id} className="p-2.5 rounded-input bg-bg-secondary border border-border-subtle text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-content-primary truncate">{log.subject}</span>
                          <span className={`text-[10px] font-bold uppercase ${log.status === "FAILED" || log.status === "BOUNCED" ? "text-red-600" : "text-emerald-600"}`}>
                            {log.delivery_status || log.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-content-muted flex items-center justify-between">
                          <span>To: {log.recipient_email}</span>
                          <span>{new Date(log.created_at).toLocaleString("en-IN")}</span>
                        </div>
                        {log.error_message && (
                          <div className="text-[11px] text-red-700 font-mono bg-red-50 p-1.5 rounded">
                            {log.error_message}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-content-muted">No email delivery attempts recorded yet.</p>
                )}
              </div>

              {/* Internal Notes */}
              <div className="border border-border-subtle rounded-card p-4 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                  <StickyNote className="w-3.5 h-3.5 text-amber-600" />
                  <span>Internal Admin Notes</span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add internal note (not visible to attendee)..."
                    className="flex-1 px-3 py-2 rounded-input border border-border-default text-xs"
                  />
                  <button
                    type="button"
                    disabled={!noteInput.trim() || actionBusy === "add_note"}
                    onClick={() => runAction("add_note", { note: noteInput })}
                    className="px-3.5 py-2 rounded-input bg-content-primary text-white text-xs font-bold disabled:opacity-50"
                  >
                    Save Note
                  </button>
                </div>

                {data?.notes && data.notes.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {data.notes.map((n: any) => (
                      <div key={n.id} className="p-2.5 rounded-input bg-amber-50/50 border border-amber-200/70 text-xs">
                        <div className="flex items-center justify-between text-[10px] text-content-muted mb-1">
                          <span className="font-bold text-content-primary">@{n.admin_username} · {n.note_type}</span>
                          <span>{new Date(n.created_at).toLocaleString("en-IN")}</span>
                        </div>
                        <div className="text-content-primary">{n.note}</div>
                      </div>
                    ))}
                  </div>
                ) : reg.internal_notes ? (
                  <pre className="text-xs whitespace-pre-wrap bg-bg-secondary p-2.5 rounded-input border border-border-subtle">
                    {reg.internal_notes}
                  </pre>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
      {previewFieldMedia && (
        <MediaLightboxModal
          items={previewFieldMedia}
          title={`${reg?.full_name || "Attendee"} — Form Photo`}
          onClose={() => setPreviewFieldMedia(null)}
        />
      )}
    </div>
  );
}

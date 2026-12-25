"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from "lucide-react";

interface VolunteerImportModalProps {
  open: boolean;
  eventId: string;
  eventTitle: string;
  onClose: () => void;
  onImported: (result: { inserted: number; skippedDuplicates: number }) => void | Promise<void>;
}

export const VolunteerImportModal: React.FC<VolunteerImportModalProps> = ({
  open,
  eventId,
  eventTitle,
  onClose,
  onImported,
}) => {
  const [inputMode, setInputMode] = useState<"paste" | "file">("paste");
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewSummary, setPreviewSummary] = useState<{
    totalRecords: number;
    validRecords: number;
    duplicateRecords: number;
    invalidRecords: number;
    rows: any[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  if (!open) return null;

  const resetForm = () => {
    setPastedText("");
    setFile(null);
    setPreviewSummary(null);
    setError(null);
    setResultMsg(null);
  };

  const runAction = async (action: "preview" | "confirm") => {
    setError(null);
    setResultMsg(null);
    if (!eventId || eventId === "DEFAULT") {
      setError("Please select a specific event first.");
      return;
    }
    if (inputMode === "paste" && !pastedText.trim()) {
      setError("Paste at least one line (e.g. Aarav Shah, aarav@ljku.edu.in, Stage Team).");
      return;
    }
    if (inputMode === "file" && !file) {
      setError("Please choose an Excel (.xlsx) or CSV (.csv) file.");
      return;
    }

    setBusy(true);
    try {
      let res: Response;
      if (inputMode === "file" && file) {
        const fd = new FormData();
        fd.append("action", action);
        fd.append("eventId", eventId);
        fd.append("importType", "volunteer");
        fd.append("importMode", "SKIP_DUPLICATES");
        fd.append("allowSameFileRetry", "true");
        fd.append("file", file);
        res = await fetch("/api/admin/csv-import", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/admin/csv-import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            eventId,
            importType: "volunteer",
            importMode: "SKIP_DUPLICATES",
            allowSameFileRetry: true,
            pastedText,
          }),
        });
      }

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Volunteer import failed.");

      if (action === "preview") {
        setPreviewSummary(json.preview?.summary ? { ...json.preview.summary, rows: json.preview.rows || [] } : null);
      } else {
        const inserted = Number(json.result?.inserted || 0);
        const skipped = Number(json.result?.skippedDuplicates || 0);
        setResultMsg(
          `Imported ${inserted} volunteer(s) with direct Volunteer tag (${skipped} duplicate(s) skipped). Ready for Certificate mailing!`
        );
        setPreviewSummary(null);
        await onImported({ inserted, skippedDuplicates: skipped });
      }
    } catch (err: any) {
      setError(err?.message || "Import error.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-border-default shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-3 bg-purple-50/70">
          <div>
            <h3 className="text-sm sm:text-base font-black text-content-primary flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-purple-700" />
              <span>Bulk Import Volunteers (Direct &quot;Volunteer&quot; Tag)</span>
            </h3>
            <p className="text-[11px] text-content-muted mt-0.5">
              Event: <strong>{eventTitle}</strong> · Volunteers are confirmed directly with tag{" "}
              <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold">Volunteer</span>{" "}
              (kept separate from regular attendee counts).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-border-default bg-white text-content-secondary hover:text-content-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-border-default p-1 bg-bg-secondary gap-1">
              <button
                type="button"
                onClick={() => {
                  setInputMode("paste");
                  setPreviewSummary(null);
                  setError(null);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  inputMode === "paste" ? "bg-purple-700 text-white" : "text-content-secondary"
                }`}
              >
                Quick Paste List
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode("file");
                  setPreviewSummary(null);
                  setError(null);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  inputMode === "file" ? "bg-purple-700 text-white" : "text-content-secondary"
                }`}
              >
                Upload Excel / CSV
              </button>
            </div>

            <div className="flex items-center gap-2">
              <a
                href="/api/admin/csv-import?action=volunteer_xlsx_template"
                className="px-2.5 py-1.5 rounded-lg bg-white border border-border-default hover:border-purple-400 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3 text-purple-700" /> Volunteer .xlsx
              </a>
              <a
                href="/api/admin/csv-import?action=volunteer_template"
                className="px-2.5 py-1.5 rounded-lg bg-white border border-border-default hover:border-purple-400 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3 text-purple-700" /> CSV
              </a>
            </div>
          </div>

          {inputMode === "paste" ? (
            <div className="space-y-1.5">
              <label className="font-bold text-content-primary block">
                Paste Volunteer Lines (<span className="font-mono font-normal text-content-muted">Full Name, Email, Role (optional)</span>)
              </label>
              <textarea
                rows={6}
                value={pastedText}
                onChange={(e) => {
                  setPastedText(e.target.value);
                  setPreviewSummary(null);
                }}
                placeholder={[
                  "Aarav Shah, aarav.shah@ljku.edu.in, Stage Lead",
                  "Diya Mehta, diya.mehta@ljku.edu.in, Registration Desk",
                  "Karan Patel, karan.patel@ljku.edu.in",
                ].join("\n")}
                className="w-full bg-bg-elevated border border-border-default rounded-input p-3 font-mono text-xs"
              />
            </div>
          ) : (
            <div className="border-2 border-dashed border-purple-200 rounded-xl p-6 text-center bg-purple-50/30 space-y-2.5">
              <FileSpreadsheet className="w-8 h-8 text-purple-700 mx-auto" />
              <div className="font-bold text-content-primary">
                {file ? file.name : "Choose Volunteer Excel (.xlsx) or CSV (.csv)"}
              </div>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-input bg-purple-700 text-white font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Select File</span>
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] || null;
                    setFile(picked);
                    setPreviewSummary(null);
                  }}
                />
              </label>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 font-semibold flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {resultMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{resultMsg}</span>
            </div>
          )}

          {previewSummary && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-border-subtle space-y-2.5">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded bg-white border border-border-subtle">
                  <div className="text-[10px] text-content-muted uppercase font-bold">Total</div>
                  <div className="text-sm font-black">{previewSummary.totalRecords}</div>
                </div>
                <div className="p-2 rounded bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] text-emerald-700 uppercase font-bold">Ready</div>
                  <div className="text-sm font-black text-emerald-800">{previewSummary.validRecords}</div>
                </div>
                <div className="p-2 rounded bg-amber-50 border border-amber-200">
                  <div className="text-[10px] text-amber-700 uppercase font-bold">Duplicates</div>
                  <div className="text-sm font-black text-amber-800">{previewSummary.duplicateRecords}</div>
                </div>
                <div className="p-2 rounded bg-red-50 border border-red-200">
                  <div className="text-[10px] text-red-700 uppercase font-bold">Invalid</div>
                  <div className="text-sm font-black text-red-800">{previewSummary.invalidRecords}</div>
                </div>
              </div>

              <div className="max-h-36 overflow-y-auto divide-y divide-border-subtle bg-white rounded border border-border-subtle">
                {previewSummary.rows.slice(0, 50).map((r: any) => (
                  <div key={r.rowNumber} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <div className="truncate">
                      <span className="font-bold">{r.mapped?.fullName || "—"}</span>{" "}
                      <span className="text-content-muted">({r.mapped?.email || "—"})</span>
                    </div>
                    <span
                      className={`font-bold shrink-0 ${
                        r.status === "VALID"
                          ? "text-purple-700"
                          : r.status === "DUPLICATE"
                            ? "text-amber-700"
                            : "text-red-700"
                      }`}
                    >
                      {r.status === "VALID" ? "Volunteer ✓" : r.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-border-subtle bg-bg-secondary/60 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={resetForm}
            className="px-3 py-2 rounded-input border border-border-default bg-white text-xs font-bold text-content-secondary"
          >
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction("preview")}
              className="px-4 py-2 rounded-input bg-white border border-border-default hover:border-purple-400 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              {busy && !previewSummary && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Preview List</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction("confirm")}
              className="px-4 py-2 rounded-input bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Import &amp; Tag as Volunteer</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

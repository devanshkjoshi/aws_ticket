"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ArrowRight,
  History,
  RefreshCw,
  SlidersHorizontal,
  MailCheck,
  ShieldCheck,
  Award,
} from "lucide-react";

type WizardStep = "upload" | "preview" | "results";

export default function ExcelCsvImportPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [systemFields, setSystemFields] = useState<Array<{ key: string; label: string; required: boolean }>>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [limits, setLimits] = useState({ maxFileSizeMb: 10, maxRowsPerImport: 5000 });

  const [importType, setImportType] = useState<"attendee" | "volunteer">("attendee");
  const [pastedVolunteers, setPastedVolunteers] = useState("");
  const [step, setStep] = useState<WizardStep>("upload");
  const [eventId, setEventId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sheetUrl, setSheetUrl] = useState("");
  const [activeSheetUrl, setActiveSheetUrl] = useState("");
  const [filename, setFilename] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const [headers, setHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [showMapping, setShowMapping] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [importMode, setImportMode] = useState<"ADD_NEW" | "SKIP_DUPLICATES" | "IMPORT_VALID">("SKIP_DUPLICATES");
  const [allowSameFileRetry, setAllowSameFileRetry] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<any>(null);

  const loadMetadata = async () => {
    try {
      const [csvRes, evRes] = await Promise.all([
        fetch("/api/admin/csv-import", { cache: "no-store" }),
        fetch("/api/admin/events", { cache: "no-store" }),
      ]);
      const csvJson = await csvRes.json();
      const evJson = await evRes.json();
      if (csvJson.history) setHistory(csvJson.history);
      if (csvJson.systemFields) setSystemFields(csvJson.systemFields);
      if (csvJson.limits) setLimits(csvJson.limits);
      if (evJson.events) {
        setEventsList(evJson.events);
        setEventId((prev) => prev || evJson.events[0]?.id || "");
      }
    } catch {}
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  const buildFormData = (action: "preview" | "confirm", file: File, mappingOverride?: Record<string, string>) => {
    const fd = new FormData();
    fd.append("action", action);
    fd.append("eventId", eventId);
    fd.append("importType", importType);
    fd.append("file", file);
    if (mappingOverride && Object.keys(mappingOverride).length > 0) {
      fd.append("columnMapping", JSON.stringify(mappingOverride));
    }
    if (action === "confirm") {
      fd.append("importMode", importMode);
      fd.append("allowSameFileRetry", String(allowSameFileRetry));
    }
    return fd;
  };

  const handleFileSelected = async (file: File) => {
    setError(null);
    setActiveSheetUrl("");
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".xls")) {
      setError("Legacy .xls files are not supported. Please save as .xlsx or .csv.");
      return;
    }
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
      setError("Please upload an Excel (.xlsx) or CSV (.csv) file.");
      return;
    }
    if (file.size > limits.maxFileSizeMb * 1024 * 1024) {
      setError(`File exceeds ${limits.maxFileSizeMb} MB limit.`);
      return;
    }
    if (!eventId) {
      setError("Please select an Event first.");
      return;
    }

    setSelectedFile(file);
    setFilename(file.name);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/csv-import", {
        method: "POST",
        body: buildFormData("preview", file),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to parse file.");

      const suggested = json.preview?.suggestedMapping || {};
      setPreview(json.preview);
      setHeaders(json.preview?.headers || []);
      setColumnMapping(suggested);

      // Expand mapping panel automatically only if required Name/Email wasn't auto-detected
      const mappedTargets = new Set(Object.values(suggested));
      setShowMapping(!mappedTargets.has("fullName") || !mappedTargets.has("email"));
      setStep("preview");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSheetUrlFetch = async () => {
    setError(null);
    if (!eventId) {
      setError("Please select an Event first.");
      return;
    }
    const cleanUrl = sheetUrl.trim();
    if (!cleanUrl.includes("docs.google.com/spreadsheets/d/")) {
      setError("Please paste a valid Google Sheets URL (https://docs.google.com/spreadsheets/d/...).");
      return;
    }

    setSelectedFile(null);
    setActiveSheetUrl(cleanUrl);
    setFilename("Google Sheet");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/csv-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          eventId,
          importType,
          googleSheetUrl: cleanUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to fetch Google Sheet.");

      const suggested = json.preview?.suggestedMapping || {};
      setPreview(json.preview);
      setHeaders(json.preview?.headers || []);
      setColumnMapping(suggested);
      const mappedTargets = new Set(Object.values(suggested));
      setShowMapping(!mappedTargets.has("fullName") || !mappedTargets.has("email"));
      setStep("preview");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePastedVolunteerPreview = async () => {
    setError(null);
    if (!eventId) {
      setError("Please select an Event first.");
      return;
    }
    if (!pastedVolunteers.trim()) {
      setError("Paste at least one volunteer line (e.g. Aarav Shah, aarav@ljku.edu.in, Stage Lead).");
      return;
    }
    setSelectedFile(null);
    setActiveSheetUrl("");
    setFilename("pasted-volunteers.csv");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/csv-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          eventId,
          importType: "volunteer",
          pastedText: pastedVolunteers,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to parse volunteer list.");
      const suggested = json.preview?.suggestedMapping || {};
      setPreview(json.preview);
      setHeaders(json.preview?.headers || []);
      setColumnMapping(suggested);
      setShowMapping(false);
      setStep("preview");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reRunPreviewWithMapping = async () => {
    if (!selectedFile && !activeSheetUrl && !pastedVolunteers.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const res = selectedFile
        ? await fetch("/api/admin/csv-import", {
            method: "POST",
            body: buildFormData("preview", selectedFile, columnMapping),
          })
        : await fetch("/api/admin/csv-import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "preview",
              eventId,
              importType,
              googleSheetUrl: activeSheetUrl || undefined,
              pastedText: !activeSheetUrl ? pastedVolunteers : undefined,
              columnMapping,
            }),
          });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Preview failed.");
      setPreview(json.preview);
      setShowMapping(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!selectedFile && !activeSheetUrl && !pastedVolunteers.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const res = selectedFile
        ? await fetch("/api/admin/csv-import", {
            method: "POST",
            body: buildFormData("confirm", selectedFile, columnMapping),
          })
        : await fetch("/api/admin/csv-import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "confirm",
              eventId,
              importType,
              googleSheetUrl: activeSheetUrl || undefined,
              pastedText: !activeSheetUrl ? pastedVolunteers : undefined,
              filename: activeSheetUrl ? "google-sheet-import.csv" : "pasted-volunteers.csv",
              columnMapping,
              importMode,
              allowSameFileRetry,
            }),
          });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Import failed.");
      setImportResult(json.result);
      setStep("results");
      await loadMetadata();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadFailedReport = (csvContent: string, label: string) => {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = label;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      {/* Simple Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-accent-primary" />
            <span>Excel &amp; CSV Import</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Upload your Excel (.xlsx) or CSV sheet. Imported attendees wait for Admin confirmation before QR tickets &amp; emails are sent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <a
            href={
              importType === "volunteer"
                ? "/api/admin/csv-import?action=volunteer_xlsx_template"
                : "/api/admin/csv-import?action=xlsx_template"
            }
            className="px-3.5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{importType === "volunteer" ? "Volunteer Excel (.xlsx)" : "Excel Template (.xlsx)"}</span>
          </a>
          <a
            href={
              importType === "volunteer"
                ? "/api/admin/csv-import?action=volunteer_template"
                : "/api/admin/csv-import?action=template"
            }
            className="px-3 py-2 rounded-input bg-white border border-border-default hover:border-accent-primary text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-content-muted" />
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* Attendee vs Bulk Volunteer Import Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setImportType("attendee");
            setStep("upload");
            setError(null);
          }}
          className={`p-3.5 rounded-card border text-left transition-all flex items-start gap-3 ${
            importType === "attendee"
              ? "bg-white border-accent-primary ring-1 ring-accent-primary shadow-subtle"
              : "bg-white/70 border-border-default hover:border-border-strong"
          }`}
        >
          <FileSpreadsheet className="w-5 h-5 text-accent-primary shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-black text-content-primary">Standard Attendee Import</div>
            <div className="text-[11px] text-content-muted">
              Imports student/event registrations to Pending Verification before ticket email dispatch.
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setImportType("volunteer");
            setStep("upload");
            setError(null);
          }}
          className={`p-3.5 rounded-card border text-left transition-all flex items-start gap-3 ${
            importType === "volunteer"
              ? "bg-purple-50/70 border-purple-500 ring-1 ring-purple-500 shadow-subtle"
              : "bg-white/70 border-border-default hover:border-purple-300"
          }`}
        >
          <ShieldCheck className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-black text-purple-950 flex items-center gap-1.5">
              <span>Bulk Volunteer Import</span>
              <span className="px-1.5 py-0.5 rounded bg-purple-100 border border-purple-300 text-[9.5px] font-extrabold text-purple-800 uppercase">
                Direct Volunteer Tag
              </span>
            </div>
            <div className="text-[11px] text-purple-900/75">
              Auto-tags every row as <strong>Volunteer</strong> (confirmed immediately) so you can send Volunteer Certificates in 1 click.
            </div>
          </div>
        </button>
      </div>

      {/* Simple 3-Step Indicator */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        {[
          { id: "upload", label: "1. Upload Excel / CSV" },
          { id: "preview", label: "2. Review & Import" },
          { id: "results", label: "3. Confirm & Send Mail" },
        ].map((s, idx) => (
          <React.Fragment key={s.id}>
            <span
              className={`px-3 py-1.5 rounded-full border ${
                step === s.id
                  ? "bg-accent-primary text-[#16191F] border-accent-primary"
                  : "bg-white text-content-muted border-border-subtle"
              }`}
            >
              {s.label}
            </span>
            {idx < 2 && <ArrowRight className="w-3.5 h-3.5 text-content-muted" />}
          </React.Fragment>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-card bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Upload */}
      {step === "upload" && (
        <div className="bg-white border border-border-subtle rounded-card p-6 shadow-subtle space-y-5">
          <div className="max-w-md">
            <label className="block text-xs font-bold text-content-primary mb-1.5">
              Select Event *
            </label>
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-input border border-border-default text-xs font-semibold"
            >
              <option value="">Choose an event...</option>
              {eventsList.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileSelected(f);
            }}
            className={`border-2 border-dashed rounded-card p-10 text-center transition-colors ${
              dragActive ? "border-accent-primary bg-accent-primary-soft/40" : "border-border-default bg-bg-secondary"
            }`}
          >
            {busy ? (
              <div className="space-y-2">
                <Loader2 className="w-8 h-8 animate-spin text-accent-primary mx-auto" />
                <p className="text-xs font-semibold text-content-secondary">Reading sheet and checking duplicates...</p>
              </div>
            ) : (
              <div className="space-y-3">
                <FileSpreadsheet className="w-10 h-10 text-accent-primary mx-auto" />
                <div>
                  <p className="text-sm font-extrabold text-content-primary">
                    Drop your Excel (.xlsx) or CSV (.csv) file here
                  </p>
                  <p className="text-xs text-content-muted mt-0.5">
                    Columns like Name, Email, Mobile, Enrollment, Branch, Pass Type &amp; Amount are auto-detected.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-input bg-content-primary text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Excel / CSV File</span>
                  <input
                    type="file"
                    accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileSelected(f);
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Google Sheet Link Pull + Auto-Sync Link */}
          <div className="pt-4 border-t border-border-subtle space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-content-primary">
                  Or Import / Auto-Sync Directly from Google Sheets
                </p>
                <p className="text-[11px] text-content-muted">
                  Want every new Google Form submission to enter automatically? Use Auto-Sync (works even on private sheets).
                </p>
              </div>
              <Link
                href="/admin/google-forms"
                className="px-3.5 py-2 rounded-input bg-accent-secondary text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Setup Auto-Sync on Form Submit</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="Paste Google Sheet URL (requires 'Anyone with link -> Viewer' for direct pull)..."
                className="flex-1 px-3 py-2 rounded-input border border-border-default text-xs"
              />
              <button
                type="button"
                disabled={busy || !sheetUrl.trim()}
                onClick={handleSheetUrlFetch}
                className="px-4 py-2 rounded-input bg-white border border-border-default hover:border-accent-primary text-xs font-bold disabled:opacity-50"
              >
                Fetch Sheet Rows
              </button>
            </div>
          </div>

          {importType === "volunteer" && (
            <div className="pt-4 border-t border-border-subtle space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-purple-950">
                    Or Paste Volunteer Names &amp; Emails Directly
                  </p>
                  <p className="text-[11px] text-content-muted">
                    One per line: <code className="font-mono">Full Name, Email, Volunteer Role (optional)</code>
                  </p>
                </div>
              </div>
              <textarea
                rows={4}
                value={pastedVolunteers}
                onChange={(e) => setPastedVolunteers(e.target.value)}
                placeholder={[
                  "Aarav Shah, aarav.shah@ljku.edu.in, Registration Desk",
                  "Diya Mehta, diya.mehta@ljku.edu.in, Stage Lead",
                ].join("\n")}
                className="w-full px-3 py-2 rounded-input border border-purple-200 bg-purple-50/20 font-mono text-xs"
              />
              <button
                type="button"
                disabled={busy || !pastedVolunteers.trim()}
                onClick={handlePastedVolunteerPreview}
                className="px-4 py-2 rounded-input bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold disabled:opacity-50"
              >
                Preview Pasted Volunteers
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Preview & Optional Mapping */}
      {step === "preview" && preview && (
        <div className="space-y-4">
          {preview.duplicateFileWarning && (
            <div className="p-4 rounded-card bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span>
                  This file was already imported on{" "}
                  {preview.previousImportAt ? new Date(preview.previousImportAt).toLocaleString("en-IN") : "an earlier date"}.
                </span>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={allowSameFileRetry}
                  onChange={(e) => setAllowSameFileRetry(e.target.checked)}
                />
                <span>Allow re-import of remaining non-duplicate rows</span>
              </label>
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-border-subtle rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-content-muted">Total Rows</div>
              <div className="text-xl font-black text-content-primary">{preview.summary.totalRecords}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Ready to Import</div>
              <div className="text-xl font-black text-emerald-800">{preview.summary.validRecords}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-amber-700">Duplicates</div>
              <div className="text-xl font-black text-amber-800">{preview.summary.duplicateRecords}</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-red-700">Invalid</div>
              <div className="text-xl font-black text-red-800">{preview.summary.invalidRecords}</div>
            </div>
          </div>

          {/* Collapsible Column Mapping */}
          <div className="bg-white border border-border-subtle rounded-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-content-primary">
                File: <span className="font-mono">{filename}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMapping((v) => !v)}
                  className="px-3 py-1.5 rounded-input border border-border-default text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{showMapping ? "Hide Column Mapping" : "Adjust Column Mapping"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("upload");
                    setSelectedFile(null);
                  }}
                  className="px-3 py-1.5 rounded-input border border-border-default text-xs font-bold"
                >
                  Change File
                </button>
              </div>
            </div>

            {showMapping && (
              <div className="pt-3 border-t border-border-subtle space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {headers.map((col) => (
                    <div key={col} className="p-2.5 rounded-input bg-bg-secondary border border-border-subtle space-y-1">
                      <div className="text-[11px] font-bold text-content-primary truncate" title={col}>
                        Sheet Column: {col}
                      </div>
                      <select
                        value={columnMapping[col] || ""}
                        onChange={(e) =>
                          setColumnMapping((prev) => ({
                            ...prev,
                            [col]: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default text-xs"
                      >
                        <option value="">-- Custom Field --</option>
                        {systemFields.map((sf) => (
                          <option key={sf.key} value={sf.key}>
                            {sf.label} {sf.required ? "*" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={reRunPreviewWithMapping}
                    className="px-4 py-1.5 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Apply Mapping</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="bg-white border border-border-subtle rounded-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-content-primary">On Import:</span>
              {[
                { id: "SKIP_DUPLICATES", label: "Skip Duplicates (Recommended)" },
                { id: "IMPORT_VALID", label: "Import Valid Rows Only" },
                { id: "ADD_NEW", label: "Strict (Fail on Duplicates)" },
              ].map((m) => (
                <label key={m.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === m.id}
                    onChange={() => setImportMode(m.id as any)}
                  />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={confirmImport}
              className={`px-5 py-2.5 rounded-input text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                importType === "volunteer"
                  ? "bg-purple-700 hover:bg-purple-800"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {importType === "volunteer"
                  ? "Confirm & Tag All as Volunteer"
                  : "Import to Pending Queue"}
              </span>
            </button>
          </div>

          {/* Preview Rows Table */}
          <div className="bg-white border border-border-subtle rounded-card overflow-hidden">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-bg-secondary border-b border-border-subtle text-[10px] uppercase text-content-muted">
                  <tr>
                    <th className="py-2.5 px-3">Row</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Pass / Amount</th>
                    <th className="py-2.5 px-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {preview.rows.slice(0, 200).map((r: any) => (
                    <tr
                      key={r.rowNumber}
                      className={
                        r.status === "INVALID"
                          ? "bg-red-50/70"
                          : r.status === "DUPLICATE"
                            ? "bg-amber-50/70"
                            : ""
                      }
                    >
                      <td className="py-2 px-3 font-mono">{r.rowNumber}</td>
                      <td className="py-2 px-3 font-bold">
                        <span
                          className={
                            r.status === "VALID"
                              ? "text-emerald-700"
                              : r.status === "DUPLICATE"
                                ? "text-amber-700"
                                : "text-red-700"
                          }
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-semibold">{r.mapped.fullName || "—"}</td>
                      <td className="py-2 px-3">{r.mapped.email || "—"}</td>
                      <td className="py-2 px-3">{r.mapped.mobileNumber || "—"}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        {r.mapped.passCategory || "Builder Pass"} · ₹{r.mapped.amount ?? 0}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-content-muted">
                        {r.errors?.join("; ") || r.duplicateReason || "Ready (Admin confirms before sending mail)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Results */}
      {step === "results" && importResult && (
        <div className="bg-white border border-border-subtle rounded-card p-6 shadow-subtle space-y-5">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="w-6 h-6" />
            <div>
              <h2 className="text-lg font-black">
                {importType === "volunteer"
                  ? "Volunteers Imported & Tagged Directly"
                  : "Import Saved — Ready for Admin Confirmation"}
              </h2>
              <p className="text-xs text-content-muted">
                {importType === "volunteer"
                  ? "All volunteers are marked Confirmed with the direct Volunteer tag. Send their Volunteer Certificates in 1 click!"
                  : "No emails were sent yet. Review & confirm attendees below to auto-generate QR codes and send your themed emails."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-input bg-bg-secondary border border-border-subtle">
              <div className="text-[10px] font-bold uppercase text-content-muted">Total Rows</div>
              <div className="text-xl font-black">{importResult.totalProcessed}</div>
            </div>
            <div className="p-3 rounded-input bg-emerald-50 border border-emerald-200">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Imported</div>
              <div className="text-xl font-black text-emerald-800">{importResult.inserted}</div>
            </div>
            <div className="p-3 rounded-input bg-amber-50 border border-amber-200">
              <div className="text-[10px] font-bold uppercase text-amber-700">Skipped Duplicates</div>
              <div className="text-xl font-black text-amber-800">{importResult.skippedDuplicates}</div>
            </div>
            <div className="p-3 rounded-input bg-red-50 border border-red-200">
              <div className="text-[10px] font-bold uppercase text-red-700">Invalid / Failed</div>
              <div className="text-xl font-black text-red-800">
                {(importResult.invalidRows || 0) + (importResult.failedRows || 0)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {importType === "volunteer" ? (
              <Link
                href="/admin/certificates"
                className="px-5 py-2.5 rounded-input bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold inline-flex items-center gap-2"
              >
                <Award className="w-4 h-4" />
                <span>Send Volunteer Certificates Now &rarr;</span>
              </Link>
            ) : (
              <Link
                href="/admin/pending-verification?source=CSV_IMPORT"
                className="px-5 py-2.5 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-2"
              >
                <MailCheck className="w-4 h-4" />
                <span>Confirm &amp; Send QR Emails Now &rarr;</span>
              </Link>
            )}
            {importResult.reportCsv && (
              <button
                type="button"
                onClick={() => downloadFailedReport(importResult.reportCsv, `import_report_${filename}.csv`)}
                className="px-4 py-2.5 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Skipped/Failed Report</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStep("upload");
                setSelectedFile(null);
                setPreview(null);
                setImportResult(null);
              }}
              className="px-4 py-2.5 rounded-input border border-border-default text-xs font-bold"
            >
              Import Another File
            </button>
          </div>
        </div>
      )}

      {/* Import History */}
      <div className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-content-primary flex items-center gap-2">
            <History className="w-4 h-4 text-accent-secondary" />
            <span>Recent Imports</span>
          </h2>
          <button
            type="button"
            onClick={loadMetadata}
            className="p-1.5 rounded-input border border-border-default text-content-muted"
            aria-label="Refresh import history"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-content-muted">No Excel/CSV imports yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-[10px] uppercase text-content-muted">
                  <th className="py-2 px-2">Time</th>
                  <th className="py-2 px-2">File</th>
                  <th className="py-2 px-2">Event</th>
                  <th className="py-2 px-2">Total</th>
                  <th className="py-2 px-2">Imported</th>
                  <th className="py-2 px-2">Skipped</th>
                  <th className="py-2 px-2">Failed</th>
                  <th className="py-2 px-2 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 px-2 text-[11px] text-content-muted whitespace-nowrap">
                      {new Date(h.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2 px-2 font-semibold">{h.filename}</td>
                    <td className="py-2 px-2">{h.events?.title || "-"}</td>
                    <td className="py-2 px-2">{h.total_rows}</td>
                    <td className="py-2 px-2 text-emerald-700 font-bold">{h.inserted_rows}</td>
                    <td className="py-2 px-2 text-amber-700">{h.skipped_duplicates}</td>
                    <td className="py-2 px-2 text-red-700">{(h.failed_rows || 0) + (h.invalid_rows || 0)}</td>
                    <td className="py-2 px-2 text-right">
                      <a
                        href={`/api/admin/csv-import?action=download_report&importId=${h.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-accent-secondary hover:underline"
                      >
                        <Download className="w-3 h-3" /> Report
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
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
} from "lucide-react";

type WizardStep = "upload" | "map" | "preview" | "results";

export default function CsvImportPage() {
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [systemFields, setSystemFields] = useState<Array<{ key: string; label: string; required: boolean }>>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [limits, setLimits] = useState({ maxFileSizeMb: 10, maxRowsPerImport: 5000 });

  const [step, setStep] = useState<WizardStep>("upload");
  const [eventId, setEventId] = useState("");
  const [filename, setFilename] = useState("");
  const [csvText, setCsvText] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const [headers, setHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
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

  const handleFileSelected = async (file: File) => {
    setError(null);
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Only .csv UTF-8 files are allowed.");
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

    const text = await file.text();
    setFilename(file.name);
    setCsvText(text);

    // Run initial preview to detect headers & auto-suggested mapping
    setBusy(true);
    try {
      const res = await fetch("/api/admin/csv-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", eventId, csvText: text }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to parse CSV.");
      setPreview(json.preview);
      setHeaders(json.preview.headers || []);
      setColumnMapping(json.preview.suggestedMapping || {});
      setStep("map");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runMappedPreview = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/csv-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          eventId,
          csvText,
          columnMapping,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Preview failed.");
      setPreview(json.preview);
      setStep("preview");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/csv-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          eventId,
          filename,
          csvText,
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
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <Upload className="w-6 h-6 text-accent-primary" />
            <span>CSV Bulk Import</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Import registrations into Pending Verification with interactive column mapping, duplicate detection, and formula-safe error reports.
          </p>
        </div>

        <a
          href="/api/admin/csv-import?action=template"
          className="px-3.5 py-2 rounded-input bg-white border border-border-default hover:border-accent-primary text-xs font-bold inline-flex items-center gap-1.5 self-start"
        >
          <Download className="w-3.5 h-3.5 text-accent-primary" />
          <span>Download CSV Template</span>
        </a>
      </div>

      {/* Step Indicator */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        {[
          { id: "upload", label: "1. Upload & Event" },
          { id: "map", label: "2. Map Columns" },
          { id: "preview", label: "3. Preview & Validate" },
          { id: "results", label: "4. Results" },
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
            {idx < 3 && <ArrowRight className="w-3.5 h-3.5 text-content-muted" />}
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
              Select Target Event *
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
                <p className="text-xs font-semibold text-content-secondary">Parsing CSV and checking duplicates...</p>
              </div>
            ) : (
              <div className="space-y-3">
                <FileSpreadsheet className="w-10 h-10 text-accent-primary mx-auto" />
                <div>
                  <p className="text-sm font-extrabold text-content-primary">
                    Drag and drop your UTF-8 `.csv` file here
                  </p>
                  <p className="text-xs text-content-muted mt-0.5">
                    Max file size: {limits.maxFileSizeMb} MB · Max rows: {limits.maxRowsPerImport} · All imported payments default to Pending Verification
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-input bg-content-primary text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Browse CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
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
        </div>
      )}

      {/* STEP 2: Interactive Column Mapping */}
      {step === "map" && (
        <div className="bg-white border border-border-subtle rounded-card p-6 shadow-subtle space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-content-primary">
                Map CSV Columns — {filename}
              </h2>
              <p className="text-xs text-content-muted">
                Detected <strong>{preview?.summary?.totalRecords ?? 0}</strong> rows and <strong>{headers.length}</strong> columns. Unmapped columns are still preserved in submission details.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep("upload")}
              className="px-3 py-1.5 rounded-input border border-border-default text-xs font-bold"
            >
              Choose Different File
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {headers.map((col) => (
              <div key={col} className="p-3 rounded-input bg-bg-secondary border border-border-subtle space-y-1.5">
                <div className="text-[11px] font-bold text-content-primary truncate" title={col}>
                  CSV: {col}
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
                  <option value="">-- Keep as Custom Field --</option>
                  {systemFields.map((sf) => (
                    <option key={sf.key} value={sf.key}>
                      {sf.label} {sf.required ? "*" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={runMappedPreview}
              className="px-5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Preview &amp; Validate Rows</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Preview & Confirm */}
      {step === "preview" && preview && (
        <div className="space-y-4">
          {preview.duplicateFileWarning && (
            <div className="p-4 rounded-card bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span>
                  This exact CSV file was previously imported for this event on{" "}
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

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white border border-border-subtle rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-content-muted">Total Records</div>
              <div className="text-xl font-black text-content-primary">{preview.summary.totalRecords}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Valid</div>
              <div className="text-xl font-black text-emerald-800">{preview.summary.validRecords}</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-red-700">Invalid</div>
              <div className="text-xl font-black text-red-800">{preview.summary.invalidRecords}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-amber-700">Duplicates</div>
              <div className="text-xl font-black text-amber-800">{preview.summary.duplicateRecords}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-card p-3.5">
              <div className="text-[10px] font-bold uppercase text-slate-600">Missing Required</div>
              <div className="text-xl font-black text-slate-800">{preview.summary.missingRequiredRecords}</div>
            </div>
          </div>

          <div className="bg-white border border-border-subtle rounded-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-content-primary">Import Mode:</span>
              {[
                { id: "ADD_NEW", label: "Add New Registrations (Strict)" },
                { id: "SKIP_DUPLICATES", label: "Skip Duplicates" },
                { id: "IMPORT_VALID", label: "Import Valid Rows Only" },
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep("map")}
                className="px-3.5 py-2 rounded-input border border-border-default text-xs font-bold"
              >
                Back to Mapping
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={confirmImport}
                className="px-5 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm &amp; Import to Database</span>
              </button>
            </div>
          </div>

          {/* Preview Rows Table */}
          <div className="bg-white border border-border-subtle rounded-card overflow-hidden">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-bg-secondary border-b border-border-subtle text-[10px] uppercase text-content-muted">
                  <tr>
                    <th className="py-2.5 px-3">Row #</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">UPI Ref / Amount</th>
                    <th className="py-2.5 px-3">Validation / Duplicate Reason</th>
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
                        {r.mapped.upiTransactionId || "—"} · ₹{r.mapped.amount ?? 0}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-red-700">
                        {r.errors?.join("; ") || r.duplicateReason || "Ready (Pending Verification)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Results */}
      {step === "results" && importResult && (
        <div className="bg-white border border-border-subtle rounded-card p-6 shadow-subtle space-y-5">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="w-6 h-6" />
            <h2 className="text-lg font-black">CSV Import Complete</h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 rounded-input bg-bg-secondary border border-border-subtle">
              <div className="text-[10px] font-bold uppercase text-content-muted">Total Processed</div>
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
              <div className="text-[10px] font-bold uppercase text-red-700">Invalid Rows</div>
              <div className="text-xl font-black text-red-800">{importResult.invalidRows}</div>
            </div>
            <div className="p-3 rounded-input bg-red-50 border border-red-200">
              <div className="text-[10px] font-bold uppercase text-red-700">Failed Rows</div>
              <div className="text-xl font-black text-red-800">{importResult.failedRows}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {importResult.reportCsv && (
              <button
                type="button"
                onClick={() => downloadFailedReport(importResult.reportCsv, `failed_skipped_${filename}`)}
                className="px-4 py-2 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Skipped/Failed Report (CSV)</span>
              </button>
            )}
            <a
              href="/admin/pending-verification"
              className="px-4 py-2 rounded-input bg-accent-primary text-[#16191F] text-xs font-extrabold"
            >
              Go to Pending Verification &rarr;
            </a>
            <button
              type="button"
              onClick={() => {
                setStep("upload");
                setCsvText("");
                setPreview(null);
                setImportResult(null);
              }}
              className="px-4 py-2 rounded-input border border-border-default text-xs font-bold"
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
            <span>CSV Import History</span>
          </h2>
          <button
            type="button"
            onClick={loadMetadata}
            className="p-1.5 rounded-input border border-border-default text-content-muted"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-content-muted">No CSV imports recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-[10px] uppercase text-content-muted">
                  <th className="py-2 px-2">Timestamp</th>
                  <th className="py-2 px-2">Filename</th>
                  <th className="py-2 px-2">Event</th>
                  <th className="py-2 px-2">Admin</th>
                  <th className="py-2 px-2">Total</th>
                  <th className="py-2 px-2">Imported</th>
                  <th className="py-2 px-2">Skipped</th>
                  <th className="py-2 px-2">Failed/Invalid</th>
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
                    <td className="py-2 px-2 font-mono text-[11px]">@{h.admin_username}</td>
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

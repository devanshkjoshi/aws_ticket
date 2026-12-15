"use client";

import React, { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Code2,
  Loader2,
  Trash2,
  Play,
  ShieldCheck,
  Clock,
  AlertCircle,
} from "lucide-react";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";

export default function GoogleFormsIntegrationPage() {
  const [forms, setForms] = useState<any[]>([]);
  const [syncLogs, setSyncLogs] = useState<any[]>([]);
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Connect form modal/state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newForm, setNewForm] = useState({
    eventId: "",
    name: "",
    googleFormId: "",
    googleFormUrl: "",
    defaultPassCategory: "Workshop Pass",
    defaultAmount: 99,
  });
  const [creating, setCreating] = useState(false);

  // Script / Manual Sync / Field Mapping modal
  const [scriptModalForm, setScriptModalForm] = useState<any | null>(null);
  const [scriptTab, setScriptTab] = useState<"sheet" | "form">("sheet");
  const [mappingModalForm, setMappingModalForm] = useState<any | null>(null);
  const [mappingJson, setMappingJson] = useState<string>("{}");
  const [savingMapping, setSavingMapping] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualSyncForm, setManualSyncForm] = useState<any | null>(null);
  const [manualPayloadJson, setManualPayloadJson] = useState(
    JSON.stringify(
      [
        {
          responseId: "resp_sample_001",
          submittedAt: new Date().toISOString(),
          answers: {
            "Full Name": "Aarav Shah",
            "Email Address": "aarav.shah@ljku.edu.in",
            "Mobile Number": "9876543210",
            "College / Institution": "LJIET",
            Department: "Computer Engineering",
            "Semester / Year": "5th Sem",
            "Pass Category": "Builder Pass",
            "Payment Amount": "249",
            "UPI Transaction ID": "431299887766",
          },
        },
      ],
      null,
      2
    )
  );
  const [syncing, setSyncing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [gfRes, evRes] = await Promise.all([
        fetch("/api/admin/google-forms", { cache: "no-store" }),
        fetch("/api/admin/events", { cache: "no-store" }),
      ]);
      const gfJson = await gfRes.json();
      const evJson = await evRes.json();
      setForms(gfJson.forms || []);
      setSyncLogs(gfJson.syncLogs || []);
      if (gfJson.webhookUrl) setWebhookUrl(gfJson.webhookUrl);
      if (evJson.events) {
        setEventsList(evJson.events);
        setNewForm((p) => ({ ...p, eventId: p.eventId || evJson.events[0]?.id || "" }));
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/google-forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to connect Google Form.");
      setToast({ type: "success", text: "Google Form connected! Copy the Apps Script snippet to enable auto-sync." });
      setShowAddForm(false);
      setNewForm((p) => ({ ...p, name: "", googleFormId: "", googleFormUrl: "" }));
      await loadData();
      if (json.form) setScriptModalForm(json.form);
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setCreating(false);
    }
  };

  const handleManualSync = async () => {
    if (!manualSyncForm) return;
    setSyncing(true);
    setToast(null);
    try {
      let parsed: any[] = [];
      if (manualPayloadJson.trim()) {
        const raw = JSON.parse(manualPayloadJson);
        parsed = Array.isArray(raw) ? raw : [raw];
      }
      const res = await fetch("/api/admin/google-forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_sync",
          formId: manualSyncForm.id,
          submissions: parsed,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Manual sync failed.");
      setToast({ type: "success", text: json.message });
      setManualSyncForm(null);
      await loadData();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleActive = async (f: any) => {
    await fetch("/api/admin/google-forms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: f.id, isActive: !f.is_active }),
    });
    await loadData();
  };

  const handleDelete = async (f: any) => {
    if (!window.confirm(`Remove Google Form integration "${f.name}"? Existing registrations are preserved.`)) return;
    await fetch(`/api/admin/google-forms?id=${encodeURIComponent(f.id)}`, { method: "DELETE" });
    await loadData();
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-accent-primary" />
            <span>Google Sheet &amp; Form Auto-Sync</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            When someone fills your Google Form, new rows enter Pending Confirmation automatically (private sheets supported via Apps Script).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowAddForm(true);
              setNewForm((p) => ({
                ...p,
                name: p.name || "CloudCraft – AWS Hands-On Workshop Sheet",
                googleFormId:
                  "https://docs.google.com/spreadsheets/d/1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c/edit?resourcekey=&gid=721793727#gid=721793727",
                googleFormUrl:
                  "https://docs.google.com/spreadsheets/d/1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c/edit?resourcekey=&gid=721793727#gid=721793727",
                defaultPassCategory: "Workshop Pass",
                defaultAmount: 99,
              }));
            }}
            className="px-3.5 py-2 rounded-input bg-white border border-accent-primary text-[#B45309] text-xs font-bold"
          >
            Prefill CloudCraft Sheet
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-4 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Connect Sheet / Form</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-input bg-white border border-border-default text-content-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
          </button>
        </div>
      </div>

      {webhookUrl && (
        <div className="bg-bg-secondary border border-border-subtle rounded-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-content-primary">Webhook Endpoint: </span>
            <code className="font-mono text-accent-secondary">{webhookUrl}</code>
          </div>
          <button
            type="button"
            onClick={() => copyText("wh-url", webhookUrl)}
            className="px-2.5 py-1 rounded bg-white border border-border-default font-bold inline-flex items-center gap-1"
          >
            {copiedKey === "wh-url" ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>Copy URL</span>
          </button>
        </div>
      )}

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

      {showAddForm && (
        <form onSubmit={handleCreateForm} className="bg-white border border-border-default rounded-card p-5 shadow-subtle space-y-4">
          <h2 className="text-sm font-bold text-content-primary">Connect New Google Form</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">Target Event *</label>
              <select
                required
                value={newForm.eventId}
                onChange={(e) => setNewForm((p) => ({ ...p, eventId: e.target.value }))}
                className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
              >
                <option value="">Select event...</option>
                {eventsList.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">Form Label *</label>
              <input
                type="text"
                required
                value={newForm.name}
                onChange={(e) => setNewForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Cloud Ignite Registration Form"
                className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">Google Sheet / Form URL or ID *</label>
              <input
                type="text"
                required
                value={newForm.googleFormId}
                onChange={(e) => setNewForm((p) => ({ ...p, googleFormId: e.target.value }))}
                placeholder="Paste full Google Sheet URL or Form ID"
                className="w-full px-3 py-2 rounded-input border border-border-default text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">Google Form URL (Optional)</label>
              <input
                type="url"
                value={newForm.googleFormUrl}
                onChange={(e) => setNewForm((p) => ({ ...p, googleFormUrl: e.target.value }))}
                placeholder="https://docs.google.com/forms/..."
                className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">Default Pass Category</label>
              <input
                type="text"
                value={newForm.defaultPassCategory}
                onChange={(e) => setNewForm((p) => ({ ...p, defaultPassCategory: e.target.value }))}
                className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-content-secondary mb-1">Default Amount (INR)</label>
              <input
                type="number"
                min={0}
                value={newForm.defaultAmount}
                onChange={(e) => setNewForm((p) => ({ ...p, defaultAmount: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-input border border-border-default text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 rounded-input bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save &amp; Generate Webhook</span>
            </button>
          </div>
        </form>
      )}

      {/* Connected Forms List */}
      <div className="space-y-3">
        {loading && forms.length === 0 ? (
          <div className="bg-white border border-border-subtle rounded-card overflow-hidden">
            <TableRowsSkeleton rows={3} cols={4} asTableRows={false} />
          </div>
        ) : forms.length === 0 ? (
          <div className="bg-white border border-border-subtle rounded-card p-10 text-center space-y-2">
            <FileSpreadsheet className="w-8 h-8 text-content-muted mx-auto" />
            <p className="text-sm font-bold text-content-primary">No Google Forms connected yet</p>
            <p className="text-xs text-content-muted">
              Click &quot;Connect Google Form&quot; to link a Google Form to an event and generate its Apps Script sync code.
            </p>
          </div>
        ) : (
          forms.map((f) => (
            <div key={f.id} className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-black text-content-primary">{f.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-accent-primary-soft text-[#B45309] text-[10px] font-bold">
                    {f.events?.title || "Event"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      f.is_active
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                        : "bg-slate-100 border-slate-200 text-slate-600"
                    }`}
                  >
                    {f.is_active ? "Active" : "Paused"}
                  </span>
                </div>
                <div className="text-xs text-content-secondary flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>Form ID: <code className="font-mono text-accent-secondary">{f.google_form_id}</code></span>
                  <span>Synced Records: <strong>{f.total_synced_count || 0}</strong></span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-content-muted" />
                    Last Sync:{" "}
                    <strong>
                      {f.last_synced_at ? new Date(f.last_synced_at).toLocaleString("en-IN") : "Never"}
                    </strong>{" "}
                    ({f.last_sync_status || "NEVER"})
                  </span>
                </div>
                {f.last_sync_error && (
                  <div className="text-[11px] text-red-700 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {f.last_sync_error}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setScriptModalForm(f)}
                  className="px-3 py-1.5 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Apps Script &amp; Secret</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManualSyncForm(f)}
                  className="px-3 py-1.5 rounded-input bg-accent-secondary text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Manual Sync</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMappingModalForm(f);
                    setMappingJson(JSON.stringify(f.field_mapping_json || {}, null, 2));
                  }}
                  className="px-3 py-1.5 rounded-input border border-border-default text-xs font-bold"
                >
                  Field Mapping
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(f)}
                  className="px-3 py-1.5 rounded-input border border-border-default text-xs font-bold"
                >
                  {f.is_active ? "Pause" : "Resume"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(f)}
                  className="p-1.5 rounded-input border border-red-200 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Recent Sync Logs */}
      <div className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-3">
        <h2 className="text-sm font-bold text-content-primary flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Synchronization History</span>
        </h2>
        {syncLogs.length === 0 ? (
          <p className="text-xs text-content-muted">No synchronization events logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-[10px] uppercase text-content-muted">
                  <th className="py-2 px-2">Time</th>
                  <th className="py-2 px-2">Form</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Received</th>
                  <th className="py-2 px-2">Inserted</th>
                  <th className="py-2 px-2">Duplicates</th>
                  <th className="py-2 px-2">Failed</th>
                  <th className="py-2 px-2">Details / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {syncLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-2 text-[11px] text-content-muted whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2 px-2 font-semibold">{log.registration_forms?.name || "-"}</td>
                    <td className="py-2 px-2 font-mono text-[11px]">{log.sync_type}</td>
                    <td className="py-2 px-2 font-bold">{log.status}</td>
                    <td className="py-2 px-2">{log.records_received}</td>
                    <td className="py-2 px-2 text-emerald-700 font-bold">{log.records_inserted}</td>
                    <td className="py-2 px-2 text-amber-700">{log.records_skipped_duplicate}</td>
                    <td className="py-2 px-2 text-red-700">{log.records_failed}</td>
                    <td className="py-2 px-2 text-[11px] text-red-700 max-w-xs break-words">
                      {log.error_message || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Apps Script Modal */}
      {scriptModalForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-border-default rounded-card max-w-2xl w-full p-6 shadow-elevated space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-content-primary">
                Google Apps Script — {scriptModalForm.name}
              </h3>
              <button
                type="button"
                onClick={() => setScriptModalForm(null)}
                className="px-2.5 py-1 rounded bg-bg-elevated text-xs font-bold"
              >
                Close
              </button>
            </div>

            <div className="p-3 bg-bg-secondary border border-border-subtle rounded-input text-xs flex items-center justify-between gap-2">
              <div className="truncate">
                <span className="text-content-muted">Webhook Secret: </span>
                <code className="font-mono font-bold text-content-primary">{scriptModalForm.webhook_secret}</code>
              </div>
              <button
                type="button"
                onClick={() => copyText("secret", scriptModalForm.webhook_secret)}
                className="px-2.5 py-1 rounded bg-white border border-border-default font-bold inline-flex items-center gap-1 shrink-0"
              >
                {copiedKey === "secret" ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                Copy Secret
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
              <button
                type="button"
                onClick={() => setScriptTab("sheet")}
                className={`px-3 py-1.5 rounded-input text-xs font-bold ${
                  scriptTab === "sheet"
                    ? "bg-accent-primary text-[#16191F]"
                    : "bg-bg-secondary text-content-secondary"
                }`}
              >
                Google Sheet Script (Extensions &rarr; Apps Script)
              </button>
              <button
                type="button"
                onClick={() => setScriptTab("form")}
                className={`px-3 py-1.5 rounded-input text-xs font-bold ${
                  scriptTab === "form"
                    ? "bg-accent-primary text-[#16191F]"
                    : "bg-bg-secondary text-content-secondary"
                }`}
              >
                Google Form Script
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-content-primary">
                  {scriptTab === "sheet"
                    ? "Open your Google Sheet -> Extensions -> Apps Script, paste, then Run setupSheetTrigger():"
                    : "Copy into Google Form -> Script Editor, then Run setupTrigger():"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "script",
                      scriptTab === "sheet" && scriptModalForm.sheetAppsScript
                        ? scriptModalForm.sheetAppsScript
                        : scriptModalForm.appsScript
                    )
                  }
                  className="px-3 py-1 rounded bg-accent-primary text-[#16191F] font-bold inline-flex items-center gap-1"
                >
                  {copiedKey === "script" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>Copy Script</span>
                </button>
              </div>
              <pre className="p-4 rounded-input bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-80">
                {scriptTab === "sheet" && scriptModalForm.sheetAppsScript
                  ? scriptModalForm.sheetAppsScript
                  : scriptModalForm.appsScript}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Field Mapping Modal */}
      {mappingModalForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-border-default rounded-card max-w-xl w-full p-6 shadow-elevated space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-content-primary">
                Field Mapping — {mappingModalForm.name}
              </h3>
              <button
                type="button"
                onClick={() => setMappingModalForm(null)}
                className="px-2.5 py-1 rounded bg-bg-elevated text-xs font-bold"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-content-secondary">
              Map exact Google Form question titles to system fields (<code>fullName</code>, <code>email</code>, <code>mobileNumber</code>, <code>collegeInstitution</code>, <code>department</code>, <code>yearSemester</code>, <code>passCategory</code>, <code>amount</code>, <code>upiTransactionId</code>, <code>paymentScreenshotUrl</code>).
            </p>
            <textarea
              rows={8}
              value={mappingJson}
              onChange={(e) => setMappingJson(e.target.value)}
              className="w-full p-3 rounded-input border border-border-default font-mono text-[11px]"
              placeholder='{"Your Name": "fullName", "College Email": "email", "UTR Number": "upiTransactionId"}'
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMappingModalForm(null)}
                className="px-4 py-2 rounded-input border border-border-default text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingMapping}
                onClick={async () => {
                  setSavingMapping(true);
                  setToast(null);
                  try {
                    const parsed = JSON.parse(mappingJson || "{}");
                    const res = await fetch("/api/admin/google-forms", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: mappingModalForm.id, fieldMapping: parsed }),
                    });
                    const json = await res.json();
                    if (!res.ok) throw new Error(json.error || "Failed to save field mapping.");
                    setToast({ type: "success", text: "Field mapping updated." });
                    setMappingModalForm(null);
                    await loadData();
                  } catch (err: any) {
                    setToast({ type: "error", text: err.message });
                  } finally {
                    setSavingMapping(false);
                  }
                }}
                className="px-4 py-2 rounded-input bg-emerald-600 text-white text-xs font-bold"
              >
                Save Mapping
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Sync Modal */}
      {manualSyncForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-border-default rounded-card max-w-xl w-full p-6 shadow-elevated space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-content-primary">
                Manual Sync — {manualSyncForm.name}
              </h3>
              <button
                type="button"
                onClick={() => setManualSyncForm(null)}
                className="px-2.5 py-1 rounded bg-bg-elevated text-xs font-bold"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-content-secondary">
              Paste exported Google Form response JSON (single object or array) to sync safely with duplicate detection.
            </p>
            <textarea
              rows={12}
              value={manualPayloadJson}
              onChange={(e) => setManualPayloadJson(e.target.value)}
              className="w-full p-3 rounded-input border border-border-default font-mono text-[11px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualSyncForm(null)}
                className="px-4 py-2 rounded-input border border-border-default text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={handleManualSync}
                className="px-4 py-2 rounded-input bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {syncing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Run Manual Sync</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

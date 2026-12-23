"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileCode2,
  Plus,
  Save,
  Trash2,
  Eye,
  Loader2,
  CheckCircle2,
  Palette,
  Send,
  Monitor,
  Smartphone,
  RotateCcw,
  UploadCloud,
  LayoutTemplate,
  AlignJustify,
} from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import RichTextEmailEditor, { QUICK_SITE_LOGOS } from "@/components/admin/RichTextEmailEditor";
import {
  applyTemplateMailMode,
  extractTemplateMailMode,
  plainTextToRichHtml,
} from "@/lib/email/template-engine";
import {
  DEFAULT_EMAIL_THEME,
  EMAIL_THEME_PRESETS,
  type EmailTemplateMailMode,
  type EmailThemeConfig,
  type EmailThemePresetId,
} from "@/lib/email/theme";

const INITIAL_FORM = {
  eventId: "GLOBAL",
  templateKey: "TICKET_CONFIRMED",
  name: "",
  subject: "Your Registration is Confirmed – {{event_name}}",
  bodyText:
    "Hello {{attendee_name}},\n\nYour seat for {{event_name}} is confirmed.\n\nYour digital event ticket is attached to this email.\n\nRegistration ID: {{registration_id}}\nTicket ID: {{ticket_id}}\nPass Category: {{pass_category}}\nEvent Date: {{event_date}}\nVenue: {{event_venue}}\n\nPlease carry your digital ticket for entry verification.\n\nRegards,\nAWS Student Builder Group – LJIET",
  bodyHtml: "",
  isDefault: false,
};

export default function EmailTemplatesPage() {
  const [workspaceTab, setWorkspaceTab] = useState<"theme" | "templates">("theme");
  const [templates, setTemplates] = useState<any[]>([]);
  const [variables, setVariables] = useState<string[]>([]);
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Global Mail Theme state
  const [theme, setTheme] = useState<EmailThemeConfig>(DEFAULT_EMAIL_THEME);
  const [previewWidth, setPreviewWidth] = useState<"desktop" | "mobile">("desktop");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Main Template Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorSessionKey, setEditorSessionKey] = useState(0);
  const [formMailMode, setFormMailMode] = useState<EmailTemplateMailMode>("inherit");
  const [form, setForm] = useState(INITIAL_FORM);

  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewText, setPreviewText] = useState<string>("");
  const [previewLoaded, setPreviewLoaded] = useState<boolean>(false);
  const [previewSubject, setPreviewSubject] = useState<string>("");

  const renderLivePreview = useCallback(
    async (
      overrideTheme?: EmailThemeConfig,
      overrideForm?: typeof INITIAL_FORM,
      overrideMailMode?: EmailTemplateMailMode
    ) => {
      const targetTheme = overrideTheme || theme;
      const targetForm = overrideForm || form;
      const targetMailMode =
        workspaceTab === "theme"
          ? targetTheme.mailStyle
          : overrideMailMode || formMailMode;
      try {
        const res = await fetch("/api/admin/email-templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "preview",
            subject: targetForm.subject,
            bodyText: targetForm.bodyText,
            bodyHtml: targetForm.bodyHtml || null,
            templateKey: targetForm.templateKey,
            theme: targetTheme,
            mailStyle: targetMailMode,
          }),
        });
        const json = await res.json();
        if (json.rendered) {
          setPreviewSubject(json.rendered.subject || "");
          setPreviewText(json.rendered.text || "");
          setPreviewHtml(json.rendered.html || "");
          setPreviewLoaded(true);
        }
      } catch {
        // ignore preview network error
      }
    },
    [theme, form, formMailMode, workspaceTab]
  );

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tplRes, evRes] = await Promise.all([
        fetch("/api/admin/email-templates", { cache: "no-store" }),
        fetch("/api/admin/events", { cache: "no-store" }),
      ]);
      const tplJson = await tplRes.json();
      const evJson = await evRes.json();
      setTemplates(tplJson.templates || []);
      setVariables(tplJson.variables || []);
      setEventsList(evJson.events || []);
      if (tplJson.theme) {
        setTheme(tplJson.theme);
        await renderLivePreview(tplJson.theme, INITIAL_FORM);
      } else {
        await renderLivePreview(DEFAULT_EMAIL_THEME, INITIAL_FORM);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh live preview cleanly when theme or template draft changes
  useEffect(() => {
    const t = setTimeout(() => {
      void renderLivePreview();
    }, 180);
    return () => clearTimeout(t);
  }, [renderLivePreview]);

  const applyPreset = (presetId: Exclude<EmailThemePresetId, "custom">) => {
    const presetTheme = EMAIL_THEME_PRESETS[presetId].theme;
    setTheme(presetTheme);
  };

  const updateThemeField = <K extends keyof EmailThemeConfig>(
    key: K,
    value: EmailThemeConfig[K]
  ) => {
    setTheme((prev) => ({ ...prev, preset: "custom", [key]: value }));
  };

  const handleSaveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTheme(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/email-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_theme", theme }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save default email theme.");
      if (json.theme) setTheme(json.theme);
      setToast({
        type: "success",
        text: json.message || "Default email theme updated across all outgoing emails!",
      });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to save theme." });
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSendTestPreview = async () => {
    if (!testEmail.trim() || !testEmail.includes("@")) {
      setToast({ type: "error", text: "Enter a valid email address for the test preview." });
      return;
    }
    setSendingTest(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/email-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_test_preview",
          testEmail: testEmail.trim(),
          subject: form.subject,
          bodyText: form.bodyText,
          bodyHtml: form.bodyHtml || null,
          templateKey: form.templateKey,
          theme,
          mailStyle: workspaceTab === "theme" ? theme.mailStyle : formMailMode,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send test preview.");
      setToast({ type: "success", text: json.message });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Test send failed." });
    } finally {
      setSendingTest(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const isNew = !editingId || editingId.startsWith("builtin-");
      const res = await fetch("/api/admin/email-templates", {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isNew ? form : { id: editingId, ...form }
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save template.");
      setToast({ type: "success", text: "Email template saved successfully." });
      setEditingId(json.template?.id || null);
      await loadAll();
    } catch (err: any) {
      setToast({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (id.startsWith("builtin-")) return;
    if (!window.confirm("Delete this custom email template?")) return;
    await fetch(`/api/admin/email-templates?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setForm(INITIAL_FORM);
      setEditorSessionKey((k) => k + 1);
    }
    await loadAll();
  };

  const handleUploadHeaderLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingLogo(true);
    setToast(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/email-templates/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Failed to upload logo.");
      }
      setTheme((prev) => ({
        ...prev,
        preset: "custom",
        showHeaderLogo: true,
        headerLogoUrl: json.url,
      }));
      setToast({ type: "success", text: "Header logo uploaded! Click 'Save Default Mail Theme' to apply." });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to upload logo." });
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Page Header & Mode Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary flex items-center gap-2">
            <FileCode2 className="w-6 h-6 text-accent-primary" />
            <span>Email Theme &amp; Templates (Admin Only)</span>
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Only admins can customize the email theme (colors, header, ticket card, CTA &amp; footer) and message sent with generated QR tickets.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-border-default rounded-xl p-1 shadow-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setWorkspaceTab("theme")}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
              workspaceTab === "theme"
                ? "bg-accent-primary text-[#16191F]"
                : "text-content-secondary hover:text-content-primary"
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Default Mail Theme</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab("templates")}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
              workspaceTab === "templates"
                ? "bg-accent-primary text-[#16191F]"
                : "text-content-secondary hover:text-content-primary"
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Main Templates &amp; Copy</span>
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

      {/* ===================================================================== */}
      {/* WORKSPACE A: DEFAULT MAIL THEME CUSTOMIZER + LIVE PREVIEW             */}
      {/* ===================================================================== */}
      {workspaceTab === "theme" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveTheme} className="lg:col-span-5 bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-5 text-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-subtle">
              <div>
                <h2 className="text-sm font-black text-content-primary">Global Mail Theme Studio</h2>
                <p className="text-[11px] text-content-muted">
                  Applies to Ticket Confirmations, Rejections, Clarifications &amp; Post-Event emails. Tip: Choose <strong>Normal Text Mail</strong> below for higher Primary Inbox placement over Gmail SMTP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTheme(DEFAULT_EMAIL_THEME)}
                className="px-2.5 py-1.5 rounded-input border border-border-default text-[11px] font-bold text-content-secondary hover:text-content-primary inline-flex items-center gap-1"
                title="Reset to AWS Navy & Gold default"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Designed Mail vs Normal Text Mail Switcher */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-content-muted">
                Global Email Style (All Outgoing Mails)
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => updateThemeField("mailStyle", "designed")}
                  className={`p-3 rounded-xl border text-left transition-all space-y-1 ${
                    theme.mailStyle !== "normal"
                      ? "border-accent-primary bg-amber-50/70 ring-1 ring-accent-primary"
                      : "border-border-default bg-white hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-content-primary">
                    <LayoutTemplate className="w-3.5 h-3.5 text-accent-primary" />
                    <span>Designed Mail</span>
                  </div>
                  <div className="text-[10.5px] text-content-muted leading-snug">
                    Branded header banner, logo, status pill badge, Ticket ID card &amp; CTA button.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => updateThemeField("mailStyle", "normal")}
                  className={`p-3 rounded-xl border text-left transition-all space-y-1 ${
                    theme.mailStyle === "normal"
                      ? "border-accent-primary bg-amber-50/70 ring-1 ring-accent-primary"
                      : "border-border-default bg-white hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-content-primary">
                    <AlignJustify className="w-3.5 h-3.5 text-accent-secondary" />
                    <span>Plain Text Only</span>
                  </div>
                  <div className="text-[10.5px] text-content-muted leading-snug">
                    100% pure plain text (text/plain) — 0% HTML template, zero cards, logos, or styling.
                  </div>
                </button>
              </div>
              {theme.mailStyle === "normal" && (
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
                  <strong>Plain Text Only (0% Template) active:</strong> Outgoing emails send strictly as pure <code className="font-mono">text/plain</code> with zero HTML tags, cards, banners, or buttons — best for Primary inbox delivery.
                </div>
              )}
            </div>

            {/* Theme Presets */}
            <div className={`space-y-2 ${theme.mailStyle === "normal" ? "opacity-50" : ""}`}>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-content-muted">
                Quick Theme Presets
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(Object.entries(EMAIL_THEME_PRESETS) as Array<[Exclude<EmailThemePresetId, "custom">, typeof EMAIL_THEME_PRESETS["aws-navy-gold"]]>).map(([id, preset]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyPreset(id)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                      theme.preset === id
                        ? "border-accent-primary bg-amber-50/60 ring-1 ring-accent-primary"
                        : "border-border-default bg-white hover:border-border-strong"
                    }`}
                  >
                    <div>
                      <div className="font-extrabold text-content-primary">{preset.label}</div>
                      <div className="text-[11px] text-content-muted">{preset.description}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-slate-300"
                        style={{ backgroundColor: preset.theme.headerBackgroundColor }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-slate-300"
                        style={{ backgroundColor: preset.theme.accentColor }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Header Section Controls */}
            <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border-subtle space-y-3">
              <div className="font-bold text-content-primary">Header &amp; Brand Colors</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-content-secondary mb-1">Header Style</label>
                  <select
                    value={theme.headerStyle}
                    onChange={(e) => updateThemeField("headerStyle", e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default font-semibold"
                  >
                    <option value="banner">Full Branded Banner</option>
                    <option value="clean-top-bar">Minimal Top Stripe</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-content-secondary mb-1">Header Background</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.headerBackgroundColor}
                      onChange={(e) => updateThemeField("headerBackgroundColor", e.target.value)}
                      className="w-8 h-8 rounded border border-border-default cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-content-muted">{theme.headerBackgroundColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-content-secondary mb-1">Accent Stripe</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.accentColor}
                      onChange={(e) => updateThemeField("accentColor", e.target.value)}
                      className="w-8 h-8 rounded border border-border-default cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-content-muted">{theme.accentColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-content-secondary mb-1">Header Title Color</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.headerTextColor}
                      onChange={(e) => updateThemeField("headerTextColor", e.target.value)}
                      className="w-8 h-8 rounded border border-border-default cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-content-muted">{theme.headerTextColor}</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-content-secondary mb-1">Header Eyebrow Text</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={theme.eyebrowText}
                    onChange={(e) => updateThemeField("eyebrowText", e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-input bg-white border border-border-default"
                  />
                  <input
                    type="color"
                    value={theme.eyebrowColor}
                    onChange={(e) => updateThemeField("eyebrowColor", e.target.value)}
                    title="Eyebrow text color"
                    className="w-8 h-8 rounded border border-border-default cursor-pointer"
                  />
                </div>
              </div>

              {/* Header Logo / Photo Controls */}
              <div className="pt-2 border-t border-border-subtle space-y-2.5">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(theme.showHeaderLogo)}
                    onChange={(e) => updateThemeField("showHeaderLogo", e.target.checked)}
                  />
                  <span>Show Brand Logo / Photo in Header</span>
                </label>

                {theme.showHeaderLogo && (
                  <div className="space-y-2 pl-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleUploadHeaderLogo}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => logoInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-input bg-white border border-border-default hover:bg-slate-50 font-bold text-[11px] inline-flex items-center gap-1"
                      >
                        {uploadingLogo ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <UploadCloud className="w-3 h-3 text-accent-primary" />
                        )}
                        <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
                      </button>

                      {QUICK_SITE_LOGOS.map((logo) => (
                        <button
                          key={logo.url}
                          type="button"
                          onClick={() => updateThemeField("headerLogoUrl", logo.url)}
                          className={`px-2 py-1 rounded border text-[10px] font-semibold ${
                            theme.headerLogoUrl === logo.url
                              ? "border-accent-primary bg-amber-50 text-content-primary"
                              : "border-border-subtle bg-white text-content-secondary hover:border-border-default"
                          }`}
                        >
                          {logo.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-8">
                        <label className="block text-[10px] font-semibold text-content-secondary mb-0.5">
                          Logo Image URL
                        </label>
                        <input
                          type="text"
                          value={theme.headerLogoUrl || ""}
                          onChange={(e) => updateThemeField("headerLogoUrl", e.target.value)}
                          placeholder="https://... or /assets/ticket-aws-sbg-logo.png"
                          className="w-full px-2 py-1.5 rounded-input bg-white border border-border-default text-[11px]"
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="block text-[10px] font-semibold text-content-secondary mb-0.5">
                          Height ({theme.headerLogoHeight || 40}px)
                        </label>
                        <select
                          value={theme.headerLogoHeight || 40}
                          onChange={(e) => updateThemeField("headerLogoHeight", Number(e.target.value))}
                          className="w-full px-2 py-1.5 rounded-input bg-white border border-border-default text-[11px] font-semibold"
                        >
                          <option value={28}>28px (Compact)</option>
                          <option value={36}>36px (Small)</option>
                          <option value={40}>40px (Default)</option>
                          <option value={52}>52px (Medium)</option>
                          <option value={68}>68px (Banner)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Badge, Ticket ID Showcase & CTA Controls */}
            <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border-subtle space-y-3">
              <div className="font-bold text-content-primary">Ticket Box, Pill Badge &amp; CTA Button</div>

              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={theme.showStatusBadge}
                  onChange={(e) => updateThemeField("showStatusBadge", e.target.checked)}
                />
                <span>Show Status Pill Badge</span>
              </label>
              {theme.showStatusBadge && (
                <input
                  type="text"
                  value={theme.defaultBadgeText}
                  onChange={(e) => updateThemeField("defaultBadgeText", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default"
                  placeholder="✓ PAYMENT VERIFIED · TICKET CONFIRMED"
                />
              )}

              <label className="flex items-center gap-2 font-semibold pt-1">
                <input
                  type="checkbox"
                  checked={theme.showTicketBox}
                  onChange={(e) => updateThemeField("showTicketBox", e.target.checked)}
                />
                <span>Show Digital Ticket ID Card</span>
              </label>
              {theme.showTicketBox && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-content-secondary mb-1">Ticket Card Label</label>
                    <input
                      type="text"
                      value={theme.ticketBoxLabel}
                      onChange={(e) => updateThemeField("ticketBoxLabel", e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-content-secondary mb-1">Ticket Card Bg / Text</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={theme.ticketBoxBgColor}
                        onChange={(e) => updateThemeField("ticketBoxBgColor", e.target.value)}
                        title="Ticket card background"
                        className="w-8 h-8 rounded border border-border-default cursor-pointer"
                      />
                      <input
                        type="color"
                        value={theme.ticketBoxTextColor}
                        onChange={(e) => updateThemeField("ticketBoxTextColor", e.target.value)}
                        title="Ticket ID text color"
                        className="w-8 h-8 rounded border border-border-default cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 font-semibold pt-1">
                <input
                  type="checkbox"
                  checked={theme.showCtaButton}
                  onChange={(e) => updateThemeField("showCtaButton", e.target.checked)}
                />
                <span>Show CTA Action Button</span>
              </label>

              {theme.showCtaButton && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-content-secondary mb-1">CTA Button Text</label>
                    <input
                      type="text"
                      value={theme.ctaLabel}
                      onChange={(e) => updateThemeField("ctaLabel", e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-content-secondary mb-1">Button Bg / Text</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={theme.ctaBgColor}
                        onChange={(e) => updateThemeField("ctaBgColor", e.target.value)}
                        className="w-8 h-8 rounded border border-border-default cursor-pointer"
                      />
                      <input
                        type="color"
                        value={theme.ctaTextColor}
                        onChange={(e) => updateThemeField("ctaTextColor", e.target.value)}
                        className="w-8 h-8 rounded border border-border-default cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Controls */}
            <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border-subtle space-y-2.5">
              <div className="font-bold text-content-primary">Footer Branding</div>
              <div>
                <label className="block text-[11px] font-semibold text-content-secondary mb-1">Footer Organization Title</label>
                <input
                  type="text"
                  value={theme.footerTitle}
                  onChange={(e) => updateThemeField("footerTitle", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-content-secondary mb-1">Footer Tagline / Address</label>
                <input
                  type="text"
                  value={theme.footerSubtitle}
                  onChange={(e) => updateThemeField("footerSubtitle", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-input bg-white border border-border-default"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingTheme}
              className="w-full py-2.5 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {savingTheme ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Default Mail Theme</span>
            </button>
          </form>

          {/* Right: Live Theme Preview + Test Send */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-border-subtle rounded-card p-4 sm:p-5 shadow-subtle space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black text-content-primary flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Live Email Theme Preview</span>
                  </div>
                  <div className="text-[11px] text-content-muted font-mono truncate max-w-md mt-0.5">
                    Subject: {previewSubject || form.subject}
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-bg-secondary rounded-lg p-1 border border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setPreviewWidth("desktop")}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 ${
                      previewWidth === "desktop" ? "bg-white text-content-primary shadow-xs" : "text-content-muted"
                    }`}
                  >
                    <Monitor className="w-3 h-3" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewWidth("mobile")}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 ${
                      previewWidth === "mobile" ? "bg-white text-content-primary shadow-xs" : "text-content-muted"
                    }`}
                  >
                    <Smartphone className="w-3 h-3" /> Mobile
                  </button>
                </div>
              </div>

              <div className="flex justify-center bg-slate-100 rounded-xl p-3 border border-border-subtle">
                {!previewLoaded ? (
                  <Skeleton className="w-full h-[640px] rounded-lg" />
                ) : previewHtml ? (
                  <iframe
                    title="Default Email Theme Preview"
                    srcDoc={previewHtml}
                    className={`h-[640px] border border-border-subtle rounded-lg bg-white transition-all ${
                      previewWidth === "mobile" ? "w-[375px]" : "w-full"
                    }`}
                  />
                ) : (
                  <div
                    className={`h-[640px] overflow-y-auto border border-border-subtle rounded-lg bg-white p-5 transition-all ${
                      previewWidth === "mobile" ? "w-[375px]" : "w-full"
                    }`}
                  >
                    <div className="mb-3 pb-2.5 border-b border-border-subtle flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wider">
                        Pure Plain Text (text/plain · 0% Template)
                      </span>
                      <span className="text-[10px] text-content-muted">No HTML wrapper</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[13.5px] leading-relaxed text-slate-800">
                      {previewText}
                    </pre>
                  </div>
                )}
              </div>

              {/* Quick Send Test Preview */}
              <div className="pt-2 border-t border-border-subtle flex flex-col sm:flex-row items-center gap-2.5">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Enter your email to receive a live test of this theme..."
                  className="w-full sm:flex-1 px-3 py-2 rounded-input border border-border-default text-xs"
                />
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={handleSendTestPreview}
                  className="w-full sm:w-auto px-4 py-2 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Send Test Email</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* WORKSPACE B: MAIN TEMPLATE CONTENT & CUSTOM HTML EDITOR               */}
      {/* ===================================================================== */}
      {workspaceTab === "templates" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Saved Templates List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-content-primary">Saved Templates</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setFormMailMode("inherit");
                  setForm(INITIAL_FORM);
                  setEditorSessionKey((k) => k + 1);
                }}
                className="px-2.5 py-1.5 rounded-input bg-accent-primary text-[#16191F] text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> New Template
              </button>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-16 w-full rounded-card" />
                <Skeleton className="h-16 w-full rounded-card" />
                <Skeleton className="h-16 w-full rounded-card" />
              </div>
            ) : (
              templates.map((tpl) => {
                const tplMailMode = extractTemplateMailMode(tpl.body_html).mailMode;
                return (
                <div
                  key={tpl.id}
                  onClick={() => {
                    const isBuiltIn = String(tpl.id).startsWith("builtin-");
                    const parsed = extractTemplateMailMode(tpl.body_html);
                    setEditingId(tpl.id);
                    setFormMailMode(parsed.mailMode);
                    setForm({
                      eventId: tpl.event_id || "GLOBAL",
                      templateKey: tpl.template_key || "TICKET_CONFIRMED",
                      name: isBuiltIn ? `Custom ${tpl.name}` : tpl.name,
                      subject: tpl.subject,
                      bodyText: tpl.body_text,
                      bodyHtml: tpl.body_html || "",
                      isDefault: Boolean(tpl.is_default),
                    });
                    setEditorSessionKey((k) => k + 1);
                  }}
                  className={`p-4 rounded-card border cursor-pointer transition-all bg-white ${
                    editingId === tpl.id
                      ? "border-accent-primary shadow-glow"
                      : "border-border-subtle hover:border-border-default"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-content-primary">{tpl.name}</span>
                        {tpl.is_default && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            Default
                          </span>
                        )}
                        {tplMailMode === "normal" && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                            Normal Text
                          </span>
                        )}
                        {tplMailMode === "designed" && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            Designed Mail
                          </span>
                        )}
                        {tpl.body_html && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                            Rich Formatting
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-content-muted mt-0.5">
                        {tpl.template_key} · {tpl.events?.title || "Global Default"}
                      </div>
                    </div>
                    {!String(tpl.id).startsWith("builtin-") && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteTemplate(tpl.id);
                        }}
                        className="p-1.5 rounded text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2 text-[11px] text-content-secondary truncate font-mono">
                    {tpl.subject}
                  </div>
                </div>
                );
              })
            )}
          </div>

          {/* Editor & Preview */}
          <div className="lg:col-span-7 space-y-5">
            <form onSubmit={handleSaveTemplate} className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-content-primary">
                  {editingId && !editingId.startsWith("builtin-")
                    ? "Edit Email Template"
                    : editingId?.startsWith("builtin-")
                      ? "Customize Built-in Default Template"
                      : "Create / Customize Template"}
                </h2>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab("theme")}
                  className="text-[11px] font-bold text-accent-secondary hover:underline inline-flex items-center gap-1"
                >
                  <Palette className="w-3 h-3" /> Edit Wrapper Theme
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-content-secondary mb-1">Template Name</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Cloud Ignite Ticket Email"
                    className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-content-secondary mb-1">Scope (Event)</label>
                  <select
                    value={form.eventId}
                    onChange={(e) => setForm((p) => ({ ...p, eventId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
                  >
                    <option value="GLOBAL">Global (All Events Fallback)</option>
                    {eventsList.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-[11px] font-bold text-content-secondary mb-1">Template Type</label>
                  <select
                    value={form.templateKey}
                    onChange={(e) => setForm((p) => ({ ...p, templateKey: e.target.value }))}
                    className="w-full px-3 py-2 rounded-input border border-border-default text-xs"
                  >
                    <option value="TICKET_CONFIRMED">Ticket Confirmed (Payment Verified)</option>
                    <option value="PAYMENT_REJECTED">Payment Rejected Notice</option>
                    <option value="CLARIFICATION_REQUEST">Payment Clarification Request</option>
                    <option value="CUSTOM">Custom Template</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-content-primary pt-4">
                  <input
                    type="checkbox"
                    checked={form.isDefault}
                    onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                  />
                  <span>Set as default for this event &amp; type</span>
                </label>
              </div>

              {/* Per-Template Format Override: Designed Mail vs Normal Text Mail */}
              <div className="p-3 rounded-xl bg-bg-secondary/60 border border-border-subtle space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-content-primary">
                    Mail Format for This Template
                  </span>
                  <span className="text-[10px] text-content-muted">
                    Global default: {theme.mailStyle === "normal" ? "Plain Text Only (0% Template)" : "Designed Mail"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {(
                    [
                      { id: "inherit", label: "Use Global Theme" },
                      { id: "designed", label: "Designed Card Mail" },
                      { id: "normal", label: "Plain Text (0% Template)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFormMailMode(opt.id);
                        setForm((p) => {
                          const currentClean =
                            extractTemplateMailMode(p.bodyHtml).cleanBodyHtml ||
                            plainTextToRichHtml(p.bodyText);
                          return {
                            ...p,
                            bodyHtml: applyTemplateMailMode(currentClean, opt.id),
                          };
                        });
                      }}
                      className={`px-2.5 py-2 rounded-lg border font-bold text-center transition-all ${
                        formMailMode === opt.id
                          ? "bg-white border-accent-primary text-content-primary ring-1 ring-accent-primary shadow-xs"
                          : "bg-white/60 border-border-default text-content-secondary hover:text-content-primary"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-content-secondary mb-1">Email Subject</label>
                <input
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                  className="w-full px-3 py-2 rounded-input border border-border-default text-xs font-semibold"
                />
              </div>

              {/* Rich Text Formatting & Photo Editor */}
              <div>
                <label className="block text-[11px] font-bold text-content-secondary mb-1.5">
                  Email Body (Rich Formatting: Bold, Italic, Underline, Colors, Lists, Links &amp; Photos)
                </label>
                <RichTextEmailEditor
                  editorKey={`${editingId || "new"}-${editorSessionKey}`}
                  bodyHtml={extractTemplateMailMode(form.bodyHtml).cleanBodyHtml}
                  bodyText={form.bodyText}
                  variables={variables}
                  onChange={({ bodyHtml, bodyText }) =>
                    setForm((p) => ({
                      ...p,
                      bodyHtml: applyTemplateMailMode(bodyHtml, formMailMode),
                      bodyText,
                    }))
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void renderLivePreview()}
                  className="px-4 py-2 rounded-input bg-bg-elevated border border-border-default text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Refresh Preview</span>
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Template</span>
                </button>
              </div>
            </form>

            {previewLoaded && (previewHtml || previewText) && (
              <div className="bg-white border border-border-subtle rounded-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-content-primary flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Subject: {previewSubject}
                  </span>
                  {!previewHtml && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wider">
                      Pure Plain Text (0% Template)
                    </span>
                  )}
                </div>
                {previewHtml ? (
                  <iframe
                    title="Email Template Preview"
                    srcDoc={previewHtml}
                    className="w-full h-[540px] border border-border-subtle rounded-input bg-slate-50"
                  />
                ) : (
                  <div className="w-full h-[540px] overflow-y-auto border border-border-subtle rounded-input bg-white p-5">
                    <pre className="whitespace-pre-wrap font-sans text-[13.5px] leading-relaxed text-slate-800">
                      {previewText}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

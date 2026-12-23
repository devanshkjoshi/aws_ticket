"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronLeft,
  Mail,
  Save,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Loader2,
  Calendar,
  DollarSign,
  RotateCcw,
  Trash2,
  Users,
  UserPlus,
  KeyRound,
  Lock,
  UserCheck,
  UserX,
  ShieldCheck,
  RefreshCw,
  X,
  ExternalLink,
  Sparkles,
  Image as ImageIcon,
  Phone,
  Globe,
  Layers,
  Database,
  QrCode,
  Copy,
  Download,
} from "lucide-react";
import { Button } from "@/components/common/Button";
import { BannerUploadField } from "@/components/admin/BannerUploadField";
import { DatabaseCleanupPanel } from "@/components/admin/DatabaseCleanupPanel";

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<"site" | "team" | "email" | "operations" | "platform" | "cleanup">("site");

  // Platform Limits & Retry Policy State
  const [platformSettings, setPlatformSettings] = useState({
    csv_import_limits: { maxFileSizeMb: 10, maxRowsPerImport: 5000, blockDuplicateFileHash: true },
    email_retry_policy: { maxAttempts: 5, baseBackoffSeconds: 60, bulkConcurrency: 3 },
    google_forms_settings: { rateLimitPerMinute: 120, autoAcknowledgeWebhook: true },
  });
  const [isSavingPlatform, setIsSavingPlatform] = useState(false);
  const [platformMsg, setPlatformMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // SMTP Settings State
  const [settings, setSettings] = useState({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    username: "",
    password: "",
    from_name: "AWS Student Builder Group · LJIET",
    from_email: "",
    reply_to: "",
  });

  const [testEmailAddress, setTestEmailAddress] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isClearingLogs, setIsClearingLogs] = useState(false);
  const [logResetMessage, setLogResetMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // User Management State
  const [teamUsers, setTeamUsers] = useState<any[]>([]);
  const [usersSource, setUsersSource] = useState<string>("database");
  const [isUsersLoading, setIsUsersLoading] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", username: "", email: "", role: "scanner", password: "" });
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [userActionMsg, setUserActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [resetModalUser, setResetModalUser] = useState<{ id: string; username: string } | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  // Scanner Quick-Login QR & Direct Link Modal State
  const [qrModalUser, setQrModalUser] = useState<{ id: string; username: string; name: string } | null>(null);
  const [qrExpiresHours, setQrExpiresHours] = useState<number>(24);
  const [qrGenerating, setQrGenerating] = useState(false);
  const [qrResult, setQrResult] = useState<{
    quickLoginUrl: string;
    qrDataUrl: string;
    expiresAtIso: string;
  } | null>(null);
  const [qrCopied, setQrCopied] = useState(false);

  // Global Website & Chapter Settings State
  const [siteConfig, setSiteConfig] = useState({
    eventName: "AWS Student Builder Group",
    edition: "LJIET Chapter · Cloud & Builder Events",
    tagline: "SERVERLESS · GENAI · CONTAINERS · ARCHITECTURE",
    eyebrow: "AWS STUDENT BUILDER GROUP · LJIET",
    bannerImageUrl: "/assets/aws-banner.svg",
    contactEmail: "aws.sbg.ljiet@gmail.com",
    contactPhone: "",
    contactInstagram: "@aws_sbg_ljiet",
  });
  const [isSavingSite, setIsSavingSite] = useState(false);
  const [siteStatusMsg, setSiteStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchSiteConfig = () => {
    fetch("/api/admin/event", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) {
          setSiteConfig((prev) => ({
            ...prev,
            eventName: data.settings.eventName || prev.eventName,
            edition: data.settings.edition || prev.edition,
            tagline: data.settings.tagline || prev.tagline,
            eyebrow: data.settings.eyebrow || prev.eyebrow,
            bannerImageUrl: data.settings.bannerImageUrl || prev.bannerImageUrl || "/assets/aws-banner.svg",
            contactEmail: data.settings.contactEmail || prev.contactEmail || "aws.sbg.ljiet@gmail.com",
            contactPhone: data.settings.contactPhone || "",
            contactInstagram: data.settings.contactInstagram || prev.contactInstagram || "@aws_sbg_ljiet",
          }));
        }
      })
      .catch(() => {});
  };


  const fetchTeamUsers = () => {
    setIsUsersLoading(true);
    fetch("/api/admin/users")
      .then((res) => res.json())
      .then((data) => {
        if (data.users) {
          setTeamUsers(data.users);
          setUsersSource(data.source || "database");
        }
      })
      .catch(() => {})
      .finally(() => setIsUsersLoading(false));
  };

  useEffect(() => {
    fetchSiteConfig();
    fetchTeamUsers();
    fetch("/api/admin/app-settings", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) setPlatformSettings(data.settings);
      })
      .catch(() => {});
    fetch("/api/admin/email/settings", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) {
          setSettings((prev) => ({
            ...prev,
            host: data.settings.host || "smtp.gmail.com",
            port: data.settings.port || 587,
            secure: data.settings.secure || false,
            username: data.settings.username || "",
            from_name: data.settings.from_name || "AWS Student Builder Group · LJIET",
            from_email: data.settings.from_email || data.settings.username || "",
            reply_to: data.settings.reply_to || "",
            password: data.settings.username ? "••••••••••••••••" : "",
          }));
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSite(true);
    setSiteStatusMsg(null);
    try {
      const res = await fetch("/api/admin/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(siteConfig),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update website settings.");
      setSiteStatusMsg({
        type: "success",
        text: data.message || "Global website branding & contact settings saved successfully.",
      });
      fetchSiteConfig();
    } catch (err: any) {
      setSiteStatusMsg({ type: "error", text: err.message });
    } finally {
      setIsSavingSite(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    setUserActionMsg(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", ...newUser }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user.");
      setUserActionMsg({ type: "success", text: data.message || "User created successfully in database!" });
      setShowAddUserModal(false);
      setNewUser({ name: "", username: "", email: "", role: "scanner", password: "" });
      fetchTeamUsers();
    } catch (err: any) {
      setUserActionMsg({ type: "error", text: err.message });
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser || !newPasswordInput) return;
    setIsResettingPassword(true);
    setUserActionMsg(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_password",
          userId: resetModalUser.id,
          newPassword: newPasswordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update password.");
      setUserActionMsg({ type: "success", text: `Password for '${resetModalUser.username}' updated in database!` });
      setResetModalUser(null);
      setNewPasswordInput("");
    } catch (err: any) {
      setUserActionMsg({ type: "error", text: err.message });
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleToggleStatus = async (user: any) => {
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_active",
          userId: user.id,
          isActive: !user.is_active,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setUserActionMsg({ type: "success", text: data.message });
        fetchTeamUsers();
      } else {
        alert(data.error || "Failed to change status");
      }
    } catch {
      alert("Error changing status");
    }
  };

  const generateScannerQuickLink = async (
    target: { id: string; username: string; name: string },
    hours: number
  ) => {
    setQrModalUser(target);
    setQrExpiresHours(hours);
    setQrGenerating(true);
    setQrCopied(false);
    try {
      const res = await fetch("/api/admin/auth/scanner-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target.id,
          username: target.username,
          expiresInHours: hours,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.quickLoginUrl) {
        throw new Error(data.error || "Failed to generate quick-login link.");
      }
      setQrResult({
        quickLoginUrl: data.quickLoginUrl,
        qrDataUrl: data.qrDataUrl,
        expiresAtIso: data.expiresAtIso,
      });
    } catch (err: any) {
      setQrModalUser(null);
      setQrResult(null);
      setUserActionMsg({
        type: "error",
        text: err?.message || "Failed to generate scanner quick-login QR.",
      });
    } finally {
      setQrGenerating(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMessage(null);

    try {
      const normalizedPort = Number(settings.port) || 587;
      const payload = {
        ...settings,
        host: settings.host.trim(),
        port: normalizedPort,
        secure: normalizedPort === 465 ? true : Boolean(settings.secure),
        username: settings.username.trim(),
        from_email: settings.from_email.trim(),
        reply_to: settings.reply_to.trim(),
      };
      const res = await fetch("/api/admin/email/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings.");

      setStatusMessage({ type: "success", text: "Email & SMTP configuration saved successfully." });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to save settings." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!testEmailAddress) {
      alert("Please enter a recipient email address to send test delivery.");
      return;
    }

    setIsTesting(true);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/admin/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testEmailAddress }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test delivery failed.");

      setStatusMessage({
        type: "success",
        text: `Test email sent successfully to ${testEmailAddress}. Check your inbox!`,
      });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "SMTP connection failed." });
    } finally {
      setIsTesting(false);
    }
  };

  const handleClearEntryLogs = async () => {
    const confirmed = confirm(
      "Are you sure you want to reset all Gate Entry logs? This will re-arm all confirmed attendee passes back to NOT_ENTERED. This action cannot be undone."
    );
    if (!confirmed) return;

    try {
      setIsClearingLogs(true);
      setLogResetMessage(null);
      const res = await fetch("/api/admin/entry-logs/reset", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        setLogResetMessage("Entry logs cleared successfully! All passes are reset to NOT_ENTERED.");
      } else {
        alert(data.error || "Failed to clear entry logs.");
      }
    } catch {
      alert("An error occurred while clearing entry logs.");
    } finally {
      setIsClearingLogs(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="p-2 -ml-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-surface transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary">
              Website &amp; Global Settings
            </h1>
            <p className="text-xs text-content-muted">
              Settings that apply across the entire website, chapter branding, team access, SMTP email &amp; gate operations
            </p>
          </div>
        </div>

        {/* Quick Link to Live Website & Events Catalog */}
        <div className="flex items-center gap-2">
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-input bg-accent-primary-soft border border-accent-primary/30 text-[#B45309] hover:bg-accent-primary/15 text-xs font-bold transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Manage Events</span>
          </Link>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-input bg-bg-surface border border-border-default hover:border-accent-primary text-content-secondary hover:text-content-primary text-xs font-semibold transition-colors"
          >
            <span>View Live Site</span>
            <ExternalLink className="w-3.5 h-3.5 text-accent-primary" />
          </a>
        </div>
      </div>

      {/* Event-Specific Settings Notice */}
      <div className="mb-5 p-3.5 rounded-card bg-white border border-border-default flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-content-secondary">
          <Calendar className="w-4 h-4 text-accent-primary shrink-0" />
          <span>
            Looking to change an event&apos;s date, venue, pass tiers, pricing, tracks, food options, schedules, or FAQs? Those are configured per event in{" "}
            <strong className="text-content-primary">Events Catalog</strong>.
          </span>
        </div>
        <Link
          href="/admin/events"
          className="px-3 py-1.5 rounded-input bg-bg-elevated border border-border-default hover:border-accent-primary text-xs font-bold text-content-primary whitespace-nowrap self-start sm:self-center"
        >
          Edit Events →
        </Link>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-border-default no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab("site")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "site"
              ? "bg-accent-primary text-white shadow-glow"
              : "bg-bg-surface text-content-secondary hover:text-content-primary border border-border-default"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Website Branding &amp; Contact</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("team")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "team"
              ? "bg-accent-primary text-white shadow-glow"
              : "bg-bg-surface text-content-secondary hover:text-content-primary border border-border-default"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Team Accounts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("email")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "email"
              ? "bg-accent-primary text-white shadow-glow"
              : "bg-bg-surface text-content-secondary hover:text-content-primary border border-border-default"
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Email &amp; SMTP</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("operations")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "operations"
              ? "bg-accent-primary text-white shadow-glow"
              : "bg-bg-surface text-content-secondary hover:text-content-primary border border-border-default"
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Gate Operations</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("platform")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "platform"
              ? "bg-accent-primary text-white shadow-glow"
              : "bg-bg-surface text-content-secondary hover:text-content-primary border border-border-default"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Platform Limits &amp; Retry Policy</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("cleanup")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === "cleanup"
              ? "bg-red-600 text-white shadow-glow"
              : "bg-bg-surface text-red-700 hover:bg-red-50 border border-red-200"
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Database Cleanup</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: WEBSITE BRANDING, BANNER & CHAPTER CONTACT                         */}
      {/* ========================================================================= */}
      {activeTab === "site" && (
        <div className="bg-bg-surface border border-border-default rounded-card p-5 sm:p-6 mb-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-border-subtle">
            <div>
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-accent-primary" />
                <h2 className="text-base font-bold text-content-primary">
                  Website Branding, Default Banner &amp; Chapter Contact
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-accent-primary-soft text-[#B45309] border border-accent-primary/30">
                  Global
                </span>
              </div>
              <p className="text-xs text-content-secondary mt-1">
                Applies across the entire website header, homepage hero, footer, and automated notification emails.
              </p>
            </div>
          </div>

          {siteStatusMsg && (
            <div
              className={`mb-5 p-4 rounded-input text-xs font-semibold flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                siteStatusMsg.type === "success"
                  ? "bg-semantic-success/15 border border-semantic-success/40 text-semantic-success"
                  : "bg-semantic-danger-soft border border-semantic-danger/40 text-semantic-danger"
              }`}
            >
              <div className="flex items-center gap-2">
                {siteStatusMsg.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{siteStatusMsg.text}</span>
              </div>
              {siteStatusMsg.type === "success" && (
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-input bg-white/80 text-semantic-success hover:bg-white font-bold transition-colors whitespace-nowrap"
                >
                  <span>Inspect Live Site</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <form onSubmit={handleSaveSiteConfig} className="space-y-6 text-xs">
            {/* Branding Section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Chapter / Website Title
                </label>
                <input
                  type="text"
                  value={siteConfig.eventName}
                  onChange={(e) => setSiteConfig({ ...siteConfig, eventName: e.target.value })}
                  required
                  placeholder="AWS Student Builder Group"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-sm font-bold text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Chapter Subtitle / Header Tagline
                </label>
                <input
                  type="text"
                  value={siteConfig.edition}
                  onChange={(e) => setSiteConfig({ ...siteConfig, edition: e.target.value })}
                  placeholder="LJIET Chapter · Cloud & Builder Events"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-sm font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>
            </div>

            {/* Hero Copy Defaults */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Homepage Hero Eyebrow Badge
                </label>
                <input
                  type="text"
                  value={siteConfig.eyebrow}
                  onChange={(e) => setSiteConfig({ ...siteConfig, eyebrow: e.target.value })}
                  placeholder="AWS STUDENT BUILDER GROUP · LJIET"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Homepage Hero Tagline
                </label>
                <input
                  type="text"
                  value={siteConfig.tagline}
                  onChange={(e) => setSiteConfig({ ...siteConfig, tagline: e.target.value })}
                  placeholder="SERVERLESS · GENAI · CONTAINERS · ARCHITECTURE"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>
            </div>

            {/* Default Banner */}
            <BannerUploadField
              value={siteConfig.bannerImageUrl}
              onChange={(val) => setSiteConfig({ ...siteConfig, bannerImageUrl: val })}
              label="Default Website Banner Image"
              helperText="Fallback banner shown site-wide when an individual event does not specify a custom banner."
            />

            {/* Global Contact & Socials */}
            <div className="p-4 rounded-input bg-bg-elevated/50 border border-border-subtle space-y-3">
              <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
                <Phone className="w-4 h-4 text-accent-primary" />
                <span className="font-bold text-xs text-content-primary">
                  Official Chapter Support &amp; Socials (Footer, Emails &amp; Tickets)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">
                    Support Email Address
                  </label>
                  <input
                    type="email"
                    value={siteConfig.contactEmail}
                    onChange={(e) => setSiteConfig({ ...siteConfig, contactEmail: e.target.value })}
                    placeholder="aws.sbg.ljiet@gmail.com"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">
                    Support Phone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={siteConfig.contactPhone}
                    onChange={(e) => setSiteConfig({ ...siteConfig, contactPhone: e.target.value })}
                    placeholder="+91 98XXX XXXXX"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">
                    Social / Meetup Handle
                  </label>
                  <input
                    type="text"
                    value={siteConfig.contactInstagram}
                    onChange={(e) => setSiteConfig({ ...siteConfig, contactInstagram: e.target.value })}
                    placeholder="@aws_sbg_ljiet"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="md"
                pill={true}
                loading={isSavingSite}
                icon={<Save className="w-4 h-4" />}
                className="px-6 shadow-glow"
              >
                Save Website Settings
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: TEAM ACCOUNTS & ACCESS CONTROL                                     */}
      {/* ========================================================================= */}
      {activeTab === "team" && (
        <div className="bg-bg-surface border border-border-default rounded-card p-5 mb-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-border-subtle">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-accent-primary" />
                <h2 className="text-base font-bold text-content-primary">
                  Team Accounts &amp; Access Control
                </h2>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  usersSource === "database"
                    ? "bg-semantic-success/15 text-semantic-success border border-semantic-success/30"
                    : "bg-accent-primary/15 text-accent-primary border border-accent-primary/30"
                }`}>
                  {usersSource === "database" ? "Database Stored" : "Env Fallback"}
                </span>
              </div>
              <p className="text-xs text-content-secondary mt-0.5">
                Organizers have full administrative access. Gate Scanners can only access QR scanning tools.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchTeamUsers}
                icon={<RefreshCw className={`w-3.5 h-3.5 ${isUsersLoading ? "animate-spin" : ""}`} />}
                className="text-xs"
              >
                Refresh
              </Button>
              <Button
                variant="primary"
                size="sm"
                pill={true}
                onClick={() => setShowAddUserModal(true)}
                icon={<UserPlus className="w-3.5 h-3.5" />}
                className="text-xs whitespace-nowrap"
              >
                Add Member
              </Button>
            </div>
          </div>

          {userActionMsg && (
            <div className={`mb-4 p-3 rounded-input text-xs font-semibold flex items-center justify-between ${
              userActionMsg.type === "success"
                ? "bg-semantic-success/15 border border-semantic-success/30 text-semantic-success"
                : "bg-semantic-danger/15 border border-semantic-danger/30 text-semantic-danger"
            }`}>
              <span>{userActionMsg.text}</span>
              <button onClick={() => setUserActionMsg(null)} className="hover:opacity-75">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Users Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-content-muted uppercase tracking-wider text-[10px]">
                  <th className="pb-2.5 font-semibold">User / Name</th>
                  <th className="pb-2.5 font-semibold">Username</th>
                  <th className="pb-2.5 font-semibold">Role</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                  <th className="pb-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {teamUsers.map((u) => {
                  const isOrganizer = u.role === "organizer";
                  return (
                    <tr key={u.id || u.username} className="hover:bg-bg-elevated/40 transition-colors">
                      <td className="py-3">
                        <div className="font-semibold text-content-primary">{u.name}</div>
                        <div className="text-[11px] text-content-muted">{u.email}</div>
                      </td>
                      <td className="py-3">
                        <span className="font-mono bg-bg-elevated px-2 py-0.5 rounded border border-border-default text-content-primary">
                          {u.username}
                        </span>
                      </td>
                      <td className="py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isOrganizer
                            ? "bg-accent-primary/20 text-accent-primary border border-accent-primary/30"
                            : "bg-semantic-success/20 text-semantic-success border border-semantic-success/30"
                        }`}>
                          {isOrganizer ? "Organizer (Full)" : "Gate Scanner"}
                        </span>
                      </td>
                      <td className="py-3">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          u.is_active ? "text-semantic-success" : "text-content-muted"
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${u.is_active ? "bg-semantic-success" : "bg-content-muted"}`} />
                          {u.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {u.role === "scanner" && u.is_active && (
                            <button
                              type="button"
                              onClick={() =>
                                generateScannerQuickLink(
                                  { id: u.id, username: u.username, name: u.name },
                                  24
                                )
                              }
                              title="Generate 1-Scan Quick-Login QR & Direct Link"
                              className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 transition-colors flex items-center gap-1 text-[11px] font-bold"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Quick-Login QR</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setResetModalUser({ id: u.id, username: u.username })}
                            title="Change Password"
                            className="p-1.5 rounded text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors flex items-center gap-1 text-[11px]"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-accent-primary" />
                            <span className="hidden sm:inline">Password</span>
                          </button>
                          {u.id && !u.id.startsWith("env") && (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(u)}
                              title={u.is_active ? "Deactivate User" : "Activate User"}
                              className="p-1.5 rounded text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors"
                            >
                              {u.is_active ? (
                                <UserX className="w-3.5 h-3.5 text-semantic-warning" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5 text-semantic-success" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: EMAIL / SMTP CONFIGURATION                                         */}
      {/* ========================================================================= */}
      {activeTab === "email" && (
        <div className="bg-bg-surface border border-border-default rounded-card p-5 sm:p-6 mb-8 animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-input bg-accent-primary-soft text-accent-primary">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-content-primary">
                  Email &amp; SMTP Server Settings
                </h2>
                <p className="text-xs text-content-muted">
                  Supports Resend (<code className="font-mono">smtp.resend.com</code>), Gmail / Google Workspace, Amazon SES, or Brevo
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-accent-primary/15 text-accent-primary text-[10px] font-bold uppercase">
              Super Admin
            </span>
          </div>

          {statusMessage && (
            <div
              className={`mb-6 p-3.5 rounded-input flex items-start gap-2.5 text-xs ${
                statusMessage.type === "success"
                  ? "bg-semantic-success/15 border border-semantic-success/40 text-semantic-success"
                  : "bg-semantic-danger-soft border border-semantic-danger/40 text-semantic-danger"
              }`}
            >
              {statusMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="mb-5 p-3 rounded-input bg-bg-elevated border border-border-default flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-content-secondary">Quick SMTP Preset:</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({
                    ...prev,
                    host: "smtp.resend.com",
                    port: 465,
                    secure: true,
                    username: "resend",
                    password: "",
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-border-default hover:border-accent-primary font-bold text-content-primary text-[11px]"
              >
                Use Resend (<code className="font-mono">smtp.resend.com</code>)
              </button>
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({
                    ...prev,
                    host: "smtp.gmail.com",
                    port: 587,
                    secure: false,
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-border-default hover:border-accent-primary font-bold text-content-primary text-[11px]"
              >
                Use Gmail / Workspace
              </button>
            </div>
          </div>

          {(settings.host || "").toLowerCase().includes("resend") && (
            <div className="mb-5 p-3.5 rounded-input bg-sky-50 border border-sky-200 text-xs text-sky-900 space-y-1">
              <div className="font-bold">Resend SMTP Requirements:</div>
              <p className="text-[11px] leading-relaxed">
                • <strong>SMTP Username</strong> must be literally <code className="font-mono font-bold">resend</code> (not your email address).<br />
                • <strong>Password</strong> is your Resend API key starting with <code className="font-mono">re_...</code>.<br />
                • <strong>From Email</strong> must belong to your verified domain in Resend (e.g. <code className="font-mono">tickets@yourdomain.com</code>). Use <strong>Reply-To</strong> for your college email.
              </p>
            </div>
          )}

          {(settings.host || "").toLowerCase().includes("gmail") && (
            <div className="mb-5 p-3.5 rounded-input bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-bold">Bulk Deliverability Note (Gmail SMTP):</div>
              <p className="text-[11px] leading-relaxed">
                Bulk emails sent from cloud servers through personal Gmail App Passwords are often placed in <strong>Spam</strong> by recipient filters. The system now throttles Gmail batches sequentially (1 socket + spacing), and switching <strong>Mail Style</strong> to <em>Normal Text Mail</em> helps. For reliable <strong>Primary Inbox</strong> delivery at scale, use a dedicated domain-authenticated SMTP relay (<strong>Resend</strong> <code className="font-mono">smtp.resend.com</code>, <strong>Amazon SES</strong>, or <strong>Brevo</strong>) with SPF, DKIM, and DMARC configured on your own domain.
              </p>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  SMTP Host
                </label>
                <input
                  type="text"
                  value={settings.host}
                  onChange={(e) => setSettings({ ...settings, host: e.target.value })}
                  placeholder="smtp.gmail.com"
                  required
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  SMTP Port
                </label>
                <input
                  type="number"
                  value={settings.port}
                  onChange={(e) => {
                    const p = parseInt(e.target.value, 10) || 587;
                    setSettings({ ...settings, port: p, secure: p === 465 });
                  }}
                  placeholder="587 (or 465 for SSL)"
                  required
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  SMTP Username
                </label>
                <input
                  type="text"
                  value={settings.username}
                  onChange={(e) => setSettings({ ...settings, username: e.target.value })}
                  placeholder='Enter "resend" for Resend, or full email for Gmail'
                  required
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary font-mono focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  API Key / App Password (Write-Only)
                </label>
                <input
                  type="password"
                  value={settings.password}
                  onChange={(e) => setSettings({ ...settings, password: e.target.value })}
                  placeholder="re_... (Resend API Key) or Google App Password"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary font-mono focus:outline-none focus:border-accent-primary"
                />
                <span className="text-[10px] text-content-muted mt-1 block">
                  For Resend, paste your <code className="font-mono">re_...</code> API key. For Gmail, use a 16-char App Password.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  From Name
                </label>
                <input
                  type="text"
                  value={settings.from_name}
                  onChange={(e) => setSettings({ ...settings, from_name: e.target.value })}
                  placeholder="AWS Student Builder Group - LJIET"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  From Email
                </label>
                <input
                  type="email"
                  value={settings.from_email}
                  onChange={(e) => setSettings({ ...settings, from_email: e.target.value })}
                  placeholder="Match SMTP Username for Gmail"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  Reply-To Email (Optional — leave blank to match From Email)
                </label>
                <input
                  type="email"
                  value={settings.reply_to}
                  onChange={(e) => setSettings({ ...settings, reply_to: e.target.value })}
                  placeholder="Leave blank unless replies must go to a different inbox"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                />
                {settings.reply_to &&
                  settings.username &&
                  settings.reply_to.trim().toLowerCase() !== settings.username.trim().toLowerCase() &&
                  (settings.host || "").toLowerCase().includes("gmail") && (
                    <span className="text-[11px] text-amber-700 font-semibold mt-1 block">
                      Warning: Reply-To ({settings.reply_to}) differs from your Gmail SMTP Username ({settings.username}). Clear Reply-To and save to avoid lookalike Spam flags.
                    </span>
                  )}
              </div>
            </div>

            <div className="p-3.5 rounded-input bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Anti-Spam &amp; Inbox Deliverability Guard Active</span>
              </div>
              <p className="text-[11px] leading-relaxed text-emerald-800">
                • <strong>Sender Alignment:</strong> For Gmail/Outlook SMTP, <code>From</code> automatically aligns with your authenticated SMTP Username to pass DMARC checks (while routing replies to your Reply-To email).<br />
                • <strong>MIME + Clean Headers:</strong> Every ticket includes a clean plain-text + lightweight HTML layout without spam-trigger styling.<br />
                • <strong>Tip for 500+ attendees:</strong> If sending high volume, use a custom domain SMTP (e.g. Brevo / Resend / Amazon SES) with SPF, DKIM &amp; DMARC DNS records instead of a free <code>@gmail.com</code> address.
              </p>
            </div>

            <div className="pt-3 flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                size="sm"
                pill={true}
                loading={isSaving}
                icon={<Save className="w-4 h-4" />}
              >
                Save SMTP Settings
              </Button>
            </div>
          </form>

          {/* Test Email Section */}
          <div className="mt-8 pt-6 border-t border-border-subtle">
            <h3 className="text-xs font-bold uppercase tracking-wider text-content-secondary mb-3">
              Test SMTP Connection
            </h3>
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <input
                type="email"
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
                placeholder="Enter recipient email for test delivery"
                className="w-full sm:flex-1 bg-bg-elevated border border-border-default rounded-input px-3.5 py-2.5 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                pill={true}
                loading={isTesting}
                onClick={handleTestConnection}
                icon={<Send className="w-4 h-4" />}
                className="w-full sm:w-auto whitespace-nowrap"
              >
                Test Connection &amp; Send
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: GATE OPERATIONS                                                    */}
      {/* ========================================================================= */}
      {activeTab === "operations" && (
        <div className="bg-bg-surface border border-border-default rounded-card p-5 mb-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-content-primary mb-1 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-accent-primary" />
                <span>Gate Entry Operations</span>
              </h2>
              <p className="text-xs text-content-secondary max-w-md">
                Reset all attendee scan logs and re-arm all passes back to NOT_ENTERED. Use this before event testing or when restarting entry gate shifts.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={isClearingLogs}
              onClick={handleClearEntryLogs}
              icon={<Trash2 className="w-4 h-4 text-semantic-danger" />}
              className="whitespace-nowrap w-full sm:w-auto"
            >
              Clear Entry Logs
            </Button>
          </div>
          {logResetMessage && (
            <div className="mt-3 p-2.5 rounded-input bg-semantic-success/15 border border-semantic-success/30 text-xs font-semibold text-semantic-success text-center">
              {logResetMessage}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: PLATFORM LIMITS & EMAIL RETRY POLICY                               */}
      {/* ========================================================================= */}
      {activeTab === "platform" && (
        <div className="bg-bg-surface border border-border-default rounded-card p-5 sm:p-6 mb-6 space-y-5 animate-in fade-in duration-150">
          <div>
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-accent-primary" />
              <span>CSV Import Limits, Email Retry Policy &amp; Webhooks</span>
            </h2>
            <p className="text-xs text-content-secondary mt-1">
              Configure operational limits for bulk CSV uploads, background email concurrency, and exponential backoff retries.
            </p>
          </div>

          {platformMsg && (
            <div
              className={`p-3 rounded-input text-xs font-semibold ${
                platformMsg.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : "bg-red-50 border border-red-200 text-red-800"
              }`}
            >
              {platformMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-input bg-bg-secondary border border-border-subtle space-y-3">
              <div className="font-bold text-content-primary">CSV Import Limits</div>
              <div>
                <label className="block text-content-secondary mb-1">Max File Size (MB)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={platformSettings.csv_import_limits.maxFileSizeMb}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      csv_import_limits: { ...p.csv_import_limits, maxFileSizeMb: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-input bg-white border border-border-default"
                />
              </div>
              <div>
                <label className="block text-content-secondary mb-1">Max Rows Per Import</label>
                <input
                  type="number"
                  min={10}
                  max={25000}
                  value={platformSettings.csv_import_limits.maxRowsPerImport}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      csv_import_limits: { ...p.csv_import_limits, maxRowsPerImport: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-input bg-white border border-border-default"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={platformSettings.csv_import_limits.blockDuplicateFileHash}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      csv_import_limits: { ...p.csv_import_limits, blockDuplicateFileHash: e.target.checked },
                    }))
                  }
                />
                <span>Warn &amp; block duplicate CSV file hash per event</span>
              </label>
            </div>

            <div className="p-4 rounded-input bg-bg-secondary border border-border-subtle space-y-3">
              <div className="font-bold text-content-primary">Email Retry &amp; Bulk Concurrency</div>
              <div>
                <label className="block text-content-secondary mb-1">Max Retry Attempts</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={platformSettings.email_retry_policy.maxAttempts}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      email_retry_policy: { ...p.email_retry_policy, maxAttempts: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-input bg-white border border-border-default"
                />
              </div>
              <div>
                <label className="block text-content-secondary mb-1">Base Backoff (Seconds)</label>
                <input
                  type="number"
                  min={10}
                  max={600}
                  value={platformSettings.email_retry_policy.baseBackoffSeconds}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      email_retry_policy: { ...p.email_retry_policy, baseBackoffSeconds: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-input bg-white border border-border-default"
                />
              </div>
              <div>
                <label className="block text-content-secondary mb-1">Bulk Email Concurrency (Workers)</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={platformSettings.email_retry_policy.bulkConcurrency}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      email_retry_policy: { ...p.email_retry_policy, bulkConcurrency: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-input bg-white border border-border-default"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              loading={isSavingPlatform}
              onClick={async () => {
                setIsSavingPlatform(true);
                setPlatformMsg(null);
                try {
                  const res = await fetch("/api/admin/app-settings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(platformSettings),
                  });
                  const json = await res.json();
                  if (!res.ok) throw new Error(json.error || "Failed to save settings.");
                  setPlatformMsg({ type: "success", text: json.message || "Platform settings saved." });
                } catch (err: any) {
                  setPlatformMsg({ type: "error", text: err.message });
                } finally {
                  setIsSavingPlatform(false);
                }
              }}
              icon={<Save className="w-4 h-4" />}
            >
              Save Platform Settings
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: DATABASE CLEANUP (EVENT-SPECIFIC OR FULL)                         */}
      {/* ========================================================================= */}
      {activeTab === "cleanup" && <DatabaseCleanupPanel />}

      {/* Modals */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-bg-surface border border-border-strong rounded-card-lg p-6 shadow-elevated">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-accent-primary" />
                <h3 className="text-sm font-bold text-content-primary">Add Team Member</h3>
              </div>
              <button
                onClick={() => setShowAddUserModal(false)}
                className="p-1 text-content-muted hover:text-content-primary rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-content-secondary mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  placeholder="e.g. John Doe"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">Username (Login ID)</label>
                <input
                  type="text"
                  required
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value.toLowerCase().trim() })}
                  placeholder="e.g. gate_scanner_1"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary font-mono focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">Email</label>
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  placeholder="e.g. john@awssbg.ljiet"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">Role</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary focus:outline-none focus:border-accent-primary"
                >
                  <option value="scanner">Gate Scanner Team (Scan QR passes only)</option>
                  <option value="organizer">Organizer (Full access to all panels)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  placeholder="Enter secure password"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary focus:outline-none focus:border-accent-primary"
                />
                <span className="text-[10px] text-content-muted mt-1 block">
                  Password will be hashed with bcrypt before storing in database.
                </span>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-border-subtle">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddUserModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isCreatingUser}
                >
                  Save to Database
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resetModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-bg-surface border border-border-strong rounded-card-lg p-6 shadow-elevated">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-accent-primary" />
                <h3 className="text-sm font-bold text-content-primary">Change Password</h3>
              </div>
              <button
                onClick={() => setResetModalUser(null)}
                className="p-1 text-content-muted hover:text-content-primary rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdatePassword} className="space-y-3.5 text-xs">
              <div>
                <span className="text-content-muted block mb-1">Target Account</span>
                <span className="font-mono font-bold text-content-primary bg-bg-elevated px-2.5 py-1 rounded border border-border-default inline-block">
                  {resetModalUser.username}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">New Password</label>
                <input
                  type="password"
                  required
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-border-subtle">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setResetModalUser(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isResettingPassword}
                >
                  Update in Database
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrModalUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setQrModalUser(null)}
        >
          <div
            className="w-full max-w-md bg-bg-surface border border-border-strong rounded-card-lg p-6 shadow-elevated space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-content-primary">
                    1-Scan Scanner Quick-Login QR &amp; Link
                  </h3>
                  <p className="text-[11px] text-content-muted">
                    Volunteer account: <strong>{qrModalUser.username}</strong> (Gate Scanner Only)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrModalUser(null)}
                className="p-1 text-content-muted hover:text-content-primary rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="font-semibold text-content-secondary">Link Validity Window:</label>
              <select
                value={qrExpiresHours}
                disabled={qrGenerating}
                onChange={(e) =>
                  generateScannerQuickLink(qrModalUser, Number(e.target.value))
                }
                className="px-2.5 py-1.5 rounded-input bg-white border border-border-default font-semibold text-xs"
              >
                <option value={12}>12 Hours (Half Day)</option>
                <option value={24}>24 Hours (Event Day)</option>
                <option value={72}>3 Days</option>
                <option value={168}>7 Days (Max)</option>
              </select>
            </div>

            {qrGenerating ? (
              <div className="h-72 flex flex-col items-center justify-center gap-2 bg-bg-elevated rounded-xl border border-border-subtle text-xs text-content-muted">
                <Loader2 className="w-6 h-6 animate-spin text-accent-primary" />
                <span>Generating signed quick-login QR...</span>
              </div>
            ) : qrResult ? (
              <>
                <div className="bg-slate-100 rounded-xl p-3 border border-border-subtle flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrResult.qrDataUrl}
                    alt={`Quick-Login QR for ${qrModalUser.username}`}
                    className="w-64 h-auto rounded-lg shadow-sm"
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  <label className="block text-[11px] font-bold text-content-secondary">
                    Direct 1-Tap Auto-Login Link (no password typing needed):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={qrResult.quickLoginUrl}
                      onFocus={(e) => e.target.select()}
                      className="flex-1 px-2.5 py-2 rounded-input bg-bg-elevated border border-border-default font-mono text-[11px] text-content-primary"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(qrResult.quickLoginUrl);
                        setQrCopied(true);
                        setTimeout(() => setQrCopied(false), 2500);
                      }}
                      className="px-3 py-2 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      {qrCopied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{qrCopied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <p className="text-[10.5px] text-content-muted">
                    Expires: {new Date(qrResult.expiresAtIso).toLocaleString()} · Locked strictly to <code>scanner</code> role · Deactivating this user immediately revokes all their QR links.
                  </p>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-border-subtle">
                  <a
                    href={qrResult.qrDataUrl}
                    download={`AWS-SBG-Scanner-QR-${qrModalUser.username}.png`}
                    className="px-4 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Branded QR PNG</span>
                  </a>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  Search,
  Filter,
  CreditCard,
  Banknote,
  Smartphone,
  Gift,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowUpDown,
  ExternalLink,
  Edit3,
  X,
  Loader2,
  Sparkles,
  TrendingUp,
  UserCheck,
  ShieldAlert,
  ChevronRight,
  Copy,
  Check,
} from "lucide-react";
import { TableRowsSkeleton } from "@/components/admin/AdminSkeletons";

interface SalesSummary {
  totalSoldPasses: number;
  totalRevenue: number;
  razorpay: { count: number; amount: number; pctRevenue: number; pctPasses: number };
  cash: { count: number; amount: number; pctRevenue: number; pctPasses: number };
  upi: { count: number; amount: number; pctRevenue: number; pctPasses: number };
  free: { count: number; amount: number; pctRevenue: number; pctPasses: number };
  gateStats: {
    enteredCount: number;
    notEnteredCount: number;
    enteredPct: number;
    notEnteredPct: number;
  };
}

interface PassItem {
  sNo: number;
  bookingId: string;
  eventId?: string | null;
  eventTitle?: string;
  passId?: string;
  passCode: string;
  name: string;
  enrollment: string;
  department: string;
  yearSemester: string;
  mobile: string;
  email: string;
  gender: string;
  foodOption: string;
  selectedTrack?: string;
  passType: string;
  passStatus: string;
  entryStatus: string;
  enteredAt: string;
  paymentMode: string;
  amount: number;
  paymentReference: string;
  bookingDate: string;
  rawDate: string;
}

export default function SalesManagementPortal() {
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [passes, setPasses] = useState<PassItem[]>([]);
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  // Filters & Search
  const [search, setSearch] = useState("");
  const [selectedMode, setSelectedMode] = useState<string>("ALL");
  const [selectedEntry, setSelectedEntry] = useState<string>("ALL");
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Edit Modal State
  const [editingPass, setEditingPass] = useState<PassItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    paymentMode: "Cash",
    amount: 0,
    paymentReference: "",
    entryStatus: "NOT_ENTERED",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((res) => res.json())
      .then((d) => {
        if (d.events) setEventsList(d.events);
      })
      .catch(() => {});
  }, []);

  const fetchData = async (eventIdFilter = selectedEventId) => {
    try {
      setIsLoading(true);
      const q = eventIdFilter && eventIdFilter !== "ALL"
        ? `?eventId=${encodeURIComponent(eventIdFilter)}`
        : "";
      const res = await fetch(`/api/admin/reports/sales${q}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.summary) setSummary(json.summary);
        if (json.passes) setPasses(json.passes);
      }
    } catch (err) {
      console.error("Failed to fetch sales data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData(selectedEventId);
  }, [selectedEventId]);

  const handleDownloadExcel = async () => {
    try {
      setIsExporting(true);
      const q = selectedEventId && selectedEventId !== "ALL"
        ? `&eventId=${encodeURIComponent(selectedEventId)}`
        : "";
      const res = await fetch(`/api/admin/reports/sales?export=true${q}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Export request failed");

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const evLabel =
        selectedEventId !== "ALL"
          ? `_${(eventsList.find((e) => e.id === selectedEventId)?.title || "Event").replace(/[^a-zA-Z0-9]+/g, "_")}`
          : "_All_Events";
      a.download = `AWS_SBG_Sales_Report${evLabel}_${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      alert("Failed to export Excel file. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyPassCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleOpenEdit = (pass: PassItem) => {
    setEditingPass(pass);
    setEditFormData({
      paymentMode: pass.paymentMode,
      amount: pass.amount,
      paymentReference: pass.paymentReference === "-" ? "" : pass.paymentReference,
      entryStatus: pass.entryStatus,
    });
    setFeedback(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPass) return;

    try {
      setIsSaving(true);
      setFeedback(null);

      const res = await fetch("/api/admin/reports/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: editingPass.bookingId,
          paymentMode: editFormData.paymentMode,
          amount: Number(editFormData.amount),
          paymentReference: editFormData.paymentReference,
          entryStatus: editFormData.entryStatus,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Failed to update pass details." });
        return;
      }

      setFeedback({ type: "success", text: "Pass updated successfully!" });
      setTimeout(() => {
        setEditingPass(null);
        fetchData();
      }, 1200);
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to update." });
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered Passes
  const filteredPasses = useMemo(() => {
    return passes.filter((p) => {
      // Search filter
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.enrollment.toLowerCase().includes(q) ||
        p.passCode.toLowerCase().includes(q) ||
        p.mobile.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.paymentReference.toLowerCase().includes(q);

      // Payment Mode filter
      let matchesMode = true;
      if (selectedMode === "RAZORPAY") matchesMode = p.paymentMode === "Razorpay";
      else if (selectedMode === "CASH") matchesMode = p.paymentMode.toLowerCase().includes("cash");
      else if (selectedMode === "UPI") matchesMode = p.paymentMode === "UPI";
      else if (selectedMode === "FREE") matchesMode = p.paymentMode.toLowerCase().includes("free") || p.amount === 0;

      // Entry filter
      let matchesEntry = true;
      if (selectedEntry === "ENTERED") matchesEntry = p.entryStatus === "ENTERED";
      else if (selectedEntry === "NOT_ENTERED") matchesEntry = p.entryStatus === "NOT_ENTERED";

      // Department filter
      let matchesDept = true;
      if (selectedDept !== "ALL") matchesDept = p.department.toLowerCase() === selectedDept.toLowerCase();

      return matchesSearch && matchesMode && matchesEntry && matchesDept;
    });
  }, [passes, search, selectedMode, selectedEntry, selectedDept]);

  // Unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    passes.forEach((p) => {
      if (p.department && p.department !== "-") set.add(p.department);
    });
    return Array.from(set).sort();
  }, [passes]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
      {/* 1. Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 bg-bg-surface border border-border-default rounded-card p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-accent-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-accent-primary/15 border border-accent-primary/30 text-[10px] font-bold text-accent-primary uppercase tracking-wider">
              Management Portal
            </span>
            <span className="text-xs text-content-muted">•</span>
            <span className="text-xs text-semantic-success flex items-center gap-1 font-semibold">
              <span className="w-2 h-2 rounded-full bg-semantic-success animate-pulse" />
              Live Database
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl lg:text-3xl font-black font-display text-content-primary">
            Passes & Sales Portal
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-1">
            Real-time sales breakdown by payment source and comprehensive attendee pass records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="px-3 py-2.5 rounded-input bg-bg-elevated border border-border-default text-xs font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
            aria-label="Filter sales by event"
          >
            <option value="ALL">All AWS Events ({eventsList.length})</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          <button
            onClick={() => fetchData(selectedEventId)}
            disabled={isLoading}
            className="p-2.5 rounded-input bg-bg-elevated border border-border-default text-content-secondary hover:text-content-primary transition-colors flex items-center gap-2 text-xs font-semibold"
            title="Refresh latest data"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-accent-primary" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={handleDownloadExcel}
            disabled={isExporting}
            className="px-4 py-2.5 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-white font-bold text-xs sm:text-sm flex items-center gap-2.5 shadow-glow hover:shadow-glow-hover transition-all cursor-pointer"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Download Excel Report (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* 2. Sheet-1 Live Summary Cards (Sales & Revenue Breakdown) */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-accent-primary" />
            <h2 className="text-sm sm:text-base font-bold text-content-primary font-display">
              Sheet-1: Revenue & Payment Breakdown
            </h2>
          </div>
          <span className="text-xs text-content-muted">
            Total Confirmed Revenue: <strong className="text-semantic-success">₹{(summary?.totalRevenue ?? 0).toLocaleString("en-IN")}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Razorpay Card */}
          <div className="bg-bg-surface border border-border-default hover:border-accent-primary/40 rounded-card p-4 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-content-primary block">Razorpay</span>
                  <span className="text-[10px] text-content-muted">Online Gateway</span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 text-[10px] font-bold">
                {summary?.razorpay.pctRevenue.toFixed(1)}% Rev
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-content-secondary">Total Amount:</span>
                <span className="text-lg font-black text-content-primary font-display">
                  ₹{(summary?.razorpay.amount ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-content-muted">Passes Sold:</span>
                <span className="font-bold text-content-primary">{summary?.razorpay.count ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Cash Card */}
          <div className="bg-bg-surface border border-border-default hover:border-semantic-success/40 rounded-card p-4 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-content-primary block">Cash</span>
                  <span className="text-[10px] text-content-muted">Offline Receipts</span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-bold">
                {summary?.cash.pctRevenue.toFixed(1)}% Rev
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-content-secondary">Total Amount:</span>
                <span className="text-lg font-black text-content-primary font-display">
                  ₹{(summary?.cash.amount ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-content-muted">Passes Sold:</span>
                <span className="font-bold text-content-primary">{summary?.cash.count ?? 0}</span>
              </div>
            </div>
          </div>

          {/* UPI Card */}
          <div className="bg-bg-surface border border-border-default hover:border-sky-500/40 rounded-card p-4 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-content-primary block">UPI</span>
                  <span className="text-[10px] text-content-muted">Direct Transfer</span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 text-[10px] font-bold">
                {summary?.upi.pctRevenue.toFixed(1)}% Rev
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-content-secondary">Total Amount:</span>
                <span className="text-lg font-black text-content-primary font-display">
                  ₹{(summary?.upi.amount ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-content-muted">Passes Sold:</span>
                <span className="font-bold text-content-primary">{summary?.upi.count ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Total Overall Card */}
          <div className="bg-bg-surface border border-accent-primary/30 bg-accent-primary/5 rounded-card p-4 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-accent-primary/20 border border-accent-primary/40 flex items-center justify-center text-accent-primary">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-content-primary block">Total Confirmed</span>
                  <span className="text-[10px] text-content-muted">All Payment Sources</span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-accent-primary/20 text-accent-primary text-[10px] font-bold">
                100%
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-content-secondary">Total Revenue:</span>
                <span className="text-lg font-black text-accent-primary font-display">
                  ₹{(summary?.totalRevenue ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-content-muted">Total Passes:</span>
                <span className="font-bold text-content-primary">{summary?.totalSoldPasses ?? 0}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Venue Gate Check-In Audit Progress Bar */}
        <div className="mt-3.5 bg-bg-surface border border-border-default rounded-card p-4">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-content-primary flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-semantic-success" />
              Event Venue Check-in & Gate Attendance:
            </span>
            <span className="text-content-secondary">
              <strong className="text-semantic-success">{summary?.gateStats.enteredCount ?? 0} Attended</strong> (
              {summary?.gateStats.enteredPct.toFixed(1)}%) •{" "}
              <strong className="text-content-muted">{summary?.gateStats.notEnteredCount ?? 0} Not Entered</strong>
            </span>
          </div>

          <div className="w-full h-2.5 bg-bg-elevated rounded-full overflow-hidden flex">
            <div
              className="h-full bg-semantic-success transition-all duration-500"
              style={{ width: `${summary?.gateStats.enteredPct ?? 0}%` }}
              title={`Entered: ${summary?.gateStats.enteredCount}`}
            />
            <div
              className="h-full bg-content-muted/40 transition-all duration-500"
              style={{ width: `${summary?.gateStats.notEnteredPct ?? 0}%` }}
              title={`Not Entered: ${summary?.gateStats.notEnteredCount}`}
            />
          </div>
        </div>
      </div>

      {/* 3. Sheet-2 Interactive Passes Table Explorer */}
      <div className="bg-bg-surface border border-border-default rounded-card overflow-hidden">
        {/* Table Filter Controls */}
        <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-content-primary font-display flex items-center gap-2">
                <span>Sheet-2: All Passes Details</span>
                <span className="px-2 py-0.5 rounded-full bg-bg-elevated text-xs font-mono text-content-secondary">
                  {filteredPasses.length} of {passes.length}
                </span>
              </h2>
              <p className="text-xs text-content-muted mt-0.5">
                Explore individual pass codes, attendee enrollment details, food preferences, and payment IDs.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, enrollment, pass code..."
                className="w-full pl-9 pr-4 py-2 rounded-input bg-bg-elevated border border-border-default text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-content-muted font-medium flex items-center gap-1 mr-1">
              <Filter className="w-3 h-3" />
              Payment:
            </span>

            {[
              { label: "All Modes", value: "ALL" },
              { label: "Razorpay", value: "RAZORPAY" },
              { label: "Cash", value: "CASH" },
              { label: "UPI", value: "UPI" },
              { label: "Free / Giveaway", value: "FREE" },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => setSelectedMode(tab.value)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  selectedMode === tab.value
                    ? "bg-accent-primary text-white shadow-glow-sm"
                    : "bg-bg-elevated text-content-secondary hover:text-content-primary border border-border-subtle"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="h-4 w-[1px] bg-border-subtle mx-1" />

            <span className="text-xs text-content-muted font-medium">Gate Entry:</span>
            {[
              { label: "All", value: "ALL" },
              { label: "Entered", value: "ENTERED" },
              { label: "Not Entered", value: "NOT_ENTERED" },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => setSelectedEntry(tab.value)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  selectedEntry === tab.value
                    ? "bg-content-primary text-bg-primary"
                    : "bg-bg-elevated text-content-secondary hover:text-content-primary border border-border-subtle"
                }`}
              >
                {tab.label}
              </button>
            ))}

            {departments.length > 0 && (
              <>
                <div className="h-4 w-[1px] bg-border-subtle mx-1" />
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-bg-elevated text-content-secondary border border-border-subtle focus:outline-none focus:border-accent-primary"
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-bg-elevated border-b border-border-default text-content-muted font-semibold">
                <th className="py-3 px-3.5 text-center w-12">#</th>
                <th className="py-3 px-3.5">Pass Code</th>
                <th className="py-3 px-3.5">Attendee</th>
                <th className="py-3 px-3.5">Dept / Year</th>
                <th className="py-3 px-3.5 text-center">Food</th>
                <th className="py-3 px-3.5 text-center">Payment Mode</th>
                <th className="py-3 px-3.5 text-right">Amount</th>
                <th className="py-3 px-3.5 text-center">Entry Status</th>
                <th className="py-3 px-3.5">Payment Ref</th>
                <th className="py-3 px-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {isLoading ? (
                <TableRowsSkeleton rows={7} cols={10} />
              ) : filteredPasses.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-content-muted">
                    No pass records matching your active filters.
                  </td>
                </tr>
              ) : (
                filteredPasses.map((p) => {
                  const isEntered = p.entryStatus === "ENTERED";
                  const isRazorpay = p.paymentMode === "Razorpay";
                  const isCash = p.paymentMode.toLowerCase().includes("cash");
                  const isUpi = p.paymentMode === "UPI";

                  return (
                    <tr
                      key={p.bookingId}
                      className="hover:bg-bg-elevated/40 transition-colors group"
                    >
                      <td className="py-3 px-3.5 text-center text-content-muted font-mono">
                        {p.sNo}
                      </td>

                      {/* Pass Code & Event */}
                      <td className="py-3 px-3.5">
                        <button
                          onClick={() => handleCopyPassCode(p.passCode)}
                          className="font-mono font-bold text-accent-primary hover:text-accent-primary-hover flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="Click to copy pass code"
                        >
                          <span>{p.passCode}</span>
                          {copiedCode === p.passCode ? (
                            <Check className="w-3 h-3 text-semantic-success" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity" />
                          )}
                        </button>
                        <span className="text-[10px] text-content-muted block">{p.passType}</span>
                        {p.eventTitle && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-accent-secondary/10 text-accent-secondary text-[9px] font-semibold">
                            {p.eventTitle}
                          </span>
                        )}
                      </td>

                      {/* Attendee Name & Enrollment */}
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-content-primary">{p.name}</div>
                        <div className="font-mono text-[10px] text-content-secondary">
                          {p.enrollment} • {p.mobile}
                        </div>
                      </td>

                      {/* Department & Year */}
                      <td className="py-3 px-3.5">
                        <div className="text-content-primary font-medium">{p.department}</div>
                        <div className="text-[10px] text-content-muted">{p.yearSemester}</div>
                      </td>

                      {/* Food Preference */}
                      <td className="py-3 px-3.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            p.foodOption.toLowerCase() === "jain"
                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                              : "bg-bg-elevated text-content-secondary"
                          }`}
                        >
                          {p.foodOption}
                        </span>
                      </td>

                      {/* Payment Mode Badge */}
                      <td className="py-3 px-3.5 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isRazorpay
                              ? "bg-indigo-500/15 text-indigo-400 border border-indigo-500/30"
                              : isCash
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : isUpi
                              ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                              : "bg-purple-500/15 text-purple-400 border border-purple-500/30"
                          }`}
                        >
                          {p.paymentMode}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-content-primary">
                        ₹{p.amount.toLocaleString("en-IN")}
                      </td>

                      {/* Entry Status */}
                      <td className="py-3 px-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isEntered
                              ? "bg-semantic-success/15 text-semantic-success border border-semantic-success/30"
                              : "bg-bg-elevated text-content-muted border border-border-subtle"
                          }`}
                        >
                          {isEntered ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {isEntered ? "Entered" : "Pending"}
                        </span>
                        {isEntered && p.enteredAt !== "-" && (
                          <span className="block text-[9px] text-content-muted mt-0.5 font-mono">
                            {p.enteredAt}
                          </span>
                        )}
                      </td>

                      {/* Payment Reference */}
                      <td className="py-3 px-3.5">
                        <span
                          className="font-mono text-[10px] text-content-muted truncate max-w-[160px] block"
                          title={p.paymentReference}
                        >
                          {p.paymentReference}
                        </span>
                        <span className="text-[9px] text-content-muted">{p.bookingDate}</span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-3.5 text-center">
                        <button
                          onClick={() => handleOpenEdit(p)}
                          className="p-1.5 rounded-input bg-bg-elevated hover:bg-accent-primary/20 text-content-secondary hover:text-accent-primary border border-border-default transition-colors"
                          title="Edit pass details"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Edit Pass & Payment Mode Modal */}
      {editingPass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-bg-surface border border-border-default rounded-card w-full max-w-lg p-5 sm:p-6 shadow-2xl relative">
            <button
              onClick={() => setEditingPass(null)}
              className="absolute right-4 top-4 text-content-muted hover:text-content-primary p-1"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded-full bg-accent-primary/15 text-accent-primary text-[10px] font-bold">
                Pass: {editingPass.passCode}
              </span>
            </div>

            <h3 className="text-lg font-bold text-content-primary font-display">
              Edit Pass & Payment Details
            </h3>
            <p className="text-xs text-content-secondary mb-4">
              Update payment source, transaction reference, amount, or gate entry state for{" "}
              <strong>{editingPass.name}</strong> ({editingPass.enrollment}).
            </p>

            {feedback && (
              <div
                className={`p-3 rounded-input text-xs font-semibold mb-4 ${
                  feedback.type === "success"
                    ? "bg-semantic-success/15 border border-semantic-success/30 text-semantic-success"
                    : "bg-semantic-danger/15 border border-semantic-danger/30 text-semantic-danger"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Payment Mode / Provider
                </label>
                <select
                  value={editFormData.paymentMode}
                  onChange={(e) => setEditFormData({ ...editFormData, paymentMode: e.target.value })}
                  className="w-full px-3 py-2 rounded-input bg-bg-elevated border border-border-default text-content-primary focus:outline-none focus:border-accent-primary"
                >
                  <option value="Razorpay">Razorpay (Online Gateway)</option>
                  <option value="Cash">Cash (Manual Offline)</option>
                  <option value="UPI">UPI (Direct Transfer)</option>
                  <option value="Free / Complimentary">Free / Complimentary Giveaway</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editFormData.amount}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, amount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-input bg-bg-elevated border border-border-default text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-content-secondary mb-1">
                    Venue Gate Entry
                  </label>
                  <select
                    value={editFormData.entryStatus}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, entryStatus: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-input bg-bg-elevated border border-border-default text-content-primary focus:outline-none focus:border-accent-primary"
                  >
                    <option value="NOT_ENTERED">NOT_ENTERED (Pending)</option>
                    <option value="ENTERED">ENTERED (Attended)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Payment Reference / Transaction ID / Notes
                </label>
                <input
                  type="text"
                  value={editFormData.paymentReference}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, paymentReference: e.target.value })
                  }
                  placeholder="e.g. pay_..., UTR number, or Cash Recipient"
                  className="w-full px-3 py-2 rounded-input bg-bg-elevated border border-border-default text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                />
              </div>

              <div className="pt-3 border-t border-border-subtle flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingPass(null)}
                  className="px-4 py-2 rounded-input bg-bg-elevated hover:bg-bg-elevated/70 text-content-secondary font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-white font-bold flex items-center gap-2 shadow-glow transition-all"
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

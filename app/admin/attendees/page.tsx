"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Search,
  RefreshCw,
  Edit3,
  X,
  CheckCircle2,
  Clock,
  XCircle,
  Mail,
  Send,
  ExternalLink,
  Loader2,
  AlertCircle,
  QrCode,
  ShieldCheck,
  CreditCard,
  User,
  Phone,
  Building,
  UserPlus,
  Sparkles,
  Utensils,
  Check,
  Trash2,
  FileSpreadsheet,
  Download,
} from "lucide-react";
import { BRANCH_OPTIONS } from "@/components/booking/BranchSelect";
import { GENDER_OPTIONS, FOOD_OPTIONS } from "@/lib/validators";

const initialAddFormData = {
  eventId: "",
  passTypeId: "",
  fullName: "",
  enrollmentId: "",
  email: "",
  mobileNumber: "",
  department: "IT",
  gender: "Male",
  foodOption: "Regular",
  yearSemester: "1st Year",
  amount: 349,
  status: "CONFIRMED",
  paymentMethod: "Cash",
  paymentReference: "",
  sendEmail: true,
};

export default function AdminAttendeesPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedEventId, setSelectedEventId] = useState<string>("ALL");
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [attendees, setAttendees] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Edit Modal State
  const [selectedAttendee, setSelectedAttendee] = useState<any | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add Attendee Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [approvedPaymentLink, setApprovedPaymentLink] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [addFormData, setAddFormData] = useState(initialAddFormData);
  const [addFeedbackMessage, setAddFeedbackMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Deletion States
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [deleteNotification, setDeleteNotification] = useState<string | null>(null);

  // Form Fields for Editing
  const [formData, setFormData] = useState({
    status: "PENDING",
    fullName: "",
    enrollmentId: "",
    email: "",
    mobileNumber: "",
    department: "",
    gender: "Male",
    foodOption: "Regular",
    amount: 499,
    paymentMethod: "Cash",
    paymentReference: "",
    sendEmail: true,
    passEntryStatus: "NOT_ENTERED",
    passStatus: "ACTIVE",
  });

  const fetchAttendees = async () => {
    try {
      setIsLoading(true);
      const query = new URLSearchParams({
        search,
        status: statusFilter,
        eventId: selectedEventId,
      }).toString();

      const res = await fetch(`/api/admin/attendees?${query}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAttendees(data.attendees || []);
      }
    } catch {
      // ignore fetch error
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/admin/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.events) {
          setEventsList(d.events);
          if (d.events[0]?.id) {
            setAddFormData((prev) => ({
              ...prev,
              eventId: prev.eventId || d.events[0].id,
              passTypeId: prev.passTypeId || d.events[0].passTypes?.[0]?.id || "",
              amount: prev.eventId ? prev.amount : (d.events[0].passTypes?.[0]?.effectivePrice ?? 0),
            }));
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAttendees();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, statusFilter, selectedEventId]);

  // Helper to extract pass whether returned as array or single object
  const getPass = (item: any) => {
    if (!item?.passes) return null;
    return Array.isArray(item.passes) ? item.passes[0] : item.passes;
  };

  // Open modal and pre-fill form
  const handleOpenEdit = (attendee: any) => {
    const pass = getPass(attendee);
    const payment = Array.isArray(attendee.payments) ? attendee.payments[0] : attendee.payments;
    setSelectedAttendee(attendee);
    setFeedbackMessage(null);
    setApprovedPaymentLink(
      attendee.status === "APPROVED_UNPAID" && attendee.approval_token
        ? `${typeof window !== "undefined" ? window.location.origin : ""}/checkout/booking/${attendee.id}?token=${attendee.approval_token}`
        : null
    );
    setFormData({
      status: attendee.status || "PENDING",
      fullName: attendee.full_name || "",
      enrollmentId: attendee.enrollment_id || "",
      email: attendee.email || "",
      mobileNumber: attendee.mobile_number || "",
      department: attendee.department || "",
      gender: attendee.gender || payment?.raw_payload?.gender || "Male",
      foodOption: attendee.food_option || payment?.raw_payload?.foodOption || payment?.raw_payload?.food_option || "Regular",
      amount: attendee.amount ?? 499,
      paymentMethod: "Cash",
      paymentReference: "",
      sendEmail: true,
      passEntryStatus: pass?.entry_status || "NOT_ENTERED",
      passStatus: pass?.status || "ACTIVE",
    });
  };

  const handleCloseModal = () => {
    setSelectedAttendee(null);
    setFeedbackMessage(null);
  };

  // Submit edits
  const handleSaveAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAttendee) return;

    try {
      setIsSaving(true);
      setFeedbackMessage(null);

      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedAttendee.id,
          status: formData.status,
          fullName: formData.fullName,
          enrollmentId: formData.enrollmentId,
          email: formData.email,
          mobileNumber: formData.mobileNumber,
          department: formData.department,
          gender: formData.gender,
          foodOption: formData.foodOption,
          amount: Number(formData.amount),
          paymentMethod: formData.paymentMethod,
          paymentReference: formData.paymentReference,
          sendEmail: formData.sendEmail,
          passEntryStatus: formData.passEntryStatus,
          passStatus: formData.passStatus,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setFeedbackMessage({
          type: "error",
          text: data.error || "Failed to update attendee status.",
        });
        return;
      }

      setFeedbackMessage({
        type: "success",
        text: data.message || "Attendee updated successfully!",
      });

      // Update in local state
      if (data.booking) {
        setSelectedAttendee(data.booking);
        setAttendees((prev) =>
          prev.map((item) =>
            item.id === data.booking.id ? { ...item, ...data.booking } : item
          )
        );
      }

      // Refresh list in background
      fetchAttendees();
    } catch (err: any) {
      setFeedbackMessage({
        type: "error",
        text: err.message || "An unexpected error occurred while saving.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Approve registration & email payment link
  const handleApproveForPayment = async () => {
    if (!selectedAttendee) return;
    try {
      setIsApproving(true);
      setFeedbackMessage(null);
      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedAttendee.id,
          action: "approve_for_payment",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed.");

      if (data.paymentUrl) {
        setApprovedPaymentLink(data.paymentUrl);
      }
      setFeedbackMessage({ type: "success", text: data.message });
      if (data.booking) {
        setSelectedAttendee((prev: any) => ({ ...prev, ...data.booking }));
      }
      await fetchAttendees();
    } catch (err: any) {
      setFeedbackMessage({ type: "error", text: err.message });
    } finally {
      setIsApproving(false);
    }
  };

  // Reject registration & email attendee
  const handleRejectApproval = async () => {
    if (!selectedAttendee) return;
    const reasonInput = window.prompt(
      `Reject application from ${selectedAttendee.full_name}?\nOptional reason to include in the rejection email (leave blank for standard message):`,
      ""
    );
    if (reasonInput === null) return;

    try {
      setIsApproving(true);
      setFeedbackMessage(null);
      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedAttendee.id,
          action: "reject_approval",
          rejectionReason: reasonInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rejection failed.");

      setFeedbackMessage({ type: "success", text: data.message });
      if (data.booking) {
        setSelectedAttendee((prev: any) => ({ ...prev, ...data.booking }));
        setFormData((prev) => ({ ...prev, status: "CANCELLED" }));
      }
      await fetchAttendees();
    } catch (err: any) {
      setFeedbackMessage({ type: "error", text: err.message });
    } finally {
      setIsApproving(false);
    }
  };

  // Dedicated Resend Email Handler
  const handleResendEmail = async () => {
    if (!selectedAttendee) return;

    try {
      setIsSendingEmail(true);
      setFeedbackMessage(null);

      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedAttendee.id,
          action: "resend_email",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setFeedbackMessage({
          type: "error",
          text: data.error || "Failed to dispatch email.",
        });
        return;
      }

      setFeedbackMessage({
        type: "success",
        text: data.message || "Pass email successfully resent!",
      });
    } catch (err: any) {
      setFeedbackMessage({
        type: "error",
        text: err.message || "Error resending pass email.",
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  // Dedicated Add Attendee Handler
  const handleCreateAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsAdding(true);
      setAddFeedbackMessage(null);

      const res = await fetch("/api/admin/attendees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addFormData),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddFeedbackMessage({
          type: "error",
          text: data.error || "Failed to add attendee.",
        });
        return;
      }

      setAddFeedbackMessage({
        type: "success",
        text: data.message || "Attendee registered and pass generated successfully!",
      });

      await fetchAttendees();

      setTimeout(() => {
        setIsAddModalOpen(false);
        setAddFormData(initialAddFormData);
        setAddFeedbackMessage(null);
      }, 1200);
    } catch (err: any) {
      setAddFeedbackMessage({
        type: "error",
        text: err.message || "An unexpected error occurred while creating attendee.",
      });
    } finally {
      setIsAdding(false);
    }
  };

  // Delete single attendee
  const handleDeleteAttendee = async (attendee: any) => {
    if (!attendee?.id) return;
    try {
      setIsDeleting(true);
      const res = await fetch(`/api/admin/attendees?id=${attendee.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete registration");
      }
      setDeleteConfirmTarget(null);
      if (selectedAttendee?.id === attendee.id) {
        setSelectedAttendee(null);
      }
      setDeleteNotification(`Registration for ${attendee.full_name} deleted successfully.`);
      setTimeout(() => setDeleteNotification(null), 4000);
      await fetchAttendees();
    } catch (err: any) {
      alert(err.message || "Failed to delete attendee");
    } finally {
      setIsDeleting(false);
    }
  };

  // Bulk delete all pending registrations
  const handleBulkDeletePending = async () => {
    try {
      setIsBulkDeleting(true);
      const res = await fetch(`/api/admin/attendees?action=delete_pending`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to clean up pending registrations");
      }
      setIsBulkDeleteModalOpen(false);
      setDeleteNotification(data.message || "Pending registrations cleaned up successfully.");
      setTimeout(() => setDeleteNotification(null), 4000);
      await fetchAttendees();
    } catch (err: any) {
      alert(err.message || "Failed to clean up pending registrations");
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-semantic-success/15 border border-semantic-success/30 text-[10px] font-bold text-semantic-success uppercase flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Paid
          </span>
        );
      case "PENDING_APPROVAL":
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold text-amber-600 uppercase flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Needs Approval
          </span>
        );
      case "APPROVED_UNPAID":
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-600 uppercase flex items-center gap-1">
            <CreditCard className="w-3 h-3" />
            Approved · Unpaid
          </span>
        );
      case "PENDING":
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-semantic-warning/15 border border-semantic-warning/30 text-[10px] font-bold text-semantic-warning uppercase flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Pending
          </span>
        );
      case "CANCELLED":
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-slate-500/15 border border-slate-500/30 text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
            <XCircle className="w-3 h-3" />
            Cancelled
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-semantic-danger/15 border border-semantic-danger/30 text-[10px] font-bold text-semantic-danger uppercase flex items-center gap-1">
            <XCircle className="w-3 h-3" />
            Failed
          </span>
        );
    }
  };

  const pendingCount = attendees.filter((a) => a.status === "PENDING").length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
      {/* Deletion / Action Notification Banner */}
      {deleteNotification && (
        <div className="mb-4 p-3 rounded-xl border border-semantic-success/30 bg-semantic-success/15 text-semantic-success text-xs flex items-center justify-between animate-fade-in shadow-sm">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{deleteNotification}</span>
          </div>
          <button
            onClick={() => setDeleteNotification(null)}
            className="p-1 hover:text-content-primary transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="p-2 -ml-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-surface transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-black font-display text-content-primary">
              Attendees Management
            </h1>
            <p className="text-xs text-content-muted">
              View attendees, edit payment &amp; pass statuses, and dispatch passes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/sales"
            className="px-3 py-2 rounded-input bg-bg-surface border border-border-default hover:border-accent-primary/40 text-content-secondary hover:text-content-primary text-xs font-semibold flex items-center gap-1.5 transition-colors"
            title="Sales & Revenue Portal"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-accent-primary" />
            <span className="hidden sm:inline">Sales Portal</span>
          </Link>

          <a
            href={
              selectedEventId !== "ALL"
                ? `/api/admin/reports/sales?export=true&eventId=${encodeURIComponent(selectedEventId)}`
                : "/api/admin/reports/sales?export=true"
            }
            className="px-3 py-2 rounded-input bg-accent-primary/15 hover:bg-accent-primary/25 border border-accent-primary/30 text-accent-primary text-xs font-bold flex items-center gap-1.5 transition-colors"
            title="Download formatted Excel (.xlsx) report"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Excel</span>
          </a>

          <button
            onClick={() => {
              setAddFormData(initialAddFormData);
              setAddFeedbackMessage(null);
              setIsAddModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-input bg-gradient-to-r from-accent-primary to-accent-secondary text-white text-xs font-bold hover:opacity-90 transition-all shadow-glow flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Attendee</span>
            <span className="sm:hidden">Add</span>
          </button>

          <button
            onClick={fetchAttendees}
            className="p-2 rounded-input bg-bg-surface border border-border-default text-content-muted hover:text-content-primary transition-colors"
            aria-label="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Search + Event Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, class-roll no. or email address..."
            className="w-full bg-bg-surface border border-border-default rounded-input pl-10 pr-4 py-2.5 text-xs sm:text-sm text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary transition-colors"
          />
        </div>
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="bg-bg-surface border border-border-default rounded-input px-3 py-2.5 text-xs sm:text-sm font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
          aria-label="Filter attendees by event"
        >
          <option value="ALL">All AWS Events ({eventsList.length})</option>
          {eventsList.map((ev: any) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
      </div>

      {/* Status Filter Chips & Quick Actions */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-2 mb-4 scrollbar-none">
        <div className="flex items-center gap-2">
          {[
            { label: "All", value: "all" },
            { label: "Needs Approval", value: "pending_approval" },
            { label: "Approved · Unpaid", value: "approved_unpaid" },
            { label: "Paid", value: "paid" },
            { label: "Pending", value: "pending" },
            { label: "Failed / Cancelled", value: "failed" },
          ].map((chip) => {
            const isSelected = statusFilter === chip.value;
            return (
              <button
                key={chip.value}
                onClick={() => setStatusFilter(chip.value)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  isSelected
                    ? "bg-accent-primary text-white shadow-glow"
                    : "bg-bg-surface text-content-secondary border border-border-default hover:border-accent-primary-soft"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Bulk Clean Up Pending Button */}
        {(statusFilter === "pending" || pendingCount > 0) && (
          <button
            type="button"
            onClick={() => setIsBulkDeleteModalOpen(true)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap bg-semantic-danger/10 text-semantic-danger border border-semantic-danger/30 hover:bg-semantic-danger/20 transition-all flex items-center gap-1.5 shrink-0 shadow-sm"
            title="Clean up all pending registrations"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clean Up Pending{pendingCount > 0 ? ` (${pendingCount})` : ""}</span>
          </button>
        )}
      </div>

      {/* Attendees Row List */}
      <div className="bg-bg-surface border border-border-default rounded-card overflow-hidden shadow-card">
        {isLoading && attendees.length === 0 ? (
          <div className="divide-y divide-border-subtle">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="p-3.5 sm:p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="relative overflow-hidden w-10 h-10 rounded-full bg-slate-200/75">
                    <div className="absolute inset-0 -translate-x-full animate-progress-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="relative overflow-hidden w-32 sm:w-40 h-3.5 bg-slate-200/75 rounded">
                      <div className="absolute inset-0 -translate-x-full animate-progress-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                    </div>
                    <div className="relative overflow-hidden w-20 sm:w-24 h-2.5 bg-slate-200/60 rounded">
                      <div className="absolute inset-0 -translate-x-full animate-progress-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative overflow-hidden w-12 h-4 bg-slate-200/75 rounded">
                    <div className="absolute inset-0 -translate-x-full animate-progress-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                  </div>
                  <div className="relative overflow-hidden w-14 h-5 bg-slate-200/75 rounded-full">
                    <div className="absolute inset-0 -translate-x-full animate-progress-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : attendees.length === 0 ? (
          <div className="p-12 text-center text-content-muted text-xs">
            No attendees found matching current search or filter.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {attendees.map((attendee) => {
              const initials = attendee.full_name
                ? attendee.full_name
                    .split(" ")
                    .map((n: string) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()
                : "ST";

              const pass = getPass(attendee);
              const isEntered = pass?.entry_status === "ENTERED";

              return (
                <div
                  key={attendee.id}
                  onClick={() => handleOpenEdit(attendee)}
                  className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-bg-elevated/60 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0 pr-2">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-accent-primary/20 to-accent-secondary/20 border border-accent-primary/30 flex items-center justify-center font-bold text-xs text-accent-secondary shrink-0 group-hover:scale-105 transition-transform">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-xs sm:text-sm text-content-primary truncate group-hover:text-accent-secondary transition-colors">
                          {attendee.full_name}
                        </h3>
                        {isEntered && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-semantic-success/20 text-semantic-success border border-semantic-success/30">
                            CHECKED IN
                          </span>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-0.5 text-content-muted text-[10px] sm:text-xs">
                        <span className="font-mono text-accent-primary font-semibold">
                          {attendee.enrollment_id}
                        </span>
                        {attendee.email && (
                          <span className="hidden md:inline truncate max-w-[180px]">
                            • {attendee.email}
                          </span>
                        )}
                        {pass && (
                          <span className="text-content-secondary font-mono">
                            • {pass.pass_code}
                          </span>
                        )}
                        {(pass?.event_title || attendee.events?.title) && (
                          <span className="px-1.5 py-0.5 rounded bg-accent-secondary/15 text-accent-secondary text-[9.5px] font-semibold">
                            {pass?.event_title || attendee.events?.title}
                          </span>
                        )}
                        {attendee.selected_track && (
                          <span className="px-1.5 py-0.5 rounded bg-bg-elevated border border-border-subtle text-content-secondary text-[9.5px] font-medium">
                            {attendee.selected_track}
                          </span>
                        )}
                        {(pass?.pass_type_name?.toLowerCase().includes("early bird") || (attendee.amount && attendee.amount < 499)) && (
                          <span className="px-1.5 py-0.5 rounded bg-accent-secondary/20 border border-accent-secondary/40 text-accent-secondary text-[9.5px] font-black uppercase tracking-wider">
                            ⚡ Early Bird
                          </span>
                        )}
                        {attendee.food_option && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border uppercase tracking-wider ${
                              attendee.food_option === "Jain"
                                ? "bg-amber-500/15 border-amber-500/30 text-amber-400"
                                : "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                            }`}
                          >
                            {attendee.food_option}
                          </span>
                        )}
                        {attendee.gender && (
                          <span className="text-[10px] text-content-muted">
                            • {attendee.gender}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-xs sm:text-sm text-content-primary">
                      ₹{attendee.amount || 499}
                    </span>
                    {getStatusBadge(attendee.status)}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEdit(attendee);
                      }}
                      className="p-1.5 rounded-lg bg-bg-elevated hover:bg-accent-primary/20 text-content-muted hover:text-content-primary border border-border-subtle group-hover:border-accent-primary/40 transition-all"
                      title="Edit Attendee & Status"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteConfirmTarget(attendee);
                      }}
                      className="p-1.5 rounded-lg bg-bg-elevated hover:bg-semantic-danger/20 text-content-muted hover:text-semantic-danger border border-border-subtle hover:border-semantic-danger/40 transition-all"
                      title="Delete Registration"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Attendee & Status Modal */}
      {selectedAttendee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-bg-surface border border-border-default rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-border-subtle flex items-center justify-between bg-bg-elevated/40">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-accent-primary/20 text-accent-secondary">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-content-primary">
                    Edit Attendee &amp; Status
                  </h2>
                  <p className="text-[11px] text-content-muted font-mono">
                    ID: {selectedAttendee.id.slice(0, 13)}... • Created {new Date(selectedAttendee.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 rounded-full text-content-muted hover:text-content-primary hover:bg-bg-elevated transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Scroll Area */}
            <form onSubmit={handleSaveAttendee} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* Feedback Alerts */}
              {feedbackMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    feedbackMessage.type === "success"
                      ? "bg-semantic-success/15 border-semantic-success/30 text-semantic-success"
                      : "bg-semantic-danger/15 border-semantic-danger/30 text-semantic-danger"
                  }`}
                >
                  {feedbackMessage.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="leading-relaxed flex-1">{feedbackMessage.text}</div>
                </div>
              )}

              {/* Organizer Approval Panel (for PENDING_APPROVAL / APPROVED_UNPAID) */}
              {(selectedAttendee.status === "PENDING_APPROVAL" || selectedAttendee.status === "APPROVED_UNPAID") && (
                <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black text-amber-900 block">
                        {selectedAttendee.status === "PENDING_APPROVAL"
                          ? "Approval Required Before Payment"
                          : "Approved — Awaiting Payment"}
                      </span>
                      <span className="text-[11px] text-amber-800">
                        Amount due: <strong>₹{Number(selectedAttendee.amount || 0).toFixed(2)}</strong>
                        {selectedAttendee.coupon_code ? ` (Coupon: ${selectedAttendee.coupon_code})` : ""}
                      </span>
                    </div>
                    {selectedAttendee.status === "PENDING_APPROVAL" && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleRejectApproval}
                          disabled={isApproving}
                          className="px-3 py-2 rounded-input bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject &amp; Email</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleApproveForPayment}
                          disabled={isApproving}
                          className="px-3.5 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {isApproving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                          <span>Approve &amp; Email Link</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {approvedPaymentLink && (
                    <div className="text-[11px] bg-white border border-amber-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-slate-700 truncate">{approvedPaymentLink}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(approvedPaymentLink);
                          setFeedbackMessage({ type: "success", text: "Payment link copied!" });
                        }}
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold shrink-0"
                      >
                        Copy Link
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Custom Form Answers Preview */}
              {selectedAttendee.custom_answers_json &&
                Object.keys(selectedAttendee.custom_answers_json).length > 0 && (
                  <div className="p-3 rounded-xl bg-bg-elevated/60 border border-border-subtle text-xs space-y-1">
                    <span className="font-bold text-content-primary block">Custom Responses</span>
                    {Object.entries(selectedAttendee.custom_answers_json).map(([k, v]) => (
                      <div key={k} className="flex justify-between text-[11px]">
                        <span className="text-content-muted">{k}:</span>
                        <span className="font-semibold text-content-primary">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}

              {/* Status Selector Section */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-content-primary flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-accent-primary" />
                  Payment / Booking Status
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: "CONFIRMED", label: "Paid", color: "text-semantic-success border-semantic-success/40 bg-semantic-success/10" },
                    { id: "PENDING", label: "Pending", color: "text-semantic-warning border-semantic-warning/40 bg-semantic-warning/10" },
                    { id: "CANCELLED", label: "Cancelled", color: "text-slate-400 border-slate-500/40 bg-slate-500/10" },
                    { id: "FAILED", label: "Failed", color: "text-semantic-danger border-semantic-danger/40 bg-semantic-danger/10" },
                  ].map((s) => {
                    const isSelected = formData.status === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, status: s.id })}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all text-center ${
                          isSelected
                            ? `${s.color} ring-2 ring-accent-primary ring-offset-2 ring-offset-bg-surface`
                            : "border-border-default text-content-secondary bg-bg-elevated hover:bg-bg-elevated/80"
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Conditional Pass / Payment Details based on Status */}
              {formData.status === "CONFIRMED" && (() => {
                const selectedPass = getPass(selectedAttendee);
                return (
                <div className="p-4 rounded-xl bg-accent-primary/5 border border-accent-primary/20 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-accent-secondary flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      Digital Pass &amp; Entry Configuration
                    </span>
                    {selectedPass && (
                      <Link
                        href={`/pass/${selectedPass.id}`}
                        target="_blank"
                        className="text-[11px] text-accent-primary hover:underline flex items-center gap-1 font-semibold"
                      >
                        View Pass <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>

                  {selectedPass ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between bg-bg-surface p-2.5 rounded-lg border border-border-default text-xs">
                        <span className="text-content-muted">Pass Code:</span>
                        <span className="font-mono font-bold text-accent-primary">
                          {selectedPass.pass_code}
                        </span>
                      </div>

                      {/* Entry Status Check-in */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-content-secondary block mb-1">
                            Event Check-In Status
                          </label>
                          <select
                            value={formData.passEntryStatus}
                            onChange={(e) =>
                              setFormData({ ...formData, passEntryStatus: e.target.value })
                            }
                            className="w-full bg-bg-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                          >
                            <option value="NOT_ENTERED">Not Entered</option>
                            <option value="ENTERED">Checked In (Entered)</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] text-content-secondary block mb-1">
                            Pass Validity
                          </label>
                          <select
                            value={formData.passStatus}
                            onChange={(e) =>
                              setFormData({ ...formData, passStatus: e.target.value })
                            }
                            className="w-full bg-bg-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="USED">USED</option>
                            <option value="REVOKED">REVOKED</option>
                          </select>
                        </div>
                      </div>

                      {/* Direct Resend Email Button */}
                      <div className="pt-2 border-t border-border-subtle flex items-center justify-between">
                        <span className="text-[11px] text-content-muted">
                          Need to resend ticket to {formData.email || "attendee"}?
                        </span>
                        <button
                          type="button"
                          onClick={handleResendEmail}
                          disabled={isSendingEmail}
                          className="px-3 py-1.5 rounded-lg bg-bg-surface border border-accent-primary/40 text-accent-primary hover:bg-accent-primary/10 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          {isSendingEmail ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" /> Sending...
                            </>
                          ) : (
                            <>
                              <Send className="w-3 h-3" /> Resend Pass Email
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-[11px] text-content-secondary leading-relaxed">
                        🎉 Marking as <strong>Paid</strong> will automatically generate an official cryptographic Pass Code and QR Code for this attendee.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[11px] text-content-secondary block mb-1">
                            Payment Method
                          </label>
                          <select
                            value={formData.paymentMethod}
                            onChange={(e) =>
                              setFormData({ ...formData, paymentMethod: e.target.value })
                            }
                            className="w-full bg-bg-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                          >
                            <option value="Cash">Cash (Offline)</option>
                            <option value="UPI">Direct UPI (GPay / PhonePe / Paytm)</option>
                            <option value="Bank Transfer">Bank Transfer / NEFT</option>
                            <option value="Razorpay">Razorpay / Online</option>
                            <option value="Exemption">Organizer Exemption</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] text-content-secondary block mb-1">
                            Reference / UTR / Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={formData.paymentReference}
                            onChange={(e) =>
                              setFormData({ ...formData, paymentReference: e.target.value })
                            }
                            placeholder="e.g. Cash collected / UTR 12345"
                            className="w-full bg-bg-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                          />
                        </div>
                      </div>

                      {/* Email Dispatch Checkbox */}
                      <label className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-content-primary">
                        <input
                          type="checkbox"
                          checked={formData.sendEmail}
                          onChange={(e) =>
                            setFormData({ ...formData, sendEmail: e.target.checked })
                          }
                          className="w-4 h-4 rounded border-border-default text-accent-primary focus:ring-accent-primary bg-bg-surface"
                        />
                        <span>Dispatch pass confirmation email with PDF &amp; QR to attendee</span>
                      </label>
                    </div>
                  )}
                </div>
              ); })()}

              {/* Attendee Required Details Section */}
              <div className="space-y-3 pt-2 border-t border-border-subtle">
                <label className="text-xs font-bold text-content-primary flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-accent-primary" />
                  Attendee Details
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Class-Roll No. *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.enrollmentId}
                      onChange={(e) =>
                        setFormData({ ...formData, enrollmentId: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Email Address (Pass Delivery) *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      value={formData.mobileNumber}
                      onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Department / Branch
                    </label>
                    <select
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    >
                      {BRANCH_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      {!BRANCH_OPTIONS.includes(formData.department as any) && formData.department && (
                        <option value={formData.department}>{formData.department}</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Pass Amount (₹)
                    </label>
                    <input
                      type="number"
                      value={formData.amount}
                      onChange={(e) =>
                        setFormData({ ...formData, amount: Number(e.target.value) })
                      }
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  {/* Gender Selection */}
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Gender *
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {GENDER_OPTIONS.map((g) => {
                        const isSelected = formData.gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setFormData({ ...formData, gender: g })}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all text-center ${
                              isSelected
                                ? "bg-accent-primary/20 border-accent-primary text-accent-primary font-bold"
                                : "bg-bg-elevated/60 border-border-default text-content-secondary hover:text-content-primary"
                            }`}
                          >
                            {g}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Food Preference Selection */}
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Food Preference *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FOOD_OPTIONS.map((f) => {
                        const isSelected = formData.foodOption === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFormData({ ...formData, foodOption: f })}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all text-center flex items-center justify-center gap-1 ${
                              isSelected
                                ? "bg-accent-secondary/20 border-accent-secondary text-accent-secondary font-bold"
                                : "bg-bg-elevated/60 border-border-default text-content-secondary hover:text-content-primary"
                            }`}
                          >
                            <Utensils className="w-3 h-3" />
                            <span>{f}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-border-subtle flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmTarget(selectedAttendee)}
                  disabled={isSaving || isDeleting}
                  className="px-3 py-2 rounded-input text-xs font-semibold text-semantic-danger border border-semantic-danger/30 bg-semantic-danger/10 hover:bg-semantic-danger/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
                  title="Permanently delete this attendee registration"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Registration</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={isSaving || isDeleting}
                    className="px-4 py-2 rounded-input text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isDeleting}
                    className="px-5 py-2 rounded-input text-xs font-bold bg-accent-primary text-white hover:bg-accent-primary/90 shadow-glow flex items-center gap-2 transition-all disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving Changes...
                      </>
                    ) : (
                      "Save & Update Status"
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Add Attendee Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-bg-surface border border-border-default rounded-card w-full max-w-xl max-h-[90vh] flex flex-col shadow-elevated overflow-hidden animate-fade-in my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-border-subtle bg-bg-elevated/40">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-input bg-accent-primary/15 text-accent-primary">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-content-primary">
                    Add Attendee Manually
                  </h2>
                  <p className="text-[11px] text-content-muted">
                    Register cash bookings, offline payments, or complimentary VIP passes
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!isAdding) {
                    setIsAddModalOpen(false);
                    setAddFeedbackMessage(null);
                  }
                }}
                disabled={isAdding}
                className="p-1.5 rounded-full text-content-muted hover:text-content-primary hover:bg-bg-elevated transition-colors disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body & Form */}
            <form onSubmit={handleCreateAttendee} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Feedback Message Banner */}
              {addFeedbackMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 animate-fade-in ${
                    addFeedbackMessage.type === "success"
                      ? "bg-semantic-success/15 border-semantic-success/30 text-semantic-success"
                      : "bg-semantic-danger/15 border-semantic-danger/30 text-semantic-danger"
                  }`}
                >
                  {addFeedbackMessage.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">{addFeedbackMessage.text}</div>
                </div>
              )}

              {/* Event & Pass Tier Selector for Manual Add */}
              {eventsList.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-bg-elevated/60 border border-border-subtle">
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Target AWS Event *
                    </label>
                    <select
                      value={addFormData.eventId}
                      onChange={(e) => {
                        const ev = eventsList.find((x: any) => x.id === e.target.value);
                        const firstPt = ev?.passTypes?.[0];
                        setAddFormData({
                          ...addFormData,
                          eventId: e.target.value,
                          passTypeId: firstPt?.id || "",
                          amount: firstPt ? firstPt.effectivePrice : 0,
                        });
                      }}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
                    >
                      {eventsList.map((ev: any) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Pass Type *
                    </label>
                    <select
                      value={addFormData.passTypeId}
                      onChange={(e) => {
                        const ev = eventsList.find((x: any) => x.id === addFormData.eventId);
                        const pt = ev?.passTypes?.find((p: any) => p.id === e.target.value);
                        setAddFormData({
                          ...addFormData,
                          passTypeId: e.target.value,
                          amount: pt ? pt.effectivePrice : addFormData.amount,
                        });
                      }}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
                    >
                      {(eventsList.find((x: any) => x.id === addFormData.eventId)?.passTypes || []).map((pt: any) => (
                        <option key={pt.id} value={pt.id}>
                          {pt.name} (₹{pt.effectivePrice})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Personal Details */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-content-primary flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-accent-primary" />
                  Student Personal Details
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rahul Sharma"
                      value={addFormData.fullName}
                      onChange={(e) => setAddFormData({ ...addFormData, fullName: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Class-Roll No. *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. A3-34"
                      value={addFormData.enrollmentId}
                      onChange={(e) =>
                        setAddFormData({ ...addFormData, enrollmentId: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  {/* Gender Selection */}
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Gender *
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {GENDER_OPTIONS.map((g) => {
                        const isSelected = addFormData.gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setAddFormData({ ...addFormData, gender: g })}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all text-center ${
                              isSelected
                                ? "bg-accent-primary/20 border-accent-primary text-accent-primary font-bold"
                                : "bg-bg-elevated/60 border-border-default text-content-secondary hover:text-content-primary"
                            }`}
                          >
                            {g}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Food Preference */}
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Food Preference *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FOOD_OPTIONS.map((f) => {
                        const isSelected = addFormData.foodOption === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setAddFormData({ ...addFormData, foodOption: f })}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all text-center flex items-center justify-center gap-1 ${
                              isSelected
                                ? "bg-accent-secondary/20 border-accent-secondary text-accent-secondary font-bold"
                                : "bg-bg-elevated/60 border-border-default text-content-secondary hover:text-content-primary"
                            }`}
                          >
                            <Utensils className="w-3 h-3" />
                            <span>{f}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Academic & Contact Details */}
              <div className="space-y-3 pt-3 border-t border-border-subtle">
                <label className="text-xs font-bold text-content-primary flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-accent-secondary" />
                  Academic &amp; Contact Info
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Branch / Department Dropdown */}
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Department / Branch *
                    </label>
                    <select
                      value={addFormData.department}
                      onChange={(e) => setAddFormData({ ...addFormData, department: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    >
                      {BRANCH_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Year / Semester
                    </label>
                    <input
                      type="text"
                      value={addFormData.yearSemester}
                      onChange={(e) => setAddFormData({ ...addFormData, yearSemester: e.target.value })}
                      placeholder="e.g. 1st Year"
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Mobile Number (+91) *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="10-digit mobile number"
                      value={addFormData.mobileNumber}
                      onChange={(e) => setAddFormData({ ...addFormData, mobileNumber: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Email Address (For Pass Delivery) *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="student@example.com"
                      value={addFormData.email}
                      onChange={(e) => setAddFormData({ ...addFormData, email: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>
                </div>
              </div>

              {/* Pass & Payment Details */}
              <div className="space-y-3 pt-3 border-t border-border-subtle">
                <label className="text-xs font-bold text-content-primary flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-accent-blue" />
                  Pass &amp; Payment Options
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Booking Status
                    </label>
                    <select
                      value={addFormData.status}
                      onChange={(e) => setAddFormData({ ...addFormData, status: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    >
                      <option value="CONFIRMED">CONFIRMED (Issue Pass Immediately)</option>
                      <option value="PENDING">PENDING (Awaiting Payment)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Pass Amount (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={addFormData.amount}
                      onChange={(e) =>
                        setAddFormData({ ...addFormData, amount: Number(e.target.value) })
                      }
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Payment Method
                    </label>
                    <select
                      value={addFormData.paymentMethod}
                      onChange={(e) => setAddFormData({ ...addFormData, paymentMethod: e.target.value })}
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                    >
                      <option value="Cash">Cash (Offline)</option>
                      <option value="UPI">Direct UPI (GPay / PhonePe / Paytm)</option>
                      <option value="Complimentary">Complimentary / VIP</option>
                      <option value="Bank Transfer">Bank Transfer / NEFT</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-content-secondary block mb-1 font-medium">
                      Payment Reference / Note (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Cash collected by Devansh"
                      value={addFormData.paymentReference}
                      onChange={(e) =>
                        setAddFormData({ ...addFormData, paymentReference: e.target.value })
                      }
                      className="w-full bg-bg-surface border border-border-default rounded-input px-3 py-2 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                    />
                  </div>
                </div>

                {/* Email Delivery Toggle */}
                {addFormData.status === "CONFIRMED" && (
                  <label className="flex items-center gap-2 cursor-pointer pt-2 text-xs text-content-primary">
                    <input
                      type="checkbox"
                      checked={addFormData.sendEmail}
                      onChange={(e) =>
                        setAddFormData({ ...addFormData, sendEmail: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-border-default text-accent-primary focus:ring-accent-primary bg-bg-surface"
                    />
                    <span>Dispatch official pass confirmation email with PDF &amp; QR code immediately</span>
                  </label>
                )}
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAdding) {
                      setIsAddModalOpen(false);
                      setAddFeedbackMessage(null);
                    }
                  }}
                  disabled={isAdding}
                  className="px-4 py-2 rounded-input text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdding}
                  className="px-5 py-2 rounded-input text-xs font-bold bg-gradient-to-r from-accent-primary to-accent-secondary text-white hover:opacity-95 shadow-glow flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  {isAdding ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Registering...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" /> Create Attendee &amp; Issue Pass
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Delete Single Attendee Confirmation Modal */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-bg-surface border border-border-default rounded-2xl w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-semantic-danger/15 text-semantic-danger">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-content-primary">
                  Delete Registration?
                </h3>
                <p className="text-xs text-content-muted">
                  This action is permanent and cannot be undone.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-bg-elevated/70 border border-border-subtle text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-content-muted font-medium">Attendee:</span>
                <span className="font-bold text-content-primary">{deleteConfirmTarget.full_name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-content-muted font-medium">Class-Roll No:</span>
                <span className="font-mono text-accent-primary font-bold">{deleteConfirmTarget.enrollment_id}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-content-muted font-medium">Status:</span>
                <span>{getStatusBadge(deleteConfirmTarget.status)}</span>
              </div>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed">
              This will permanently delete this attendee&apos;s registration, pass, and payment records from the database. Their enrollment number will be freed up immediately so they can register again.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-input text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAttendee(deleteConfirmTarget)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-input text-xs font-bold bg-semantic-danger text-white hover:bg-semantic-danger/90 shadow-glow flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" /> Delete Permanently
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Bulk Delete All Pending Modal */}
      {isBulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-bg-surface border border-border-default rounded-2xl w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-semantic-danger/15 text-semantic-danger">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-content-primary">
                  Clean Up All Pending Registrations?
                </h3>
                <p className="text-xs text-content-muted">
                  Batch cleanup of abandoned checkout sessions
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-semantic-danger/10 border border-semantic-danger/25 text-xs text-semantic-danger space-y-1">
              <p className="font-bold text-sm">
                {pendingCount} pending registration{pendingCount === 1 ? "" : "s"} will be deleted.
              </p>
              <p className="text-xs text-content-secondary leading-relaxed pt-1">
                These are attendees who initiated checkout but never completed payment. Freeing their enrollment numbers will allow those students to attempt booking again without being blocked.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setIsBulkDeleteModalOpen(false)}
                disabled={isBulkDeleting}
                className="px-4 py-2 rounded-input text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDeletePending}
                disabled={isBulkDeleting}
                className="px-4 py-2 rounded-input text-xs font-bold bg-semantic-danger text-white hover:bg-semantic-danger/90 shadow-glow flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cleaning Up...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" /> Confirm Delete All Pending
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

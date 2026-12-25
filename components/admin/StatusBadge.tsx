"use client";

import React from "react";

export function PaymentStatusBadge({ status }: { status?: string | null }) {
  const s = (status || "PENDING_VERIFICATION").toUpperCase();
  if (s === "VERIFIED" || s === "CONFIRMED") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 uppercase tracking-wide">
        Verified
      </span>
    );
  }
  if (s === "REJECTED" || s === "CANCELLED" || s === "FAILED") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-bold text-red-700 uppercase tracking-wide">
        Rejected
      </span>
    );
  }
  if (s === "CLARIFICATION_REQUESTED") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[10px] font-bold text-sky-700 uppercase tracking-wide">
        Clarification
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-700 uppercase tracking-wide">
      Pending
    </span>
  );
}

export function TicketStatusBadge({ status }: { status?: string | null }) {
  const s = (status || "NOT_GENERATED").toUpperCase();
  if (s === "GENERATED" || s === "ACTIVE") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 uppercase">
        Generated
      </span>
    );
  }
  if (s === "REVOKED" || s === "CANCELLED") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-bold text-red-700 uppercase">
        Revoked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600 uppercase">
      Not Generated
    </span>
  );
}

export function EmailStatusBadge({ status }: { status?: string | null }) {
  const s = (status || "NOT_SENT").toUpperCase();
  if (s === "DELIVERED") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 uppercase">
        Delivered
      </span>
    );
  }
  if (s === "SENT" || s === "ACCEPTED") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-700 uppercase">
        Sent (Accepted)
      </span>
    );
  }
  if (s === "FAILED" || s === "BOUNCED") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-bold text-red-700 uppercase">
        Failed
      </span>
    );
  }
  if (s === "QUEUED" || s === "PROCESSING") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-700 uppercase">
        Processing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600 uppercase">
      Not Sent
    </span>
  );
}

export function SourceBadge({ source }: { source?: string | null }) {
  const s = (source || "DIRECT").toUpperCase();
  const labels: Record<string, { text: string; cls: string }> = {
    GOOGLE_FORM: { text: "Google Form", cls: "bg-purple-50 border-purple-200 text-purple-700" },
    CSV_IMPORT: { text: "CSV Import", cls: "bg-indigo-50 border-indigo-200 text-indigo-700" },
    ADMIN_MANUAL: { text: "Admin Entry", cls: "bg-slate-100 border-slate-200 text-slate-700" },
    DIRECT: { text: "Web Portal", cls: "bg-orange-50 border-orange-200 text-orange-700" },
  };
  const cfg = labels[s] || labels.DIRECT;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold ${cfg.cls}`}>
      {cfg.text}
    </span>
  );
}

export function EntryStatusBadge({ status }: { status?: string | null }) {
  const isEntered = (status || "NOT_ENTERED").toUpperCase() === "ENTERED";
  if (isEntered) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 uppercase tracking-wide">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Scanned
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600 uppercase tracking-wide">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      Not Scanned
    </span>
  );
}

export function VolunteerTagBadge({ role }: { role?: string | null }) {
  return (
    <span
      title={role ? `Volunteer Role: ${role}` : "Tagged Volunteer"}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 border border-purple-300 text-[10px] font-extrabold text-purple-800 uppercase tracking-wide"
    >
      Volunteer{role ? ` · ${role}` : ""}
    </span>
  );
}

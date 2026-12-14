"use client";

import React, { useEffect, useState } from "react";
import { Loader2, CheckCircle2, AlertTriangle, X } from "lucide-react";

interface BulkBatch {
  id: string;
  batch_type: string;
  total_selected: number;
  verified_count: number;
  rejected_count: number;
  tickets_generated_count: number;
  emails_sent_count: number;
  emails_failed_count: number;
  status: "PROCESSING" | "COMPLETED" | "PARTIAL" | "FAILED";
  summary_json?: { errors?: Array<{ bookingId: string; error: string }> };
}

export function BulkProgressModal({
  batchId,
  onClose,
  onCompleted,
}: {
  batchId: string | null;
  onClose: () => void;
  onCompleted?: () => void;
}) {
  const [batch, setBatch] = useState<BulkBatch | null>(null);
  const [remaining, setRemaining] = useState<number>(0);

  useEffect(() => {
    if (!batchId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const res = await fetch(`/api/admin/bulk?batchId=${encodeURIComponent(batchId)}`, {
          cache: "no-store",
        });
        if (res.ok && active) {
          const data = await res.json();
          if (data.batch) {
            setBatch(data.batch);
            setRemaining(data.remaining ?? 0);
            if (data.batch.status === "PROCESSING") {
              timer = setTimeout(poll, 1200);
            } else {
              onCompleted?.();
            }
            return;
          }
        }
      } catch {}
      if (active) timer = setTimeout(poll, 1500);
    };

    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [batchId]);

  if (!batchId) return null;

  const isDone = batch && batch.status !== "PROCESSING";
  const total = batch?.total_selected || 1;
  const processed =
    batch?.batch_type === "BULK_REJECT"
      ? batch?.rejected_count || 0
      : (batch?.emails_sent_count || 0) + (batch?.emails_failed_count || 0);
  const pct = Math.min(100, Math.round((processed / total) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-border-default rounded-card max-w-lg w-full p-6 shadow-elevated space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {isDone ? (
              batch?.status === "COMPLETED" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              )
            ) : (
              <Loader2 className="w-5 h-5 text-accent-primary animate-spin" />
            )}
            <h3 className="text-base font-black text-content-primary">
              {isDone ? "Bulk Processing Complete" : "Processing Bulk Operation..."}
            </h3>
          </div>
          {isDone && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-bg-elevated text-content-muted"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="w-full bg-bg-elevated rounded-full h-2.5 overflow-hidden">
          <div
            className="h-full bg-accent-primary transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="p-2.5 rounded-input bg-bg-secondary border border-border-subtle">
            <div className="text-[10px] font-bold uppercase text-content-muted">Total Selected</div>
            <div className="text-lg font-black text-content-primary">{batch?.total_selected ?? "..."}</div>
          </div>
          <div className="p-2.5 rounded-input bg-emerald-50 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-700">Verified</div>
            <div className="text-lg font-black text-emerald-800">{batch?.verified_count ?? 0}</div>
          </div>
          <div className="p-2.5 rounded-input bg-blue-50 border border-blue-200">
            <div className="text-[10px] font-bold uppercase text-blue-700">Tickets Issued</div>
            <div className="text-lg font-black text-blue-800">{batch?.tickets_generated_count ?? 0}</div>
          </div>
          <div className="p-2.5 rounded-input bg-emerald-50 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-700">Emails Sent</div>
            <div className="text-lg font-black text-emerald-800">{batch?.emails_sent_count ?? 0}</div>
          </div>
          <div className="p-2.5 rounded-input bg-red-50 border border-red-200">
            <div className="text-[10px] font-bold uppercase text-red-700">Emails Failed</div>
            <div className="text-lg font-black text-red-800">{batch?.emails_failed_count ?? 0}</div>
          </div>
          <div className="p-2.5 rounded-input bg-amber-50 border border-amber-200">
            <div className="text-[10px] font-bold uppercase text-amber-700">Remaining</div>
            <div className="text-lg font-black text-amber-800">{remaining}</div>
          </div>
        </div>

        {batch?.summary_json?.errors && batch.summary_json.errors.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-input p-3 max-h-36 overflow-y-auto text-xs text-red-800 space-y-1">
            <div className="font-bold">Errors ({batch.summary_json.errors.length}):</div>
            {batch.summary_json.errors.map((e, i) => (
              <div key={i} className="font-mono text-[11px]">
                • {e.bookingId.slice(0, 8)}: {e.error}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-input bg-content-primary text-white text-xs font-bold hover:opacity-90"
          >
            {isDone ? "Done" : "Run in Background"}
          </button>
        </div>
      </div>
    </div>
  );
}

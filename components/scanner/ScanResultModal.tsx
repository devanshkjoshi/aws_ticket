import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  RotateCcw,
  QrCode,
  Shirt,
  UtensilsCrossed,
  Loader2,
  Check,
} from "lucide-react";
import { Button } from "../common/Button";

export interface ScanResultData {
  status: "SUCCESS" | "ALREADY_USED" | "INVALID";
  scan_mode?: "ENTRY" | "SWAG" | "LUNCH" | "COMBO";
  pass_id?: string;
  counter_detail?: string | null;
  swag_detail?: string | null;
  food_detail?: string | null;
  marked_now?: string[];
  entry_claimed?: boolean;
  swag_claimed?: boolean;
  lunch_claimed?: boolean;
  message?: string;
  attendee_name?: string;
  enrollment_id?: string;
  pass_code?: string;
  pass_type?: string;
  entered_at?: string;
}

interface ScanResultModalProps {
  result: ScanResultData | null;
  onClose: () => void;
  onScanNext: () => void;
  onResetPass?: (passCode: string) => Promise<void>;
  onToggleCounter?: (
    passId: string,
    counter: "entry" | "swag" | "lunch",
    nextValue: boolean
  ) => Promise<void>;
  autoGoodies?: boolean;
  autoFood?: boolean;
  autoNextEnabled?: boolean;
}

export const ScanResultModal: React.FC<ScanResultModalProps> = ({
  result,
  onClose,
  onScanNext,
  onResetPass,
  onToggleCounter,
  autoGoodies = false,
  autoFood = false,
  autoNextEnabled = false,
}) => {
  const [isResetting, setIsResetting] = useState(false);
  const [togglingKey, setTogglingKey] = useState<"entry" | "swag" | "lunch" | "all" | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(1.5);

  useEffect(() => {
    if (!result || !autoNextEnabled || result.status !== "SUCCESS") {
      setSecondsLeft(1.5);
      return;
    }

    setSecondsLeft(1.5);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, Number((prev - 0.1).toFixed(1))));
    }, 100);
    const timer = setTimeout(() => {
      onScanNext();
    }, 1500);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [result, autoNextEnabled, onScanNext]);

  if (!result) return null;

  const mode = result.scan_mode || "COMBO";
  const isSuccess = result.status === "SUCCESS";
  const isAlreadyUsed = result.status === "ALREADY_USED";
  const isInvalid = result.status === "INVALID";

  const formattedTime = result.entered_at
    ? new Date(result.entered_at).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : new Date().toLocaleTimeString();

  const handleToggle = async (counter: "entry" | "swag" | "lunch", nextVal: boolean) => {
    if (!result.pass_id || !onToggleCounter || togglingKey) return;
    setTogglingKey(counter);
    try {
      await onToggleCounter(result.pass_id, counter, nextVal);
    } finally {
      setTogglingKey(null);
    }
  };

  const handleMarkBothPending = async () => {
    if (!result.pass_id || !onToggleCounter || togglingKey) return;
    setTogglingKey("all");
    try {
      if (!result.swag_claimed) {
        await onToggleCounter(result.pass_id, "swag", true);
      }
      if (!result.lunch_claimed) {
        await onToggleCounter(result.pass_id, "lunch", true);
      }
    } finally {
      setTogglingKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-bg-surface border border-border-strong rounded-card-lg p-5 sm:p-6 shadow-elevated text-center">
        {/* Attendee Header */}
        {isSuccess && (
          <div className="flex flex-col items-center">
            <div className="relative mb-2.5">
              <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-accent-primary to-accent-secondary p-1 flex items-center justify-center">
                <div className="w-full h-full rounded-full bg-bg-elevated flex items-center justify-center text-xl font-bold text-content-primary">
                  {result.attendee_name ? result.attendee_name.charAt(0).toUpperCase() : "A"}
                </div>
              </div>
              <div className="absolute bottom-0 right-0 p-1 bg-semantic-success rounded-full border-2 border-bg-surface">
                <CheckCircle2 className="w-4 h-4 text-white" />
              </div>
            </div>

            <h3 className="text-xl font-black text-content-primary">{result.attendee_name}</h3>
            <p className="text-xs font-mono text-content-secondary mt-0.5">
              {result.pass_code || result.enrollment_id} · {result.pass_type || "Builder Pass"}
            </p>
          </div>
        )}

        {isAlreadyUsed && (
          <div className="flex flex-col items-center">
            <div className="w-14 h-14 rounded-full bg-semantic-warning/15 border border-semantic-warning flex items-center justify-center mb-2.5">
              <AlertTriangle className="w-7 h-7 text-semantic-warning" />
            </div>
            <h3 className="text-lg font-black text-content-primary">
              {result.attendee_name || "Pass Already Scanned"}
            </h3>
            <p className="text-xs text-semantic-warning mt-0.5 font-semibold">
              {result.message || "Entry was already scanned earlier. Check Goodies & Food below."}
            </p>
            <p className="text-[11px] font-mono text-content-muted mt-1">
              {result.pass_code || "--"} · Scanned at {formattedTime}
            </p>
          </div>
        )}

        {isInvalid && (
          <div className="flex flex-col items-center py-2">
            <div className="w-16 h-16 rounded-full bg-semantic-danger/15 border border-semantic-danger flex items-center justify-center mb-3">
              <XCircle className="w-8 h-8 text-semantic-danger" />
            </div>
            <h3 className="text-xl font-bold text-content-primary">Invalid Pass</h3>
            <p className="text-xs text-semantic-danger mt-1">
              {result.message || "This pass could not be verified in the database."}
            </p>
          </div>
        )}

        {/* Entry (Auto) + Goodies (Done) + Food (Done) Checklist Box */}
        {(isSuccess || isAlreadyUsed) && result.pass_id && (
          <div className="mt-4 bg-bg-secondary border border-border-default rounded-2xl p-3.5 space-y-2.5 text-left">
            {/* 1. Entry — Auto */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-border-subtle">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-content-primary flex items-center gap-1.5">
                    <span>Entry</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold uppercase">
                      Auto
                    </span>
                  </div>
                  <div className="text-[11px] text-content-muted truncate">
                    {result.entry_claimed
                      ? result.marked_now?.includes("Entry")
                        ? "Checked in automatically on scan"
                        : "Already checked in"
                      : "Not entered yet"}
                  </div>
                </div>
              </div>

              <span
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 shrink-0 ${
                  result.entry_claimed
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{result.entry_claimed ? "Done" : "Pending"}</span>
              </span>
            </div>

            {/* 2. Goodies — Manual / Auto Done */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-border-subtle">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                  <Shirt className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-content-primary flex items-center gap-1.5">
                    <span>Goodies</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold uppercase">
                      {autoGoodies ? "Auto" : "Manual"}
                    </span>
                  </div>
                  <div className="text-[11px] text-content-muted truncate">
                    {result.swag_detail || (result.swag_claimed ? "Kit / Swag handed over" : "Tap Done once handed over")}
                  </div>
                </div>
              </div>

              {onToggleCounter ? (
                <button
                  type="button"
                  disabled={Boolean(togglingKey)}
                  onClick={() => handleToggle("swag", !result.swag_claimed)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition-all ${
                    result.swag_claimed
                      ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                      : "bg-amber-500 hover:bg-amber-600 text-[#16191F] shadow-xs"
                  }`}
                >
                  {togglingKey === "swag" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{result.swag_claimed ? "Done ✓" : "Done"}</span>
                </button>
              ) : null}
            </div>

            {/* 3. Food — Manual / Auto Done */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-border-subtle">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-content-primary flex items-center gap-1.5">
                    <span>Food</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold uppercase">
                      {autoFood ? "Auto" : "Manual"}
                    </span>
                  </div>
                  <div className="text-[11px] text-content-muted truncate">
                    {result.food_detail || (result.lunch_claimed ? "Food coupon issued" : "Tap Done once coupon given")}
                  </div>
                </div>
              </div>

              {onToggleCounter ? (
                <button
                  type="button"
                  disabled={Boolean(togglingKey)}
                  onClick={() => handleToggle("lunch", !result.lunch_claimed)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition-all ${
                    result.lunch_claimed
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                      : "bg-amber-500 hover:bg-amber-600 text-[#16191F] shadow-xs"
                  }`}
                >
                  {togglingKey === "lunch" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{result.lunch_claimed ? "Done ✓" : "Done"}</span>
                </button>
              ) : null}
            </div>

            {onToggleCounter && (!result.swag_claimed || !result.lunch_claimed) && (
              <button
                type="button"
                disabled={Boolean(togglingKey)}
                onClick={handleMarkBothPending}
                className="w-full py-2.5 rounded-xl bg-[#161E2D] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                {togglingKey === "all" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#FF9900]" />
                )}
                <span>Mark Goodies &amp; Food All Done</span>
              </button>
            )}
          </div>
        )}

        {/* Modal Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          {isAlreadyUsed && onResetPass && result.pass_code && (mode === "ENTRY" || mode === "COMBO") && (
            <Button
              variant="outline"
              pill={true}
              loading={isResetting}
              onClick={async () => {
                setIsResetting(true);
                try {
                  await onResetPass(result.pass_code!);
                } finally {
                  setIsResetting(false);
                }
              }}
              icon={<RotateCcw className="w-4 h-4 text-semantic-warning" />}
              className="w-full py-3 border-semantic-warning/40 text-semantic-warning hover:bg-semantic-warning/10"
            >
              Reset &amp; Re-arm This Pass
            </Button>
          )}

          <Button
            variant="primary"
            pill={true}
            onClick={onScanNext}
            icon={<RefreshCw className="w-5 h-5" />}
            className="w-full py-3.5 text-sm font-black"
          >
            {autoNextEnabled && isSuccess
              ? `Next Pass in ${secondsLeft.toFixed(1)}s...`
              : "Scan Next Pass"}
          </Button>

          <button
            onClick={onClose}
            className="text-xs font-semibold text-content-muted hover:text-content-primary py-1.5 transition-colors"
          >
            Close View
          </button>
        </div>
      </div>
    </div>
  );
};

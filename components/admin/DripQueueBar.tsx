"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Pause, Play, Square, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import {
  DRIP_DELAY_PRESETS,
  clampDripSeconds,
  computeNextDripDelayMs,
  formatDripCountdown,
} from "@/lib/email/drip-scheduler";

export interface DripTargetItem {
  id: string;
  label: string;
  email: string;
}

export interface DripRunResult {
  sentCount: number;
  failedCount: number;
  stoppedEarly: boolean;
}

export interface DripQueueState {
  status: "idle" | "running" | "paused" | "completed" | "stopped";
  total: number;
  sentCount: number;
  failedCount: number;
  currentTarget: DripTargetItem | null;
  nextTarget: DripTargetItem | null;
  phase: "sending" | "waiting" | "idle";
  waitRemainingSec: number;
  failures: Array<{ id: string; email: string; error: string }>;
}

const INITIAL_STATE: DripQueueState = {
  status: "idle",
  total: 0,
  sentCount: 0,
  failedCount: 0,
  currentTarget: null,
  nextTarget: null,
  phase: "idle",
  waitRemainingSec: 0,
  failures: [],
};

/**
 * Shared sequential anti-spam drip queue hook.
 * Executes one recipient at a time, waits the configured delay + optional random jitter
 * between sends with a 1-second countdown, and supports live Pause/Resume/Stop.
 */
export function useDripQueue() {
  const [state, setState] = useState<DripQueueState>(INITIAL_STATE);
  const stopRef = useRef(false);
  const pausedRef = useRef(false);
  const activeRunIdRef = useRef(0);

  useEffect(() => {
    return () => {
      stopRef.current = true;
      pausedRef.current = false;
    };
  }, []);

  const sleepWithPauseAndCountdown = useCallback(async (delayMs: number, runId: number) => {
    if (delayMs <= 0) return;
    let remainingMs = delayMs;

    while (remainingMs > 0) {
      if (stopRef.current || activeRunIdRef.current !== runId) return;

      while (pausedRef.current) {
        if (stopRef.current || activeRunIdRef.current !== runId) return;
        await new Promise((r) => setTimeout(r, 250));
      }

      setState((prev) => ({
        ...prev,
        phase: "waiting",
        waitRemainingSec: Math.ceil(remainingMs / 1000),
      }));

      const stepMs = Math.min(1000, remainingMs);
      await new Promise((r) => setTimeout(r, stepMs));
      remainingMs -= stepMs;
    }

    setState((prev) => ({ ...prev, waitRemainingSec: 0 }));
  }, []);

  const start = useCallback(
    async (params: {
      targets: DripTargetItem[];
      delaySeconds: number;
      jitterEnabled?: boolean;
      sendOne: (item: DripTargetItem) => Promise<{ ok: boolean; error?: string }>;
      onComplete?: (summary: DripRunResult) => void | Promise<void>;
    }): Promise<DripRunResult> => {
      const { targets, delaySeconds, jitterEnabled = true, sendOne, onComplete } = params;
      if (targets.length === 0) {
        return { sentCount: 0, failedCount: 0, stoppedEarly: false };
      }

      const runId = ++activeRunIdRef.current;
      stopRef.current = false;
      pausedRef.current = false;

      let sentCount = 0;
      let failedCount = 0;
      const failures: Array<{ id: string; email: string; error: string }> = [];

      setState({
        status: "running",
        total: targets.length,
        sentCount: 0,
        failedCount: 0,
        currentTarget: targets[0],
        nextTarget: targets[1] || null,
        phase: "sending",
        waitRemainingSec: 0,
        failures: [],
      });

      for (let i = 0; i < targets.length; i++) {
        if (stopRef.current || activeRunIdRef.current !== runId) break;

        while (pausedRef.current) {
          if (stopRef.current || activeRunIdRef.current !== runId) break;
          await new Promise((r) => setTimeout(r, 250));
        }
        if (stopRef.current || activeRunIdRef.current !== runId) break;

        const target = targets[i];
        const nextUp = targets[i + 1] || null;
        setState((prev) => ({
          ...prev,
          status: "running",
          currentTarget: target,
          nextTarget: nextUp,
          phase: "sending",
          waitRemainingSec: 0,
        }));

        try {
          const res = await sendOne(target);
          if (res.ok) {
            sentCount++;
          } else {
            failedCount++;
            failures.push({
              id: target.id,
              email: target.email,
              error: res.error || "Send failed",
            });
          }
        } catch (err: any) {
          failedCount++;
          failures.push({
            id: target.id,
            email: target.email,
            error: err?.message || "Unexpected error",
          });
        }

        setState((prev) => ({
          ...prev,
          sentCount,
          failedCount,
          failures: [...failures],
        }));

        const hasNext = i < targets.length - 1;
        if (hasNext && !stopRef.current && activeRunIdRef.current === runId) {
          const nextDelayMs = computeNextDripDelayMs(delaySeconds, jitterEnabled);
          await sleepWithPauseAndCountdown(nextDelayMs, runId);
        }
      }

      const stoppedEarly = stopRef.current;
      const summary: DripRunResult = { sentCount, failedCount, stoppedEarly };

      if (activeRunIdRef.current === runId) {
        setState({
          status: stoppedEarly ? "stopped" : "completed",
          total: targets.length,
          sentCount,
          failedCount,
          currentTarget: null,
          nextTarget: null,
          phase: "idle",
          waitRemainingSec: 0,
          failures,
        });
      }

      await onComplete?.(summary);
      return summary;
    },
    [sleepWithPauseAndCountdown]
  );

  const pause = useCallback(() => {
    pausedRef.current = true;
    setState((prev) => (prev.status === "running" ? { ...prev, status: "paused" } : prev));
  }, []);

  const resume = useCallback(() => {
    pausedRef.current = false;
    setState((prev) => (prev.status === "paused" ? { ...prev, status: "running" } : prev));
  }, []);

  const stop = useCallback(() => {
    stopRef.current = true;
    pausedRef.current = false;
  }, []);

  const reset = useCallback(() => {
    stopRef.current = true;
    pausedRef.current = false;
    setState(INITIAL_STATE);
  }, []);

  const isActive = state.status === "running" || state.status === "paused";

  return { state, isActive, start, pause, resume, stop, reset };
}

interface DripPacingControlsProps {
  delaySeconds: number;
  onDelayChange: (sec: number) => void;
  jitterEnabled: boolean;
  onJitterChange: (enabled: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
}

export const DripPacingControls: React.FC<DripPacingControlsProps> = ({
  delaySeconds,
  onDelayChange,
  jitterEnabled,
  onJitterChange,
  disabled = false,
  compact = false,
}) => {
  const isCustom =
    delaySeconds > 0 && !DRIP_DELAY_PRESETS.some((p) => p.seconds === delaySeconds);

  return (
    <div
      className={`rounded-xl border border-sky-200 bg-sky-50/60 ${
        compact ? "p-2.5" : "p-3"
      } space-y-2 text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold text-content-primary">
          <Clock className="w-3.5 h-3.5 text-accent-secondary shrink-0" />
          <span>Anti-Spam Auto-Drip Pacing (1-by-1 Delay)</span>
        </div>
        {delaySeconds > 0 && (
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-content-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={jitterEnabled}
              disabled={disabled}
              onChange={(e) => onJitterChange(e.target.checked)}
              className="accent-sky-600 rounded"
            />
            <span>+0-3s random jitter</span>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {DRIP_DELAY_PRESETS.map((preset) => (
          <button
            key={preset.seconds}
            type="button"
            disabled={disabled}
            onClick={() => onDelayChange(preset.seconds)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-45 ${
              delaySeconds === preset.seconds
                ? preset.seconds === 0
                  ? "bg-slate-800 border-slate-800 text-white"
                  : "bg-accent-secondary border-accent-secondary text-white"
                : "bg-white border-border-default text-content-secondary hover:text-content-primary"
            }`}
          >
            {preset.shortLabel}
          </button>
        ))}

        <div className="inline-flex items-center gap-1 bg-white border border-border-default rounded-lg px-2 py-0.5">
          <span className="text-[10.5px] font-semibold text-content-muted">Custom:</span>
          <input
            type="number"
            min={1}
            max={600}
            disabled={disabled}
            value={isCustom ? delaySeconds : delaySeconds > 0 ? delaySeconds : ""}
            placeholder="sec"
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              onDelayChange(Number.isNaN(val) ? 0 : clampDripSeconds(val));
            }}
            className="w-12 text-[11px] font-mono font-bold text-content-primary focus:outline-none"
          />
          <span className="text-[10px] text-content-muted">s</span>
        </div>
      </div>

      {delaySeconds > 0 && (
        <p className="text-[10.5px] text-sky-900 leading-snug">
          Sends <strong>1 email at a time</strong> every{" "}
          <strong>{formatDripCountdown(delaySeconds)}</strong>
          {jitterEnabled ? " (+0-3s jitter)" : ""}. Keep this tab open until finished (pause/stop anytime).
        </p>
      )}
    </div>
  );
};

interface DripQueueStatusBannerProps {
  state: DripQueueState;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onDismiss: () => void;
}

export const DripQueueStatusBanner: React.FC<DripQueueStatusBannerProps> = ({
  state,
  onPause,
  onResume,
  onStop,
  onDismiss,
}) => {
  if (state.status === "idle") return null;

  const processed = state.sentCount + state.failedCount;
  const pendingCount = Math.max(0, state.total - processed);
  const pct = state.total > 0 ? Math.min(100, Math.round((processed / state.total) * 100)) : 0;
  const active = state.status === "running" || state.status === "paused";

  return (
    <div
      className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
        state.status === "completed" && state.failedCount === 0
          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
          : state.failedCount > 0 && !active
            ? "bg-amber-50 border-amber-200 text-amber-950"
            : "bg-slate-900 border-slate-700 text-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold">
          {state.status === "running" ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#FF9900] shrink-0" />
          ) : state.status === "paused" ? (
            <Pause className="w-4 h-4 text-[#FF9900] shrink-0" />
          ) : state.failedCount > 0 ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>
            {state.status === "running"
              ? state.phase === "waiting"
                ? `Next: ${state.nextTarget?.label || state.nextTarget?.email || "next attendee"} in ${formatDripCountdown(state.waitRemainingSec)}...`
                : `Sending now to ${state.currentTarget?.label || state.currentTarget?.email}...`
              : state.status === "paused"
                ? "Auto-Drip Queue Paused"
                : state.status === "stopped"
                  ? `Drip Queue Stopped (${state.sentCount} sent, ${pendingCount} pending, ${state.failedCount} failed)`
                  : `Drip Queue Finished (${state.sentCount} sent, ${state.failedCount} failed)`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {state.status === "running" && (
            <button
              type="button"
              onClick={onPause}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Pause className="w-3 h-3" /> Pause
            </button>
          )}
          {state.status === "paused" && (
            <button
              type="button"
              onClick={onResume}
              className="px-2.5 py-1 rounded-lg bg-[#FF9900] text-[#16191F] text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3" /> Resume
            </button>
          )}
          {active ? (
            <button
              type="button"
              onClick={onStop}
              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Square className="w-3 h-3" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onDismiss}
              className="px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white border border-border-default text-content-primary text-[11px] font-bold"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      {/* 4-Tile Live Queue Counters: Total | Sent | Pending | Failed */}
      <div className="grid grid-cols-4 gap-2 text-center">
        <div className={`rounded-lg px-2 py-1.5 border ${active ? "bg-slate-800/80 border-slate-700" : "bg-white/80 border-black/10"}`}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider opacity-70">Total</div>
          <div className="text-sm font-black">{state.total}</div>
        </div>
        <div className={`rounded-lg px-2 py-1.5 border ${active ? "bg-emerald-950/60 border-emerald-700/60 text-emerald-300" : "bg-emerald-100/70 border-emerald-200 text-emerald-800"}`}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider opacity-80">Sent</div>
          <div className="text-sm font-black">{state.sentCount}</div>
        </div>
        <div className={`rounded-lg px-2 py-1.5 border ${active ? "bg-amber-950/50 border-amber-700/60 text-amber-300" : "bg-amber-100/70 border-amber-200 text-amber-900"}`}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider opacity-80">Pending</div>
          <div className="text-sm font-black">{pendingCount}</div>
        </div>
        <div className={`rounded-lg px-2 py-1.5 border ${active ? "bg-red-950/50 border-red-700/60 text-red-300" : "bg-red-100/70 border-red-200 text-red-800"}`}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider opacity-80">Failed</div>
          <div className="text-sm font-black">{state.failedCount}</div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="w-full h-2 rounded-full bg-black/15 overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] opacity-85">
          <span>
            Completed: <strong>{processed}</strong> / {state.total} ({pct}%)
          </span>
          <span>
            Remaining: <strong>{pendingCount}</strong>
          </span>
        </div>
      </div>

      {state.failures.length > 0 && (
        <div className="max-h-24 overflow-y-auto rounded-lg bg-black/15 p-2 space-y-1 text-[10.5px]">
          {state.failures.map((f) => (
            <div key={f.id} className="truncate">
              <span className="font-mono font-bold">{f.email}:</span> {f.error}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export interface DripPresetOption {
  seconds: number;
  label: string;
  shortLabel: string;
}

export const DRIP_DELAY_PRESETS: readonly DripPresetOption[] = [
  { seconds: 0, label: "Instant (Normal Batch)", shortLabel: "Instant" },
  { seconds: 5, label: "Every 5 seconds", shortLabel: "Every 5s" },
  { seconds: 15, label: "Every 15 seconds", shortLabel: "Every 15s" },
  { seconds: 30, label: "Every 30 seconds", shortLabel: "Every 30s" },
  { seconds: 60, label: "Every 1 minute", shortLabel: "Every 1m" },
  { seconds: 120, label: "Every 2 minutes", shortLabel: "Every 2m" },
] as const;

export const MAX_DRIP_DELAY_SECONDS = 600;

/**
 * Clamps a configured drip interval in seconds into [0, 600].
 */
export function clampDripSeconds(rawSeconds: number): number {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return 0;
  return Math.min(MAX_DRIP_DELAY_SECONDS, Math.max(1, Math.round(rawSeconds)));
}

/**
 * Computes the wait duration in milliseconds before sending the next email,
 * adding an optional +0..3s random jitter so intervals look human-paced.
 */
export function computeNextDripDelayMs(
  delaySeconds: number,
  jitterEnabled = true,
  randomFn: () => number = Math.random
): number {
  const safeSec = clampDripSeconds(delaySeconds);
  if (safeSec === 0) return 0;
  const jitterMs = jitterEnabled ? Math.floor(Math.max(0, Math.min(0.9999, randomFn())) * 3001) : 0;
  return safeSec * 1000 + jitterMs;
}

/**
 * Formats remaining countdown seconds into a compact human string (e.g. "1m 15s", "28s").
 */
export function formatDripCountdown(remainingSeconds: number): string {
  const s = Math.max(0, Math.ceil(remainingSeconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

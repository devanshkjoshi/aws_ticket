"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ShieldCheck,
  Loader2,
  RotateCcw,
  LogOut,
  Zap,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CameraScanner } from "@/components/scanner/CameraScanner";
import { ScanResultModal, type ScanResultData } from "@/components/scanner/ScanResultModal";

type ScanMode = "COMBO" | "ENTRY" | "SWAG" | "LUNCH";

function playScannerTone(kind: "SUCCESS" | "WARN") {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const beep = (freq: number, start: number, dur: number, vol = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "SUCCESS" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    if (kind === "SUCCESS") {
      beep(880, now, 0.09);
      beep(1174.66, now + 0.09, 0.14);
    } else {
      beep(300, now, 0.14);
      beep(240, now + 0.16, 0.18);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Audio feedback unavailable
  }
}

export default function AdminScannerPage() {
  const [role, setRole] = useState<"super_admin" | "organizer" | "scanner" | null>(null);
  const [eventsList, setEventsList] = useState<Array<{ id: string; title: string; isFeatured?: boolean }>>([]);
  const [activeEventId, setActiveEventId] = useState<string>("");
  const [autoGoodies, setAutoGoodies] = useState<boolean>(false);
  const [autoFood, setAutoFood] = useState<boolean>(false);
  const [autoNext, setAutoNext] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResultData | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [clearNotice, setClearNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("aws_scanner_auto_next") === "true") {
        setAutoNext(true);
      }
      if (localStorage.getItem("aws_scanner_sound") === "false") {
        setSoundOn(false);
      }
      if (localStorage.getItem("aws_scanner_auto_goodies") === "true") {
        setAutoGoodies(true);
      }
      if (localStorage.getItem("aws_scanner_auto_food") === "true") {
        setAutoFood(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetch("/api/admin/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.role) setRole(data.role);
      })
      .catch(() => {});

    fetch("/api/events", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.events && data.events.length > 0) {
          setEventsList(data.events);
          const featured = data.events.find((e: any) => e.isFeatured) || data.events[0];
          if (featured?.id) {
            setActiveEventId((prev) => prev || featured.id);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } catch {}
    window.location.href = "/admin/login";
  };

  const handleClearLogs = async () => {
    if (!window.confirm("Reset all scan entry logs and re-arm all passes back to NOT_ENTERED?")) {
      return;
    }

    try {
      setIsClearing(true);
      const res = await fetch("/api/pass/verify-entry", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setClearNotice("Entry logs cleared! All passes re-armed for scanning.");
        setTimeout(() => setClearNotice(null), 3500);
      } else {
        alert(data.error || "Failed to clear logs");
      }
    } catch {
      alert("Error clearing logs");
    } finally {
      setIsClearing(false);
    }
  };

  const isVerifyingRef = useRef(false);

  const handleScan = useCallback(async (decodedText: string) => {
    if (isVerifyingRef.current || isVerifying || scanResult) return;

    if (!activeEventId) {
      setScanResult({
        status: "INVALID",
        message: "Please select an Active Gate Event first before scanning.",
      });
      return;
    }

    try {
      isVerifyingRef.current = true;
      setIsVerifying(true);

      // Clean token (in case the QR contains a full verify URL)
      let token = decodedText.trim();
      if (token.includes("token=")) {
        token = token.split("token=")[1].split("&")[0];
      } else if (token.includes("/verify/")) {
        token = token.split("/verify/")[1].split("/")[0].split("?")[0];
      } else if (token.includes("/pass/")) {
        token = token.split("/pass/")[1].split("/")[0].split("?")[0];
      }
      token = token.split("?")[0].replace(/\/+$/, "").trim();

      const res = await fetch("/api/pass/verify-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: token,
          eventId: activeEventId,
          scanMode: "COMBO",
          counters: {
            entry: true,
            swag: autoGoodies,
            lunch: autoFood,
          },
        }),
      });

      const data = await res.json();
      if (soundOn) {
        playScannerTone(data.status === "SUCCESS" ? "SUCCESS" : "WARN");
      }
      setScanResult(data);
    } catch (err: any) {
      if (soundOn) playScannerTone("WARN");
      setScanResult({
        status: "INVALID",
        scan_mode: "COMBO",
        message: err.message || "Network error while validating pass.",
      });
    } finally {
      setIsVerifying(false);
    }
  }, [isVerifying, scanResult, activeEventId, autoGoodies, autoFood, soundOn]);

  const handleToggleCounter = useCallback(
    async (passId: string, counter: "entry" | "swag" | "lunch", nextValue: boolean) => {
      try {
        const res = await fetch("/api/pass/verify-entry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "toggle_counter",
            passId,
            eventId: activeEventId,
            counter,
            value: nextValue,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setScanResult((prev) =>
            prev
              ? {
                  ...prev,
                  entry_claimed:
                    typeof data.entry_claimed === "boolean" ? data.entry_claimed : prev.entry_claimed,
                  swag_claimed:
                    typeof data.swag_claimed === "boolean" ? data.swag_claimed : prev.swag_claimed,
                  lunch_claimed:
                    typeof data.lunch_claimed === "boolean" ? data.lunch_claimed : prev.lunch_claimed,
                }
              : prev
          );
        }
      } catch {
        // ignore network hiccup
      }
    },
    [activeEventId]
  );

  const applyDeskPreset = (nextGoodies: boolean, nextFood: boolean) => {
    setAutoGoodies(nextGoodies);
    setAutoFood(nextFood);
    try {
      localStorage.setItem("aws_scanner_auto_goodies", String(nextGoodies));
      localStorage.setItem("aws_scanner_auto_food", String(nextFood));
    } catch {}
  };

  const handleScanNext = useCallback(() => {
    isVerifyingRef.current = false;
    setScanResult(null);
  }, []);

  const handleResetSinglePass = useCallback(async (passCode: string) => {
    try {
      const res = await fetch("/api/pass/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passCode }),
      });
      const data = await res.json();
      if (res.ok) {
        setClearNotice(`Pass ${passCode} re-armed and reset to NOT_ENTERED!`);
        isVerifyingRef.current = false;
        setScanResult(null);
        setTimeout(() => setClearNotice(null), 3500);
      } else {
        alert(data.error || "Failed to reset pass.");
      }
    } catch {
      alert("Network error resetting pass.");
    }
  }, []);

  return (
    <div className="p-4 sm:p-6 max-w-md lg:max-w-4xl mx-auto w-full flex flex-col">
      <div>
        {/* Header (Screen 13) */}
        <div className="flex items-center justify-between mb-4">
          {role === "scanner" ? (
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 -ml-2 rounded-lg text-content-secondary hover:text-content-primary hover:bg-bg-surface transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title="Log out of Scanner"
            >
              <LogOut className="w-4 h-4 text-semantic-danger" />
              <span>Log Out</span>
            </button>
          ) : (
            <Link
              href="/admin"
              className="p-2 -ml-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-surface transition-colors flex items-center gap-1 text-xs font-semibold"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>Dashboard</span>
            </Link>
          )}

          <h1 className="text-base font-bold font-display text-content-primary">
            Scan QR Code
          </h1>

          {role === "scanner" ? (
            <span className="px-2.5 py-1 rounded-full bg-accent-primary/15 border border-accent-primary/30 text-[10px] font-bold text-accent-primary uppercase tracking-wider">
              Gate Team
            </span>
          ) : (
            <button
              type="button"
              onClick={handleClearLogs}
              disabled={isClearing}
              title="Clear scan entry logs & reset passes (Organizer Only)"
              className="p-2 -mr-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-surface transition-colors flex items-center justify-center text-xs"
            >
              {isClearing ? (
                <Loader2 className="w-4 h-4 animate-spin text-accent-primary" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {clearNotice && (
          <div className="mb-3 px-3 py-2 rounded-lg bg-semantic-success/15 border border-semantic-success/30 text-[11px] font-semibold text-semantic-success text-center">
            {clearNotice}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-x-6 lg:items-start lg:content-start">
        {/* Active Gate Event Selector (Strict Event-Wise Mode) */}
        <div className="bg-white border border-border-default rounded-input p-3 lg:col-start-1">
          <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
            <label className="text-xs font-bold uppercase tracking-wider text-content-muted">
              Active Gate Event (Strict Event Verification)
            </label>
            <span className="text-xs font-bold text-semantic-warning">
              Other events rejected
            </span>
          </div>
          <select
            value={activeEventId}
            onChange={(e) => setActiveEventId(e.target.value)}
            className="w-full bg-bg-elevated border border-border-subtle rounded-lg px-3 py-2.5 min-h-[44px] text-base font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
          >
            {eventsList.length === 0 && (
              <option value="">Loading events...</option>
            )}
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>

        {/* Camera Viewport with Corner Brackets */}
        <div className="relative lg:col-start-2 lg:row-start-1 lg:row-span-3">
          {isVerifying && (
            <div className="absolute inset-0 z-20 bg-black/70 backdrop-blur-sm rounded-card-lg flex flex-col items-center justify-center text-center p-4">
              <Loader2 className="w-8 h-8 animate-spin text-accent-primary mb-2" />
              <p className="text-xs font-semibold text-content-primary">Verifying Pass...</p>
            </div>
          )}

          <CameraScanner
            onScanSuccess={handleScan}
            isProcessing={isVerifying || Boolean(scanResult) || !activeEventId}
          />
        </div>

        {/* Clean Scan Automation Rules Bar (1-Tap Desk Presets + Toggles) */}
        <div className="space-y-3 lg:col-start-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: "Entry Only", goodies: false, food: false },
              { label: "+ Goodies", goodies: true, food: false },
              { label: "+ Food", goodies: false, food: true },
              { label: "All-in-One", goodies: true, food: true },
            ].map((preset) => {
              const active = autoGoodies === preset.goodies && autoFood === preset.food;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyDeskPreset(preset.goodies, preset.food)}
                  className={`min-h-[44px] px-2 rounded-lg border text-sm font-bold transition-colors ${
                    active
                      ? "bg-accent-primary border-accent-primary text-[#16191F]"
                      : "bg-white border-border-default text-content-secondary hover:border-accent-primary"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-border-default rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Entry: Auto
            </span>

            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 min-h-[40px] font-semibold text-content-secondary cursor-pointer">
                <input
                  type="checkbox"
                  className="w-5 h-5"
                  checked={autoGoodies}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setAutoGoodies(v);
                    try {
                      localStorage.setItem("aws_scanner_auto_goodies", String(v));
                    } catch {}
                  }}
                />
                <span>Auto Goodies</span>
              </label>

              <label className="inline-flex items-center gap-2 min-h-[40px] font-semibold text-content-secondary cursor-pointer">
                <input
                  type="checkbox"
                  className="w-5 h-5"
                  checked={autoFood}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setAutoFood(v);
                    try {
                      localStorage.setItem("aws_scanner_auto_food", String(v));
                    } catch {}
                  }}
                />
                <span>Auto Food</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !autoNext;
                setAutoNext(next);
                try {
                  localStorage.setItem("aws_scanner_auto_next", String(next));
                } catch {}
              }}
              className={`flex-1 min-h-[46px] py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                autoNext
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : "bg-white border-border-default text-content-secondary"
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${autoNext ? "text-emerald-600" : ""}`} />
              <span>Hands-Free Auto-Next (1.5s): {autoNext ? "ON" : "OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                try {
                  localStorage.setItem("aws_scanner_sound", String(next));
                } catch {}
              }}
              className={`min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border text-xs ${
                soundOn
                  ? "bg-white border-border-default text-content-primary"
                  : "bg-bg-elevated border-border-subtle text-content-muted"
              }`}
              title={soundOn ? "Scanner audio ON" : "Scanner audio muted"}
              aria-label="Toggle scanner audio chime"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-accent-secondary" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>
        </div>
      </div>

      {/* Security notice */}
      <div className="text-center py-4">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-content-muted">
          <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />
          <span>Atomic single-entry verification active</span>
        </span>
      </div>

      {/* Screen 14 Verified Result Modal */}
      <ScanResultModal
        result={scanResult}
        autoGoodies={autoGoodies}
        autoFood={autoFood}
        autoNextEnabled={autoNext}
        onClose={() => {
          isVerifyingRef.current = false;
          setScanResult(null);
        }}
        onScanNext={handleScanNext}
        onToggleCounter={handleToggleCounter}
        onResetPass={role === "organizer" || role === "super_admin" ? handleResetSinglePass : undefined}
      />
    </div>
  );
}

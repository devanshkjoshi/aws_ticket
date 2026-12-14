"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Lock, ShieldCheck, Sparkles, CheckCircle2, Ticket } from "lucide-react";

interface PaymentConfirmingOverlayProps {
  amount?: number;
  passTypeName?: string;
  orderId?: string;
  customMessage?: string;
  isSuccess?: boolean;
}

export const PaymentConfirmingOverlay: React.FC<PaymentConfirmingOverlayProps> = ({
  amount,
  passTypeName = "Official Pass",
  orderId,
  customMessage,
  isSuccess = false,
}) => {
  const [currentStep, setCurrentStep] = useState(0);

  const steps = [
    { label: "Payment Received", sub: "Handshake completed with Razorpay" },
    { label: "Verifying Signature", sub: "Cryptographic HMAC-SHA256 validation" },
    { label: "Issuing Pass", sub: "Generating unique QR pass & admission token" },
  ];

  useEffect(() => {
    // If parent triggers isSuccess, jump immediately to 100%
    if (isSuccess) {
      setCurrentStep(3);
      return;
    }

    // Prevent background scrolling while overlay is open
    document.body.style.overflow = "hidden";

    // Cycle through stages smoothly
    const timer1 = setTimeout(() => setCurrentStep(1), 1000);
    const timer2 = setTimeout(() => setCurrentStep(2), 2200);

    return () => {
      document.body.style.overflow = "unset";
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [isSuccess]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirming Payment"
      className="fixed inset-0 z-[99999] bg-[#0B1017]/95 backdrop-blur-2xl flex flex-col items-center justify-center select-none overflow-hidden transition-all duration-500 animate-fadeIn px-4"
    >
      {/* Background Cosmic Energy Glows */}
      <div className="absolute w-80 h-80 sm:w-[420px] sm:h-[420px] rounded-full bg-accent-primary/25 blur-[120px] pointer-events-none -translate-y-12 animate-cosmic-pulse" />
      <div className="absolute w-60 h-60 sm:w-80 sm:h-80 rounded-full bg-accent-secondary/15 blur-[100px] pointer-events-none translate-x-24 translate-y-24" />
      <div className="absolute w-64 h-64 rounded-full bg-accent-blue/15 blur-[90px] pointer-events-none -translate-x-28 translate-y-10" />

      {/* Main Container */}
      <div className="relative flex flex-col items-center max-w-sm w-full z-10 text-center">
        {/* ========================================================= */}
        {/* 1. Futuristic AWS Energy Core Animation */}
        {/* ========================================================= */}
        <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center mb-8">
          {/* Outermost Radar Expansion Rings */}
          <div className="absolute inset-0 rounded-full border border-accent-primary/20 animate-ping opacity-30" />
          <div className="absolute inset-3 rounded-full border border-accent-secondary/20 animate-ping opacity-20 [animation-delay:400ms]" />

          {/* Outer Orbiting Constellation Ring (Reverse Rotation) */}
          <div className="absolute inset-2 rounded-full border border-dashed border-accent-primary/40 animate-spin-slow-reverse" />

          {/* Middle Glowing Plasma Conic Ring */}
          <div className="absolute inset-5 rounded-full p-[2px] bg-gradient-to-tr from-accent-primary via-amber-300 to-accent-secondary animate-spin-slow shadow-[0_0_30px_rgba(255,153,0,0.4)]">
            <div className="w-full h-full rounded-full bg-[#0B1017]" />
          </div>

          {/* Orbiting Satellite Spark */}
          <div className="absolute inset-2 animate-spin-slow pointer-events-none">
            <div className="w-3 h-3 rounded-full bg-accent-primary shadow-[0_0_12px_#FF9900] -top-1.5 left-1/2 -translate-x-1/2" />
          </div>
          <div className="absolute inset-5 animate-spin-slow-reverse pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full bg-accent-secondary shadow-[0_0_10px_#00A1C9] -bottom-1 left-1/2 -translate-x-1/2" />
          </div>

          {/* Central Pulsing Hologram Core */}
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-black border border-white/20 flex items-center justify-center shadow-[0_0_35px_rgba(255,153,0,0.4)] animate-float-gentle overflow-hidden">
            <Image
              src="/assets/aws-sbg-logo.png"
              alt="AWS Student Builder Group"
              width={112}
              height={112}
              priority
              className="relative object-cover"
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. Text Status & Heading */}
        {/* ========================================================= */}
        <div className="space-y-2 mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-primary/15 border border-accent-primary/30 text-accent-primary text-[11px] font-bold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            <span>Cryptographic Verification</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black font-display text-transparent bg-clip-text bg-gradient-to-r from-white via-amber-100 to-accent-primary">
            {currentStep === 3 ? "Pass Confirmed!" : "Confirming Payment"}
            {currentStep < 3 && (
              <span className="inline-block animate-pulse text-accent-secondary ml-1">...</span>
            )}
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 max-w-xs mx-auto leading-relaxed">
            {currentStep === 3
              ? "Payment verified! Opening your official pass..."
              : customMessage || "Please wait while we verify your transaction and issue your digital entry pass."}
          </p>
        </div>

        {/* ========================================================= */}
        {/* 3. Real-Time Stage Tracker Progress */}
        {/* ========================================================= */}
        <div className="w-full bg-[#161E2D]/95 border border-white/15 rounded-2xl p-4 mb-6 shadow-elevated backdrop-blur-md text-white">
          <div className="flex items-center justify-between text-xs mb-3 font-semibold">
            <span className="text-slate-300 text-[11px]">VERIFICATION PROGRESS</span>
            <span className="text-accent-primary font-mono text-[11px]">
              {currentStep === 0 ? "33%" : currentStep === 1 ? "66%" : currentStep === 2 ? "95%" : "100%"}
            </span>
          </div>

          {/* Shimmer Progress Track */}
          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden relative mb-4">
            <div
              className={`h-full transition-all duration-700 rounded-full relative ${
                currentStep === 3
                  ? "bg-semantic-success shadow-[0_0_12px_rgba(53,211,154,0.6)]"
                  : "bg-gradient-to-r from-accent-primary via-accent-secondary to-accent-blue"
              }`}
              style={{ width: currentStep === 0 ? "35%" : currentStep === 1 ? "70%" : currentStep === 2 ? "95%" : "100%" }}
            >
              <div className="absolute inset-0 bg-white/30 animate-progress-shimmer" />
            </div>
          </div>

          {/* Step Badges */}
          <div className="space-y-2.5 text-left">
            {steps.map((step, idx) => {
              const isDone = currentStep > idx;
              const isCurrent = currentStep === idx;

              return (
                <div
                  key={step.label}
                  className={`flex items-center gap-3 transition-all duration-500 text-xs ${
                    isCurrent
                      ? "text-white font-bold translate-x-1"
                      : isDone
                      ? "text-emerald-400 font-medium opacity-90"
                      : "text-slate-400 opacity-50"
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                      isDone
                        ? "bg-emerald-500 text-[#0B1017]"
                        : isCurrent
                        ? "bg-accent-primary text-[#16191F] ring-4 ring-accent-primary/25 animate-pulse"
                        : "bg-white/10 border border-white/15 text-slate-300"
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <span className="text-[10px] font-bold">{idx + 1}</span>
                    )}
                  </div>
                  <div className="flex-1">
                    <span className="block">{step.label}</span>
                    <span className="text-[10px] text-slate-400 block font-normal">
                      {step.sub}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Amount Badge */}
          {amount && (
            <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-xs">
              <span className="text-content-muted flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-accent-primary" />
                <span>{passTypeName}</span>
              </span>
              <span className="font-extrabold font-display text-white">₹{amount}</span>
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 4. Security & Safety Advisory */}
        {/* ========================================================= */}
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-semantic-success-soft border border-semantic-success/30 text-semantic-success text-[11px] font-medium">
            <Lock className="w-3 h-3" />
            <span>Secured 256-Bit SSL Encrypted Verification</span>
          </div>

          <p className="text-[11px] text-slate-400 tracking-tight">
            Do not refresh or close this browser window.
          </p>
        </div>
      </div>
    </div>
  );
};

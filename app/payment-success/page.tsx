"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, AlertCircle, Mail } from "lucide-react";
import confetti from "canvas-confetti";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { DigitalPass } from "@/components/pass/DigitalPass";
import { Button } from "@/components/common/Button";
import { Skeleton } from "@/components/ui/Skeleton";

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const passId = searchParams.get("passId");

  const [passData, setPassData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Fire confetti burst
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#FF9900", "#FFB84D", "#00A1C9", "#22C55E"],
      });
    } catch {
      // ignore confetti error
    }

    if (!passId) {
      setError("Pass ID is missing from URL.");
      setIsLoading(false);
      return;
    }

    // Fetch verified pass data from server
    fetch(`/api/pass/${passId}`)
      .then((res) => {
        if (!res.ok) throw new Error("Could not fetch pass data.");
        return res.json();
      })
      .then((data) => {
        setPassData(data.pass);
        setIsLoading(false);
      })
      .catch((err) => {
        setError(err.message || "Failed to load confirmed pass.");
        setIsLoading(false);
      });
  }, [passId]);

  if (isLoading) {
    return (
      <main className="flex-1 max-w-md mx-auto w-full p-6 sm:p-8 space-y-5">
        <Skeleton className="h-7 w-48 mx-auto rounded-lg" />
        <Skeleton className="h-[460px] w-full rounded-2xl" />
      </main>
    );
  }

  if (error || !passData) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-semantic-danger-soft border border-semantic-danger flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8 text-semantic-danger" />
        </div>
        <h1 className="text-xl font-bold text-content-primary">Pass Retrieval Error</h1>
        <p className="text-xs text-content-secondary mt-1 mb-6">{error}</p>
        <Button href="/" variant="secondary" pill={true}>
          Return to Home
        </Button>
      </main>
    );
  }

  return (
    <main className="flex-1 max-w-4xl mx-auto px-4 py-8 sm:py-12 w-full flex flex-col items-center">
      {/* Success Badge */}
      <div className="w-16 h-16 rounded-full bg-semantic-success/20 border-2 border-semantic-success flex items-center justify-center mb-4 shadow-[0_0_25px_rgba(53,211,154,0.4)]">
        <CheckCircle2 className="w-9 h-9 text-semantic-success" />
      </div>

      <h1 className="text-2xl sm:text-3xl font-black font-display text-content-primary text-center">
        Payment <span className="text-semantic-success">Successful!</span>
      </h1>
      <p className="text-xs text-content-secondary mt-1.5 mb-6 text-center">
        Your AWS Community Day event pass is confirmed.
      </p>

      {/* Pass Sent to Email & Spam Folder Notice */}
      <div className="w-full bg-gradient-to-br from-bg-surface/90 via-bg-surface to-accent-primary/10 border border-accent-primary/40 rounded-card-lg p-4 sm:p-5 mb-8 shadow-elevated backdrop-blur-md">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-accent-primary/20 text-accent-secondary shrink-0 mt-0.5 border border-accent-primary/30">
            <Mail className="w-5 h-5" />
          </div>
          <div className="space-y-2 text-left flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-black text-content-primary tracking-wide flex items-center gap-1.5">
                <span>Pass Also Sent to Your Email ID!</span>
                <span className="text-accent-secondary">🎟️</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-semantic-success/20 border border-semantic-success/40 text-[10px] font-bold text-semantic-success uppercase tracking-wider">
                Delivered
              </span>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed">
              Your official pass with downloadable PDF and QR code has been dispatched to{" "}
              <strong className="text-content-primary font-mono font-bold">
                {passData.recipientEmail || "your registered email"}
              </strong>.
            </p>

            {/* Spam Folder Advisory */}
            <div className="pt-2.5 border-t border-border-subtle/80 flex items-start gap-2.5 text-xs text-semantic-warning bg-semantic-warning/10 p-3 rounded-xl border border-semantic-warning/25">
              <AlertCircle className="w-4 h-4 text-semantic-warning shrink-0 mt-0.5" />
              <div className="leading-snug">
                <p className="font-bold text-content-primary">
                  Not able to find or access the email in your Inbox?
                </p>
                <p className="text-content-secondary text-[11px] mt-1">
                  Please check your <strong>Spam</strong>, <strong>Junk</strong>, or <strong>Promotions</strong> folder! You can also mark it as <em>&quot;Not Spam&quot;</em> or download your pass directly below.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Digital Pass Preview Card Inline (Screen 6) */}
      <DigitalPass pass={passData} showActions={true} />
    </main>
  );
}

export default function PaymentSuccessPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense
        fallback={
          <div className="flex-1 max-w-md mx-auto w-full p-8 space-y-4">
            <Skeleton className="h-7 w-48 mx-auto" />
            <Skeleton className="h-96 w-full rounded-2xl" />
          </div>
        }
      >
        <PaymentSuccessContent />
      </Suspense>
      <Footer />
    </div>
  );
}

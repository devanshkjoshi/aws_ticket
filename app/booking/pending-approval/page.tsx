"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Clock, Mail, CheckCircle2, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";

function PendingApprovalContent() {
  const searchParams = useSearchParams();
  const eventTitle = searchParams.get("event") || "AWS Event";
  const passTier = searchParams.get("tier") || "Approval Pass";
  const bookingId = searchParams.get("bookingId") || "";

  return (
    <main className="flex-1 max-w-lg mx-auto px-4 py-12 w-full">
      <div className="bg-white border border-border-default rounded-card-lg p-7 sm:p-9 text-center shadow-card space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <Clock className="w-8 h-8" />
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-accent-secondary block mb-1">
            Approval Request Submitted
          </span>
          <h1 className="text-2xl font-black font-display text-content-primary">
            Waiting for Organizer Approval
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-2 leading-relaxed">
            Your application for <strong>{eventTitle}</strong> ({passTier}) has been received!
          </p>
        </div>

        <div className="p-4 rounded-card bg-bg-elevated/60 border border-border-subtle text-left space-y-2.5 text-xs text-content-secondary">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>Our AWS SBG organizing team will review your registration details.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Mail className="w-4 h-4 text-accent-primary shrink-0 mt-0.5" />
            <span>
              Once approved, you will receive an <strong>email with your payment link</strong> so you can complete payment and unlock your QR ticket.
            </span>
          </div>
          {bookingId && (
            <p className="text-[11px] font-mono text-content-muted pt-1 border-t border-border-subtle">
              Reference ID: {bookingId}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Button href="/portal" size="md" pill={false} className="flex-1">
            <span>Track in My Portal</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-button border border-border-default text-xs font-bold text-content-primary hover:bg-bg-elevated"
          >
            Back to Events
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function PendingApprovalPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense fallback={<div className="p-12 text-center text-xs">Loading...</div>}>
        <PendingApprovalContent />
      </Suspense>
      <Footer />
    </div>
  );
}

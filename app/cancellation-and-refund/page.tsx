import React from "react";
import Link from "next/link";
import { XCircle, AlertOctagon, CheckCircle2, RefreshCw, ArrowLeft, ShieldAlert, CreditCard, Mail, Info } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cancellation and Refund Policy | AWS COMMUNITY DAY 2026",
  description: "Official Cancellation and Refund Policy for AWS Community Day 2026.",
};

export default function CancellationRefundPage() {
  const lastUpdated = "September 2026";

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full">
        {/* Top Breadcrumb / Back Link */}
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Header Hero */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-semantic-danger/10 text-semantic-danger text-xs font-bold tracking-wide uppercase mb-3 border border-semantic-danger/30">
            <XCircle className="w-3.5 h-3.5" />
            <span>Official Policy</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-display text-content-primary tracking-tight">
            Cancellation & Refund Policy
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-2">
            Last Updated: {lastUpdated} · Official Policy for <strong>AWS COMMUNITY DAY 2026</strong>
          </p>
        </div>

        {/* Content Container */}
        <div className="space-y-6 text-sm text-content-secondary leading-relaxed">
          {/* Main Strict Non-Refundable Hero Box */}
          <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-semantic-danger/15 via-bg-surface/80 to-bg-surface/90 border-2 border-semantic-danger/40 backdrop-blur-md shadow-xl">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-xl bg-semantic-danger/20 text-semantic-danger shrink-0 mt-1">
                <AlertOctagon className="w-6 h-6" />
              </div>
              <div className="space-y-3">
                <h2 className="text-lg sm:text-xl font-black text-content-primary tracking-tight">
                  STRICT NO-CANCELLATION & NO-REFUND POLICY
                </h2>
                <p className="text-xs sm:text-sm text-content-primary leading-relaxed font-medium">
                  Please review all event details, pass categories, pricing, and your schedule thoroughly before confirming your booking.
                </p>
                <div className="p-4 rounded-xl bg-bg-surface/90 border border-semantic-danger/30 text-xs sm:text-sm text-content-primary font-semibold space-y-1">
                  <p>• All pass bookings and ticket purchases are 100% final upon successful transaction completion.</p>
                  <p>• NO CANCELLATION is permitted after purchasing a pass.</p>
                  <p>• NO REFUND will be issued under any circumstances.</p>
                  <p>• Passes are strictly NON-TRANSFERABLE and cannot be resold or reassigned.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Non-Refundable Scenarios */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <ShieldAlert className="w-4 h-4 text-semantic-danger" />
              <h3>1. Explicit Non-Refundable Scenarios</h3>
            </div>
            <p className="mb-3">
              Refunds will <strong>NOT</strong> be provided under any of the following circumstances (including but not limited to):
            </p>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-content-secondary">
              <li><strong>Change of Mind:</strong> Deciding not to attend, schedule changes, conflicting academic exams, or personal commitments.</li>
              <li><strong>Non-Attendance / Absence:</strong> Failure to attend the event on the scheduled date for any personal, medical, or travel reason.</li>
              <li><strong>Late Arrival:</strong> Arriving after the entry gate closure time or missing any segments or performances.</li>
              <li><strong>Denied Entry / Removal:</strong> Being denied admission or escorted off the premises due to lack of valid identification, unruly behavior, intoxication, or possession of prohibited substances.</li>
              <li><strong>Lost Pass:</strong> Inability to display your digital QR pass at check-in due to a dead smartphone battery or deleted email (attendees are advised to save offline copies).</li>
              <li><strong>User Duplicate Purchase:</strong> Making repeated bookings by mistake. Attendees must verify booking confirmation before initiating any duplicate payment attempt.</li>
            </ul>
          </div>

          {/* Section 2: Non-Transferability */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <RefreshCw className="w-4 h-4 text-accent-secondary" />
              <h3>2. Non-Transferable & Single Identity Rule</h3>
            </div>
            <p className="mb-2">
              Each pass is cryptographically registered to the attendee&apos;s verified name and student ID.
            </p>
            <p className="text-xs sm:text-sm text-content-secondary">
              Passes cannot be transferred to another individual, exchanged for another pass category, or carried forward to any future events. Attempted reselling or unauthorized transfer will void the pass immediately without refund.
            </p>
          </div>

          {/* Section 3: Failed Transactions & Payment Gateways */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <CreditCard className="w-4 h-4 text-accent-primary" />
              <h3>3. Failed Online Transactions & Bank Deductions</h3>
            </div>
            <p className="mb-3">
              In rare instances where an amount is debited from your bank account, debit/credit card, or UPI app, but the booking was not confirmed due to network connectivity issues or gateway timeouts:
            </p>
            <div className="p-4 rounded-xl bg-accent-primary-soft/40 border border-accent-primary/20 text-xs sm:text-sm space-y-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-accent-primary shrink-0 mt-0.5" />
                <p>
                  <strong>Automatic Reversal:</strong> Such failed or interrupted transactions are automatically reversed by your bank or the payment gateway (Razorpay) back to your original payment method.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-content-muted shrink-0 mt-0.5" />
                <p className="text-content-muted">
                  <strong>Settlement Timeline:</strong> Banking reversal typically completes within <strong>5 to 7 business days</strong> depending on your issuing bank&apos;s standard clearing cycle.
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: Event Rescheduling & Force Majeure */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Info className="w-4 h-4 text-accent-blue" />
              <h3>4. Event Rescheduling & Force Majeure</h3>
            </div>
            <p className="mb-2">
              In the extraordinary event of severe weather emergencies, natural disasters, administrative orders, or circumstances beyond reasonable control resulting in the event being rescheduled:
            </p>
            <p className="text-xs sm:text-sm text-content-secondary">
              All valid passes will remain <strong>100% active and automatically transferrable to the rescheduled date</strong>. Monetary refunds will not be issued for rescheduled events.
            </p>
          </div>

          {/* Section 5: Support Desk */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Mail className="w-4 h-4 text-semantic-success" />
              <h3>5. Support & Assistance</h3>
            </div>
            <p className="mb-3">
              If money was debited from your account without a pass code being generated, or if you need help verifying an active booking, please send your transaction reference ID to our official support desk:
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-accent-primary bg-bg-elevated px-3 py-1.5 rounded-lg">
              <Mail className="w-3.5 h-3.5" />
              <a href="mailto:awscommunity@cloudbuilders.in" className="hover:underline">
                awscommunity@cloudbuilders.in
              </a>
            </div>
          </div>
        </div>
      </main>

      <Footer hideVenue={true} />
    </div>
  );
}

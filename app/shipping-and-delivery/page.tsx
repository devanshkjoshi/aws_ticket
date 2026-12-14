import React from "react";
import Link from "next/link";
import { Send, Zap, Mail, Download, Clock, HelpCircle, ArrowLeft, CheckCircle2, Smartphone, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shipping and Delivery Policy | AWS COMMUNITY DAY 2026",
  description: "Official Electronic Shipping and Delivery Policy for AWS Community Day 2026 digital passes.",
};

export default function ShippingAndDeliveryPage() {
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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-primary-soft text-accent-primary text-xs font-semibold tracking-wide uppercase mb-3 border border-accent-primary/20">
            <Send className="w-3.5 h-3.5" />
            <span>Electronic Pass Fulfillment</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-display text-content-primary tracking-tight">
            Shipping & Delivery Policy
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-2">
            Last Updated: {lastUpdated} · Official Policy for <strong>AWS COMMUNITY DAY 2026</strong>
          </p>
        </div>

        {/* Content Container */}
        <div className="space-y-6 text-sm text-content-secondary leading-relaxed">
          {/* Highlight Card: 100% Digital Delivery */}
          <div className="p-6 sm:p-7 rounded-2xl bg-gradient-to-r from-accent-primary/10 via-bg-surface/80 to-accent-secondary/10 border border-border-default backdrop-blur-md">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-xl bg-accent-primary/20 text-accent-primary shrink-0 mt-0.5">
                <Zap className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h2 className="text-base sm:text-lg font-bold text-content-primary">
                  100% Paperless Digital Delivery
                </h2>
                <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                  <strong>AWS COMMUNITY DAY 2026</strong> operates an exclusively digital, environment-friendly electronic pass fulfillment system. <strong>No physical tickets, wristbands, or cards are shipped via courier, post, or freight.</strong>
                </p>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-bg-surface text-xs font-semibold text-semantic-success border border-semantic-success/30">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Delivery Charges: ₹0 (Instant Free Electronic Delivery)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Modes of Digital Delivery */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-4 text-content-primary font-bold text-base">
              <Smartphone className="w-4 h-4 text-accent-primary" />
              <h3>1. Methods of Pass Delivery</h3>
            </div>
            <p className="mb-4">
              Upon successful payment confirmation via our online checkout, your pass is delivered through multiple instantaneous channels:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-bg-elevated/60 border border-border-subtle space-y-2">
                <div className="flex items-center gap-2 text-content-primary font-semibold text-xs sm:text-sm">
                  <Zap className="w-4 h-4 text-accent-primary" />
                  <span>Instant On-Screen Pass</span>
                </div>
                <p className="text-xs text-content-muted">
                  A high-resolution, secure cryptographic QR code pass is displayed immediately on your screen right after payment verification.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-bg-elevated/60 border border-border-subtle space-y-2">
                <div className="flex items-center gap-2 text-content-primary font-semibold text-xs sm:text-sm">
                  <Mail className="w-4 h-4 text-accent-secondary" />
                  <span>Automated PDF Email Dispatch</span>
                </div>
                <p className="text-xs text-content-muted">
                  An official confirmation email containing your booking receipt and an attached printable PDF pass is sent directly to your registered email address.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-bg-elevated/60 border border-border-subtle space-y-2">
                <div className="flex items-center gap-2 text-content-primary font-semibold text-xs sm:text-sm">
                  <Download className="w-4 h-4 text-accent-blue" />
                  <span>Direct Download & Screenshot</span>
                </div>
                <p className="text-xs text-content-muted">
                  You can download the PDF pass to your mobile device or save a screenshot of the QR code to your phone gallery for offline presentation.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-bg-elevated/60 border border-border-subtle space-y-2">
                <div className="flex items-center gap-2 text-content-primary font-semibold text-xs sm:text-sm">
                  <ShieldCheck className="w-4 h-4 text-semantic-success" />
                  <span>Unique Secure Pass Code</span>
                </div>
                <p className="text-xs text-content-muted">
                  Each pass is uniquely identifiable by a format code (e.g., <code>TCP26-XXXXXX</code>) for rapid manual check-in verification if needed.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Delivery Timeline */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Clock className="w-4 h-4 text-accent-secondary" />
              <h3>2. Delivery Timelines</h3>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-content-secondary">
              <li><strong>On-Screen Fulfillment:</strong> Immediate (0 seconds after payment confirmation).</li>
              <li><strong>Email Dispatch:</strong> Dispatched instantly via automated SMTP relays, typically arriving within <strong>1 to 5 minutes</strong> of payment completion.</li>
              <li><strong>No Shipping Delays:</strong> Because delivery is 100% electronic, there are no postal transit days, courier dispatch delays, or tracking uncertainties.</li>
            </ul>
          </div>

          {/* Section 3: Troubleshooting Email Delivery */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <HelpCircle className="w-4 h-4 text-semantic-warning" />
              <h3>3. What to Do If You Don&apos;t Receive Your Email</h3>
            </div>
            <p className="mb-3">
              If your email has not arrived within 5 to 10 minutes of booking:
            </p>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li>Check your email&apos;s <strong>Spam, Junk, Updates, or Promotions</strong> folders.</li>
              <li>Search your inbox for <code>awscommunity@cloudbuilders.in</code> or subject <em>&quot;Your AWS COMMUNITY DAY Pass is Confirmed&quot;</em>.</li>
              <li>Ensure your email inbox is not full and has storage capacity to receive attachments.</li>
              <li>If you accidentally mistyped your email address during checkout, contact our support team immediately with your Razorpay payment reference ID.</li>
            </ol>
          </div>

          {/* Section 4: Gate Check-in Instructions */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <CheckCircle2 className="w-4 h-4 text-semantic-success" />
              <h3>4. Gate Check-in & Admission</h3>
            </div>
            <p className="mb-2">
              On event night, simply present your digital QR pass on your mobile phone screen to our gate scanning team. Physical printouts are accepted but completely optional.
            </p>
            <p className="text-xs text-content-muted">
              Please ensure your device screen brightness is turned up and that you have a matching photo identification document (Student ID or Government ID) ready.
            </p>
          </div>

          {/* Section 5: Delivery Support */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Mail className="w-4 h-4 text-accent-primary" />
              <h3>5. Delivery Support Desk</h3>
            </div>
            <p className="mb-3">
              For any assistance regarding pass delivery, ticket re-issuance, or booking lookups:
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

import React from "react";
import Link from "next/link";
import { FileText, AlertTriangle, CheckCircle, ShieldAlert, ArrowLeft, Ban, Users, Camera, HelpCircle, Mail } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms and Conditions | AWS COMMUNITY DAY 2026",
  description: "Official Terms and Conditions for attending AWS Community Day 2026.",
};

export default function TermsAndConditionsPage() {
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
            <FileText className="w-3.5 h-3.5" />
            <span>Legal Agreement</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-display text-content-primary tracking-tight">
            Terms and Conditions
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-2">
            Last Updated: {lastUpdated} · Official Terms for <strong>AWS COMMUNITY DAY 2026</strong>
          </p>
        </div>

        {/* Content Container */}
        <div className="space-y-6 text-sm text-content-secondary leading-relaxed">
          {/* Critical Notice Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-semantic-danger/10 border border-semantic-danger/30 backdrop-blur-md">
            <h2 className="text-base font-bold text-semantic-danger flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-semantic-danger" />
              Important Notice: Strict No-Refund & No-Cancellation Policy
            </h2>
            <p className="text-xs sm:text-sm text-content-primary font-medium">
              By purchasing, possessing, or presenting an entry pass for <strong>AWS COMMUNITY DAY 2026</strong>, you explicitly acknowledge and agree that <strong>ALL PASS SALES ARE FINAL</strong>. There is <strong>STRICTLY NO CANCELLATION, NO RETURN, AND NO REFUND</strong> after purchasing a pass under any circumstances whatsoever.
            </p>
          </div>

          {/* Quick Link to Event Rules */}
          <div className="p-4 rounded-xl bg-accent-primary/10 border border-accent-primary/30 flex items-center justify-between flex-wrap gap-3">
            <div className="text-xs">
              <span className="font-bold text-content-primary block">Official Event Rules & Code of Conduct</span>
              <span className="text-content-secondary">Read the mandatory event gate, security, substance prohibition, and venue rules.</span>
            </div>
            <Link
              href="/rules"
              className="px-3.5 py-1.5 rounded-full bg-accent-primary text-white text-xs font-bold hover:opacity-90 transition-opacity"
            >
              View Event Rules →
            </Link>
          </div>

          {/* Section 1 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <CheckCircle className="w-4 h-4 text-accent-primary" />
              <h3>1. Agreement & Acceptance</h3>
            </div>
            <p className="mb-2">
              These Terms and Conditions constitute a binding legal agreement between you (the &quot;Attendee&quot; or &quot;Pass Holder&quot;) and the organizing committee of <strong>AWS COMMUNITY DAY 2026</strong> (&quot;Organizers&quot;, &quot;we&quot;, &quot;us&quot;).
            </p>
            <p className="mb-3">
              Accessing our platform, initiating a booking, or holding an electronic pass confirms your unconditional acceptance of these terms. If you do not agree with any part of these terms, please do not purchase an entry pass.
            </p>
            <div className="p-3.5 rounded-xl bg-bg-elevated/80 border border-border-default text-xs text-content-secondary leading-relaxed">
              <strong className="text-content-primary block mb-0.5">Independent AWS Community Event:</strong>
              AWS Community Day is an independent community-organized AWS cloud conference for developers, students, and cloud builders.
            </div>
          </div>

          {/* Section 2 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <ShieldAlert className="w-4 h-4 text-accent-secondary" />
              <h3>2. Pass Issuance & Single-Entry Policy</h3>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-content-secondary">
              <li>Each digital pass grants admission to exactly <strong>one individual</strong> (or designated pair if issued as a couple pass).</li>
              <li>Each pass features a dynamic, high-security encrypted QR code. When scanned at the entrance, the pass status is permanently flagged as <strong>ENTERED</strong>.</li>
              <li>Passes cannot be reused, split, or shared. Any attempt to present an already scanned or duplicate QR code will be rejected instantly by the automated gate scanning system.</li>
              <li>Attendees must present their original digital pass (on a mobile screen or legible printed copy) along with a matching, valid photo identification card (Student ID or Government Photo ID).</li>
            </ul>
          </div>

          {/* Section 3 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Ban className="w-4 h-4 text-semantic-danger" />
              <h3>3. Non-Transferability & Anti-Scalping</h3>
            </div>
            <p className="mb-2">
              Passes are strictly personal and non-transferable. You may not resell, transfer, barter, re-assign, or commercially exploit any event pass.
            </p>
            <p className="text-xs text-content-muted">
              Any pass identified as having been resold, forged, or purchased through unauthorized third-party channels or touts will be revoked immediately without notice and with zero refund.
            </p>
          </div>

          {/* Section 4 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Users className="w-4 h-4 text-semantic-warning" />
              <h3>4. Code of Conduct & Right of Admission</h3>
            </div>
            <p className="mb-3">
              The Organizers reserve the sole and absolute right of admission to maintain a safe, welcoming, and enjoyable environment for all attendees:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li>Attendees are required to maintain orderly, respectful behavior throughout the evening.</li>
              <li>Possession or consumption of illicit drugs, narcotics, unauthorized alcohol, weapons, sharp objects, fireworks, or hazardous substances is strictly prohibited.</li>
              <li>Any individual displaying disruptive behavior, harassment, violence, intoxication, or non-compliance with security staff instructions will be denied admission or escorted off the premises immediately with no entitlement to refund.</li>
              <li>Security personnel reserve the right to conduct bag inspections and security screening at the entry gates.</li>
            </ul>
          </div>

          {/* Section 5 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Camera className="w-4 h-4 text-accent-blue" />
              <h3>5. Media, Photography & Audio/Video Release</h3>
            </div>
            <p className="mb-2">
              By attending <strong>AWS COMMUNITY DAY 2026</strong>, you grant the Organizers and official media crews the royalty-free, perpetual right to photograph, film, and record your presence, likeness, and voice.
            </p>
            <p className="text-xs text-content-muted">
              These recordings and images may be used in official event after-movies, social media recap posts, and future promotional materials without any financial compensation or prior review.
            </p>
          </div>

          {/* Section 6 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <HelpCircle className="w-4 h-4 text-semantic-success" />
              <h3>6. Limitation of Liability & Personal Property</h3>
            </div>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li>Attendees are solely responsible for their personal belongings (including mobile phones, wallets, bags, and electronic accessories). The Organizers assume no liability for lost, stolen, or damaged property.</li>
              <li>Attendees participate in event activities voluntarily. The Organizers shall not be held liable for any personal injury, loss, or inconvenience arising during attendance, except where mandated by applicable law.</li>
            </ul>
          </div>

          {/* Section 7 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Mail className="w-4 h-4 text-accent-primary" />
              <h3>7. Governing Law & Contact</h3>
            </div>
            <p className="mb-2">
              These Terms and Conditions shall be governed by, interpreted, and construed in accordance with the substantive laws of India. Any disputes arising in connection with these terms shall be subject to the exclusive jurisdiction of the competent courts.
            </p>
            <p>
              For questions regarding these Terms, please contact our administrative desk at:
            </p>
            <div className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-accent-primary bg-bg-elevated px-3 py-1.5 rounded-lg">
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

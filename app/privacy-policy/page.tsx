import React from "react";
import Link from "next/link";
import { ShieldCheck, Lock, FileText, ArrowLeft, Eye, Database, Share2, UserCheck, Mail } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | AWS COMMUNITY DAY 2026",
  description: "Official Privacy Policy for AWS Community Day 2026 digital ticketing platform.",
};

export default function PrivacyPolicyPage() {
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
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Data Protection & Privacy</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-display text-content-primary tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-2">
            Last Updated: {lastUpdated} · Official Policy for <strong>AWS COMMUNITY DAY 2026</strong>
          </p>
        </div>

        {/* Content Container */}
        <div className="space-y-6 text-sm text-content-secondary leading-relaxed">
          {/* Quick Summary Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-bg-surface/80 border border-border-default backdrop-blur-md">
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2 mb-3">
              <Lock className="w-4 h-4 text-accent-primary" />
              Privacy Commitment
            </h2>
            <p className="text-xs sm:text-sm text-content-secondary">
              At <strong>AWS COMMUNITY DAY 2026</strong>, we value your trust and are committed to safeguarding your personal information. This Privacy Policy details how we collect, handle, protect, and use your data when you visit our website, register for passes, and interact with our digital ticketing platform.
            </p>
          </div>

          {/* Section 1 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Database className="w-4 h-4 text-accent-primary" />
              <h3>1. Information We Collect</h3>
            </div>
            <p className="mb-3">
              When you purchase or register for an event pass, we collect only the necessary information required to issue, verify, and deliver your electronic entry pass:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li><strong>Personal Identifiers:</strong> Full Name, Student / Enrollment ID Number.</li>
              <li><strong>Contact Information:</strong> Valid Email Address and WhatsApp / Mobile Phone Number.</li>
              <li><strong>Transaction Records:</strong> Razorpay / Payment Gateway Reference ID, pass category, booking timestamp, and purchase status.</li>
              <li><strong>Technical Data:</strong> IP address, device browser type, and access logs for fraud prevention and system security.</li>
            </ul>
            <div className="mt-4 p-3.5 rounded-xl bg-accent-primary-soft/50 border border-accent-primary/20 text-xs text-content-primary">
              <strong>Note on Payment Security:</strong> We do <em>not</em> store, process, or have access to your credit/debit card numbers, CVVs, net banking credentials, or UPI PINs. All online payments are handled directly by PCI-DSS certified, RBI-authorized payment processors (such as Razorpay) via 256-bit encrypted channels.
            </div>
          </div>

          {/* Section 2 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Eye className="w-4 h-4 text-accent-secondary" />
              <h3>2. How We Use Your Information</h3>
            </div>
            <p className="mb-3">Your collected information is strictly used for the following legitimate purposes:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li>Generating your tamper-proof, single-entry QR pass and official PDF ticket.</li>
              <li>Delivering booking confirmation and digital ticket passes directly to your verified email address.</li>
              <li>Verifying attendee eligibility and identity during gate check-in scanning on event night.</li>
              <li>Sending important administrative notices, entry timing schedules, and security guidelines.</li>
              <li>Preventing counterfeit passes, duplicate bookings, fraud, and unauthorized gate access.</li>
            </ul>
          </div>

          {/* Section 3 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Share2 className="w-4 h-4 text-semantic-warning" />
              <h3>3. Data Sharing & Third-Party Disclosure</h3>
            </div>
            <p className="mb-3">
              We strictly maintain an anti-spam and privacy-first policy. <strong>We do not sell, rent, trade, or monetize your personal information to any third parties or marketing corporations.</strong>
            </p>
            <p className="mb-2">Your information is shared only under the following limited operational circumstances:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-content-secondary">
              <li><strong>Authorized Service Providers:</strong> Regulated payment gateways (Razorpay) for processing transactions and enterprise SMTP servers for transmitting electronic tickets.</li>
              <li><strong>Legal Compliance:</strong> If required by applicable Indian law, regulation, or formal judicial process to cooperate with law enforcement authorities for safety or fraud investigation.</li>
            </ul>
          </div>

          {/* Section 4 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <Lock className="w-4 h-4 text-accent-blue" />
              <h3>4. Data Security & Retention</h3>
            </div>
            <p className="mb-3">
              We implement industry-grade technical and organizational security safeguards to protect your personal data from unauthorized access, loss, tampering, or disclosure. All communication with our servers is encrypted using Secure Sockets Layer / Transport Layer Security (SSL/TLS).
            </p>
            <p>
              Your data is retained only for the duration necessary to administer the event, resolve transaction inquiries, reconcile accounts, and comply with legal audit requirements, after which it is securely archived or purged.
            </p>
          </div>

          {/* Section 5 */}
          <div className="p-6 rounded-2xl bg-bg-surface/50 border border-border-subtle hover:border-border-default transition-colors">
            <div className="flex items-center gap-2.5 mb-3 text-content-primary font-bold text-base">
              <UserCheck className="w-4 h-4 text-semantic-success" />
              <h3>5. Your Rights & Privacy Inquiries</h3>
            </div>
            <p className="mb-3">
              You have the right to request review of the personal information associated with your booking or to request correction of typographical errors in your registered name or email address prior to the event.
            </p>
            <p>
              For any privacy-related queries, data requests, or clarifications regarding this policy, please reach out to our team at:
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

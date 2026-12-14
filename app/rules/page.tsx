import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Cloud, Info } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { EventRulesCard } from "@/components/booking/EventRulesCard";
import { AWS_SBG_EVENT_RULES } from "@/lib/constants/event-rules";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Event Rules & Code of Conduct | AWS COMMUNITY DAY 2026",
  description:
    "Official Event Rules, Security Guidelines, and Code of Conduct for AWS Community Day 2026.",
};

export default function RulesPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="text-center max-w-xl mx-auto mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-primary/15 text-accent-primary text-xs font-semibold tracking-wide uppercase mb-3 border border-accent-primary/30">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Official AWS Event Guidelines</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-display text-content-primary tracking-tight">
            Event Rules &amp; Code of Conduct
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-2 leading-relaxed">
            Please review the {AWS_SBG_EVENT_RULES.length} guidelines and code of conduct for <strong>AWS COMMUNITY DAY</strong>. Adherence ensures a productive, welcoming experience for every cloud builder.
          </p>
        </div>

        <div className="mb-6 p-4 rounded-xl bg-accent-primary/10 border border-accent-primary/30 text-xs sm:text-sm text-content-secondary leading-relaxed flex items-start gap-3 shadow-glow">
          <Info className="w-5 h-5 text-accent-secondary shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-content-primary mb-1">
              Community-Led AWS Technical Event
            </p>
            <p className="text-content-secondary leading-relaxed">
              AWS Community Day is organized by local AWS community leaders and builders for cloud learning, hands-on labs, and technical networking.
            </p>
          </div>
        </div>

        <div className="bg-bg-surface/50 border border-border-default rounded-card p-5 sm:p-6 backdrop-blur-md shadow-xl mb-8">
          <EventRulesCard showCheckbox={false} />
        </div>

        <div className="text-center space-y-3 bg-gradient-to-r from-accent-primary/10 via-accent-secondary/10 to-transparent p-6 rounded-card border border-accent-primary/30">
          <div className="flex items-center justify-center gap-2 text-content-primary font-bold text-base">
            <Cloud className="w-4 h-4 text-accent-primary" />
            <span>Ready to join AWS Community Day?</span>
          </div>
          <p className="text-xs text-content-secondary max-w-md mx-auto">
            Grab your digital QR pass before seats fill up. Single entry per valid scan.
          </p>
          <div className="pt-2">
            <Button href="/booking" size="lg" pill={true} withArrow={true}>
              Get Your AWS Pass
            </Button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

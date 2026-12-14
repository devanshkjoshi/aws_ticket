import React from "react";
import { HelpCircle, Cloud } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { getEventConfig, DEFAULT_FAQS } from "@/lib/event-config";
import { FaqAccordion } from "@/components/faq/FaqAccordion";

export const revalidate = 120;

export default async function FaqPage() {
  const config = await getEventConfig();
  const faqs = config.faqs && config.faqs.length > 0 ? config.faqs : DEFAULT_FAQS;

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-md mx-auto px-4 py-8 sm:py-12 w-full">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-primary-soft text-accent-primary text-[11px] font-bold uppercase tracking-wider mb-2">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>AWS Event FAQs</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black font-display text-content-primary">
            Frequently Asked Questions
          </h1>
          <p className="text-xs text-content-secondary mt-1">
            Everything you need to know about {config.eventName} — {config.edition}.
          </p>
        </div>

        <FaqAccordion faqs={faqs} />

        <div className="bg-gradient-to-b from-bg-surface to-bg-elevated border border-border-default rounded-card p-6 text-center flex flex-col items-center">
          <div className="w-12 h-12 rounded-full bg-accent-primary-soft border border-accent-primary/40 flex items-center justify-center text-accent-primary mb-3">
            <Cloud className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-content-primary">
            Still have questions?
          </h2>
          <p className="text-xs text-content-muted mt-1 mb-4">
            Our AWS Community organizing team is here to help you with passes, tracks, and workshops.
          </p>
          <Button href="/contact" size="sm" pill={true} withArrow={true}>
            Contact Organizers
          </Button>
        </div>
      </main>

      <Footer config={config} />
    </div>
  );
}

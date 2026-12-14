"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { FaqItem } from "@/lib/event-config";

interface FaqAccordionProps {
  faqs: FaqItem[];
}

export const FaqAccordion: React.FC<FaqAccordionProps> = ({ faqs }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleFaq = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="space-y-3 mb-10">
      {faqs.map((faq, index) => {
        const isOpen = openIndex === index;
        return (
          <div
            key={index}
            className="bg-bg-surface border border-border-default hover:border-border-strong rounded-card overflow-hidden transition-all"
          >
            <button
              onClick={() => toggleFaq(index)}
              className="w-full p-4 flex items-center justify-between text-left gap-3"
              aria-expanded={isOpen}
            >
              <span className="text-xs sm:text-sm font-bold text-content-primary">
                {faq.q}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-accent-primary transition-transform duration-200 flex-shrink-0 ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isOpen && (
              <div className="px-4 pb-4 pt-1 text-xs text-content-muted leading-relaxed border-t border-border-subtle">
                {faq.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

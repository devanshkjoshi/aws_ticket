"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ShieldAlert,
  Check,
  X,
  ScrollText,
  ChevronDown,
  Lock,
} from "lucide-react";
import {
  AWS_SBG_EVENT_RULES,
  EVENT_RULES_AGREEMENT_TEXT,
} from "@/lib/constants/event-rules";

interface RulesAgreementCheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  hasError?: boolean;
}

export const RulesAgreementCheckbox: React.FC<RulesAgreementCheckboxProps> = ({
  checked,
  onCheckedChange,
  hasError = false,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // When modal opens, check if content already fits or reset scroll status
  useEffect(() => {
    if (isModalOpen) {
      setHasScrolledToEnd(false);
      const timer = setTimeout(() => {
        const el = scrollContainerRef.current;
        if (el && el.scrollHeight <= el.clientHeight + 20) {
          setHasScrolledToEnd(true);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isModalOpen]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    // When user scrolls within 30px of the bottom
    if (scrollHeight - scrollTop - clientHeight <= 30) {
      setHasScrolledToEnd(true);
    }
  };

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!checked) {
      // Opening the modal automatically to require reviewing rules
      setIsModalOpen(true);
    } else {
      // Allow unchecking if already checked
      onCheckedChange(false);
    }
  };

  const handleAcceptAndContinue = () => {
    if (hasScrolledToEnd) {
      onCheckedChange(true);
      setIsModalOpen(false);
    }
  };

  return (
    <>
      {/* Standalone Checkbox Line directly after Pass Type */}
      <div
        className={`p-3 rounded-input border transition-all select-none ${
          hasError
            ? "bg-semantic-danger/10 border-semantic-danger ring-1 ring-semantic-danger"
            : checked
            ? "bg-accent-primary/10 border-accent-primary/60 shadow-[0_0_12px_rgba(255,153,0,0.15)]"
            : "bg-bg-surface border-border-default hover:border-border-strong"
        }`}
      >
        <div
          onClick={handleCheckboxClick}
          className="flex items-start gap-2.5 cursor-pointer"
        >
          <div className="relative pt-0.5 flex-shrink-0">
            <input
              type="checkbox"
              id="agree-rules-checkbox"
              checked={checked}
              onChange={() => {}} // Controlled via onClick
              className="sr-only"
            />
            <div
              className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                checked
                  ? "bg-accent-primary border-accent-primary text-white shadow-glow"
                  : hasError
                  ? "border-semantic-danger bg-bg-elevated"
                  : "border-border-strong bg-bg-elevated hover:border-accent-primary"
              }`}
            >
              {checked && <Check className="w-3 h-3 stroke-[3]" />}
            </div>
          </div>
          <div className="text-[11px] leading-snug">
            <span
              className={`font-semibold ${
                checked ? "text-content-primary" : "text-content-secondary"
              }`}
            >
              {EVENT_RULES_AGREEMENT_TEXT}
            </span>
            {checked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsModalOpen(true);
                }}
                className="block text-[10px] text-accent-primary hover:underline mt-0.5"
              >
                (Click to re-read rules)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Rules Pop-up Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-bg-surface border border-border-strong rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-accent-primary/15 text-accent-primary">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-content-primary font-display">
                    Event Rules & Guidelines
                  </h3>
                  <p className="text-[10px] text-content-muted">
                    Please scroll through all {AWS_SBG_EVENT_RULES.length} rules to accept
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-content-muted hover:text-content-primary hover:bg-bg-elevated transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Rules Content */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto py-3 space-y-2.5 custom-scrollbar pr-1.5 my-1"
            >
              {AWS_SBG_EVENT_RULES.map((rule) => {
                const isCritical = Boolean(rule.isCritical);
                const isDisclaimer = rule.category === "disclaimer";
                return (
                  <div
                    key={rule.id}
                    className={`p-2.5 rounded-lg border text-xs flex items-start gap-2.5 transition-colors ${
                      isDisclaimer
                        ? "bg-accent-primary/10 border-accent-primary/40 shadow-sm"
                        : isCritical
                        ? "bg-bg-elevated/90 border-semantic-danger/30"
                        : "bg-bg-elevated/40 border-border-subtle"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center font-bold text-[10px] flex-shrink-0 mt-0.5 ${
                        isDisclaimer
                          ? "bg-accent-secondary/20 border-accent-secondary/40 text-accent-secondary"
                          : "bg-accent-primary/20 border-accent-primary/40 text-accent-primary"
                      }`}
                    >
                      {rule.id}
                    </span>
                    <div className="text-content-secondary leading-relaxed">
                      {rule.segments.map((seg, idx) =>
                        seg.bold ? (
                          <strong
                            key={idx}
                            className={
                              isCritical
                                ? "font-bold text-semantic-danger-light"
                                : "font-bold text-content-primary"
                            }
                          >
                            {seg.text}
                          </strong>
                        ) : (
                          <span key={idx}>{seg.text}</span>
                        )
                      )}
                    </div>
                  </div>
                );
              })}

              {/* End of Rules Marker */}
              <div className="text-center py-2 border-t border-border-subtle mt-3">
                <span className="text-[11px] font-semibold text-semantic-success flex items-center justify-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>You have reviewed all {AWS_SBG_EVENT_RULES.length} Event Rules</span>
                </span>
              </div>
            </div>

            {/* Modal Footer with Scroll Prompt & Accept Button */}
            <div className="pt-3 border-t border-border-subtle space-y-2">
              {!hasScrolledToEnd && (
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-accent-primary animate-pulse py-0.5">
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Scroll to the bottom of the rules to unlock acceptance</span>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-full bg-bg-elevated border border-border-default text-content-secondary text-xs font-semibold hover:text-content-primary transition-colors flex-shrink-0"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={!hasScrolledToEnd}
                  onClick={handleAcceptAndContinue}
                  className={`flex-1 py-2.5 px-4 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    hasScrolledToEnd
                      ? "bg-aws-gradient text-white shadow-glow hover:opacity-95 active:scale-[0.98] cursor-pointer"
                      : "bg-bg-elevated/60 text-content-muted border border-border-subtle opacity-50 cursor-not-allowed"
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Accept & Continue</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

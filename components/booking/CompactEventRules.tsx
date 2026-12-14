"use client";

import React, { useState } from "react";
import {
  ShieldAlert,
  FileText,
  Check,
  Maximize2,
  X,
  ScrollText,
} from "lucide-react";
import {
  AWS_SBG_EVENT_RULES,
  EVENT_RULES_AGREEMENT_TEXT,
} from "@/lib/constants/event-rules";

interface CompactEventRulesProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  hasError?: boolean;
}

export const CompactEventRules: React.FC<CompactEventRulesProps> = ({
  checked,
  onCheckedChange,
  hasError = false,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <div className="space-y-2">
      {/* Header with Title and Full View Modal Trigger */}
      <div className="flex items-center justify-between px-0.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <ShieldAlert className="w-3.5 h-3.5 text-accent-primary" />
          <span>Event Rules & Guidelines</span>
          <span className="text-[10px] text-content-muted font-normal">
            ({AWS_SBG_EVENT_RULES.length} Rules)
          </span>
        </label>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-primary hover:text-accent-secondary hover:underline transition-colors"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Full View</span>
        </button>
      </div>

      {/* Compact Scrollable Rules Box (Only ~140px high so it takes minimal space) */}
      <div className="relative bg-bg-surface/90 border border-border-default rounded-card p-2.5 shadow-inner">
        <div className="h-36 overflow-y-auto pr-1.5 space-y-2 text-[11px] leading-relaxed custom-scrollbar">
          {AWS_SBG_EVENT_RULES.map((rule) => {
            const isCritical = Boolean(rule.isCritical);
            const isDisclaimer = rule.category === "disclaimer";
            return (
              <div
                key={rule.id}
                className={`p-2 rounded-md border flex items-start gap-2 transition-colors ${
                  isDisclaimer
                    ? "bg-accent-primary/10 border-accent-primary/40 shadow-sm"
                    : isCritical
                    ? "bg-bg-elevated/80 border-semantic-danger/25"
                    : "bg-bg-elevated/40 border-border-subtle"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center font-bold text-[9px] flex-shrink-0 mt-0.5 ${
                    isDisclaimer
                      ? "bg-accent-secondary/20 border-accent-secondary/40 text-accent-secondary"
                      : "bg-accent-primary/20 border-accent-primary/40 text-accent-primary"
                  }`}
                >
                  {rule.id}
                </span>
                <div className="flex-1 text-content-secondary">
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
        </div>

        {/* Subtle bottom fade to indicate scrollable content */}
        <div className="pointer-events-none absolute bottom-1 left-2 right-4 h-5 bg-gradient-to-t from-bg-surface to-transparent rounded-b-card" />
      </div>

      {/* Confirmation Checkbox */}
      <div
        className={`p-2.5 rounded-input border transition-all select-none ${
          hasError
            ? "bg-semantic-danger/10 border-semantic-danger ring-1 ring-semantic-danger"
            : checked
            ? "bg-accent-primary/10 border-accent-primary/60 shadow-[0_0_12px_rgba(255,153,0,0.15)]"
            : "bg-bg-surface border-border-default hover:border-border-strong"
        }`}
      >
        <label
          htmlFor="agree-rules-checkbox"
          className="flex items-start gap-2.5 cursor-pointer"
        >
          <div className="relative pt-0.5 flex-shrink-0">
            <input
              type="checkbox"
              id="agree-rules-checkbox"
              checked={checked}
              onChange={(e) => onCheckedChange(e.target.checked)}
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
          </div>
        </label>
      </div>

      {/* Full View Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-bg-surface border border-border-strong rounded-2xl max-w-lg w-full p-5 shadow-2xl relative max-h-[85vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-accent-primary" />
                <h3 className="text-sm font-bold text-content-primary font-display">
                  Official {AWS_SBG_EVENT_RULES.length} Event Rules & Guidelines
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-content-muted hover:text-content-primary hover:bg-bg-elevated transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scroll Content */}
            <div className="flex-1 overflow-y-auto py-3 space-y-2.5 custom-scrollbar pr-1">
              {AWS_SBG_EVENT_RULES.map((rule) => {
                const isCritical = Boolean(rule.isCritical);
                const isDisclaimer = rule.category === "disclaimer";
                return (
                  <div
                    key={rule.id}
                    className={`p-2.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                      isDisclaimer
                        ? "bg-accent-primary/10 border-accent-primary/40"
                        : isCritical
                        ? "bg-bg-elevated border-semantic-danger/30"
                        : "bg-bg-elevated/50 border-border-subtle"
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
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  onCheckedChange(true);
                  setIsModalOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-accent-primary text-white text-xs font-bold hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-glow"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Agree & Close</span>
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3 py-2 rounded-full bg-bg-elevated text-content-secondary text-xs font-semibold hover:text-content-primary transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

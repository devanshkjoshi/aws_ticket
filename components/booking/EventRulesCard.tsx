"use client";

import React from "react";
import {
  ShieldAlert,
  Ticket,
  Ban,
  Camera,
  AlertTriangle,
  Scale,
  Users,
  Check,
  FileText,
  Info,
} from "lucide-react";
import {
  AWS_SBG_EVENT_RULES,
  EVENT_RULES_AGREEMENT_TEXT,
  EventRule,
} from "@/lib/constants/event-rules";

interface EventRulesCardProps {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  showCheckbox?: boolean;
  hasError?: boolean;
}

export const EventRulesCard: React.FC<EventRulesCardProps> = ({
  checked = false,
  onCheckedChange,
  showCheckbox = true,
  hasError = false,
}) => {
  const getCategoryIcon = (category?: EventRule["category"], id?: number) => {
    switch (category) {
      case "disclaimer":
        return <Info className="w-3.5 h-3.5 text-accent-secondary" />;
      case "admission":
        return <Ticket className="w-3.5 h-3.5 text-accent-primary" />;
      case "security":
        if (id === 9 || id === 10) {
          return <Ban className="w-3.5 h-3.5 text-semantic-danger" />;
        }
        return <ShieldAlert className="w-3.5 h-3.5 text-accent-secondary" />;
      case "conduct":
        if (id === 11) {
          return <AlertTriangle className="w-3.5 h-3.5 text-semantic-warning" />;
        }
        return <Users className="w-3.5 h-3.5 text-accent-primary" />;
      case "liability":
        return <Scale className="w-3.5 h-3.5 text-content-secondary" />;
      case "media":
        return <Camera className="w-3.5 h-3.5 text-accent-secondary" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-content-muted" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Info */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-accent-primary/10 border border-accent-primary/20 text-accent-primary">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-content-primary">
              Event Rules & Guidelines
            </h2>
            <p className="text-[11px] text-content-muted">
              Official Code of Conduct for AWS COMMUNITY DAY
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-bg-surface border border-border-default text-content-secondary">
          {AWS_SBG_EVENT_RULES.length} Rules
        </span>
      </div>

      {/* Rules List Container */}
      <div className="bg-bg-surface/80 border border-border-default rounded-card p-3 sm:p-4 space-y-2.5 max-h-[460px] overflow-y-auto custom-scrollbar shadow-inner">
        {AWS_SBG_EVENT_RULES.map((rule) => {
          const isCritical = Boolean(rule.isCritical);
          const isDisclaimer = rule.category === "disclaimer";
          return (
            <div
              key={rule.id}
              className={`p-2.5 rounded-lg border transition-all text-xs flex items-start gap-3 ${
                isDisclaimer
                  ? "bg-accent-primary/10 border-accent-primary/40 shadow-sm"
                  : isCritical
                  ? "bg-bg-elevated/80 border-semantic-danger/25 hover:border-semantic-danger/40"
                  : "bg-bg-elevated/40 border-border-subtle hover:border-border-default"
              }`}
            >
              {/* Rule Number & Category Icon */}
              <div className="flex items-center gap-1.5 flex-shrink-0 pt-0.5">
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center font-bold text-[10px] ${
                    isDisclaimer
                      ? "bg-accent-secondary/20 border-accent-secondary/40 text-accent-secondary"
                      : "bg-accent-primary/15 border-accent-primary/30 text-accent-primary"
                  }`}
                >
                  {rule.id}
                </span>
                <span className="hidden sm:inline-flex opacity-80">
                  {getCategoryIcon(rule.category, rule.id)}
                </span>
              </div>

              {/* Rule Content */}
              <div className="flex-1 leading-relaxed text-content-secondary">
                {rule.segments.map((seg, idx) =>
                  seg.bold ? (
                    <strong
                      key={idx}
                      className={
                        isDisclaimer
                          ? "font-bold text-content-primary"
                          : isCritical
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

      {/* Confirmation Checkbox Section */}
      {showCheckbox && (
        <div
          className={`p-3.5 rounded-card border transition-all ${
            hasError
              ? "bg-semantic-danger/10 border-semantic-danger ring-1 ring-semantic-danger"
              : checked
              ? "bg-accent-primary/10 border-accent-primary/60 shadow-[0_0_15px_rgba(255,153,0,0.15)]"
              : "bg-bg-surface border-border-default hover:border-border-strong"
          }`}
        >
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <div className="relative pt-0.5 flex-shrink-0">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onCheckedChange?.(e.target.checked)}
                className="sr-only"
                id="event-rules-checkbox"
              />
              <div
                className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                  checked
                    ? "bg-accent-primary border-accent-primary text-white shadow-glow"
                    : hasError
                    ? "border-semantic-danger bg-bg-elevated"
                    : "border-border-strong bg-bg-elevated hover:border-accent-primary"
                }`}
              >
                {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>
            </div>
            <div className="text-xs leading-snug">
              <span
                className={`font-semibold ${
                  checked ? "text-content-primary" : "text-content-secondary"
                }`}
              >
                {EVENT_RULES_AGREEMENT_TEXT}
              </span>
              <span className="block text-[11px] text-content-muted mt-1">
                Mandatory confirmation required before proceeding to pass payment.
              </span>
            </div>
          </label>
        </div>
      )}
    </div>
  );
};

"use client";

import React, { useState, useRef, useEffect } from "react";
import { GraduationCap, Search, ChevronDown, Check, X, Sparkles } from "lucide-react";

export const BRANCH_OPTIONS = [
  "Computer & AIML",
  "IT",
  "CSD",
  "AIDS",
  "EC",
  "EC-VLSI",
  "ME",
  "CL",
  "CH",
  "RAI",
  "CSE",
  "CSE-IT",
  "CEA",
  "MA&CP",
  "CST",
  "CSE-AI",
  "CSE-DS",
  "CSE-CYBER",
  "CS&BIO",
  "BIOTECH",
  "Other",
] as const;

interface BranchSelectProps {
  value: string;
  onChange: (branch: string) => void;
  required?: boolean;
  error?: string | null;
  label?: string;
  placeholder?: string;
}

export const BranchSelect: React.FC<BranchSelectProps> = ({
  value,
  onChange,
  required = true,
  error,
  label = "Branch",
  placeholder = "Select your branch",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [otherValue, setOtherValue] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Check if current value is one of standard options or custom Other
  const isCustomOther =
    value &&
    !BRANCH_OPTIONS.filter((b) => b !== "Other").includes(value as any);

  useEffect(() => {
    if (isCustomOther && value !== "Other") {
      setOtherValue(value);
    }
  }, [value, isCustomOther]);

  // Handle outside click to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Auto-focus search input on dropdown open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery("");
    }
  }, [isOpen]);

  const filteredOptions = BRANCH_OPTIONS.filter((opt) =>
    opt.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const handleSelect = (option: string) => {
    if (option === "Other") {
      onChange(otherValue ? otherValue : "Other");
    } else {
      onChange(option);
    }
    setIsOpen(false);
  };

  const handleOtherChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const custom = e.target.value;
    setOtherValue(custom);
    onChange(custom ? custom : "Other");
  };

  return (
    <div className="space-y-2" ref={containerRef}>
      <label className="block text-xs font-semibold text-content-secondary">
        {label} {required && <span className="text-semantic-danger">*</span>}
      </label>

      {/* Main Select Trigger */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`w-full bg-bg-surface border rounded-input pl-10 pr-10 py-3 text-sm text-left transition-all flex items-center justify-between cursor-pointer focus:outline-none focus:ring-2 ${
            isOpen
              ? "border-accent-primary ring-2 ring-accent-primary-soft bg-bg-elevated"
              : error
              ? "border-semantic-danger focus:border-semantic-danger focus:ring-semantic-danger/20"
              : "border-border-default hover:border-border-subtle focus:border-accent-primary focus:ring-accent-primary-soft"
          }`}
        >
          {/* Left Icon */}
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
            <GraduationCap className="w-4 h-4" />
          </div>

          {/* Selected Text */}
          <span
            className={`truncate ${
              value ? "text-content-primary font-medium" : "text-content-muted"
            }`}
          >
            {value || placeholder}
          </span>

          {/* Right Chevron */}
          <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-content-muted">
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isOpen ? "rotate-180 text-accent-primary" : ""
              }`}
            />
          </div>
        </button>

        {/* Dropdown Menu */}
        {isOpen && (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-full mt-2 bg-bg-surface/95 backdrop-blur-xl border border-border-default rounded-card shadow-elevated z-50 overflow-hidden animate-fadeIn"
          >
            {/* FIRST SEARCH BOX */}
            <div className="p-2.5 border-b border-border-subtle bg-bg-elevated/60">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search branch (e.g. CSE, IT, AIDS)..."
                  className="w-full bg-bg-surface border border-border-subtle rounded-lg pl-8 pr-7 py-2 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 text-content-muted hover:text-content-primary p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* List of Branch Options */}
            <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5 focus:outline-none">
              {filteredOptions.length > 0 ? (
                filteredOptions.map((option, idx) => {
                  const isSelected =
                    value === option ||
                    (option === "Other" && (value === "Other" || isCustomOther));

                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleSelect(option)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-accent-primary-soft text-accent-primary font-bold border border-accent-primary/30"
                          : "text-content-primary hover:bg-bg-elevated hover:text-accent-primary"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-content-muted w-5">
                          {idx + 1}.
                        </span>
                        <span>{option}</span>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-accent-primary" />}
                    </button>
                  );
                })
              ) : (
                <div className="p-4 text-center text-xs text-content-muted">
                  No branch matching &ldquo;<span className="text-content-primary font-semibold">{searchQuery}</span>&rdquo;
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* If "Other" selected, allow custom typing */}
      {(value === "Other" || isCustomOther) && (
        <div className="pt-1.5 animate-fadeIn">
          <input
            type="text"
            value={otherValue}
            onChange={handleOtherChange}
            placeholder="Please specify your branch name..."
            required={required}
            className="w-full bg-bg-surface border border-accent-primary/40 rounded-input px-3.5 py-2.5 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary-soft transition-all"
          />
        </div>
      )}

      {error && (
        <p className="text-[11px] text-semantic-danger mt-1">{error}</p>
      )}
    </div>
  );
};

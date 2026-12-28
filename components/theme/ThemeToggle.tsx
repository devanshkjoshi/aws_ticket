"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "aws-sbg-theme";

export const ThemeToggle: React.FC<{ fullWidth?: boolean }> = ({ fullWidth = false }) => {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    try { localStorage.setItem(STORAGE_KEY, next ? "dark" : "light"); } catch {}
  };

  if (fullWidth) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        className="w-full flex items-center justify-between px-3 py-2 rounded-input bg-bg-elevated/70 hover:bg-bg-elevated border border-border-subtle text-xs font-semibold text-content-primary transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2">
          {dark ? (
            <Moon className="w-3.5 h-3.5 text-sky-400" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-accent-primary" />
          )}
          <span>{dark ? "Dark Mode" : "Light Mode"}</span>
        </span>
        <span
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
            dark ? "bg-sky-500/30" : "bg-accent-primary/30"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transform transition-transform ${
              dark ? "translate-x-[18px] bg-sky-400" : "translate-x-1 bg-accent-primary"
            }`}
          />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className="p-2 rounded-input bg-bg-surface border border-border-default text-content-secondary hover:text-content-primary hover:border-accent-primary transition-colors cursor-pointer"
    >
      {dark ? <Sun className="w-4 h-4 text-accent-primary" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};

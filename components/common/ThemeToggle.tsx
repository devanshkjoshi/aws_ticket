"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export const ThemeToggle: React.FC<{ className?: string }> = ({ className = "" }) => {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains("dark"));
    sync();
    // keep several switches on the same page in step
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title="Dark mode"
      onClick={toggle}
      className={`inline-flex items-center gap-2 min-h-[40px] px-2 rounded-input text-content-secondary hover:bg-bg-elevated ${className}`}
    >
      <Sun className="hidden sm:block w-4 h-4" />
      <span className={`w-9 h-5 rounded-full p-0.5 flex ${dark ? "justify-end bg-accent-primary" : "justify-start bg-slate-400"}`}>
        <span className="w-4 h-4 rounded-full bg-[#fff]" />
      </span>
      <Moon className="hidden sm:block w-4 h-4" />
    </button>
  );
};

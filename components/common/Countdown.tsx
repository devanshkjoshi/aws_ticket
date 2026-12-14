"use client";

import React, { useState, useEffect } from "react";

interface CountdownProps {
  targetDate?: string;
  variant?: "light" | "dark";
}

export const Countdown: React.FC<CountdownProps> = ({
  targetDate = "2026-12-20T09:00:00+05:30",
  variant = "light",
}) => {
  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const target = new Date(targetDate).getTime();

    const updateTimer = () => {
      const now = new Date().getTime();
      const difference = target - now;

      if (difference <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        return;
      }

      const days = Math.floor(difference / (1000 * 60 * 60 * 24));
      const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  const timeBlocks = [
    { label: "Days", value: timeLeft.days },
    { label: "Hours", value: timeLeft.hours },
    { label: "Minutes", value: timeLeft.minutes },
    { label: "Seconds", value: timeLeft.seconds },
  ];

  const boxClass =
    variant === "dark"
      ? "bg-white/10 backdrop-blur-md border border-white/15 hover:border-accent-primary/50"
      : "bg-bg-surface border border-border-default hover:border-accent-primary/50 shadow-subtle";
  const valueClass = variant === "dark" ? "text-white" : "text-content-primary";
  const labelClass = variant === "dark" ? "text-slate-300" : "text-content-muted";

  return (
    <div className="grid grid-cols-4 gap-2.5 max-w-sm w-full">
      {timeBlocks.map((block, i) => (
        <div
          key={i}
          className={`${boxClass} transition-colors rounded-input p-3 text-center flex flex-col items-center justify-center min-h-[70px]`}
        >
          <span className={`text-xl md:text-2xl font-black font-display ${valueClass} tabular-nums leading-none`}>
            {mounted ? String(block.value).padStart(2, "0") : "--"}
          </span>
          <span className={`text-[10px] uppercase tracking-widest ${labelClass} font-medium mt-1.5`}>
            {block.label}
          </span>
        </div>
      ))}
    </div>
  );
};

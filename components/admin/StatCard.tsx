import React from "react";
import { Skeleton } from "@/components/ui/Skeleton";

interface StatCardProps {
  label: string;
  value: string | number;
  dotColor?: "blue" | "green" | "amber" | "red" | "purple";
  subtext?: string;
  loading?: boolean;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  dotColor = "blue",
  subtext,
  loading = false,
  className = "",
}) => {
  const accent = {
    blue: {
      dot: "bg-accent-blue shadow-[0_0_10px_rgba(56,189,248,0.55)]",
      borderTop: "border-t-accent-blue/80",
      pillBg: "bg-sky-500/12 ring-1 ring-sky-500/20",
    },
    green: {
      dot: "bg-semantic-success shadow-[0_0_10px_rgba(34,197,94,0.55)]",
      borderTop: "border-t-emerald-500/80",
      pillBg: "bg-emerald-500/12 ring-1 ring-emerald-500/20",
    },
    amber: {
      dot: "bg-semantic-warning shadow-[0_0_10px_rgba(245,158,11,0.55)]",
      borderTop: "border-t-amber-500/80",
      pillBg: "bg-amber-500/12 ring-1 ring-amber-500/20",
    },
    red: {
      dot: "bg-semantic-danger shadow-[0_0_10px_rgba(248,113,113,0.55)]",
      borderTop: "border-t-rose-500/80",
      pillBg: "bg-rose-500/12 ring-1 ring-rose-500/20",
    },
    purple: {
      dot: "bg-accent-primary shadow-[0_0_10px_rgba(255,153,0,0.55)]",
      borderTop: "border-t-accent-primary/85",
      pillBg: "bg-orange-500/12 ring-1 ring-orange-500/20",
    },
  }[dotColor];

  return (
    <div
      className={`bg-bg-surface border border-border-subtle border-t-2 ${accent.borderTop} rounded-[18px] p-4 sm:p-5 flex flex-col justify-between shadow-subtle hover:shadow-elevated hover:-translate-y-0.5 transition-all duration-250 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-[11px] text-content-secondary font-bold uppercase tracking-wider">
          {label}
        </span>
        <span className={`w-7 h-7 rounded-full ${accent.pillBg} flex items-center justify-center shrink-0`}>
          <span className={`w-2 h-2 rounded-full ${accent.dot}`} />
        </span>
      </div>

      <div className="flex items-baseline gap-2">
        {loading ? (
          <Skeleton className="h-8 w-20 rounded-lg my-0.5" />
        ) : (
          <span className="text-2xl sm:text-[30px] leading-none font-black font-display text-content-primary tracking-tight tabular-nums">
            {value}
          </span>
        )}
        {subtext && !loading && <span className="text-[11px] text-content-muted font-medium">{subtext}</span>}
      </div>
    </div>
  );
};

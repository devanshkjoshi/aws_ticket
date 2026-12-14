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
      dot: "bg-accent-blue shadow-[0_0_8px_rgba(9,114,211,0.45)]",
      borderTop: "border-t-accent-blue/70",
      pillBg: "bg-blue-50/70",
    },
    green: {
      dot: "bg-semantic-success shadow-[0_0_8px_rgba(16,185,129,0.45)]",
      borderTop: "border-t-emerald-500/80",
      pillBg: "bg-emerald-50/70",
    },
    amber: {
      dot: "bg-semantic-warning shadow-[0_0_8px_rgba(245,158,11,0.45)]",
      borderTop: "border-t-amber-500/80",
      pillBg: "bg-amber-50/70",
    },
    red: {
      dot: "bg-semantic-danger shadow-[0_0_8px_rgba(239,68,68,0.45)]",
      borderTop: "border-t-rose-500/80",
      pillBg: "bg-rose-50/70",
    },
    purple: {
      dot: "bg-accent-primary shadow-[0_0_8px_rgba(255,153,0,0.45)]",
      borderTop: "border-t-accent-primary/80",
      pillBg: "bg-orange-50/70",
    },
  }[dotColor];

  return (
    <div
      className={`bg-white border border-border-default border-t-2 ${accent.borderTop} rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-[11px] text-content-secondary font-bold uppercase tracking-wider">
          {label}
        </span>
        <span className={`w-6 h-6 rounded-full ${accent.pillBg} flex items-center justify-center shrink-0`}>
          <span className={`w-2 h-2 rounded-full ${accent.dot}`} />
        </span>
      </div>

      <div className="flex items-baseline gap-2">
        {loading ? (
          <Skeleton className="h-8 w-20 rounded-lg my-0.5" />
        ) : (
          <span className="text-2xl sm:text-[28px] leading-none font-black font-display text-content-primary tracking-tight">
            {value}
          </span>
        )}
        {subtext && !loading && <span className="text-[11px] text-content-muted">{subtext}</span>}
      </div>
    </div>
  );
};

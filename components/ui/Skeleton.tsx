import React from "react";

interface SkeletonProps {
  className?: string;
}

/**
 * Crisp shimmer skeleton block using CSS linear-gradient animation from globals.css.
 */
export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-md bg-slate-200/75 ${className}`}
    >
      <div className="absolute inset-0 -translate-x-full animate-progress-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
    </div>
  );
}

export function SkeletonCircle({ className = "w-9 h-9" }: SkeletonProps) {
  return <Skeleton className={`rounded-full shrink-0 ${className}`} />;
}

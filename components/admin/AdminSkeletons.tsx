import React from "react";
import { Skeleton, SkeletonCircle } from "@/components/ui/Skeleton";

export function TableRowsSkeleton({
  rows = 6,
  cols = 8,
  asTableRows = true,
}: {
  rows?: number;
  cols?: number;
  asTableRows?: boolean;
}) {
  if (asTableRows) {
    return (
      <>
        {Array.from({ length: rows }).map((_, rIdx) => (
          <tr key={rIdx} className="border-b border-border-subtle/70">
            {Array.from({ length: cols }).map((__, cIdx) => (
              <td key={cIdx} className="py-3.5 px-3">
                {cIdx === 0 ? (
                  <Skeleton className="h-4 w-4 rounded" />
                ) : cIdx === 1 ? (
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-2.5 w-14" />
                  </div>
                ) : cIdx === 2 ? (
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-2.5 w-40" />
                  </div>
                ) : cIdx === cols - 1 ? (
                  <div className="flex justify-end gap-1.5">
                    <Skeleton className="h-7 w-16 rounded-md" />
                    <Skeleton className="h-7 w-7 rounded-md" />
                  </div>
                ) : (
                  <Skeleton className="h-4 w-20 rounded-full" />
                )}
              </td>
            ))}
          </tr>
        ))}
      </>
    );
  }

  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-4 p-3 rounded-xl border border-border-subtle bg-bg-secondary/20"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <SkeletonCircle className="w-9 h-9" />
            <div className="space-y-2 flex-1 max-w-md">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-2.5 w-64" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CardsGridSkeleton({ count = 4, colsClass = "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" }: { count?: number; colsClass?: string }) {
  return (
    <div className={`grid ${colsClass} gap-4`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="bg-white border border-border-default rounded-2xl overflow-hidden shadow-xs p-5 space-y-4">
          <Skeleton className="h-32 w-full rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border-subtle">
            <Skeleton className="h-8 w-full rounded-lg" />
            <Skeleton className="h-8 w-full rounded-lg" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DrawerDetailSkeleton() {
  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-bg-secondary/60 border border-border-default">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        ))}
      </div>
      <div className="p-4 rounded-xl border border-border-default space-y-3">
        <Skeleton className="h-3 w-28" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-40 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="p-3 rounded-xl border border-border-subtle space-y-2">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-4 w-36" />
          </div>
        ))}
      </div>
      <div className="p-4 rounded-xl border border-border-default space-y-2.5">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-3.5 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white border border-border-default rounded-2xl p-4 sm:p-5 space-y-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-2.5 w-20" />
          </div>
        ))}
      </div>
      <div className="bg-white border border-border-default rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-border-subtle flex flex-wrap gap-2">
          <Skeleton className="h-9 w-64 rounded-lg" />
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-9 w-32 rounded-lg" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <tbody>
              <TableRowsSkeleton rows={7} cols={8} />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

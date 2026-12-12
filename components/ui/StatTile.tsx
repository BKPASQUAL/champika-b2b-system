// Compact stat tile: icon tile + label + value (+ optional hint) in one short row.
// Used by the Products and Customers pages in every portal.

import React from "react";

export function StatTile({
  icon: Icon,
  tile,
  label,
  value,
  valueClass = "text-slate-900",
  hint,
  fullValue = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  /** Tailwind classes for the icon tile, e.g. "bg-blue-50 text-blue-600" */
  tile: string;
  label: string;
  value: React.ReactNode;
  valueClass?: string;
  hint?: string;
  /** Never cut the value (long amounts): smaller on phones, wraps if needed. */
  fullValue?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-3 py-3 shadow-sm sm:px-4 min-w-0">
      <div className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg ${tile}`}>
        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">{label}</div>
        <div
          className={`font-bold leading-tight tabular-nums ${
            fullValue ? "text-sm sm:text-lg xl:text-xl break-all" : "text-base sm:text-xl truncate"
          } ${valueClass}`}
        >
          {value}
        </div>
        {hint && <div className="hidden sm:block text-[11px] text-muted-foreground truncate">{hint}</div>}
      </div>
    </div>
  );
}

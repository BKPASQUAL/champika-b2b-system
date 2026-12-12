// Compact stat strip for every portal's Products page:
// icon tile + label + value in one short row, no empty space.

import React from "react";
import { AlertTriangle, DollarSign, Package, XCircle } from "lucide-react";

type Accent = "blue" | "orange" | "red";

const ACCENT: Record<Accent, { tile: string; value: string }> = {
  blue: { tile: "bg-blue-50 text-blue-600", value: "text-blue-700" },
  orange: { tile: "bg-orange-50 text-orange-600", value: "text-orange-700" },
  red: { tile: "bg-red-50 text-red-600", value: "text-red-700" },
};

function StatTile({
  icon: Icon,
  tile,
  label,
  value,
  valueClass = "text-slate-900",
  hint,
  fullValue = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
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

export function ProductStatsBar({
  total,
  totalLabel = "Total Products",
  totalHint = "Products in catalog",
  stockCost,
  costHint = "Acquisition cost",
  lowStock,
  outOfStock,
  accent = "blue",
}: {
  total: number;
  totalLabel?: string;
  totalHint?: string;
  stockCost: number;
  costHint?: string;
  lowStock: number;
  outOfStock: number;
  accent?: Accent;
}) {
  const a = ACCENT[accent];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile icon={Package} tile={a.tile} label={totalLabel} value={total.toLocaleString()} hint={totalHint} />
      <StatTile
        icon={DollarSign}
        tile={a.tile}
        label="Stock Cost (LKR)"
        value={stockCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
        fullValue
        valueClass={a.value}
        hint={costHint}
      />
      <StatTile
        icon={AlertTriangle}
        tile="bg-amber-50 text-amber-600"
        label="Low Stock"
        value={lowStock.toLocaleString()}
        valueClass="text-amber-600"
        hint="Below minimum level"
      />
      <StatTile
        icon={XCircle}
        tile="bg-red-50 text-red-600"
        label="Out of Stock"
        value={outOfStock.toLocaleString()}
        valueClass="text-red-600"
        hint="No stock available"
      />
    </div>
  );
}

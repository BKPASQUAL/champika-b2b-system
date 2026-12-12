// Compact stat strip for every portal's Products page:
// icon tile + label + value in one short row, no empty space.

import React from "react";
import { AlertTriangle, DollarSign, Package, XCircle } from "lucide-react";
import { StatTile } from "@/components/ui/StatTile";

type Accent = "blue" | "orange" | "red";

const ACCENT: Record<Accent, { tile: string; value: string }> = {
  blue: { tile: "bg-blue-50 text-blue-600", value: "text-blue-700" },
  orange: { tile: "bg-orange-50 text-orange-600", value: "text-orange-700" },
  red: { tile: "bg-red-50 text-red-600", value: "text-red-700" },
};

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

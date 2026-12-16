"use client";

// Shared mobile / tablet product card used by every portal's product list
// (Distribution, Admin, Orange, Sierra, Wireman, Retail). Each portal passes
// its own price columns, chips and actions; the layout stays identical.

import React from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertTriangle,
  Building2,
  Edit,
  Eye,
  ImageIcon,
  Package,
  Percent,
  Tag,
  Trash2,
} from "lucide-react";

/** Quantity to max 2 decimals (fixes float noise like -1.3000000000000007). */
export const fmtQty = (n: number) =>
  (Math.round((Number(n) || 0) * 100) / 100).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });

/** Responsive grid wrapper: 1 column on phones, 2 on tablets, 3 on small laptops. */
export function ProductCardGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3 sm:p-4 min-w-0">
      {children}
    </div>
  );
}

type ChipTone = "primary" | "slate" | "amber" | "blue" | "orange" | "purple" | "green";

const CHIP_TONES: Record<ChipTone, string> = {
  primary: "bg-primary/10 text-primary",
  slate: "bg-slate-100 text-slate-700",
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-blue-50 text-blue-700",
  orange: "bg-orange-100 text-orange-700",
  purple: "bg-purple-100 text-purple-700",
  green: "bg-emerald-50 text-emerald-700",
};

const CHIP_ICONS = {
  tag: Tag,
  supplier: Building2,
  percent: Percent,
} as const;

export interface ProductCardChip {
  label: React.ReactNode;
  tone?: ChipTone;
  icon?: keyof typeof CHIP_ICONS | React.ComponentType<{ className?: string }>;
  /** Truncate long text (e.g. supplier names). */
  truncate?: boolean;
}

export interface ProductCardPrice {
  label: string;
  value: number | null | undefined;
  /** Tailwind text colour class for the value. */
  color?: string;
  /** Render as a percentage (always shown, even when 0). */
  percent?: boolean;
}

export interface ProductMobileCardProps {
  name: string;
  image?: string | null;
  onImageClick?: (url: string) => void;
  sku?: string | null;
  companyCode?: string | null;
  isActive?: boolean;
  /** Small extra badges next to the Active dot (e.g. "Retail Only"). */
  extraBadges?: React.ReactNode;
  /** Falsy entries are skipped, so `cond && {...}` works inline. */
  chips?: (ProductCardChip | false | null | undefined | "" | 0)[];
  prices: ProductCardPrice[];
  /** Pieces per unit for multi-pack units; shows per-piece prices when > 1. */
  packQty?: number;
  stock: number;
  minStock?: number;
  unit?: string | null;
  selected?: boolean;
  onToggleSelect?: () => void;
  /** Whole-card click (e.g. open the product). */
  onOpen?: (e: React.MouseEvent) => void;
  onView: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Optional portal-specific controls row shown above the footer. */
  toolbar?: React.ReactNode;
}

export function ProductMobileCard({
  name,
  image,
  onImageClick,
  sku,
  companyCode,
  isActive = true,
  extraBadges,
  chips = [],
  prices,
  packQty = 1,
  stock,
  minStock = 0,
  unit,
  selected = false,
  onToggleSelect,
  onOpen,
  onView,
  onEdit,
  onDelete,
  toolbar,
}: ProductMobileCardProps) {
  const stockNum = Number(stock) || 0;
  const stockState = stockNum <= 0 ? "out" : stockNum < (minStock || 0) ? "low" : "ok";
  const isMultiPack = packQty > 1;

  return (
    <div
      onClick={onOpen}
      className={`relative flex flex-col min-w-0 overflow-hidden rounded-xl border bg-white shadow-sm transition-colors ${onOpen ? "cursor-pointer hover:border-blue-300 hover:shadow" : ""} ${
        !isActive ? "opacity-70" : ""
      } ${selected ? "border-purple-400 ring-1 ring-purple-300 bg-purple-50/40" : "border-border"}`}
    >
      {/* Header: image (+ checkbox) + name */}
      <div className="flex gap-3 p-3 pb-2">
        <div className="relative shrink-0">
          {image ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onImageClick?.(image);
              }}
              className="block focus:outline-none"
            >
              <img
                src={image}
                alt={name}
                className="w-14 h-14 rounded-lg object-cover border border-border cursor-zoom-in"
              />
            </button>
          ) : (
            <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center">
              <ImageIcon className="w-5 h-5 text-slate-300" />
            </div>
          )}
          {onToggleSelect && (
            <div
              className="absolute -top-1.5 -left-1.5 rounded bg-white shadow-sm leading-none"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox checked={selected} onCheckedChange={() => onToggleSelect()} />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm leading-snug line-clamp-2" title={name}>
            {name}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground font-mono">
            {sku && <span>{sku}</span>}
            {companyCode && <span>CC: {companyCode}</span>}
            <span
              className={`inline-flex items-center gap-1 font-sans font-medium ${
                isActive ? "text-green-600" : "text-gray-500"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-green-500" : "bg-gray-400"}`} />
              {isActive ? "Active" : "Inactive"}
            </span>
            {extraBadges}
          </div>
        </div>
      </div>

      {/* Chips */}
      {chips.some(Boolean) && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-2">
          {(chips.filter(Boolean) as ProductCardChip[]).map((c, i) => {
            const Icon = typeof c.icon === "string" ? CHIP_ICONS[c.icon] : c.icon;
            return (
              <span
                key={i}
                className={`inline-flex items-center min-w-0 max-w-full px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  CHIP_TONES[c.tone ?? "slate"]
                }`}
              >
                {Icon && <Icon className="w-2.5 h-2.5 mr-1 shrink-0" />}
                <span className={c.truncate ? "truncate" : ""}>{c.label}</span>
              </span>
            );
          })}
        </div>
      )}

      {/* Prices strip */}
      <div
        className="mx-3 mb-3 mt-auto grid rounded-lg border bg-slate-50/70 divide-x"
        style={{ gridTemplateColumns: `repeat(${prices.length}, minmax(0, 1fr))` }}
      >
        {prices.map((p) => {
          const v = Number(p.value) || 0;
          const has = p.percent ? true : v > 0;
          return (
            <div key={p.label} className="px-1 py-1.5 text-center min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground truncate">
                {p.label}
              </div>
              <div
                className={`text-xs font-semibold truncate ${
                  has ? p.color ?? "text-slate-800" : "text-slate-300"
                }`}
              >
                {!has
                  ? "—"
                  : p.percent
                  ? `${+v.toFixed(2)}%`
                  : v.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </div>
              {isMultiPack && has && !p.percent && (
                <div className="text-[9px] text-muted-foreground truncate">
                  Pc {(v / packQty).toFixed(2)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {toolbar && (
        <div
          className="flex flex-wrap items-center gap-2 border-t px-3 py-2"
          onClick={(e) => e.stopPropagation()}
        >
          {toolbar}
        </div>
      )}

      {/* Footer: stock + actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
            stockState === "out"
              ? "bg-red-100 text-red-700"
              : stockState === "low"
              ? "bg-amber-100 text-amber-800"
              : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {stockState === "ok" ? <Package className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
          {stockNum === 0 ? "Out of stock" : `${fmtQty(stockNum)} ${unit ?? ""}`.trim()}
          {stockState === "low" && <span className="font-normal">· Low</span>}
        </span>
        <div className="flex items-center gap-1.5 ml-auto" onClick={(e) => e.stopPropagation()}>
          <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={onView}>
            <Eye className="w-3.5 h-3.5 mr-1" /> View
          </Button>
          {onEdit && (
            <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={onEdit}>
              <Edit className="w-3.5 h-3.5 mr-1" /> Edit
            </Button>
          )}
          {onDelete && (
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
              onClick={onDelete}
              aria-label="Delete product"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

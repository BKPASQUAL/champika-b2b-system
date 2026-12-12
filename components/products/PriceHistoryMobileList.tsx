"use client";

// Phone-friendly cards for a product's price change history (shown below md;
// pages keep their table for md and up).

import React from "react";
import { Badge } from "@/components/ui/badge";
import { History } from "lucide-react";

export interface PriceHistoryItem {
  date: string;
  costPrice: number;
  sellingPrice: number;
  mrp?: number | null;
  source?: string;
  relatedPurchases?: { reference: string; customer?: string }[];
}

export function PriceHistoryMobileList({
  items,
  formatCurrency,
  showSource = false,
  emptyText = "No price changes recorded yet.",
}: {
  items: PriceHistoryItem[] | undefined | null;
  formatCurrency: (n: number) => string;
  /** Show related purchases / Bulk / Manual line (Distribution). */
  showSource?: boolean;
  emptyText?: string;
}) {
  if (!items || items.length === 0) {
    return (
      <div className="text-center py-6 px-3 text-sm text-muted-foreground border-2 border-dashed rounded-lg">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((h, i) => (
        <div key={i} className="border rounded-lg p-3 space-y-2 bg-white">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <History className="w-3 h-3 shrink-0" />
            {new Date(h.date).toLocaleDateString()}
            <span>{new Date(h.date).toLocaleTimeString()}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-muted-foreground">Old Cost</div>
              <div className="font-mono font-medium text-red-600 truncate">{formatCurrency(h.costPrice)}</div>
            </div>
            <div className="min-w-0">
              <div className="text-muted-foreground">Old Selling</div>
              <div className="font-mono font-medium text-green-600 truncate">{formatCurrency(h.sellingPrice)}</div>
            </div>
            <div className="min-w-0">
              <div className="text-muted-foreground">Old MRP</div>
              <div className="font-mono font-medium truncate">
                {h.mrp && h.mrp > 0 ? formatCurrency(h.mrp) : "-"}
              </div>
            </div>
          </div>
          {showSource && (
            <div className="pt-2 border-t">
              {h.relatedPurchases && h.relatedPurchases.length > 0 ? (
                <div className="flex flex-col gap-1">
                  {h.relatedPurchases.map((rp, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 text-xs min-w-0">
                      <Badge
                        variant="outline"
                        className="border-green-200 text-green-700 bg-green-50 text-[10px] px-1.5 py-0 h-4 shrink-0"
                      >
                        {rp.reference}
                      </Badge>
                      <span className="text-muted-foreground truncate">{rp.customer}</span>
                    </div>
                  ))}
                </div>
              ) : h.source === "bulk" ? (
                <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 text-[10px] px-1.5 py-0 h-4">
                  Bulk Price Update
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground italic">Manual Update</span>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

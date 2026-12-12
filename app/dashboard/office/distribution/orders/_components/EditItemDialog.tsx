// app/dashboard/office/distribution/orders/_components/EditItemDialog.tsx
// "Edit Item" popup for the Processing and Checking pages (pen icon on a row).
// Same fields as the Add Item popup: qty, free, MRP disc %, unit price and
// discount %. Saved straight away by the page.
"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Pencil, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MrpDiscountInput } from "@/components/ui/mrp-discount-input";

export interface EditableOrderItem {
  id: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  mrp?: number;
  qty: number;
  free: number;
  discountPercent?: number;
  discountAmount?: number;
  total: number;
}

export interface EditedItemValues {
  price: number;
  qty: number;
  free: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
}

export function EditItemDialog({
  item,
  onOpenChange,
  processing,
  onSave,
}: {
  item: EditableOrderItem | null;
  onOpenChange: (open: boolean) => void;
  processing: boolean;
  onSave: (itemId: string, values: EditedItemValues) => void;
}) {
  const [qty, setQty] = useState("");
  const [free, setFree] = useState("");
  const [price, setPrice] = useState("");
  const [discount, setDiscount] = useState("");
  const qtyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!item) return;
    setQty(String(item.qty ?? 0));
    setFree(String(item.free ?? 0));
    setPrice(String(Number(item.price) || 0));
    setDiscount(item.discountPercent ? String(item.discountPercent) : "");
    setTimeout(() => qtyRef.current?.select(), 100);
  }, [item]);

  const mrp = item?.mrp ? String(item.mrp) : "";
  const qtyNum = Math.max(0, parseInt(qty) || 0);
  const freeNum = Math.max(0, parseInt(free) || 0);
  const priceNum = Math.max(0, parseFloat(price) || 0);
  const discNum = Math.min(100, Math.max(0, parseFloat(discount) || 0));
  const gross = priceNum * qtyNum;
  const discAmount = (gross * discNum) / 100;
  const lineTotal = gross - discAmount;
  const canSave = !!item && qtyNum > 0 && !processing;

  const submit = () => {
    if (!item || !canSave) return;
    onSave(item.id, {
      price: priceNum,
      qty: qtyNum,
      free: freeNum,
      discountPercent: discNum,
      discountAmount: discAmount,
      total: lineTotal,
    });
  };

  const onEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") submit();
  };

  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 gap-3 sm:gap-4 max-sm:top-2 max-sm:translate-y-0">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Pencil className="h-5 w-5 text-primary" />
            Edit Item
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Changes are saved to the order straight away. Stock and the invoice amount
            are updated.
          </DialogDescription>
        </DialogHeader>

        {item && (
          <div className="space-y-3 sm:space-y-4 py-1">
            <div className="rounded-md border bg-slate-50 px-3 py-2">
              <p className="text-sm font-semibold leading-snug break-words">{item.name}</p>
              <p className="text-xs text-muted-foreground font-mono">
                {item.sku} · Was: {item.qty} {item.unit}
                {item.free ? ` + ${item.free} free` : ""} @ Rs. {Number(item.price).toFixed(2)}
                {item.discountPercent ? ` · ${item.discountPercent}% off` : ""}
              </p>
            </div>

            {/* Quantity / Free / Unit */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">Quantity</Label>
                <Input
                  ref={qtyRef}
                  type="number"
                  min="1"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  onKeyDown={onEnter}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">Free Qty</Label>
                <Input
                  type="number"
                  min="0"
                  value={free}
                  onChange={(e) => setFree(e.target.value)}
                  onKeyDown={onEnter}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">Unit</Label>
                <Input value={item.unit || "-"} disabled className="bg-muted" />
              </div>
            </div>

            {/* MRP / MRP Disc % / Unit Price / Discount % / Total */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">MRP</Label>
                <Input value={mrp || "-"} disabled className="bg-muted" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">MRP Disc %</Label>
                <MrpDiscountInput
                  mrp={mrp}
                  unitPrice={price}
                  onUnitPriceChange={(v) => setPrice(String(v))}
                  onKeyDown={onEnter}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">Unit Price</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  onKeyDown={onEnter}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs sm:text-sm">Discount %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  onKeyDown={onEnter}
                />
              </div>
              <div className="space-y-1.5 col-span-2 md:col-span-4 lg:col-span-1">
                <Label className="text-xs sm:text-sm">Total</Label>
                <Input
                  value={lineTotal.toFixed(2)}
                  disabled
                  className="font-bold bg-muted text-right lg:text-left"
                />
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="flex-row gap-2 sm:justify-end">
          <Button
            variant="outline"
            className="flex-1 sm:flex-none"
            onClick={() => onOpenChange(false)}
            disabled={processing}
          >
            Cancel
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={submit} disabled={!canSave}>
            {processing ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

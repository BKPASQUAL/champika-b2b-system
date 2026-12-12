// app/dashboard/office/distribution/orders/_components/ItemChanges.tsx
// "Changed / Removed Items" log for the order workflow pages (Processing and
// Checking, in Admin, Distribution, Orange and Sierra). Rows come from
// GET /api/orders/[id] → itemChanges (logged by PATCH update_items), and each
// one can be restored back into the order.
"use client";

import React, { useState } from "react";
import { History, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export interface ItemChange {
  id: string;
  historyId: string;
  index: number;
  type: "added" | "removed" | "changed" | "return_removed" | "return_changed";
  productId?: string;
  orderItemId?: string;
  returnId?: string;
  productName: string;
  sku: string;
  unit: string;
  returnType?: string;
  price?: number;
  /** Unit price before the change (logged when only the price was edited too) */
  oldPrice?: number;
  oldTotal?: number;
  oldDiscount?: number;
  newDiscount?: number;
  oldQty: number;
  newQty: number;
  oldFree: number;
  newFree: number;
  changedAt: string;
  changedBy: string;
  restoredAt?: string;
  restoredByName?: string | null;
}

/**
 * Works out the update_items payload that puts a change back.
 * Removed item → added back with its old qty; changed qty → set back;
 * added item → taken out again.
 * Returns null when there is nothing left to undo.
 */
export function buildRestore(
  c: ItemChange,
  items: any[],
  returnsList: any[],
  deletedItemIds: string[]
): { items: any[]; returnsList: any[]; newItems: any[]; deletedItemIds: string[] } | null {
  if (c.type === "added") {
    const line = items.find((i) => i.id === c.orderItemId);
    if (!line) return null;
    return {
      items: items.filter((i) => i.id !== line.id),
      returnsList,
      newItems: [],
      deletedItemIds: [...deletedItemIds, line.id],
    };
  }
  if (c.type === "removed" || c.type === "changed") {
    const existing =
      items.find((i) => i.id === c.orderItemId) ||
      // older log entries have no line id: match the qty change by product
      (!c.orderItemId && c.type === "changed"
        ? items.find((i) => i.productId === c.productId)
        : undefined);
    if (existing) {
      const discountPercent = c.oldDiscount ?? existing.discountPercent ?? 0;
      const oldPrice = c.type === "changed" && c.oldPrice != null ? c.oldPrice : existing.price;
      const gross = oldPrice * c.oldQty;
      const total = c.oldTotal || gross - (gross * discountPercent) / 100;
      return {
        items: items.map((i) =>
          i.id === existing.id
            ? {
                ...i,
                qty: c.oldQty,
                free: c.oldFree,
                price: oldPrice,
                discountPercent,
                discountAmount: Math.max(0, gross - total),
                total,
              }
            : i
        ),
        returnsList,
        newItems: [],
        deletedItemIds,
      };
    }
    return {
      items,
      returnsList,
      deletedItemIds,
      newItems: [
        {
          productId: c.productId,
          qty: c.oldQty,
          free: c.oldFree || 0,
          price: c.price || 0,
          discountPercent: c.oldDiscount || 0,
          discountAmount: Math.max(
            0,
            (c.price || 0) * c.oldQty - (c.oldTotal || (c.price || 0) * c.oldQty)
          ),
          total: c.oldTotal || (c.price || 0) * c.oldQty,
        },
      ],
    };
  }

  const existing =
    returnsList.find((r) => r.id === c.returnId) ||
    (!c.returnId && c.type === "return_changed"
      ? returnsList.find((r) => r.productId === c.productId)
      : undefined);
  return {
    items,
    newItems: [],
    deletedItemIds,
    returnsList: existing
      ? returnsList.map((r) => (r.id === existing.id ? { ...r, quantity: c.oldQty } : r))
      : [
          ...returnsList,
          {
            id: `new-${Date.now()}`,
            isNew: true,
            productId: c.productId,
            productName: c.productName,
            sku: c.sku,
            unit: c.unit,
            quantity: c.oldQty,
            returnType: c.returnType || "Exchange",
            price: c.price || 0,
          },
        ],
  };
}

/** "Are you sure you want to remove …?" popup used by the item tables. */
export function RemoveItemDialog({
  target,
  isEditing,
  onCancel,
  onConfirm,
}: {
  target: { name: string } | null;
  isEditing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={!!target} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-red-600">
            <Trash2 className="h-5 w-5" />
            Remove Item?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to remove{" "}
            <strong className="text-slate-900">{target?.name}</strong> from this order?
            {isEditing
              ? " It will be removed when you save the changes."
              : " This updates the order and invoice amount right away."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-red-600 hover:bg-red-700">
            Yes, Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const TYPE_LABEL: Record<ItemChange["type"], string> = {
  added: "Added",
  removed: "Removed",
  changed: "Qty Changed",
  return_removed: "Return Removed",
  return_changed: "Return Changed",
};

export function ItemChangesCard({
  changes,
  isEditing,
  processing,
  onRestore,
}: {
  changes: ItemChange[] | undefined;
  isEditing: boolean;
  processing: boolean;
  onRestore: (c: ItemChange) => void;
}) {
  const [restoreTarget, setRestoreTarget] = useState<ItemChange | null>(null);

  if (!changes || changes.length === 0) return null;

  const kindOf = (c: ItemChange) => ({
    removed: c.type === "removed" || c.type === "return_removed",
    isReturn: c.type === "return_removed" || c.type === "return_changed",
    added: c.type === "added",
  });

  // "Changed" rows: name what actually changed
  const priceChanged = (c: ItemChange) =>
    c.type === "changed" && c.oldPrice != null && Math.abs((c.oldPrice || 0) - (c.price || 0)) > 0.005;
  const changedLabel = (c: ItemChange) => {
    if (c.type !== "changed") return TYPE_LABEL[c.type];
    if (c.oldQty !== c.newQty || c.oldFree !== c.newFree) return "Qty Changed";
    if (priceChanged(c)) return "Price Changed";
    if (Math.abs((c.oldDiscount ?? 0) - (c.newDiscount ?? 0)) > 0.01) return "Disc Changed";
    return "Changed";
  };

  const typeBadge = (c: ItemChange) => {
    const { removed, added } = kindOf(c);
    return (
      <span
        className={cn(
          "text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider whitespace-nowrap",
          removed
            ? "bg-red-50 text-red-700 border-red-200"
            : added
            ? "bg-blue-50 text-blue-700 border-blue-200"
            : "bg-amber-50 text-amber-700 border-amber-200"
        )}
      >
        {changedLabel(c)}
      </span>
    );
  };

  const discountNote = (c: ItemChange) => (
    <>
      {priceChanged(c) && (
        <div className="text-[10px] mt-1 whitespace-nowrap">
          <span className="text-slate-400 line-through">Rs {(c.oldPrice || 0).toFixed(2)}</span>
          <span className="mx-1 text-slate-400">→</span>
          <span className="font-bold text-blue-700">Rs {(c.price || 0).toFixed(2)}</span>
        </div>
      )}
      {discountOnly(c)}
    </>
  );

  const discountOnly = (c: ItemChange) => {
    const od = c.oldDiscount ?? 0;
    const nd = c.newDiscount ?? 0;
    if (c.type === "added" && nd > 0)
      return <div className="text-[10px] text-orange-700 mt-1">Disc {nd}%</div>;
    if (c.type === "changed" && Math.abs(od - nd) > 0.01)
      return (
        <div className="text-[10px] mt-1 whitespace-nowrap">
          <span className="text-slate-400 line-through">Disc {od}%</span>
          <span className="mx-1 text-slate-400">→</span>
          <span className="font-bold text-orange-700">{nd}%</span>
        </div>
      );
    if (c.type === "removed" && od > 0)
      return <div className="text-[10px] text-slate-500 mt-1">Had disc {od}%</div>;
    return null;
  };

  const qtyView = (c: ItemChange) => {
    const { removed } = kindOf(c);
    return (
      <>
        <span className={cn(c.oldQty !== c.newQty && "text-slate-400 line-through")}>{c.oldQty}</span>
        {c.oldQty !== c.newQty && (
          <>
            <span className="mx-1 text-slate-400">→</span>
            <span className={cn("font-bold", removed ? "text-red-600" : "text-slate-900")}>{c.newQty}</span>
          </>
        )}
        {c.unit && <span className="text-[10px] text-muted-foreground ml-1">{c.unit}</span>}
      </>
    );
  };

  const hasFree = (c: ItemChange) => !kindOf(c).isReturn && !(c.oldFree === 0 && c.newFree === 0);

  const freeView = (c: ItemChange) =>
    !hasFree(c) ? (
      <span className="text-slate-300">-</span>
    ) : c.oldFree === c.newFree ? (
      <span>{c.oldFree}</span>
    ) : (
      <>
        <span className="text-slate-400 line-through">{c.oldFree}</span>
        <span className="mx-1 text-slate-400">→</span>
        <span className="font-bold text-green-700">{c.newFree}</span>
      </>
    );

  const actionView = (c: ItemChange, compact = false) => {
    const { added } = kindOf(c);
    return c.restoredAt ? (
      <div className={cn("flex flex-col gap-0.5", compact ? "items-end" : "items-center")}>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider bg-green-50 text-green-700 border-green-200 whitespace-nowrap">
          {added ? "Undone" : "Restored"}
        </span>
        <span className="text-[10px] text-muted-foreground whitespace-nowrap">
          {c.restoredByName} · {new Date(c.restoredAt).toLocaleDateString()}
        </span>
      </div>
    ) : (
      <Button
        variant="outline"
        size="sm"
        className={cn(
          "text-xs border-green-200 text-green-700 hover:bg-green-50 hover:text-green-800",
          compact ? "h-9 px-3" : "h-8"
        )}
        disabled={processing || isEditing || !c.productId}
        title={
          isEditing
            ? "Save or cancel your edits first"
            : !c.productId
            ? "Product not found"
            : added
            ? "Take this added item out again"
            : "Put this item back as it was"
        }
        onClick={() => setRestoreTarget(c)}
      >
        <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
        {added ? "Undo" : "Restore"}
      </Button>
    );
  };

  const productName = (c: ItemChange, cls: string) => {
    const { removed, isReturn } = kindOf(c);
    return (
      <>
        <div
          className={cn(
            "font-semibold",
            cls,
            removed ? "text-red-700 line-through decoration-red-300" : "text-slate-900"
          )}
        >
          {c.productName}
        </div>
        <div className="text-[10px] font-mono text-muted-foreground">
          {c.sku}
          {isReturn && c.returnType ? ` · ${c.returnType} return` : ""}
        </div>
      </>
    );
  };

  return (
    <>
      <Card className="mt-4 sm:mt-6 gap-3 py-4 sm:gap-6 sm:py-6 border-l-4 border-l-red-400">
        <CardHeader className="px-4 pb-1 sm:px-6 sm:pb-3">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <History className="w-5 h-5 text-red-500" />
            Changed / Removed Items
            <Badge variant="secondary" className="ml-1">
              {changes.length}
            </Badge>
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Items added to or removed from this order, or whose quantity was changed.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile: change cards */}
          <div className="divide-y border-t md:hidden">
            {changes.map((c) => {
              const { removed } = kindOf(c);
              return (
                <div
                  key={c.id}
                  className={cn(
                    "px-3 py-3",
                    removed && !c.restoredAt && "bg-red-50/40",
                    c.restoredAt && "opacity-70"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 break-words">{productName(c, "text-sm leading-snug")}</div>
                    <div className="shrink-0 text-right">
                      {typeBadge(c)}
                      {discountNote(c)}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-sm">
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Qty</div>
                        <div className="whitespace-nowrap">{qtyView(c)}</div>
                      </div>
                      {hasFree(c) && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Free</div>
                          <div className="whitespace-nowrap">{freeView(c)}</div>
                        </div>
                      )}
                    </div>
                    {actionView(c, true)}
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted-foreground">
                    {c.changedBy} · {new Date(c.changedAt).toLocaleString()}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/50">
                  <TableHead>Product</TableHead>
                  <TableHead className="text-center">Change</TableHead>
                  <TableHead className="text-center">Qty</TableHead>
                  <TableHead className="text-center">Free</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead className="text-right">When</TableHead>
                  <TableHead className="text-center pr-4 w-[120px]">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {changes.map((c) => {
                  const { removed } = kindOf(c);
                  return (
                    <TableRow
                      key={c.id}
                      className={cn(
                        removed && !c.restoredAt && "bg-red-50/40",
                        c.restoredAt && "opacity-70"
                      )}
                    >
                      <TableCell>{productName(c, "text-xs sm:text-sm")}</TableCell>
                      <TableCell className="text-center">
                        {typeBadge(c)}
                        {discountNote(c)}
                      </TableCell>
                      <TableCell className="text-center text-xs sm:text-sm whitespace-nowrap">{qtyView(c)}</TableCell>
                      <TableCell className="text-center text-xs sm:text-sm whitespace-nowrap">{freeView(c)}</TableCell>
                      <TableCell className="text-xs sm:text-sm text-slate-700">{c.changedBy}</TableCell>
                      <TableCell className="text-right text-[11px] text-muted-foreground whitespace-nowrap">
                        {new Date(c.changedAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-center pr-4">{actionView(c)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <AlertDialog
        open={!!restoreTarget}
        onOpenChange={(open) => !open && setRestoreTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-green-700">
              <RotateCcw className="h-5 w-5" />
              {restoreTarget?.type === "added" ? "Undo Added Item?" : "Restore Item?"}
            </AlertDialogTitle>
            {restoreTarget?.type === "added" ? (
              <AlertDialogDescription>
                Are you sure you want to take{" "}
                <strong className="text-slate-900">{restoreTarget?.productName}</strong> (
                {restoreTarget?.newQty} {restoreTarget?.unit}
                {(restoreTarget?.newFree || 0) > 0 ? ` + ${restoreTarget?.newFree} free` : ""}) out
                of this order? This updates the stock and invoice amount right away.
              </AlertDialogDescription>
            ) : (
            <AlertDialogDescription>
              Are you sure you want to restore{" "}
              <strong className="text-slate-900">{restoreTarget?.productName}</strong>
              {restoreTarget?.type === "removed" || restoreTarget?.type === "return_removed"
                ? " back into this order"
                : " to its previous quantity"}{" "}
              (
              <strong className="text-slate-900">
                {restoreTarget?.oldQty} {restoreTarget?.unit}
                {(restoreTarget?.oldFree || 0) > 0 ? ` + ${restoreTarget?.oldFree} free` : ""}
              </strong>
              )? This updates the stock and invoice amount right away.
            </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const c = restoreTarget;
                setRestoreTarget(null);
                if (c) onRestore(c);
              }}
              className="bg-green-600 hover:bg-green-700"
            >
              {restoreTarget?.type === "added" ? "Yes, Undo" : "Yes, Restore"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

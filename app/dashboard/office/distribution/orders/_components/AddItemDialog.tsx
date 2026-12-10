// app/dashboard/office/distribution/orders/_components/AddItemDialog.tsx
// "Add New Item" popup for the Processing and Checking pages. Lists the same
// products as the order edit page: the rep's location stock, or every active
// product when the out-of-stock invoice override is on.
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronsUpDown, Loader2, PackagePlus, Search, X } from "lucide-react";
import { smartScore } from "@/lib/smart-search";
import { ensureProductSearchMeta, getProductSearchMeta } from "@/lib/product-search-meta";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MrpDiscountInput } from "@/components/ui/mrp-discount-input";
import { BUSINESS_IDS } from "@/app/config/business-constants";

// Agency orders may only take that agency's own supplier products
// (same rule as the Orange / Sierra / Wireman invoice pages).
const AGENCY_SUPPLIER: Record<string, string> = {
  [BUSINESS_IDS.ORANGE_AGENCY]: "Orange",
  [BUSINESS_IDS.SIERRA_AGENCY]: "Sierra",
  [BUSINESS_IDS.WIREMAN_AGENCY]: "Wireman",
};

interface PickProduct {
  id: string;
  sku: string;
  name: string;
  price: number;
  mrp: number;
  stock: number;
  unit: string;
}

export interface NewOrderItem {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  qty: number;
  free: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
}

export function AddItemDialog({
  open,
  onOpenChange,
  salesRepId,
  businessId,
  existingProductIds,
  processing,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salesRepId: string | null | undefined;
  businessId: string | null | undefined;
  existingProductIds: string[];
  processing: boolean;
  onAdd: (item: NewOrderItem) => void;
}) {
  const [products, setProducts] = useState<PickProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [override, setOverride] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<PickProduct | null>(null);
  const [qty, setQty] = useState("");
  const [free, setFree] = useState("");
  const [price, setPrice] = useState("");
  const [mrp, setMrp] = useState("");
  const [discount, setDiscount] = useState("");
  const qtyRef = useRef<HTMLInputElement>(null);

  // Phones: the product search takes over the popup (search box on top, list
  // below) instead of a floating dropdown that the keyboard pushes around.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const phonePicking = isPhone && pickerOpen;

  // Phone search: best 5 matches first, more on request
  const PHONE_PAGE = 5;
  const [phoneQuery, setPhoneQuery] = useState("");
  const [phoneLimit, setPhoneLimit] = useState(PHONE_PAGE);
  const phoneListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!phonePicking) return;
    setPhoneQuery("");
    setPhoneLimit(PHONE_PAGE);
    ensureProductSearchMeta();
  }, [phonePicking]);
  useEffect(() => {
    setPhoneLimit(PHONE_PAGE);
    if (phoneListRef.current) phoneListRef.current.scrollTop = 0;
  }, [phoneQuery]);

  const phoneResults = useMemo(() => {
    if (!phonePicking) return [];
    const q = phoneQuery.trim();
    const scored = products.map((p, i) => {
      let score = 1;
      if (q) {
        const meta = getProductSearchMeta(`${p.name} ${p.sku}`) || "";
        score = smartScore(q, `${p.name} ${p.sku}`, meta, { allowMissing: !!meta });
      }
      return { p, score, i };
    });
    return scored
      .filter((x) => x.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          Number(b.p.stock > 0) - Number(a.p.stock > 0) ||
          a.i - b.i
      )
      .map((x) => x.p);
  }, [phonePicking, phoneQuery, products]);

  // Load the product list each time the popup opens (stock changes)
  useEffect(() => {
    if (!open) return;
    setPickerOpen(false);
    setSelected(null);
    setQty("");
    setFree("");
    setPrice("");
    setMrp("");
    setDiscount("");

    const load = async () => {
      setLoading(true);
      try {
        const overrideRes = await fetch("/api/settings/invoice-override").catch(() => null);
        let overrideOn = false;
        if (overrideRes?.ok) overrideOn = (await overrideRes.json()).enabled ?? false;
        setOverride(overrideOn);

        const retailRes = await fetch("/api/settings/distribution-retail-items").catch(() => null);
        let allowRetail = false;
        if (retailRes?.ok) allowRetail = (await retailRes.json()).enabled ?? false;

        const agencySupplier = businessId ? AGENCY_SUPPLIER[businessId] || null : null;

        let raw: any[] = [];
        if (agencySupplier && salesRepId) {
          // Agency: the rep's stock of the agency's own products only
          // (override ON also lists the agency's out-of-stock products)
          const res = await fetch(
            `/api/rep/stock?userId=${salesRepId}&supplierLike=${agencySupplier}${overrideOn ? "&includeOutOfStock=true" : ""}`
          );
          if (!res.ok) throw new Error();
          raw = await res.json();
        } else if (overrideOn || !salesRepId) {
          const res = await fetch("/api/products?active=true");
          if (!res.ok) throw new Error();
          raw = await res.json();
        } else {
          const res = await fetch(
            `/api/rep/stock?userId=${salesRepId}${businessId ? `&businessId=${businessId}` : ""}`
          );
          if (!res.ok) throw new Error();
          raw = await res.json();
        }

        // Safety net: never list another supplier's products on an agency order
        if (agencySupplier) {
          const kw = agencySupplier.toLowerCase();
          raw = raw.filter((p: any) =>
            String(p.supplier ?? p.supplier_name ?? p.supplierName ?? "")
              .toLowerCase()
              .includes(kw)
          );
        }

        setProducts(
          raw
            .filter(
              (p: any) =>
                allowRetail ||
                (p.subCategory !== "Retail Exclusive" && !p.retailOnly && !p.retail_only)
            )
            .map((p: any) => ({
              id: p.id,
              sku: p.sku || "N/A",
              name: p.name,
              price: Number(p.sellingPrice ?? p.selling_price ?? 0),
              mrp: Number(p.mrp ?? 0),
              stock: Number(p.stock ?? p.stock_quantity ?? 0),
              unit: p.unitOfMeasure || p.unit_of_measure || p.unit || "unit",
            }))
        );
      } catch {
        toast.error("Failed to load products");
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, salesRepId, businessId]);

  const pick = (p: PickProduct) => {
    if (existingProductIds.includes(p.id)) {
      toast.warning(`${p.name} is already in this order. Edit its quantity instead.`);
      return;
    }
    setSelected(p);
    setPrice(String(p.price));
    setMrp(p.mrp ? String(p.mrp) : "");
    setPickerOpen(false);
    setTimeout(() => qtyRef.current?.focus(), 100);
  };

  const qtyNum = Math.max(0, parseInt(qty) || 0);
  const freeNum = Math.max(0, parseInt(free) || 0);
  const priceNum = Math.max(0, parseFloat(price) || 0);
  const discNum = Math.min(100, Math.max(0, parseFloat(discount) || 0));
  const gross = priceNum * qtyNum;
  const discAmount = (gross * discNum) / 100;
  const lineTotal = gross - discAmount;
  const overStock = !!selected && !override && qtyNum + freeNum > selected.stock;
  const canAdd = !!selected && qtyNum > 0 && !overStock && !processing;

  const onEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") submit();
  };

  const submit = () => {
    if (!selected || !canAdd) return;
    onAdd({
      productId: selected.id,
      name: selected.name,
      sku: selected.sku,
      unit: selected.unit,
      price: priceNum,
      qty: qtyNum,
      free: freeNum,
      discountPercent: discNum,
      discountAmount: discAmount,
      total: lineTotal,
    });
  };

  const productRows = (
    <>
    <CommandEmpty>
      {businessId && AGENCY_SUPPLIER[businessId]
        ? `No ${AGENCY_SUPPLIER[businessId]} products found in this rep's stock.`
        : "No products found in this rep's stock."}
    </CommandEmpty>
    <CommandGroup>
      {products.map((p) => {
        const inOrder = existingProductIds.includes(p.id);
        return (
          <CommandItem
            key={p.id}
            value={`${p.name} ${p.sku}`}
            onSelect={() => pick(p)}
            className={cn(inOrder && "opacity-50")}
          >
            <Check
              className={cn(
                "mr-2 h-4 w-4",
                selected?.id === p.id ? "opacity-100" : "opacity-0"
              )}
            />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="truncate">{p.name}</span>
              <span className="text-[10px] text-muted-foreground font-mono">
                {p.sku} · Rs. {p.price.toFixed(2)}
                {inOrder ? " · already in order" : ""}
              </span>
            </div>
            <span
              className={cn(
                "text-xs ml-2 shrink-0",
                p.stock > 0 ? "text-emerald-700" : "text-red-500"
              )}
            >
              {p.stock} {p.unit}
            </span>
          </CommandItem>
        );
      })}
    </CommandGroup>
    </>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-w-[calc(100%-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 gap-3 sm:gap-4",
          // phones: pin to the top so the keyboard never pushes it around
          "max-sm:top-2 max-sm:translate-y-0",
          phonePicking && "max-sm:flex max-sm:max-h-[calc(100dvh-1rem)] max-sm:flex-col max-sm:overflow-hidden"
        )}
      >
        {phonePicking ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex items-center gap-1 pr-8">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-ml-2 h-9 w-9 shrink-0"
                onClick={() => setPickerOpen(false)}
                aria-label="Back"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <DialogTitle className="text-base">Choose product</DialogTitle>
              <DialogDescription className="sr-only">Search and pick a product to add</DialogDescription>
            </div>
            {/* Search box: stays at the top */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={phoneQuery}
                onChange={(e) => setPhoneQuery(e.target.value)}
                placeholder="Type product name or SKU..."
                className="h-11 pl-9 pr-9 text-base"
                enterKeyHint="search"
              />
              {phoneQuery && (
                <button
                  type="button"
                  onClick={() => setPhoneQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground active:bg-slate-100"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
              <span>
                {phoneQuery.trim()
                  ? `${phoneResults.length} match${phoneResults.length === 1 ? "" : "es"}`
                  : `${products.length} products · type to search`}
              </span>
              {phoneResults.length > 0 && (
                <span>
                  Showing {Math.min(phoneLimit, phoneResults.length)} of {phoneResults.length}
                </span>
              )}
            </div>

            {/* Results */}
            <div ref={phoneListRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pb-1">
              {phoneResults.length === 0 ? (
                <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                  {phoneQuery.trim()
                    ? "No product matches your search."
                    : businessId && AGENCY_SUPPLIER[businessId]
                    ? `No ${AGENCY_SUPPLIER[businessId]} products found in this rep's stock.`
                    : "No products found in this rep's stock."}
                </div>
              ) : (
                <>
                  {phoneResults.slice(0, phoneLimit).map((p) => {
                    const inOrder = existingProductIds.includes(p.id);
                    const out = p.stock <= 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => pick(p)}
                        className={cn(
                          "w-full rounded-lg border bg-white p-3 text-left shadow-xs transition-colors active:bg-blue-50",
                          selected?.id === p.id && "border-blue-400 bg-blue-50/40",
                          (inOrder || (out && !override)) && "opacity-60"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="min-w-0 break-words text-sm font-semibold leading-snug text-slate-900">
                            {p.name}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              out ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"
                            )}
                          >
                            {out ? "Out of stock" : `${p.stock} ${p.unit}`}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">{p.sku}</span>
                          <span className="font-medium text-slate-700">Rs. {p.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                          {inOrder && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">Already in order</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {phoneResults.length > phoneLimit && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 w-full text-sm"
                      onClick={() => setPhoneLimit((n) => n + PHONE_PAGE)}
                    >
                      Show {Math.min(PHONE_PAGE, phoneResults.length - phoneLimit)} more
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
        <>
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <PackagePlus className="h-5 w-5 text-primary" />
            Add New Item
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            The item is added to the order straight away. Stock and the invoice amount
            are updated.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 sm:space-y-4 py-1">
          <div className="space-y-1.5">
            <Label className="text-xs sm:text-sm">Product</Label>
            <Popover open={pickerOpen && !isPhone} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className="w-full justify-between font-normal"
                  disabled={loading}
                >
                  {loading ? (
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading products...
                    </span>
                  ) : selected ? (
                    <span className="truncate">{selected.name}</span>
                  ) : (
                    <span className="text-muted-foreground">Search product...</span>
                  )}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search by name or SKU..." />
                  <CommandList className="max-h-[45dvh] sm:max-h-[300px]">
                    {productRows}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {selected && (
              <p className="text-xs text-muted-foreground">
                {selected.sku} · In stock:{" "}
                <span className={cn(selected.stock > 0 ? "text-emerald-700" : "text-red-500")}>
                  {selected.stock} {selected.unit}
                </span>
              </p>
            )}
          </div>

          {/* Quantity / Free / Unit / Stock */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs sm:text-sm">Quantity</Label>
              <Input
                ref={qtyRef}
                type="number"
                min="1"
                placeholder="Qty"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                onKeyDown={onEnter}
                disabled={!selected}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs sm:text-sm">Free Qty</Label>
              <Input
                type="number"
                min="0"
                placeholder="0"
                value={free}
                onChange={(e) => setFree(e.target.value)}
                onKeyDown={onEnter}
                disabled={!selected}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs sm:text-sm">Unit</Label>
              <Input value={selected?.unit || "-"} disabled className="bg-muted" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs sm:text-sm">Stock</Label>
              <Input
                value={selected ? String(selected.stock) : "-"}
                disabled
                className={cn(
                  "bg-muted",
                  selected && !override && selected.stock < 10 && "text-destructive font-bold",
                  selected && override && selected.stock <= 0 && "text-orange-600 font-bold"
                )}
              />
            </div>
          </div>

          {/* MRP / MRP Disc % / Unit Price / Discount % / Total */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs sm:text-sm">MRP</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                onKeyDown={onEnter}
                disabled={!selected}
              />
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
                placeholder="0.00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                onKeyDown={onEnter}
                disabled={!selected}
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
                disabled={!selected}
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

          {overStock && (
            <p className="text-xs text-red-600">
              Only {selected?.stock} {selected?.unit} in stock (qty + free).
            </p>
          )}
        </div>

        <DialogFooter className="flex-row gap-2 sm:justify-end">
          <Button
            variant="outline"
            className="flex-1 sm:flex-none"
            onClick={() => onOpenChange(false)}
            disabled={processing}
          >
            Cancel
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={submit} disabled={!canAdd}>
            {processing ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <PackagePlus className="w-4 h-4 mr-2" />
            )}
            Add Item
          </Button>
        </DialogFooter>
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchableDropdown } from "@/components/ui/searchable-dropdown";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { CURRENCY_LABEL, rateOf, type Currency, type Rates } from "@/lib/import-costing";
import { Field, inputClass, rs } from "../_lib";

export type ItemInput = {
  id?: string; supplierId: string | null; productId: string | null; itemName: string; quantity: number;
  currency: Currency; unitPrice: number; cbm: number; sellingPrice: number | null;
};
type Product = { id: string; name: string; sku: string; sellingPrice: number; cost: number; stock: number };
type Supplier = { id: string; name: string; currency: Currency; isActive: boolean };

const blank = { supplierId: "", productId: "", itemName: "", quantity: "", currency: "CNY" as Currency, unitPrice: "", cbm: "", sellingPrice: "" };

/** Add or change one item of a shipment. */
export function ItemDialog({
  open, item, rates, received, onClose, onSave,
}: {
  open: boolean;
  item: ItemInput | null;
  rates: Rates;
  /** Stock is already in Distribution: quantity and product are locked */
  received: boolean;
  onClose: () => void;
  /** Returns true when saved */
  onSave: (i: ItemInput) => Promise<boolean>;
}) {
  const { data: products } = useCachedFetch<Product[]>(open ? "/api/imports/products" : "", []);
  const { data: suppliers } = useCachedFetch<Supplier[]>(open ? "/api/imports/suppliers" : "", []);
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF(
      item
        ? {
            supplierId: item.supplierId ?? "", productId: item.productId ?? "", itemName: item.itemName, quantity: String(item.quantity),
            currency: item.currency, unitPrice: String(item.unitPrice || ""), cbm: String(item.cbm || ""), sellingPrice: String(item.sellingPrice ?? ""),
          }
        : blank,
    );
    // Only when the dialog opens for an item, so a background refresh keeps what is typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const options = useMemo(
    () => products.map((p) => ({ id: p.id, name: p.name, info: `${p.sku} · stock ${p.stock} · cost ${rs(p.cost, 2)} · sells ${rs(p.sellingPrice, 2)}` })),
    [products],
  );
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const product = products.find((p) => p.id === f.productId);
  const priceLkr = (Number(f.unitPrice) || 0) * rateOf(f.currency, rates);

  const submit = async (again: boolean) => {
    setSaving(true);
    const ok = await onSave({
      id: item?.id, supplierId: f.supplierId || null, productId: f.productId || null,
      itemName: (f.itemName || product?.name || "").trim(), quantity: Number(f.quantity) || 0, currency: f.currency,
      unitPrice: Number(f.unitPrice) || 0, cbm: Number(f.cbm) || 0, sellingPrice: Number(f.sellingPrice) || null,
    });
    setSaving(false);
    if (!ok) return;
    if (again) setF({ ...blank, supplierId: f.supplierId, currency: f.currency }); // next item, same supplier
    else onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Edit item" : "Add item"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Distribution product" className="sm:col-span-2">
              <SearchableDropdown
                options={options}
                value={f.productId}
                disabled={received}
                placeholder="Search China products…"
                onChange={(id) => {
                  const p = products.find((x) => x.id === id);
                  setF((x) => ({ ...x, productId: id, itemName: p?.name ?? x.itemName }));
                }}
              />
              {f.productId && !received && (
                <button type="button" className="text-xs text-indigo-600 hover:underline" onClick={() => setF((x) => ({ ...x, productId: "" }))}>
                  Remove product link
                </button>
              )}
            </Field>
            <Field label="Item name *" className="sm:col-span-2">
              <input className={inputClass} required disabled={received} value={f.itemName} onChange={set("itemName")} />
              {!f.productId && (
                <p className="text-xs text-muted-foreground">
                  New item? Type its name now. Before receiving, create it in Distribution products with supplier China and choose it here.
                </p>
              )}
            </Field>
            <Field label="China supplier">
              <select
                className={inputClass}
                value={f.supplierId}
                onChange={(e) => {
                  const s = suppliers.find((x) => x.id === e.target.value);
                  setF((x) => ({ ...x, supplierId: e.target.value, ...(s && !x.unitPrice && { currency: s.currency }) }));
                }}
              >
                <option value="">Not set</option>
                {suppliers.filter((s) => s.isActive || s.id === f.supplierId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Quantity (pcs) *">
              <input type="number" min="1" step="1" required disabled={received} className={inputClass} value={f.quantity} onChange={set("quantity")} />
            </Field>
            <Field label="Supplier price for 1">
              <div className="flex gap-2">
                <select className={`${inputClass} w-24`} aria-label="Currency" value={f.currency} onChange={(e) => setF((x) => ({ ...x, currency: e.target.value as Currency }))}>
                  {(["CNY", "USD", "LKR"] as Currency[]).map((c) => <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>)}
                </select>
                <input type="number" min="0" step="any" aria-label="Price" className={inputClass} value={f.unitPrice} onChange={set("unitPrice")} />
              </div>
              {f.currency !== "LKR" && priceLkr > 0 && <p className="text-xs text-muted-foreground">= {rs(priceLkr, 2)} before freight and duty</p>}
            </Field>
            <Field label="Total volume of this item (CBM)">
              <input type="number" min="0" step="any" className={inputClass} value={f.cbm} onChange={set("cbm")} />
            </Field>
            <Field label="New selling price (Rs)">
              <input
                type="number" min="0" step="any" disabled={received} className={inputClass} value={f.sellingPrice} onChange={set("sellingPrice")}
                placeholder={product ? `Keep ${product.sellingPrice}` : "Keep current price"}
              />
              <p className="text-xs text-muted-foreground">
                {received ? "Change prices in Distribution products." : "Set in Distribution when the shipment is received."}
              </p>
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Close</Button>
            {!item && (
              <Button
                type="button" variant="outline" disabled={saving}
                onClick={(e) => { if (e.currentTarget.form?.reportValidity()) submit(true); }}
              >
                Save &amp; add another
              </Button>
            )}
            <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

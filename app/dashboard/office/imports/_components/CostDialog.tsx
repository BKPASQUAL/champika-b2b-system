"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COST_TYPES, CURRENCY_LABEL, type Currency, type SplitBy } from "@/lib/import-costing";
import { Field, inputClass } from "../_lib";

export type CostInput = { costType: string; description: string; currency: Currency; amount: number; splitBy: SplitBy };
export const SPLIT_LABEL: Record<SplitBy, string> = { value: "Item value", cbm: "Volume (CBM)", qty: "Quantity" };

const blank = { costType: COST_TYPES[0], description: "", currency: "LKR" as Currency, amount: "", splitBy: "cbm" as SplitBy };

/** Add or change one cost of a shipment (freight, duty…). */
export function CostDialog({
  open, cost, onClose, onSave,
}: {
  open: boolean;
  cost: CostInput | null;
  onClose: () => void;
  onSave: (c: CostInput) => Promise<boolean>;
}) {
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setF(cost ? { ...cost, amount: String(cost.amount) } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSave({ ...f, amount: Number(f.amount) || 0 });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{cost ? "Edit cost" : "Add cost"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <Field label="Type">
            <select
              className={inputClass}
              value={f.costType}
              onChange={(e) => {
                const costType = e.target.value;
                // Freight and transport follow volume; duty, bank and the rest follow value
                setF((x) => ({ ...x, costType, splitBy: /freight|transport|port/i.test(costType) ? "cbm" : "value" }));
              }}
            >
              {COST_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Amount *">
            <div className="flex gap-2">
              <select className={`${inputClass} w-24`} aria-label="Currency" value={f.currency} onChange={(e) => setF((x) => ({ ...x, currency: e.target.value as Currency }))}>
                {(["LKR", "USD", "CNY"] as Currency[]).map((c) => <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>)}
              </select>
              <input
                type="number" min="0" step="any" required aria-label="Amount" className={inputClass} value={f.amount}
                onChange={(e) => setF((x) => ({ ...x, amount: e.target.value }))}
              />
            </div>
          </Field>
          <Field label="Share over the items by">
            <select className={inputClass} value={f.splitBy} onChange={(e) => setF((x) => ({ ...x, splitBy: e.target.value as SplitBy }))}>
              {(Object.keys(SPLIT_LABEL) as SplitBy[]).map((s) => <option key={s} value={s}>{SPLIT_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field label="Note">
            <input className={inputClass} value={f.description} onChange={(e) => setF((x) => ({ ...x, description: e.target.value }))} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

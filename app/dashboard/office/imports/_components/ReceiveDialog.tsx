"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { landedCosts, type CostingCost, type CostingItem, type Rates } from "@/lib/import-costing";
import { Field, inputClass, qty, rs, send, today } from "../_lib";

type Item = CostingItem & { id: string; itemName: string; productId: string | null };

/** Check arrived quantities, then add the shipment to Distribution stock. */
export function ReceiveDialog({
  open, shipmentId, shipmentNo, items, costs, rates, onClose, onDone,
}: {
  open: boolean;
  shipmentId: string;
  shipmentNo: string;
  items: Item[];
  costs: CostingCost[];
  rates: Rates;
  onClose: () => void;
  onDone: () => void;
}) {
  const [date, setDate] = useState(today());
  const [got, setGot] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setDate(today());
    setGot(Object.fromEntries(items.map((i) => [i.id, String(i.quantity)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const units = (i: Item) => Number(got[i.id] ?? i.quantity) || 0;
  const landed = landedCosts(items.map((i) => ({ ...i, receivedQuantity: units(i) })), costs, rates);
  const unlinked = items.filter((i) => !i.productId && units(i) > 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const r = await send(`shipments/${shipmentId}/receive`, "POST", {
      arrivalDate: date, items: items.map((i) => ({ id: i.id, receivedQuantity: units(i) })),
    });
    setSaving(false);
    if (r) onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Receive {shipmentNo} into stock</DialogTitle>
          <DialogDescription>
            Adds these quantities to Distribution stock as a paid bill from supplier “China”. Quantities cannot be changed here afterwards.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <Field label="Arrival date" className="max-w-48">
            <input type="date" required max={today()} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="divide-y rounded-lg border">
            {items.map((i, n) => (
              <div key={i.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{i.itemName}</p>
                  <p className="text-xs text-muted-foreground">
                    Ordered {qty(i.quantity)} · cost {rs(landed.lines[n].landedUnit, 2)} each
                    {!i.productId && <span className="text-red-600"> · no Distribution product</span>}
                  </p>
                </div>
                <input
                  type="number" min="0" step="1" required aria-label={`Received quantity of ${i.itemName}`}
                  className={`${inputClass} w-28 text-right`} value={got[i.id] ?? ""}
                  onChange={(e) => setGot((x) => ({ ...x, [i.id]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <p className="text-sm">Total landed cost: <b>{rs(landed.landedTotal)}</b></p>
          {unlinked.length > 0 && (
            <p className="text-sm text-red-600">Choose a Distribution product for {unlinked.length} item(s) first.</p>
          )}
          {landed.cbmMissing && (
            <p className="text-sm text-amber-700">Some items have no CBM, so they get no share of the costs split by volume.</p>
          )}
          {landed.missingRates.length > 0 && <p className="text-sm text-red-600">Enter the exchange rate in the shipment details first.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving || unlinked.length > 0 || landed.missingRates.length > 0} className="bg-green-600 hover:bg-green-700">
              {saving ? "Adding to stock…" : "Receive into stock"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

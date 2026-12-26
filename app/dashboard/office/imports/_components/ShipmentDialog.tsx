"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, inputClass, monthLabel, monthOptions, send, STATUS_LABEL } from "../_lib";

export type ShipmentHead = {
  id: string; shipmentNo: string; name: string; status: string; plannedDate: string | null; shippedDate: string | null;
  etaDate: string | null; containerNo: string; forwarder: string; rateCny: number; rateUsd: number; notes: string;
  receivedPurchaseId: string | null;
};

/** Create a shipment, or change its details. */
export function ShipmentDialog({
  open, onClose, onSaved, shipment, suggestedNo = "", lastRates,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
  shipment?: ShipmentHead;
  suggestedNo?: string;
  /** Rates of the newest shipment, as a starting point */
  lastRates?: { rateCny: number; rateUsd: number };
}) {
  const blank = {
    shipmentNo: suggestedNo, name: "", status: "Planned", plannedDate: "", shippedDate: "", etaDate: "", containerNo: "",
    forwarder: "", rateCny: String(lastRates?.rateCny || ""), rateUsd: String(lastRates?.rateUsd || ""), notes: "",
  };
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF(
      shipment
        ? {
            shipmentNo: shipment.shipmentNo, name: shipment.name, status: shipment.status, plannedDate: shipment.plannedDate ?? "",
            shippedDate: shipment.shippedDate ?? "", etaDate: shipment.etaDate ?? "", containerNo: shipment.containerNo,
            forwarder: shipment.forwarder, rateCny: String(shipment.rateCny || ""), rateUsd: String(shipment.rateUsd || ""),
            notes: shipment.notes,
          }
        : blank,
    );
    // Only when the dialog opens: a background refresh must not wipe what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const received = shipment?.status === "Received";
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { status, ...rest } = f;
    const body = {
      ...rest, rateCny: Number(f.rateCny) || 0, rateUsd: Number(f.rateUsd) || 0,
      ...(!received && { status }),
    };
    const r = shipment
      ? await send(`shipments/${shipment.id}`, "PUT", body, "Shipment saved")
      : await send("shipments", "POST", body, "Shipment created");
    setSaving(false);
    if (r) onSaved(shipment?.id ?? r.id);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{shipment ? `Edit ${shipment.shipmentNo}` : "New shipment"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shipment number *">
              <input className={inputClass} required value={f.shipmentNo} onChange={set("shipmentNo")} disabled={!!shipment?.receivedPurchaseId} />
            </Field>
            <Field label="Name (optional)">
              <input className={inputClass} value={f.name} onChange={set("name")} placeholder="e.g. February bulbs & breakers" />
            </Field>
            <Field label="Planned shipping month">
              <select className={inputClass} value={f.plannedDate} onChange={set("plannedDate")}>
                <option value="">Not decided</option>
                {monthOptions(f.plannedDate).map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
              </select>
            </Field>
            {!received && (
              <Field label="Status">
                <select className={inputClass} value={f.status} onChange={set("status")}>
                  {["Planned", "Ordered", "Shipped", "Arrived", "Cancelled"].map((s) => (
                    <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Shipped date">
              <input type="date" className={inputClass} value={f.shippedDate} onChange={set("shippedDate")} />
            </Field>
            <Field label="Expected arrival">
              <input type="date" className={inputClass} value={f.etaDate} onChange={set("etaDate")} />
            </Field>
            <Field label="1 RMB = Rs">
              <input type="number" step="any" min="0" className={inputClass} value={f.rateCny} onChange={set("rateCny")} />
            </Field>
            <Field label="1 USD = Rs">
              <input type="number" step="any" min="0" className={inputClass} value={f.rateUsd} onChange={set("rateUsd")} />
            </Field>
            <Field label="Container number">
              <input className={inputClass} value={f.containerNo} onChange={set("containerNo")} />
            </Field>
            <Field label="Forwarder / clearing agent">
              <input className={inputClass} value={f.forwarder} onChange={set("forwarder")} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <textarea className={`${inputClass} h-20 py-2`} value={f.notes} onChange={set("notes")} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

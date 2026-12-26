"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { CURRENCY_LABEL, rateOf, type Currency } from "@/lib/import-costing";
import { dateLabel, Field, inputClass, money, PageState, PageTitle, rs, send, TableCard, tdClass, thClass, today } from "../_lib";

type Payment = {
  id: string; supplierId: string; supplierName: string; shipmentNo: string; paymentDate: string; currency: Currency;
  amount: number; rate: number; reference: string; notes: string;
};
type Supplier = { id: string; name: string; currency: Currency; isActive: boolean };
type Shipment = { id: string; shipmentNo: string; name: string; status: string; rateCny: number; rateUsd: number };
const blank = () => ({ supplierId: "", shipmentId: "", paymentDate: today(), currency: "CNY" as Currency, amount: "", rate: "", reference: "", notes: "" });

export default function ImportPaymentsPage() {
  const { data, loading, error, refetch } = useCachedFetch<Payment[]>("/api/imports/payments", []);
  const { data: suppliers } = useCachedFetch<Supplier[]>("/api/imports/suppliers", []);
  const { data: shipments } = useCachedFetch<Shipment[]>("/api/imports/shipments", []);
  const [supplier, setSupplier] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState(blank);

  if (loading || error) return <PageState loading={loading} error={error} retry={refetch} />;

  const set = (k: keyof ReturnType<typeof blank>) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  /** Start from the shipment's exchange rate when there is one */
  const rateFor = (shipmentId: string, currency: Currency) => {
    const s = shipments.find((x) => x.id === shipmentId);
    return s ? String(rateOf(currency, s) || "") : "";
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await send("payments", "POST", {
      ...f, shipmentId: f.shipmentId || null, amount: Number(f.amount) || 0, rate: f.currency === "LKR" ? 1 : Number(f.rate) || 0,
    }, "Payment saved");
    setSaving(false);
    if (ok) setAdding(false);
  };
  const rows = data.filter((p) => !supplier || p.supplierId === supplier);

  return (
    <div className="space-y-5">
      <PageTitle title="Payments Sent" sub={`Money sent to China suppliers · ${rs(rows.reduce((t, p) => t + p.amount * p.rate, 0))}`}>
        <Button className="bg-indigo-600 hover:bg-indigo-700" disabled={!suppliers.length} onClick={() => { setF(blank()); setAdding(true); }}>
          <Plus className="mr-1 h-4 w-4" />Add payment
        </Button>
      </PageTitle>
      <select className={`${inputClass} max-w-xs`} aria-label="Supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
        <option value="">All suppliers</option>
        {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      {rows.length === 0 ? (
        <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          {suppliers.length ? "No payments yet." : "Add a China supplier first."}
        </p>
      ) : (
        <TableCard>
          <thead className="border-b bg-muted/40">
            <tr>
              <th className={thClass}>Date</th><th className={thClass}>Supplier</th><th className={thClass}>Shipment</th><th className={thClass}>Reference</th>
              <th className={`${thClass} text-right`}>Amount</th><th className={`${thClass} text-right`}>Rate</th><th className={`${thClass} text-right`}>In rupees</th><th />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((p) => (
              <tr key={p.id}>
                <td className={`${tdClass} whitespace-nowrap`}>{dateLabel(p.paymentDate)}</td>
                <td className={`${tdClass} font-medium`}>{p.supplierName}</td>
                <td className={tdClass}>{p.shipmentNo || "-"}</td>
                <td className={tdClass}>{p.reference || "-"}{p.notes && <div className="text-xs text-muted-foreground">{p.notes}</div>}</td>
                <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>{money(p.amount, p.currency)}</td>
                <td className={`${tdClass} text-right tabular-nums`}>{p.currency === "LKR" ? "-" : p.rate}</td>
                <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>{rs(p.amount * p.rate)}</td>
                <td className={`${tdClass} text-right`}>
                  <Button size="icon" variant="ghost" aria-label="Delete payment"
                    onClick={() => confirm(`Delete the payment of ${money(p.amount, p.currency)} to ${p.supplierName}?`) && send(`payments/${p.id}`, "DELETE", undefined, "Payment deleted")}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}

      <Dialog open={adding} onOpenChange={(o) => !o && setAdding(false)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add payment</DialogTitle></DialogHeader>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Field label="Supplier *">
              <select className={inputClass} required value={f.supplierId} onChange={(e) => {
                const currency = suppliers.find((s) => s.id === e.target.value)?.currency ?? f.currency;
                setF((x) => ({ ...x, supplierId: e.target.value, currency, rate: rateFor(x.shipmentId, currency) || (currency === x.currency ? x.rate : "") }));
              }}>
                <option value="">Choose…</option>
                {suppliers.filter((s) => s.isActive).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="For shipment">
              <select className={inputClass} value={f.shipmentId} onChange={(e) => setF((x) => ({ ...x, shipmentId: e.target.value, rate: rateFor(e.target.value, x.currency) || x.rate }))}>
                <option value="">Not for one shipment</option>
                {shipments.filter((s) => s.status !== "Cancelled").map((s) => <option key={s.id} value={s.id}>{[s.shipmentNo, s.name].filter(Boolean).join(" · ")}</option>)}
              </select>
            </Field>
            <Field label="Date *"><input type="date" required className={inputClass} value={f.paymentDate} onChange={set("paymentDate")} /></Field>
            <Field label="Amount *">
              <div className="flex gap-2">
                <select className={`${inputClass} w-24`} aria-label="Currency" value={f.currency} onChange={(e) => {
                  const currency = e.target.value as Currency;
                  setF((x) => ({ ...x, currency, rate: rateFor(x.shipmentId, currency) }));
                }}>
                  {(["CNY", "USD", "LKR"] as Currency[]).map((c) => <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>)}
                </select>
                <input type="number" min="0" step="any" required aria-label="Amount" className={inputClass} value={f.amount} onChange={set("amount")} />
              </div>
            </Field>
            {f.currency !== "LKR" && (
              <Field label={`1 ${CURRENCY_LABEL[f.currency]} = Rs *`}>
                <input type="number" min="0" step="any" required className={inputClass} value={f.rate} onChange={set("rate")} />
              </Field>
            )}
            <Field label="Reference (TT / slip no)"><input className={inputClass} value={f.reference} onChange={set("reference")} /></Field>
            <Field label="Note" className="sm:col-span-2"><input className={inputClass} value={f.notes} onChange={set("notes")} /></Field>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
              <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">{saving ? "Saving…" : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

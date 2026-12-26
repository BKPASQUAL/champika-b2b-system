"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Link2, PackageCheck, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { CURRENCY_LABEL, rateOf } from "@/lib/import-costing";
import type { LoadedShipment } from "@/lib/import-server";
import type { ShipmentProfitReport } from "@/lib/import-profit";
import {
  BASE, dateLabel, money, monthLabel, PageState, pct, profitClass, qty, rs, send, StatusBadge, TableCard, tdClass, thClass,
} from "../../_lib";
import { ShipmentDialog } from "../../_components/ShipmentDialog";
import { ItemDialog, type ItemInput } from "../../_components/ItemDialog";
import { CostDialog, SPLIT_LABEL, type CostInput } from "../../_components/CostDialog";
import { ReceiveDialog } from "../../_components/ReceiveDialog";
import { ProfitTable } from "../../_components/ProfitTable";

type Bill = { id: string; billNo: string; invoiceNo: string; date: string; linked: boolean };
type Detail = LoadedShipment & { outdatedCosts: number; bills: Bill[] };
type OldBill = { id: string; billNo: string; invoiceNo: string; date: string; total: number; items: number };

export default function ShipmentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const url = `/api/imports/shipments/${id}`;
  const { data: s, loading, error, setData } = useCachedFetch<Detail | null>(url, null);
  const [dialog, setDialog] = useState<"edit" | "item" | "cost" | "receive" | "link" | null>(null);
  const [item, setItem] = useState<ItemInput | null>(null);
  const [costIndex, setCostIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const isReceived = s?.status === "Received";
  const profit = useCachedFetch<ShipmentProfitReport | null>(isReceived ? `/api/imports/profit?shipment=${id}` : "", null);
  const oldBills = useCachedFetch<OldBill[]>(dialog === "link" ? "/api/imports/bills" : "", []);

  /** Fresh copy from the server, so the next save never works on an old list */
  const reload = async () => {
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  };

  if (!s) return <PageState loading={loading} error={error ?? "Not found"} retry={() => location.reload()} />;

  const right = `${tdClass} whitespace-nowrap text-right tabular-nums`;
  const open = !isReceived && s.status !== "Receiving" && s.status !== "Cancelled";
  const p = profit.data?.shipments[0];

  const saveItems = async (list: ItemInput[], done: string) => {
    const r = await send(`shipments/${id}/items`, "PUT", list.map((i) => ({
      id: i.id, supplierId: i.supplierId, productId: i.productId, itemName: i.itemName, quantity: i.quantity,
      currency: i.currency, unitPrice: i.unitPrice, cbm: i.cbm, sellingPrice: i.sellingPrice,
    })), done);
    if (r) await reload();
    return !!r;
  };
  const saveCosts = async (list: CostInput[], done: string) => {
    const r = await send(`shipments/${id}/costs`, "PUT", list.map((c) => ({
      costType: c.costType, description: c.description, currency: c.currency, amount: c.amount, splitBy: c.splitBy,
    })), done);
    if (r) await reload();
    return !!r;
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };

  const totals = [
    { label: "Goods", value: rs(s.landed.goodsTotal) },
    { label: "Freight, duty & other", value: rs(s.landed.otherTotal) },
    { label: "Total cost", value: rs(s.landed.landedTotal) },
    ...(p
      ? [
          { label: `Sales (${pct(p.sold, p.received)} sold)`, value: rs(p.sales) },
          { label: "Profit so far", value: rs(p.profit), cls: profitClass(p.profit) },
        ]
      : [{ label: "Volume", value: `${qty(s.landed.totalCbm)} CBM` }]),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" asChild><Link href={`${BASE}/shipments`} aria-label="Back to shipments"><ArrowLeft className="h-4 w-4" /></Link></Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{s.shipmentNo}</h1>
              <StatusBadge status={s.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {[s.name, s.plannedDate && `Planned ${monthLabel(s.plannedDate)}`, s.shippedDate && `Shipped ${dateLabel(s.shippedDate)}`,
                isReceived ? `Arrived ${dateLabel(s.arrivalDate)}` : s.etaDate && `Expected ${dateLabel(s.etaDate)}`,
                s.containerNo && `Container ${s.containerNo}`, s.forwarder].filter(Boolean).join(" · ")}
            </p>
            <p className="text-xs text-muted-foreground">
              1 RMB = {s.rateCny ? `Rs ${s.rateCny}` : "not set"} · 1 USD = {s.rateUsd ? `Rs ${s.rateUsd}` : "not set"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDialog("edit")}><Pencil className="mr-2 h-4 w-4" />Edit details</Button>
          {(isReceived || (open && !s.items.length)) && (
            <Button variant="outline" onClick={() => setDialog("link")}><Link2 className="mr-2 h-4 w-4" />Add old China bill</Button>
          )}
          {open && s.items.length > 0 && (
            <Button className="bg-green-600 hover:bg-green-700" onClick={() => setDialog("receive")}>
              <PackageCheck className="mr-2 h-4 w-4" />Receive into stock
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {totals.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className={`text-lg font-bold tabular-nums ${t.cls ?? ""}`}>{t.value}</p>
          </div>
        ))}
      </div>

      {s.landed.missingRates.length > 0 && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          The {s.landed.missingRates.map((c) => CURRENCY_LABEL[c]).join(" and ")} exchange rate is missing, so the costs below are too low. Add it in Edit details.
        </p>
      )}
      {s.landed.cbmMissing && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Some items have no CBM, so costs shared by volume are not divided correctly yet.
        </p>
      )}
      {s.outdatedCosts > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>The cost of {s.outdatedCosts} item(s) changed after receiving. Update it in Distribution stock and on invoices already made, so profit is right.</span>
          <Button size="sm" disabled={busy} onClick={() => run(async () => {
            if (await send(`shipments/${id}/recost`, "POST", undefined, "Stock cost and profit updated")) await reload();
          })}>
            <RefreshCw className={`mr-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />{busy ? "Updating…" : "Update stock cost"}
          </Button>
        </div>
      )}

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">Items ({s.items.length})</TabsTrigger>
          <TabsTrigger value="costs">Other costs ({s.costs.length})</TabsTrigger>
          {isReceived && <TabsTrigger value="profit">Profit</TabsTrigger>}
        </TabsList>

        <TabsContent value="items" className="space-y-3">
          {open && (
            <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700" onClick={() => { setItem(null); setDialog("item"); }}>
              <Plus className="mr-1 h-4 w-4" />Add item
            </Button>
          )}
          {s.items.length === 0 ? (
            <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
              No items yet. Add items, or add a China bill that is already in Distribution.
            </p>
          ) : (
            <TableCard>
              <thead className="border-b bg-muted/40">
                <tr>
                  <th className={thClass}>Item</th><th className={thClass}>China supplier</th>
                  {["Quantity", "Supplier price", "Cost each", "Selling price", "Margin", "CBM", "Total cost"].map((h) => <th key={h} className={`${thClass} text-right`}>{h}</th>)}
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y">
                {s.items.map((i) => {
                  const sell = (!isReceived && i.sellingPrice) || i.currentSellingPrice;
                  return (
                    <tr key={i.id}>
                      <td className={`${tdClass} min-w-48`}>
                        <span className="font-medium">{i.productName ?? i.itemName}</span>
                        <div className="text-xs text-muted-foreground">{i.sku ?? <span className="text-amber-700">Not linked to a product</span>}</div>
                      </td>
                      <td className={tdClass}>{i.supplierName ?? <span className="text-muted-foreground">Not set</span>}</td>
                      <td className={right}>
                        {qty(i.units)}
                        {i.units !== i.quantity && <div className="text-xs text-red-600">ordered {qty(i.quantity)}</div>}
                      </td>
                      <td className={right}>{money(i.unitPrice, i.currency)}</td>
                      <td className={`${right} font-semibold`}>{rs(i.landedUnit, 2)}</td>
                      <td className={right}>{sell ? rs(sell, 2) : "-"}</td>
                      <td className={`${right} ${profitClass(sell ? sell - i.landedUnit : 0)}`}>{sell ? pct(sell - i.landedUnit, sell) : "-"}</td>
                      <td className={right}>{i.cbm || "-"}</td>
                      <td className={right}>{rs(i.landedTotal)}</td>
                      <td className={`${tdClass} whitespace-nowrap text-right`}>
                        {s.status !== "Receiving" && (
                          <Button size="icon" variant="ghost" aria-label={`Edit ${i.itemName}`} onClick={() => { setItem(i); setDialog("item"); }}><Pencil className="h-4 w-4" /></Button>
                        )}
                        {open && (
                          <Button size="icon" variant="ghost" disabled={busy} aria-label={`Remove ${i.itemName}`}
                            onClick={() => confirm(`Remove ${i.itemName}?`) && run(() => saveItems(s.items.filter((x) => x.id !== i.id), "Item removed"))}>
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </TableCard>
          )}
          {s.bills.length > 0 && (
            <div className="text-sm text-muted-foreground">
              Distribution bills:{" "}
              {s.bills.map((b) => (
                <span key={b.id} className="mr-3 inline-flex items-center gap-1">
                  <b>{b.billNo}</b> ({b.invoiceNo}, {dateLabel(b.date)})
                  {b.linked && (
                    <button className="text-xs text-red-600 hover:underline" disabled={busy}
                      onClick={() => confirm(`Take bill ${b.billNo} out of this shipment? The bill stays in Distribution.`) && run(async () => {
                        if (await send(`shipments/${id}/link-bill`, "DELETE", { purchaseId: b.id }, "Bill taken out")) await reload();
                      })}>
                      remove
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="costs" className="space-y-3">
          {s.status !== "Receiving" && s.status !== "Cancelled" && (
            <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700" onClick={() => { setCostIndex(null); setDialog("cost"); }}>
              <Plus className="mr-1 h-4 w-4" />Add cost
            </Button>
          )}
          {s.costs.length === 0 ? (
            <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
              Add freight, duty, clearing, transport and bank charges. They are shared over the items to give the real cost of each.
            </p>
          ) : (
            <TableCard>
              <thead className="border-b bg-muted/40">
                <tr>
                  <th className={thClass}>Cost</th><th className={thClass}>Shared by</th>
                  <th className={`${thClass} text-right`}>Amount</th><th className={`${thClass} text-right`}>In rupees</th><th />
                </tr>
              </thead>
              <tbody className="divide-y">
                {s.costs.map((c, n) => (
                  <tr key={c.id}>
                    <td className={tdClass}><span className="font-medium">{c.costType}</span>{c.description && <div className="text-xs text-muted-foreground">{c.description}</div>}</td>
                    <td className={tdClass}>{SPLIT_LABEL[c.splitBy]}</td>
                    <td className={right}>{money(c.amount, c.currency)}</td>
                    <td className={right}>{rs(c.amount * rateOf(c.currency, s))}</td>
                    <td className={`${tdClass} whitespace-nowrap text-right`}>
                      <Button size="icon" variant="ghost" aria-label={`Edit ${c.costType}`} onClick={() => { setCostIndex(n); setDialog("cost"); }}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" disabled={busy} aria-label={`Remove ${c.costType}`}
                        onClick={() => confirm(`Remove ${c.costType}?`) && run(() => saveCosts(s.costs.filter((_, x) => x !== n), "Cost removed"))}>
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableCard>
          )}
        </TabsContent>

        {isReceived && (
          <TabsContent value="profit" className="space-y-3">
            {!p ? (
              <PageState loading={profit.loading} error={profit.error} retry={profit.refetch} />
            ) : (
              <>
                {p.soldEarly > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {qty(p.soldEarly)} of the sold units were invoiced before this stock was entered. The system gives them this shipment&apos;s cost.
                  </p>
                )}
                <ProfitTable first="Item" rows={p.lines.map((l, n) => ({
                  ...l, key: `${l.productId}-${n}`, title: l.name, landedTotal: l.landedUnit * l.received,
                  sub: [l.sku, l.suppliers, `cost ${rs(l.landedUnit, 2)}`].filter(Boolean).join(" · "),
                }))} />
              </>
            )}
          </TabsContent>
        )}
      </Tabs>

      {s.notes && <p className="whitespace-pre-wrap rounded-xl border bg-card p-4 text-sm">{s.notes}</p>}
      {(open || s.status === "Cancelled") && (
        <Button variant="ghost" size="sm" className="text-red-600" disabled={busy}
          onClick={() => confirm(`Delete shipment ${s.shipmentNo} with its items and costs?`) && run(async () => {
            if (await send(`shipments/${id}`, "DELETE", undefined, "Shipment deleted")) router.push(`${BASE}/shipments`);
          })}>
          <Trash2 className="mr-2 h-4 w-4" />Delete shipment
        </Button>
      )}

      <ShipmentDialog open={dialog === "edit"} shipment={s} onClose={() => setDialog(null)} onSaved={async () => { await reload(); setDialog(null); }} />
      <ItemDialog
        open={dialog === "item"} item={item} rates={s} received={isReceived} onClose={() => setDialog(null)}
        onSave={(i) => saveItems(i.id ? s.items.map((x) => (x.id === i.id ? i : x)) : [...s.items, i], i.id ? "Item saved" : "Item added")}
      />
      <CostDialog
        open={dialog === "cost"} cost={costIndex === null ? null : s.costs[costIndex] ?? null} onClose={() => setDialog(null)}
        onSave={(c) => saveCosts(costIndex === null ? [...s.costs, c] : s.costs.map((x, n) => (n === costIndex ? c : x)), "Cost saved")}
      />
      <ReceiveDialog
        open={dialog === "receive"} shipmentId={s.id} shipmentNo={s.shipmentNo} items={s.items} costs={s.costs} rates={s}
        onClose={() => setDialog(null)} onDone={async () => { await reload(); setDialog(null); }}
      />
      <Dialog open={dialog === "link"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add old China bill</DialogTitle>
            <DialogDescription>
              Choose a bill already entered in Distribution. Its stock does not change. You can then set the China supplier of each item.
            </DialogDescription>
          </DialogHeader>
          {oldBills.loading || oldBills.error ? (
            <PageState loading={oldBills.loading} error={oldBills.error} retry={oldBills.refetch} />
          ) : oldBills.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Every China bill is already in a shipment.</p>
          ) : (
            <div className="divide-y rounded-lg border">
              {oldBills.data.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div>
                    <p className="text-sm font-medium">{b.billNo} · invoice {b.invoiceNo}</p>
                    <p className="text-xs text-muted-foreground">{dateLabel(b.date)} · {b.items} items · {rs(b.total)}</p>
                  </div>
                  <Button size="sm" disabled={busy} onClick={() => run(async () => {
                    if (await send(`shipments/${id}/link-bill`, "POST", { purchaseId: b.id }, "Bill added")) { await reload(); setDialog(null); }
                  })}>Add</Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

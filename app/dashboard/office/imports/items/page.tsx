"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { smartFilter } from "@/lib/smart-search";
import type { Currency } from "@/lib/import-costing";
import { BASE, dateLabel, inputClass, money, PageState, PageTitle, pct, qty, rs, StatusBadge, TableCard, tdClass, thClass } from "../_lib";

type Row = {
  id: string; name: string; sku: string; supplierName: string; shipmentId: string; shipmentNo: string; status: string; date: string | null;
  quantity: number; currency: Currency; unitPrice: number; landedUnit: number; sellingPrice: number;
};
const LIMIT = 200;

export default function ImportItemsPage() {
  const { data, loading, error, refetch } = useCachedFetch<Row[]>("/api/imports/items", []);
  const [search, setSearch] = useState("");
  const rows = useMemo(
    () => (search.trim() ? smartFilter(data, search, (r) => ({ primary: `${r.name} ${r.sku}`, secondary: `${r.supplierName} ${r.shipmentNo}` })) : data),
    [data, search],
  );
  if (loading || error) return <PageState loading={loading} error={error} retry={refetch} />;
  const right = `${tdClass} whitespace-nowrap text-right tabular-nums`;

  return (
    <div className="space-y-5">
      <PageTitle title="Find Item" sub="See which shipment and supplier an item came from, and what it cost each time" />
      <input autoFocus className={`${inputClass} max-w-md`} placeholder="Search item, code, supplier or shipment…" value={search} onChange={(e) => setSearch(e.target.value)} />
      {rows.length === 0 ? (
        <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">No items found.</p>
      ) : (
        <TableCard>
          <thead className="border-b bg-muted/40">
            <tr>
              <th className={thClass}>Item</th><th className={thClass}>Shipment</th><th className={thClass}>China supplier</th>
              {["Quantity", "Supplier price", "Cost each", "Selling price", "Margin"].map((h) => <th key={h} className={`${thClass} text-right`}>{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.slice(0, LIMIT).map((r) => (
              <tr key={r.id}>
                <td className={`${tdClass} min-w-48`}><span className="font-medium">{r.name}</span><div className="text-xs text-muted-foreground">{r.sku}</div></td>
                <td className={`${tdClass} whitespace-nowrap`}>
                  <Link href={`${BASE}/shipments/${r.shipmentId}`} className="font-medium text-indigo-700 hover:underline">{r.shipmentNo}</Link>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">{dateLabel(r.date)} <StatusBadge status={r.status} /></div>
                </td>
                <td className={tdClass}>{r.supplierName || "-"}</td>
                <td className={right}>{qty(r.quantity)}</td>
                <td className={right}>{money(r.unitPrice, r.currency)}</td>
                <td className={`${right} font-semibold`}>{rs(r.landedUnit, 2)}</td>
                <td className={right}>{r.sellingPrice ? rs(r.sellingPrice, 2) : "-"}</td>
                <td className={right}>{r.sellingPrice ? pct(r.sellingPrice - r.landedUnit, r.sellingPrice) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
      {rows.length > LIMIT && <p className="text-sm text-muted-foreground">Showing the first {LIMIT} of {rows.length}. Search to find the rest.</p>}
    </div>
  );
}

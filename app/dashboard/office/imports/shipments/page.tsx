"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import {
  BASE, dateLabel, inputClass, monthLabel, PageState, PageTitle, qty, rs, STATUS_LABEL, StatusBadge, TableCard, tdClass, thClass, today,
} from "../_lib";
import { ShipmentDialog, type ShipmentHead } from "../_components/ShipmentDialog";

export type ShipmentListRow = ShipmentHead & {
  arrivalDate: string | null; itemCount: number; units: number; suppliers: string[]; totalCbm: number; landedTotal: number; missingRates: string[];
};

const STATUSES = ["Planned", "Ordered", "Shipped", "Arrived", "Received", "Cancelled"];

export default function ShipmentsPage() {
  const router = useRouter();
  const { data, loading, error, refetch } = useCachedFetch<ShipmentListRow[]>("/api/imports/shipments", []);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  const suggestedNo = useMemo(() => {
    const prefix = `CH-${today().slice(0, 4)}-`;
    const used = data.filter((s) => s.shipmentNo.startsWith(prefix)).map((s) => parseInt(s.shipmentNo.slice(prefix.length)) || 0);
    return prefix + String(Math.max(0, ...used) + 1).padStart(2, "0");
  }, [data]);

  // Grouped by the month the shipment is planned for (or arrived, when nothing was planned)
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = data.filter((s) =>
      (!status || s.status === status) &&
      (!q || [s.shipmentNo, s.name, s.containerNo, ...s.suppliers].join(" ").toLowerCase().includes(q)));
    const map = new Map<string, ShipmentListRow[]>();
    rows.forEach((s) => {
      const month = (s.plannedDate ?? s.arrivalDate ?? "").slice(0, 7);
      map.set(month, [...(map.get(month) ?? []), s]);
    });
    return [...map].sort(([a], [b]) => b.localeCompare(a));
  }, [data, status, search]);

  if (loading || error) return <PageState loading={loading} error={error} retry={refetch} />;

  return (
    <div className="space-y-5">
      <PageTitle title="Shipments" sub="Grouped by planned shipping month">
        <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={() => setCreating(true)}><Plus className="mr-1 h-4 w-4" />New shipment</Button>
      </PageTitle>
      <div className="flex flex-wrap gap-3">
        <input className={`${inputClass} max-w-xs`} placeholder="Search number, supplier, container…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={`${inputClass} w-48`} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      {groups.length === 0 && (
        <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          {data.length ? "No shipment matches." : "No shipments yet. Create one for each planned month, for example February and June."}
        </p>
      )}
      {groups.map(([month, rows]) => (
        <section key={month} className="space-y-2">
          <h2 className="text-sm font-semibold">{month ? monthLabel(month) : "No month set"}</h2>
          <TableCard>
            <thead className="border-b bg-muted/40">
              <tr>
                <th className={thClass}>Shipment</th><th className={thClass}>Status</th><th className={thClass}>Dates</th>
                <th className={thClass}>China suppliers</th><th className={`${thClass} text-right`}>Items</th>
                <th className={`${thClass} text-right`}>CBM</th><th className={`${thClass} text-right`}>Total cost</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((s) => (
                <tr key={s.id}>
                  <td className={`${tdClass} min-w-40`}>
                    <Link href={`${BASE}/shipments/${s.id}`} className="font-medium text-indigo-700 hover:underline">{s.shipmentNo}</Link>
                    {s.name && <div className="text-xs text-muted-foreground">{s.name}</div>}
                  </td>
                  <td className={tdClass}><StatusBadge status={s.status} /></td>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {s.arrivalDate ? `Arrived ${dateLabel(s.arrivalDate)}` : s.etaDate ? `Expected ${dateLabel(s.etaDate)}` : s.shippedDate ? `Shipped ${dateLabel(s.shippedDate)}` : "-"}
                  </td>
                  <td className={`${tdClass} min-w-40`}>{s.suppliers.join(", ") || "-"}</td>
                  <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>{s.itemCount}<div className="text-xs text-muted-foreground">{qty(s.units)} pcs</div></td>
                  <td className={`${tdClass} text-right tabular-nums`}>{s.totalCbm ? qty(s.totalCbm) : "-"}</td>
                  <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>
                    {rs(s.landedTotal)}{s.missingRates.length > 0 && <div className="text-xs text-red-600">exchange rate missing</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        </section>
      ))}

      <ShipmentDialog
        open={creating} suggestedNo={suggestedNo} lastRates={data.at(-1)} onClose={() => setCreating(false)}
        onSaved={(id) => router.push(`${BASE}/shipments/${id}`)}
      />
    </div>
  );
}

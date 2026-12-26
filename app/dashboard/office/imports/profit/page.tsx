"use client";

import { useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import type { ShipmentProfitReport } from "@/lib/import-profit";
import { BASE, dateLabel, inputClass, PageState, PageTitle, rs } from "../_lib";
import { ProfitTable } from "../_components/ProfitTable";

export default function ImportsProfitPage() {
  const { data, loading, error, refetch } = useCachedFetch<ShipmentProfitReport | null>("/api/imports/profit", null);
  const [year, setYear] = useState("");

  const stocked = useMemo(
    () => (data?.shipments ?? []).filter((s) => s.status === "Received").sort((a, b) => (b.arrivalDate ?? "").localeCompare(a.arrivalDate ?? "")),
    [data],
  );
  const years = [...new Set(stocked.map((s) => s.arrivalDate?.slice(0, 4)).filter((y): y is string => !!y))];
  const shown = stocked.filter((s) => !year || s.arrivalDate?.startsWith(year));

  if (!data) return <PageState loading={loading} error={error ?? "Not found"} retry={refetch} />;

  return (
    <div className="space-y-5">
      <PageTitle title="Shipment Profit" sub="Oldest stock is counted as sold first, the same as the Actual Profit report. Returns are not taken off." />
      <Tabs defaultValue="shipments">
        <TabsList>
          <TabsTrigger value="shipments">By shipment</TabsTrigger>
          <TabsTrigger value="suppliers">By China supplier</TabsTrigger>
        </TabsList>
        <TabsContent value="shipments" className="space-y-3">
          {years.length > 1 && (
            <select className={`${inputClass} w-40`} aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">All years</option>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
          )}
          <ProfitTable first="Shipment" rows={shown.map((s) => ({
            ...s, key: s.id, title: s.shipmentNo, href: `${BASE}/shipments/${s.id}`,
            sub: [s.name, `arrived ${dateLabel(s.arrivalDate)}`, `goods ${rs(s.goodsTotal)} + other ${rs(s.otherTotal)}`].filter(Boolean).join(" · "),
          }))} />
        </TabsContent>
        <TabsContent value="suppliers">
          <ProfitTable first="China supplier" rows={data.suppliers.map((s) => ({
            ...s, key: s.supplierId ?? "none", title: s.supplierName, sub: `${s.shipments} shipment${s.shipments === 1 ? "" : "s"}`,
          }))} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

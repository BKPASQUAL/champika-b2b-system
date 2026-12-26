"use client";

import Link from "next/link";
import { CalendarClock, Package, Ship, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/StatTile";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import type { ShipmentProfitReport } from "@/lib/import-profit";
import { BASE, dateLabel, monthLabel, PageState, PageTitle, profitClass, rs, StatusBadge } from "./_lib";
import { ProfitTable } from "./_components/ProfitTable";

export default function ImportsOverview() {
  // The profit report already holds every shipment, so one request fills the page
  const { data, loading, error, refetch } = useCachedFetch<ShipmentProfitReport | null>("/api/imports/profit", null);
  if (!data) return <PageState loading={loading} error={error ?? "Not found"} retry={refetch} />;

  type Shipment = ShipmentProfitReport["shipments"][number];
  const sum = (rows: Shipment[], f: (s: Shipment) => number) => rows.reduce((t, s) => t + f(s), 0);
  const planned = data.shipments.filter((s) => s.status === "Planned" || s.status === "Ordered");
  const moving = data.shipments.filter((s) => ["Shipped", "Arrived", "Receiving"].includes(s.status));
  const stocked = data.shipments.filter((s) => s.status === "Received").sort((a, b) => (b.arrivalDate ?? "").localeCompare(a.arrivalDate ?? ""));
  const coming = [...moving, ...planned].sort((a, b) =>
    (a.etaDate ?? a.plannedDate ?? "9999").localeCompare(b.etaDate ?? b.plannedDate ?? "9999"));
  const profit = sum(stocked, (s) => s.profit);

  return (
    <div className="space-y-6">
      <PageTitle title="China Imports" sub="Planned shipments, cost and profit">
        <Button className="bg-indigo-600 hover:bg-indigo-700" asChild><Link href={`${BASE}/shipments`}>Open shipments</Link></Button>
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile icon={CalendarClock} tile="bg-slate-100 text-slate-600" label="Planned / ordered" value={planned.length} hint={rs(sum(planned, (s) => s.landedTotal))} />
        <StatTile icon={Ship} tile="bg-blue-50 text-blue-600" label="On the way / at port" value={moving.length} hint={rs(sum(moving, (s) => s.landedTotal))} />
        <StatTile icon={Wallet} tile="bg-amber-50 text-amber-600" label="Cost of received" value={rs(sum(stocked, (s) => s.landedTotal))} fullValue />
        <StatTile icon={Package} tile="bg-purple-50 text-purple-600" label="Left in stock (cost)" value={rs(sum(stocked, (s) => s.stockCost))} fullValue />
        <StatTile icon={TrendingUp} tile="bg-green-50 text-green-600" label="Profit so far" value={rs(profit)} valueClass={profitClass(profit)} fullValue />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Coming shipments</h2>
        {coming.length === 0 ? (
          <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">No planned shipments.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {coming.map((s) => (
              <Link key={s.id} href={`${BASE}/shipments/${s.id}`} className="rounded-xl border bg-card p-4 transition-colors hover:border-indigo-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-indigo-700">{monthLabel(s.plannedDate)}</span>
                  <StatusBadge status={s.status} />
                </div>
                <p className="mt-2 font-semibold">{s.shipmentNo}</p>
                {s.name && <p className="text-sm text-muted-foreground">{s.name}</p>}
                <p className="mt-2 text-sm text-muted-foreground">
                  {s.itemCount} items · {rs(s.landedTotal)}{s.etaDate && ` · expected ${dateLabel(s.etaDate)}`}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Profit by shipment</h2>
        <ProfitTable first="Shipment" rows={stocked.map((s) => ({
          ...s, key: s.id, title: s.shipmentNo, href: `${BASE}/shipments/${s.id}`,
          sub: [s.name, `arrived ${dateLabel(s.arrivalDate)}`].filter(Boolean).join(" · "),
        }))} />
      </section>
    </div>
  );
}

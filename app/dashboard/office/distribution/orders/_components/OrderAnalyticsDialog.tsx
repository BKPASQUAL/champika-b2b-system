"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Loader2,
  Search,
  TrendingDown,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";

interface Line {
  orderId: string;
  invoiceNo: string;
  shop: string;
  productId: string;
  sku: string;
  product: string;
  supplier: string;
  category: string;
  subCategory: string;
  family: string;
  brand: string;
  qty: number;
  free: number;
  sales: number;
  cost: number;
  hasCost: boolean;
}

type GroupBy = "supplier" | "category" | "subCategory" | "family" | "brand" | "product" | "invoice";
type SortKey = "name" | "qty" | "sales" | "cost" | "profit" | "margin";

const GROUPS: { id: GroupBy; label: string }[] = [
  { id: "supplier", label: "Supplier" },
  { id: "category", label: "Category" },
  { id: "subCategory", label: "Sub-category" },
  { id: "family", label: "Family" },
  { id: "brand", label: "Brand" },
  { id: "product", label: "Product" },
  { id: "invoice", label: "Invoice" },
];

const LOW_MARGIN = 5; // % — below this a row is marked "Low"

interface Row {
  key: string;
  name: string;
  sub?: string;
  qty: number;
  free: number;
  sales: number;
  cost: number;
  profit: number;
  margin: number;
  invoices: number;
  missingCost: number;
}

const NOT_SET = "(Not set)";

function groupKey(l: Line, by: GroupBy): { key: string; name: string; sub?: string } {
  switch (by) {
    case "supplier":
      return { key: l.supplier || NOT_SET, name: l.supplier || NOT_SET };
    case "category":
      return { key: l.category || NOT_SET, name: l.category || NOT_SET };
    case "subCategory": {
      const name = l.subCategory || NOT_SET;
      return { key: `${l.category}|${name}`, name, sub: l.category || undefined };
    }
    case "family": {
      const name = l.family || NOT_SET;
      return { key: `${l.category}|${name}`, name, sub: l.category || undefined };
    }
    case "brand":
      return { key: l.brand || NOT_SET, name: l.brand || NOT_SET };
    case "product":
      return { key: l.productId || l.sku, name: l.product, sub: l.sku };
    case "invoice":
      return { key: l.orderId, name: l.invoiceNo, sub: l.shop };
  }
}

const lkr = (n: number) =>
  n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n: number) => n.toLocaleString();

export function OrderAnalyticsDialog({
  open,
  onOpenChange,
  orderIds,
  title = "Selected Invoices — Analytics",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderIds: string[];
  title?: string;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [orderCount, setOrderCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [groupBy, setGroupBy] = useState<GroupBy>("supplier");
  const [sortKey, setSortKey] = useState<SortKey>("sales");
  const [sortDesc, setSortDesc] = useState(true);
  const [search, setSearch] = useState("");

  const idsKey = orderIds.join(",");
  useEffect(() => {
    if (!open || orderIds.length === 0) return;
    let cancelled = false;
    setLoading(true);
    fetch("/api/orders/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderIds, userId: getUserBusinessContext()?.id }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load analytics");
        if (!cancelled) {
          setLines(d.lines ?? []);
          setOrderCount(d.orders ?? 0);
        }
      })
      .catch((e) => toast.error(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idsKey]);

  const totals = useMemo(() => {
    const t = { qty: 0, free: 0, sales: 0, cost: 0, missing: 0 };
    for (const l of lines) {
      t.qty += l.qty;
      t.free += l.free;
      t.sales += l.sales;
      t.cost += l.cost;
      if (!l.hasCost) t.missing++;
    }
    const profit = t.sales - t.cost;
    return { ...t, profit, margin: t.sales > 0 ? (profit / t.sales) * 100 : 0 };
  }, [lines]);

  const rows = useMemo(() => {
    const map = new Map<string, Row & { invSet: Set<string> }>();
    for (const l of lines) {
      const g = groupKey(l, groupBy);
      let r = map.get(g.key);
      if (!r) {
        r = { key: g.key, name: g.name, sub: g.sub, qty: 0, free: 0, sales: 0, cost: 0, profit: 0, margin: 0, invoices: 0, missingCost: 0, invSet: new Set() };
        map.set(g.key, r);
      }
      r.qty += l.qty;
      r.free += l.free;
      r.sales += l.sales;
      r.cost += l.cost;
      r.invSet.add(l.orderId);
      if (!l.hasCost) r.missingCost++;
    }
    const q = search.trim().toLowerCase();
    const out: Row[] = [];
    for (const r of map.values()) {
      r.profit = r.sales - r.cost;
      r.margin = r.sales > 0 ? (r.profit / r.sales) * 100 : 0;
      r.invoices = r.invSet.size;
      if (q && !`${r.name} ${r.sub ?? ""}`.toLowerCase().includes(q)) continue;
      const { invSet, ...rest } = r;
      out.push(rest);
    }
    const dir = sortDesc ? -1 : 1;
    out.sort((a, b) =>
      sortKey === "name" ? dir * a.name.localeCompare(b.name) : dir * ((a[sortKey] as number) - (b[sortKey] as number))
    );
    return out;
  }, [lines, groupBy, search, sortKey, sortDesc]);

  const maxSales = Math.max(1, ...rows.map((r) => r.sales));

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDesc((d) => !d);
    else {
      setSortKey(k);
      setSortDesc(k !== "name");
    }
  };

  const exportCsv = () => {
    const label = GROUPS.find((g) => g.id === groupBy)!.label;
    const head = [label, "Detail", "Invoices", "Qty", "Free", "Sales", "Cost", "Profit", "Margin %"];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const body = rows.map((r) =>
      [r.name, r.sub ?? "", r.invoices, r.qty, r.free, r.sales.toFixed(2), r.cost.toFixed(2), r.profit.toFixed(2), r.margin.toFixed(2)]
        .map(esc)
        .join(",")
    );
    const blob = new Blob([[head.map(esc).join(","), ...body].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Orders_Analytics_${label.replace(/\W+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const SortHead = ({ k, label, className }: { k: SortKey; label: string; className?: string }) => (
    <th className={cn("px-3 py-2 font-medium", className)}>
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className={cn("inline-flex items-center gap-1 hover:text-slate-900", sortKey === k && "text-slate-900")}
      >
        {label}
        {sortKey !== k ? (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        ) : sortDesc ? (
          <ArrowDown className="h-3 w-3" />
        ) : (
          <ArrowUp className="h-3 w-3" />
        )}
      </button>
    </th>
  );

  const tiles = [
    { label: "Invoices", value: num(orderCount) },
    { label: "Units", value: num(totals.qty), sub: totals.free > 0 ? `+ ${num(totals.free)} free` : undefined },
    { label: "Sales", value: `LKR ${lkr(totals.sales)}` },
    { label: "Cost", value: `LKR ${lkr(totals.cost)}` },
    { label: "Gross Profit", value: `LKR ${lkr(totals.profit)}`, tone: totals.profit < 0 ? "bad" : undefined },
    { label: "Margin", value: `${totals.margin.toFixed(1)}%`, tone: totals.margin < LOW_MARGIN ? "bad" : undefined },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl sm:max-w-6xl max-h-[90vh] overflow-hidden flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Sales, cost and profit of the {orderIds.length} selected invoice{orderIds.length === 1 ? "" : "s"}. Cost
            uses the FIFO cost on each line (else the product cost) and includes free items.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading analytics…
          </div>
        ) : (
          <>
            {/* KPI tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {tiles.map((t) => (
                <div key={t.label} className="rounded-lg border bg-slate-50/60 px-3 py-2">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">{t.label}</div>
                  <div className={cn("text-base font-semibold tabular-nums text-slate-900", t.tone === "bad" && "text-red-700")}>
                    {t.value}
                  </div>
                  {t.sub && <div className="text-[11px] text-slate-500">{t.sub}</div>}
                </div>
              ))}
            </div>

            {totals.missing > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>{totals.missing} line{totals.missing === 1 ? "" : "s"} have no cost</strong> — their profit is
                  counted as the full sale, so profit is overstated.
                </span>
              </div>
            )}

            {/* Group by + search */}
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={groupBy} onValueChange={(v) => setGroupBy(v as GroupBy)}>
                <TabsList className="flex-wrap h-auto">
                  {GROUPS.map((g) => (
                    <TabsTrigger key={g.id} value={g.id}>
                      {g.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <div className="relative ml-auto w-56">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter…"
                  className="h-8 pl-7 text-sm"
                />
              </div>
              <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
                <Download className="h-3.5 w-3.5 mr-1.5" /> CSV
              </Button>
            </div>

            {/* Breakdown table */}
            <div className="overflow-auto border rounded-md min-h-0 flex-1">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <SortHead k="name" label={GROUPS.find((g) => g.id === groupBy)!.label} />
                    {groupBy !== "invoice" && <th className="px-3 py-2 font-medium text-right">Invoices</th>}
                    <SortHead k="qty" label="Qty" className="text-right" />
                    <SortHead k="sales" label="Sales" className="text-right" />
                    <th className="px-3 py-2 font-medium w-36">Share of sales</th>
                    <SortHead k="cost" label="Cost" className="text-right" />
                    <SortHead k="profit" label="Profit" className="text-right" />
                    <SortHead k="margin" label="Margin" className="text-right" />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                        No data
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => {
                      const share = totals.sales > 0 ? (r.sales / totals.sales) * 100 : 0;
                      const loss = r.profit < 0;
                      const low = !loss && r.margin < LOW_MARGIN;
                      return (
                        <tr key={r.key} className="border-t hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{r.name}</div>
                            {r.sub && <div className="text-[11px] text-slate-500 font-mono">{r.sub}</div>}
                            {r.missingCost > 0 && (
                              <div className="text-[11px] text-amber-700">{r.missingCost} line(s) without cost</div>
                            )}
                          </td>
                          {groupBy !== "invoice" && (
                            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{r.invoices}</td>
                          )}
                          <td className="px-3 py-2 text-right tabular-nums">
                            {num(r.qty)}
                            {r.free > 0 && <div className="text-[11px] text-green-700">+{num(r.free)} free</div>}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium">{lkr(r.sales)}</td>
                          <td className="px-3 py-2" title={`${r.name}: ${share.toFixed(1)}% of sales (LKR ${lkr(r.sales)})`}>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 rounded-full bg-slate-100">
                                <div
                                  className="h-1.5 rounded-full bg-sky-600 dark:bg-sky-400"
                                  style={{ width: `${Math.max(1, (r.sales / maxSales) * 100)}%` }}
                                />
                              </div>
                              <span className="w-10 text-right text-[11px] tabular-nums text-slate-600">
                                {share.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">{lkr(r.cost)}</td>
                          <td className={cn("px-3 py-2 text-right tabular-nums font-medium", loss ? "text-red-700" : "text-slate-900")}>
                            {lkr(r.profit)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            <div className="flex items-center justify-end gap-1.5">
                              {(loss || low) && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-0.5 rounded px-1 text-[10px] font-semibold",
                                    loss ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                                  )}
                                >
                                  {loss ? <TrendingDown className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                                  {loss ? "Loss" : "Low"}
                                </span>
                              )}
                              <span className={cn(loss && "text-red-700")}>{r.margin.toFixed(1)}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot className="sticky bottom-0 bg-slate-100 text-sm font-semibold">
                    <tr className="border-t">
                      <td className="px-3 py-2">Total ({rows.length})</td>
                      {groupBy !== "invoice" && <td />}
                      <td className="px-3 py-2 text-right tabular-nums">{num(rows.reduce((a, r) => a + r.qty, 0))}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{lkr(rows.reduce((a, r) => a + r.sales, 0))}</td>
                      <td />
                      <td className="px-3 py-2 text-right tabular-nums">{lkr(rows.reduce((a, r) => a + r.cost, 0))}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{lkr(rows.reduce((a, r) => a + r.profit, 0))}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {(() => {
                          const s = rows.reduce((a, r) => a + r.sales, 0);
                          const p = rows.reduce((a, r) => a + r.profit, 0);
                          return s > 0 ? `${((p / s) * 100).toFixed(1)}%` : "-";
                        })()}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

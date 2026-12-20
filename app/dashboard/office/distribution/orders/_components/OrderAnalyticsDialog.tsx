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
      <DialogContent className="max-w-6xl sm:max-w-6xl w-[calc(100vw-1rem)] sm:w-full max-h-[92dvh] sm:max-h-[90vh] overflow-hidden flex flex-col gap-3 sm:gap-4 p-4 sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-base sm:text-lg">{title}</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {orderIds.length} selected invoice{orderIds.length === 1 ? "" : "s"}
            <span className="hidden sm:inline">
              {" "}— sales, cost and profit. Cost uses the FIFO cost on each line (else the product cost) and includes
              free items.
            </span>
            <span className="sm:hidden"> · FIFO cost, free items included</span>
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading analytics…
          </div>
        ) : (
          // Phones: the whole body scrolls. md+: only the table scrolls.
          <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden flex flex-col gap-3 sm:gap-4 -mx-4 px-4 sm:mx-0 sm:px-0">
            {/* KPI tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {tiles.map((t) => (
                <div
                  key={t.label}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0",
                    t.label === "Gross Profit"
                      ? "bg-emerald-50/70 border-emerald-200"
                      : t.label === "Sales"
                      ? "bg-blue-50/70 border-blue-200"
                      : "bg-slate-50/60"
                  )}
                >
                  <div className="text-[10px] sm:text-[11px] uppercase tracking-wide text-slate-500">{t.label}</div>
                  <div
                    className={cn(
                      "text-sm sm:text-base font-semibold tabular-nums text-slate-900 truncate",
                      t.tone === "bad" && "text-red-700"
                    )}
                    title={t.value}
                  >
                    {t.value}
                  </div>
                  {t.sub && <div className="text-[10px] sm:text-[11px] text-slate-500">{t.sub}</div>}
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
            <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-2">
              {/* Phones: one swipeable row of group chips */}
              <Tabs value={groupBy} onValueChange={(v) => setGroupBy(v as GroupBy)} className="min-w-0">
                <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <TabsList className="h-auto w-max md:flex-wrap md:w-auto">
                    {GROUPS.map((g) => (
                      <TabsTrigger key={g.id} value={g.id} className="px-3 text-xs sm:text-sm">
                        {g.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>
              </Tabs>
              <div className="flex items-center gap-2 md:ml-auto">
                <div className="relative flex-1 md:w-56 md:flex-none">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter…"
                    className="h-8 pl-7 text-sm"
                  />
                </div>
                <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0} className="h-8 shrink-0">
                  <Download className="h-3.5 w-3.5 mr-1.5" /> CSV
                </Button>
              </div>
            </div>

            {/* ── Phones / small tablets: sort picker + cards ── */}
            <div className="md:hidden space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {rows.length} {GROUPS.find((g) => g.id === groupBy)!.label.toLowerCase()}
                  {rows.length === 1 ? "" : "s"}
                </span>
                <div className="flex items-center gap-1.5">
                  <span>Sort</span>
                  <select
                    value={sortKey}
                    onChange={(e) => {
                      const k = e.target.value as SortKey;
                      setSortKey(k);
                      setSortDesc(k !== "name");
                    }}
                    className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                  >
                    <option value="sales">Sales</option>
                    <option value="profit">Profit</option>
                    <option value="margin">Margin</option>
                    <option value="qty">Qty</option>
                    <option value="cost">Cost</option>
                    <option value="name">Name</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setSortDesc((d) => !d)}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700"
                    title={sortDesc ? "High to low" : "Low to high"}
                  >
                    {sortDesc ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="rounded-lg border py-10 text-center text-sm text-muted-foreground">No data</div>
              ) : (
                rows.map((r) => {
                  const share = totals.sales > 0 ? (r.sales / totals.sales) * 100 : 0;
                  const loss = r.profit < 0;
                  const low = !loss && r.margin < LOW_MARGIN;
                  return (
                    <div key={r.key} className="rounded-lg border bg-white p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 leading-snug">{r.name}</div>
                          {r.sub && <div className="text-[11px] text-slate-500 font-mono truncate">{r.sub}</div>}
                          {r.missingCost > 0 && (
                            <div className="text-[11px] text-amber-700">{r.missingCost} line(s) without cost</div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold tabular-nums text-slate-900">LKR {lkr(r.sales)}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">{share.toFixed(1)}% of sales</div>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-slate-100">
                        <div
                          className="h-1.5 rounded-full bg-blue-600"
                          style={{ width: `${Math.max(1, (r.sales / maxSales) * 100)}%` }}
                        />
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <div className="text-slate-500">Qty</div>
                          <div className="font-medium tabular-nums text-slate-800">
                            {num(r.qty)}
                            {r.free > 0 && <span className="text-green-700"> +{num(r.free)}</span>}
                          </div>
                          {groupBy !== "invoice" && (
                            <div className="text-slate-400">{r.invoices} inv</div>
                          )}
                        </div>
                        <div>
                          <div className="text-slate-500">Cost</div>
                          <div className="font-medium tabular-nums text-slate-800">{lkr(r.cost)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-slate-500">Profit</div>
                          <div className={cn("font-semibold tabular-nums", loss ? "text-red-700" : "text-emerald-700")}>
                            {lkr(r.profit)}
                          </div>
                          <div className="inline-flex items-center gap-1 justify-end">
                            {(loss || low) && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-0.5 rounded px-1 text-[10px] font-semibold",
                                  loss ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                                )}
                              >
                                {loss ? "Loss" : "Low"}
                              </span>
                            )}
                            <span className={cn("tabular-nums", loss ? "text-red-700" : "text-slate-600")}>
                              {r.margin.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {rows.length > 0 && (() => {
                const s = rows.reduce((a, r) => a + r.sales, 0);
                const p = rows.reduce((a, r) => a + r.profit, 0);
                return (
                  <div className="sticky bottom-0 rounded-lg border border-slate-300 bg-slate-100 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>Total ({rows.length})</span>
                      <span className="tabular-nums">LKR {lkr(s)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-slate-600 tabular-nums">
                      <span>Qty {num(rows.reduce((a, r) => a + r.qty, 0))}</span>
                      <span>
                        Profit <span className="font-semibold text-slate-900">{lkr(p)}</span> ·{" "}
                        {s > 0 ? `${((p / s) * 100).toFixed(1)}%` : "-"}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Breakdown table (md+) */}
            <div className="hidden md:block overflow-auto border rounded-md min-h-0 flex-1">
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
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

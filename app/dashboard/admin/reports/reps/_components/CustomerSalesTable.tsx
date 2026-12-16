"use client";

// Customer-wise sales for one rep (or all reps): sales, returns, net sales,
// paid, due, cost, profit and margin. Sort by clicking a column heading.
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Search, ArrowDownUp } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CustomerSalesRow {
  id: string;
  name: string;
  invoices: number;
  sales: number;
  returns: number;
  netSales: number;
  paid: number;
  due: number;
  cost: number;
  profit: number;
  marginPct: number;
  sharePct: number;
  lastDate: string;
}

const fmt = (n: number) =>
  (Number(n) || 0).toLocaleString("en-LK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** Combine the customer rows of several reps (a customer can buy from more than one rep). */
export function mergeCustomerRows(lists: CustomerSalesRow[][]): CustomerSalesRow[] {
  const map: Record<string, CustomerSalesRow> = {};
  lists.flat().forEach((c) => {
    const e = (map[c.id] ||= { ...c, invoices: 0, sales: 0, returns: 0, netSales: 0, paid: 0, due: 0, cost: 0, profit: 0, lastDate: "" });
    e.invoices += c.invoices;
    e.sales += c.sales;
    e.returns += c.returns;
    e.netSales += c.netSales;
    e.paid += c.paid;
    e.due += c.due;
    e.cost += c.cost;
    e.profit += c.profit;
    if (c.lastDate > e.lastDate) e.lastDate = c.lastDate;
  });
  const total = Object.values(map).reduce((s, c) => s + c.netSales, 0);
  return Object.values(map)
    .map((c) => ({
      ...c,
      marginPct: c.netSales > 0 ? (c.profit / c.netSales) * 100 : 0,
      sharePct: total > 0 ? (c.netSales / total) * 100 : 0,
    }))
    .sort((a, b) => b.netSales - a.netSales);
}

type SortKey = "netSales" | "invoices" | "due" | "profit" | "marginPct" | "lastDate";

function Th({
  k, sortKey, onSort, children, className,
}: {
  k?: SortKey; sortKey: SortKey; onSort: (k: SortKey) => void; children: React.ReactNode; className?: string;
}) {
  return (
    <th className={cn("px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500", className)}>
      {k ? (
        <button
          type="button"
          onClick={() => onSort(k)}
          className={cn("inline-flex items-center gap-1 hover:text-slate-900", sortKey === k && "text-slate-900")}
        >
          {children}
          <ArrowDownUp className={cn("h-3 w-3", sortKey === k ? "opacity-100" : "opacity-30")} />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function CustomerSalesTable({ rows }: { rows: CustomerSalesRow[] }) {
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("netSales");

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? rows.filter((r) => r.name.toLowerCase().includes(s)) : rows;
    return [...list].sort((a, b) =>
      sortKey === "lastDate" ? b.lastDate.localeCompare(a.lastDate) : (b[sortKey] as number) - (a[sortKey] as number)
    );
  }, [rows, q, sortKey]);

  const totals = useMemo(
    () =>
      visible.reduce(
        (t, r) => ({
          invoices: t.invoices + r.invoices,
          netSales: t.netSales + r.netSales,
          returns: t.returns + r.returns,
          paid: t.paid + r.paid,
          due: t.due + r.due,
          profit: t.profit + r.profit,
        }),
        { invoices: 0, netSales: 0, returns: 0, paid: 0, due: 0, profit: 0 }
      ),
    [visible]
  );
  const totalMargin = totals.netSales > 0 ? (totals.profit / totals.netSales) * 100 : 0;

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: "Customers", value: String(visible.length), cls: "text-slate-900" },
          { label: "Net sales", value: `LKR ${fmt(totals.netSales)}`, cls: "text-slate-900" },
          { label: "Due", value: `LKR ${fmt(totals.due)}`, cls: "text-red-600" },
          { label: "Profit", value: `LKR ${fmt(totals.profit)} · ${totalMargin.toFixed(1)}%`, cls: totals.profit >= 0 ? "text-green-700" : "text-red-600" },
        ].map((t) => (
          <div key={t.label} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t.label}</p>
            <p className={cn("text-sm font-bold tabular-nums", t.cls)}>{t.value}</p>
          </div>
        ))}
      </div>

      <div className="relative sm:w-72">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer…" className="h-8 pl-7 text-xs" />
      </div>

      {visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No customers found.</p>
      ) : (
        <>
          {/* Phones: cards */}
          <div className="space-y-2 md:hidden">
            {visible.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{r.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {r.invoices} invoice{r.invoices !== 1 ? "s" : ""} · last {r.lastDate || "—"}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold tabular-nums">LKR {fmt(r.netSales)}</p>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <p className="text-muted-foreground">Paid</p>
                    <p className="font-semibold text-green-700 tabular-nums">{fmt(r.paid)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Due</p>
                    <p className={cn("font-semibold tabular-nums", r.due > 0 ? "text-red-600" : "text-slate-500")}>{fmt(r.due)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted-foreground">Profit</p>
                    <p className={cn("font-semibold tabular-nums", r.profit >= 0 ? "text-slate-900" : "text-red-600")}>
                      {fmt(r.profit)} <span className="text-muted-foreground">({r.marginPct.toFixed(1)}%)</span>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tablets & desktop: table */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <Th sortKey={sortKey} onSort={setSortKey} className="w-8">#</Th>
                  <Th sortKey={sortKey} onSort={setSortKey}>Customer</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} k="invoices" className="text-right">Invoices</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} k="netSales" className="text-right">Net Sales</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} className="text-right">Returns</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} className="text-right">Paid</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} k="due" className="text-right">Due</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} k="profit" className="text-right">Profit</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} k="marginPct" className="text-right">Margin</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} className="text-right">Share</Th>
                  <Th sortKey={sortKey} onSort={setSortKey} k="lastDate" className="text-right">Last Invoice</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r, i) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2 font-medium text-slate-900 max-w-[260px] truncate" title={r.name}>{r.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.invoices}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(r.netSales)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-orange-600">{r.returns > 0 ? `−${fmt(r.returns)}` : "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-green-700">{fmt(r.paid)}</td>
                    <td className={cn("px-3 py-2 text-right tabular-nums", r.due > 0 ? "font-semibold text-red-600" : "text-slate-400")}>{fmt(r.due)}</td>
                    <td className={cn("px-3 py-2 text-right tabular-nums font-semibold", r.profit >= 0 ? "text-slate-900" : "text-red-600")}>{fmt(r.profit)}</td>
                    <td className={cn("px-3 py-2 text-right tabular-nums", r.marginPct < 0 ? "text-red-600" : "text-slate-600")}>{r.marginPct.toFixed(1)}%</td>
                    <td className="px-3 py-2 text-right">
                      <div className="ml-auto flex w-24 items-center gap-1.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, Math.max(0, r.sharePct))}%` }} />
                        </div>
                        <span className="w-9 text-right tabular-nums text-slate-500">{r.sharePct.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-500">{r.lastDate || "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 font-semibold">
                <tr>
                  <td className="px-3 py-2.5" colSpan={2}>Total ({visible.length})</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{totals.invoices}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmt(totals.netSales)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-orange-600">{totals.returns > 0 ? `−${fmt(totals.returns)}` : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-green-700">{fmt(totals.paid)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-red-600">{fmt(totals.due)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmt(totals.profit)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{totalMargin.toFixed(1)}%</td>
                  <td className="px-3 py-2.5" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

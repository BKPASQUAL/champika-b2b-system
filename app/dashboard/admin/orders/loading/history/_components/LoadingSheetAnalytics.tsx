"use client";

// Shared summary + analytics for one loading sheet (used by the admin and the
// distribution loading-sheet detail pages). Everything is worked out from the
// orders the page already loaded: no extra API calls.

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Coins,
  Layers,
  MapPin,
  Package,
  ReceiptText,
  RefreshCw,
  Scale,
  Send,
  Store,
  Truck,
  Undo2,
  User,
  UserCircle2,
  Users,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface AnalyticsOrder {
  id: string;
  status: string;
  totalAmount: number;
  originalAmount?: number;
  customer: {
    id?: string;
    shopName: string;
    route?: string;
    calculatedOutstanding?: number;
  };
  salesRep?: { name: string };
  items?: { quantity: number; freeQuantity?: number; productName: string; sku?: string }[];
  returns?: { quantity: number }[];
}

export interface AnalyticsSheet {
  lorryNumber: string;
  driverName: string;
  helperName?: string;
  loadingDate?: string;
  createdAt: string;
  status: string;
  orders: AnalyticsOrder[];
}

const rs = (n: number, dp = 0) =>
  "Rs. " + n.toLocaleString("en-LK", { minimumFractionDigits: dp, maximumFractionDigits: dp === 0 ? 0 : dp });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "-";

// Order status → how it reads on a loading sheet. Status colours carry an icon
// and label everywhere they appear, never colour alone.
export const ORDER_STATUS_META: Record<
  string,
  { label: string; bar: string; dot: string; chip: string; icon: React.ElementType }
> = {
  Delivered: { label: "Delivered", bar: "bg-green-600", dot: "bg-green-600", chip: "border-green-200 bg-green-50 text-green-800", icon: CheckCircle2 },
  "In Transit": { label: "In Transit", bar: "bg-blue-600", dot: "bg-blue-600", chip: "border-blue-200 bg-blue-50 text-blue-800", icon: Send },
  Loading: { label: "Rescheduled", bar: "bg-amber-500", dot: "bg-amber-500", chip: "border-amber-200 bg-amber-50 text-amber-800", icon: RefreshCw },
  Cancelled: { label: "Returned", bar: "bg-red-600", dot: "bg-red-600", chip: "border-red-200 bg-red-50 text-red-800", icon: XCircle },
};
const OTHER_META = { label: "Other", bar: "bg-slate-400", dot: "bg-slate-400", chip: "border-slate-200 bg-slate-50 text-slate-700", icon: Layers };
export const statusMeta = (s: string) => ORDER_STATUS_META[s] || { ...OTHER_META, label: s || "Other" };

/* ─────────────────────────── Overview (info strip + stat tiles) ─────────────────────────── */

export function LoadingSheetOverview({ sheet }: { sheet: AnalyticsSheet }) {
  const orders = sheet.orders || [];
  const sent = orders.reduce((s, o) => s + (o.originalAmount || o.totalAmount || 0), 0);
  const final = orders.reduce((s, o) => s + (o.totalAmount || 0), 0);
  const diff = final - sent;

  const outstandingByCustomer = new Map<string, number>();
  orders.forEach((o) => {
    const key = o.customer?.id || o.customer?.shopName;
    if (key && o.customer?.calculatedOutstanding) outstandingByCustomer.set(key, o.customer.calculatedOutstanding);
  });
  const outstanding = [...outstandingByCustomer.values()].reduce((s, v) => s + v, 0);
  const owingCustomers = [...outstandingByCustomer.values()].filter((v) => v > 0).length;
  const customers = new Set(orders.map((o) => o.customer?.id || o.customer?.shopName)).size;
  const modified = orders.filter((o) => (o.originalAmount ?? o.totalAmount) !== o.totalAmount).length;
  const completed = sheet.status === "Completed";

  const info = [
    { icon: Truck, label: "Vehicle", value: sheet.lorryNumber || "-" },
    { icon: UserCircle2, label: "Driver", value: sheet.driverName || "-" },
    { icon: User, label: "Helper", value: sheet.helperName || "-" },
    { icon: CalendarDays, label: "Loading date", value: fmtDate(sheet.loadingDate || sheet.createdAt) },
  ];

  return (
    <div className="space-y-4">
      {/* Vehicle, people, date and sheet status in one strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-slate-200 shadow-none sm:grid-cols-3 lg:grid-cols-5">
        {info.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3 bg-white px-4 py-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
              <p className="truncate text-sm font-semibold text-slate-900" title={value}>{value}</p>
            </div>
          </div>
        ))}
        <div className="col-span-2 flex items-center gap-3 bg-white px-4 py-3 sm:col-span-1">
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
              completed ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"
            )}
          >
            {completed ? <CheckCircle2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Sheet status</p>
            <p className={cn("text-sm font-bold", completed ? "text-green-700" : "text-blue-700")}>{sheet.status}</p>
            <p className="text-[11px] text-slate-500">{completed ? "Reconciled and closed" : "Currently in transit"}</p>
          </div>
        </div>
      </div>

      {/* Money tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={Send}
          tone="slate"
          label="Sent value (original)"
          value={rs(sent, 2)}
          sub={`${orders.length} bill(s) · ${customers} customer(s)`}
        />
        <StatTile
          icon={ReceiptText}
          tone="blue"
          label="Final value (reconciled)"
          value={rs(final, 2)}
          sub={orders.length ? `Avg ${rs(final / orders.length)} per bill` : "No bills"}
        />
        <StatTile
          icon={Scale}
          tone={diff > 0 ? "green" : diff < 0 ? "red" : "slate"}
          label="Difference"
          value={diff === 0 ? "No change" : (diff > 0 ? "+" : "−") + rs(Math.abs(diff), 2)}
          sub={modified ? `${modified} bill(s) changed after dispatch` : "Every bill matches dispatch"}
        />
        <StatTile
          icon={AlertCircle}
          tone="red"
          label="Customer outstanding"
          value={rs(outstanding, 2)}
          sub={`${owingCustomers} customer(s) with delivered unpaid invoices`}
          highlight
        />
      </div>
    </div>
  );
}

const TONES = {
  slate: { icon: "bg-slate-100 text-slate-600", value: "text-slate-900", label: "text-slate-500" },
  blue: { icon: "bg-blue-100 text-blue-700", value: "text-blue-700", label: "text-blue-700" },
  green: { icon: "bg-green-100 text-green-700", value: "text-green-700", label: "text-green-700" },
  red: { icon: "bg-red-100 text-red-700", value: "text-red-700", label: "text-red-700" },
};

function StatTile({
  icon: Icon,
  tone,
  label,
  value,
  sub,
  highlight,
}: {
  icon: React.ElementType;
  tone: keyof typeof TONES;
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  const t = TONES[tone];
  return (
    <div
      className={cn(
        "rounded-xl border bg-white p-4 shadow-none",
        highlight && "border-red-200 bg-linear-to-br from-red-50/80 to-white"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-xs font-semibold uppercase tracking-wide", t.label)}>{label}</p>
        <div className={cn("flex h-8 w-8 items-center justify-center rounded-lg", t.icon)}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className={cn("mt-2 text-2xl font-bold tabular-nums tracking-tight", t.value)}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

/* ─────────────────────────── Analytics (delivery + rankings) ─────────────────────────── */

const STORAGE_KEY = "loading-sheet-analytics-open";

type Row = { key: string; label: string; value: number; sub?: string };

function topRows(map: Map<string, { value: number; sub?: string }>, n: number): { rows: Row[]; rest: number; restCount: number } {
  const all = [...map.entries()].map(([key, v]) => ({ key, label: key, ...v })).sort((a, b) => b.value - a.value);
  const rows = all.slice(0, n);
  const restRows = all.slice(n);
  return { rows, rest: restRows.reduce((s, r) => s + r.value, 0), restCount: restRows.length };
}

export function LoadingSheetAnalytics({ sheet }: { sheet: AnalyticsSheet }) {
  // Only rendered after the sheet has loaded in the browser, so reading the saved
  // open/closed choice here is safe.
  const [open, setOpen] = useState(
    () => typeof window === "undefined" || window.localStorage.getItem(STORAGE_KEY) !== "0"
  );
  const toggle = () => {
    setOpen((v) => {
      window.localStorage.setItem(STORAGE_KEY, v ? "0" : "1");
      return !v;
    });
  };

  const a = useMemo(() => {
    const orders = sheet.orders || [];
    const total = orders.reduce((s, o) => s + (o.totalAmount || 0), 0);

    // Delivery progress by status
    const byStatus = new Map<string, { count: number; value: number }>();
    orders.forEach((o) => {
      const cur = byStatus.get(o.status) || { count: 0, value: 0 };
      cur.count += 1;
      cur.value += o.totalAmount || 0;
      byStatus.set(o.status, cur);
    });
    const order = ["Delivered", "In Transit", "Loading", "Cancelled"];
    const statuses = [...byStatus.entries()].sort(
      (x, y) => (order.indexOf(x[0]) + 1 || 99) - (order.indexOf(y[0]) + 1 || 99)
    );
    const delivered = byStatus.get("Delivered") || { count: 0, value: 0 };

    // Customers, reps, routes (by bill value)
    const cust = new Map<string, { value: number; sub?: string; n: number }>();
    const reps = new Map<string, { value: number; sub?: string; n: number }>();
    const routes = new Map<string, { value: number; sub?: string; n: number }>();
    const bump = (m: Map<string, { value: number; sub?: string; n: number }>, k: string, v: number) => {
      const cur = m.get(k) || { value: 0, n: 0 };
      cur.value += v;
      cur.n += 1;
      m.set(k, cur);
    };
    orders.forEach((o) => {
      bump(cust, o.customer?.shopName || "Unknown", o.totalAmount || 0);
      bump(reps, o.salesRep?.name || "Not Assigned", o.totalAmount || 0);
      bump(routes, o.customer?.route || "No route", o.totalAmount || 0);
    });
    [cust, reps, routes].forEach((m) => m.forEach((v) => (v.sub = `${v.n} bill${v.n === 1 ? "" : "s"}`)));

    // Products by units sent (qty + free)
    const prods = new Map<string, { value: number; sub?: string; free: number }>();
    let units = 0;
    let freeUnits = 0;
    orders.forEach((o) =>
      (o.items || []).forEach((it) => {
        const q = Number(it.quantity || 0);
        const f = Number(it.freeQuantity || 0);
        units += q + f;
        freeUnits += f;
        const cur = prods.get(it.productName) || { value: 0, free: 0 };
        cur.value += q + f;
        cur.free += f;
        prods.set(it.productName, cur);
      })
    );
    prods.forEach((v) => (v.sub = v.free > 0 ? `incl. ${v.free} free` : undefined));

    const returnItems = orders.reduce((s, o) => s + (o.returns || []).reduce((x, r) => x + Number(r.quantity || 0), 0), 0);
    const bills = orders.map((o) => o.totalAmount || 0);

    return {
      total,
      count: orders.length,
      statuses,
      delivered,
      customers: topRows(cust, 6),
      customerCount: cust.size,
      reps: topRows(reps, 6),
      routes: topRows(routes, 6),
      routeCount: routes.size,
      products: topRows(prods, 6),
      productCount: prods.size,
      units,
      freeUnits,
      returnItems,
      biggestBill: bills.length ? Math.max(...bills) : 0,
      smallestBill: bills.length ? Math.min(...bills) : 0,
    };
  }, [sheet.orders]);

  if (!a.count) return null;

  const deliveredPct = a.total > 0 ? Math.round((a.delivered.value / a.total) * 100) : 0;

  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-none">
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center justify-between gap-3 border-b bg-linear-to-r from-indigo-50/70 to-white px-5 py-3.5 text-left"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BarChart3 className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-base font-semibold text-slate-900">Load Analytics</span>
            <span className="block text-xs text-slate-500">Delivery progress, customers, reps, routes and products on this sheet</span>
          </span>
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-5 p-5">
          {/* Quick counts */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <MiniStat icon={ReceiptText} label="Bills" value={a.count.toLocaleString()} />
            <MiniStat icon={Store} label="Customers" value={a.customerCount.toLocaleString()} />
            <MiniStat icon={MapPin} label="Routes" value={a.routeCount.toLocaleString()} />
            <MiniStat
              icon={Package}
              label="Units sent"
              value={a.units.toLocaleString()}
              sub={a.freeUnits ? `${a.freeUnits.toLocaleString()} free · ${a.productCount} products` : `${a.productCount} products`}
            />
            <MiniStat icon={Coins} label="Biggest bill" value={rs(a.biggestBill)} sub={`Smallest ${rs(a.smallestBill)}`} />
            <MiniStat icon={Undo2} label="Return items" value={a.returnItems.toLocaleString()} />
          </div>

          {/* Delivery progress */}
          <div className="rounded-lg border p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">Bill value by delivery status</p>
                <p className="text-xs text-slate-500">
                  {a.delivered.count} of {a.count} bills delivered
                </p>
              </div>
              <p className="text-right">
                <span className="text-2xl font-bold tabular-nums text-slate-900">{deliveredPct}%</span>
                <span className="ml-1 text-xs text-slate-500">of value delivered</span>
              </p>
            </div>
            <div className="mt-3 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100">
              {a.statuses.map(([status, v]) => {
                const m = statusMeta(status);
                const pct = a.total > 0 ? (v.value / a.total) * 100 : 0;
                if (pct <= 0) return null;
                return (
                  <div
                    key={status}
                    className={cn("h-full first:rounded-l-full last:rounded-r-full", m.bar)}
                    style={{ width: `${pct}%` }}
                    title={`${m.label}: ${v.count} bill(s) · ${rs(v.value, 2)} (${pct.toFixed(1)}%)`}
                  />
                );
              })}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {a.statuses.map(([status, v]) => {
                const m = statusMeta(status);
                const Icon = m.icon;
                return (
                  <div key={status} className={cn("flex items-center gap-2.5 rounded-lg border px-3 py-2", m.chip)}>
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold">{m.label}</p>
                      <p className="text-[11px] text-slate-600">{v.count} bill{v.count === 1 ? "" : "s"}</p>
                    </div>
                    <p className="text-sm font-bold tabular-nums text-slate-900">{rs(v.value)}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rankings */}
          <div className="grid gap-4 lg:grid-cols-2">
            <RankList
              icon={Store}
              title="Top customers by bill value"
              data={a.customers}
              total={a.total}
              format={(v) => rs(v)}
              restLabel="other customers"
            />
            <RankList
              icon={Users}
              title="Sales reps by bill value"
              data={a.reps}
              total={a.total}
              format={(v) => rs(v)}
              restLabel="other reps"
            />
            <RankList
              icon={MapPin}
              title="Routes by bill value"
              data={a.routes}
              total={a.total}
              format={(v) => rs(v)}
              restLabel="other routes"
            />
            <RankList
              icon={Package}
              title="Top products by units sent"
              data={a.products}
              total={a.units}
              format={(v) => `${v.toLocaleString()} units`}
              restLabel="other products"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function MiniStat({ icon: Icon, label, value, sub }: { icon: React.ElementType; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border bg-slate-50/60 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-slate-500">
        <Icon className="h-3.5 w-3.5" />
        <span className="text-[11px] font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{value}</p>
      {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

function RankList({
  icon: Icon,
  title,
  data,
  total,
  format,
  restLabel,
}: {
  icon: React.ElementType;
  title: string;
  data: { rows: Row[]; rest: number; restCount: number };
  total: number;
  format: (v: number) => string;
  restLabel: string;
}) {
  const max = data.rows[0]?.value || 0;
  return (
    <div className="rounded-lg border p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Icon className="h-4 w-4 text-slate-500" />
        {title}
      </p>
      {data.rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">No data</p>
      ) : (
        <ul className="space-y-2.5">
          {data.rows.map((r) => {
            const share = total > 0 ? (r.value / total) * 100 : 0;
            return (
              <li key={r.key} title={`${r.label}: ${format(r.value)} (${share.toFixed(1)}%)`}>
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate font-medium text-slate-800">
                    {r.label}
                    {r.sub && <span className="ml-1.5 font-normal text-slate-400">{r.sub}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-900">
                    <span className="font-semibold">{format(r.value)}</span>
                    <span className="ml-1.5 inline-block w-10 text-right text-slate-500">{share.toFixed(0)}%</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${max > 0 ? Math.max(2, (r.value / max) * 100) : 0}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data.restCount > 0 && (
        <p className="mt-3 text-[11px] text-slate-500">
          + {data.restCount} {restLabel} · {format(data.rest)}
        </p>
      )}
    </div>
  );
}

/* ─────────────────────────── Orders table filter ─────────────────────────── */

type FilterableOrder = AnalyticsOrder & { invoiceNo?: string; orderId?: string; customer: AnalyticsOrder["customer"] & { address?: string } };

export function filterLoadingOrders<T extends FilterableOrder>(orders: T[], status: string, search: string): T[] {
  const q = search.trim().toLowerCase();
  return orders.filter((o) => {
    if (status !== "all" && o.status !== status) return false;
    if (!q) return true;
    return [o.invoiceNo, o.orderId, o.customer?.shopName, o.customer?.address, o.customer?.route, o.salesRep?.name]
      .some((v) => (v || "").toLowerCase().includes(q));
  });
}

export function OrderFilterBar({
  orders,
  status,
  onStatus,
  search,
  onSearch,
}: {
  orders: AnalyticsOrder[];
  status: string;
  onStatus: (s: string) => void;
  search: string;
  onSearch: (s: string) => void;
}) {
  const counts = new Map<string, number>();
  orders.forEach((o) => counts.set(o.status, (counts.get(o.status) || 0) + 1));
  const known = ["Delivered", "In Transit", "Loading", "Cancelled"];
  const present = [...counts.keys()].sort((x, y) => (known.indexOf(x) + 1 || 99) - (known.indexOf(y) + 1 || 99));

  const chip = (key: string, label: string, n: number, dot?: string) => (
    <button
      key={key}
      type="button"
      onClick={() => onStatus(key)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        status === key
          ? "border-slate-900 bg-slate-900 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      )}
    >
      {dot && <span className={cn("h-2 w-2 rounded-full", dot)} />}
      {label}
      <span className={cn("tabular-nums", status === key ? "text-slate-300" : "text-slate-400")}>{n}</span>
    </button>
  );

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap gap-1.5">
        {chip("all", "All", orders.length)}
        {present.map((s) => {
          const m = statusMeta(s);
          return chip(s, m.label, counts.get(s) || 0, m.dot);
        })}
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder="Search shop, invoice, route, rep…"
        className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:w-64"
      />
    </div>
  );
}

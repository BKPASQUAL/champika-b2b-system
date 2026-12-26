"use client";

import React from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CURRENCY_LABEL, type Currency } from "@/lib/import-costing";

export const BASE = "/dashboard/office/imports";

export const rs = (n: number, dp = 0) =>
  `Rs ${(n || 0).toLocaleString("en-LK", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
export const qty = (n: number) => (n || 0).toLocaleString("en-LK", { maximumFractionDigits: 2 });
export const money = (n: number, c: Currency) =>
  `${CURRENCY_LABEL[c]} ${(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
export const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "-");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabel = (d?: string | null) => (d ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : "No month");
export const dateLabel = (d?: string | null) => (d ? `${Number(d.slice(8, 10))} ${monthLabel(d)}` : "-");
/** Today in Sri Lanka, YYYY-MM-DD */
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
/** First day of this month and the next `count` months, plus `keep` if it is another date */
export function monthOptions(keep?: string | null, count = 24) {
  const [y, m] = today().split("-").map(Number);
  const list = Array.from({ length: count }, (_, i) => {
    const n = m - 1 + i;
    return `${y + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}-01`;
  });
  return keep && !list.includes(keep) ? [keep, ...list] : list;
}

export const STATUS_LABEL: Record<string, string> = {
  Planned: "Planned", Ordered: "Ordered", Shipped: "On the way", Arrived: "At port / clearing",
  Receiving: "Receiving…", Received: "In stock", Cancelled: "Cancelled",
};
const STATUS_CLASS: Record<string, string> = {
  Planned: "bg-slate-100 text-slate-700", Ordered: "bg-amber-100 text-amber-800", Shipped: "bg-blue-100 text-blue-700",
  Arrived: "bg-purple-100 text-purple-700", Receiving: "bg-purple-100 text-purple-700",
  Received: "bg-green-100 text-green-700", Cancelled: "bg-red-100 text-red-700",
};
export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_CLASS[status])}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export const profitClass = (n: number) => (n < 0 ? "text-red-600" : n > 0 ? "text-green-700" : "text-slate-900");

/** Saves to the imports API; shows the server's message when it fails. Returns the reply, or null. */
export async function send(url: string, method: "POST" | "PUT" | "DELETE", body?: unknown, done?: string): Promise<any | null> {
  try {
    const res = await fetch(`/api/imports/${url}`, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Could not save");
    if (done) toast.success(done);
    return data;
  } catch (e: any) {
    toast.error(e.message || "Could not save");
    return null;
  }
}

export const inputClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-indigo-300 disabled:opacity-60";

export function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

export function PageTitle({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {sub && <div className="text-sm text-muted-foreground">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** Loading and error screens. Returns null when the page can be shown. */
export function PageState({ loading, error, retry }: { loading: boolean; error: string | null; retry: () => void }) {
  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (!error) return null;
  const setup = error.includes("503");
  return (
    <div className="mx-auto max-w-lg rounded-xl border bg-card p-6 text-center">
      <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-amber-500" />
      <p className="font-semibold">{setup ? "One setup step is left" : "Could not load this page"}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {setup
          ? "Open Supabase → SQL Editor, run the file create-china-imports.sql, then press Try again."
          : error.includes("401") || error.includes("403")
          ? "Your login does not have access to China Imports. Log in again, or ask an admin to give you access."
          : "Check the connection and try again."}
      </p>
      <Button className="mt-4" variant="outline" onClick={retry}>Try again</Button>
    </div>
  );
}

export const thClass = "whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium text-muted-foreground";
export const tdClass = "px-3 py-2.5 align-top text-sm";

export function TableCard({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full">{children}</table></div>;
}

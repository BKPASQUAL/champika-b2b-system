"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Target,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  RefreshCw,
  ExternalLink,
  Calendar,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_COLOR_THEME } from "@/lib/bill-categories";
import type { ChBillRecord, RepChTargetSummary, TargetCategoryMeta } from "@/lib/ch-targets";

const fmtLkr = (n: number) => `LKR ${Math.round(n || 0).toLocaleString("en-LK")}`;

const getDefaultMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

type FilterTab = "all" | "qualified" | "pending" | "created" | "disqualified";

const STATUS_BADGE: Record<
  ChBillRecord["status"],
  { label: string; className: string }
> = {
  qualified: {
    label: "Qualified",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  pending_collection: {
    label: "Pending Collection",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  pending_cheque: {
    label: "Pending Cheque",
    className: "bg-sky-100 text-sky-800 border-sky-200",
  },
  disqualified_late: {
    label: "Disqualified (>100d)",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  disqualified_cheque: {
    label: "Cheque >105d",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  expired: {
    label: "Expired (>100d)",
    className: "bg-slate-200 text-slate-700 border-slate-300",
  },
};

function RepBillTargetsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCatId = searchParams.get("categoryId") || "";

  const [repId, setRepId] = useState<string>("");
  const [month, setMonth] = useState<string>(getDefaultMonth());
  const [categories, setCategories] = useState<TargetCategoryMeta[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(initialCatId);
  const [summary, setSummary] = useState<RepChTargetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");

  const loadData = useCallback(async (uid: string, targetMonth: string, catId: string) => {
    if (!uid) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ repId: uid, month: targetMonth });
      if (catId) qs.set("categoryId", catId);
      const res = await fetch(`/api/ch-targets?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      if (data.selectedCategory?.id && data.selectedCategory.id !== catId) {
        setSelectedCategoryId(data.selectedCategory.id);
      }
      setSummary(data.reps?.[0] ?? null);
    } catch (err) {
      console.error(err);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("currentUser");
      if (raw) {
        const u = JSON.parse(raw);
        if (u?.id) {
          setRepId(u.id);
          loadData(u.id, month, selectedCategoryId);
          return;
        }
      }
    } catch {
      // ignore
    }
    setLoading(false);
  }, [month, selectedCategoryId, loadData]);

  const activeCatMeta =
    categories.find((c) => c.id === selectedCategoryId) || categories[0] || null;
  const theme = activeCatMeta
    ? CATEGORY_COLOR_THEME[activeCatMeta.color] || CATEGORY_COLOR_THEME.sky
    : CATEGORY_COLOR_THEME.sky;

  const bills = summary?.bills ?? [];
  const filteredBills = bills.filter((b) => {
    if (filterTab === "qualified") return b.status === "qualified" && b.salaryMonth === month;
    if (filterTab === "pending")
      return b.status === "pending_collection" || b.status === "pending_cheque";
    if (filterTab === "created") return b.createdMonth === month;
    if (filterTab === "disqualified")
      return (
        b.status === "disqualified_late" ||
        b.status === "disqualified_cheque" ||
        b.status === "expired"
      );
    return true;
  });

  const fullMinK = Math.round((activeCatMeta?.tier2Min ?? 100000) / 1000);
  const halfMinK = Math.round((activeCatMeta?.tier1Min ?? 50000) / 1000);

  return (
    <div className="space-y-5 max-w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900">
            <Target className="h-6 w-6 text-sky-600" />
            {activeCatMeta ? `${activeCatMeta.name} Targets` : "Bill Target Analytics"}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Track your qualifying bills, collection deadlines, and salary month progress
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border rounded-lg px-2.5 h-9">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="border-0 p-0 h-7 w-36 text-xs sm:text-sm focus-visible:ring-0"
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => repId && loadData(repId, month, selectedCategoryId)}
            disabled={loading}
            className="h-9 w-9 shrink-0"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Category Switcher Pills (when multiple target categories exist) */}
      {categories.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const cTheme = CATEGORY_COLOR_THEME[cat.color] || CATEGORY_COLOR_THEME.sky;
            const isSelected = cat.id === activeCatMeta?.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setFilterTab("all");
                }}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
                  isSelected ? cTheme.badgeSolid : cTheme.badgeSoft
                )}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      )}

      {!loading && categories.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No bill target categories are currently enabled by Distribution Office.
        </Card>
      ) : (
        <>
          {/* Rules banner */}
          <div className={cn("rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs", theme.bannerClass)}>
            <Info className={cn("h-4 w-4 shrink-0 mt-0.5", theme.titleText)} />
            <div className="space-y-0.5">
              <p className={cn("font-semibold", theme.titleText)}>
                How {activeCatMeta?.name || "Bill"} Targets Are Calculated:
              </p>
              <p className={cn("opacity-90", theme.subText)}>
                <strong>LKR {(activeCatMeta?.tier2Min ?? 100000).toLocaleString()}+</strong> bill ={" "}
                <strong>1.0 bill</strong> ·{" "}
                <strong>LKR {(activeCatMeta?.tier1Min ?? 50000).toLocaleString()}+</strong> bill ={" "}
                <strong>0.5 bill</strong> (two {halfMinK}k bills = one {fullMinK}k bill).
                Bills count in the <strong>month they are collected</strong> (e.g. created in Dec, collected in Jan → counts for January salary).
                Collection must complete within <strong>100 days</strong>; cheque realize date must be within <strong>105 days</strong>.
              </p>
            </div>
          </div>

          {/* Progress Card */}
          <Card className={cn("border bg-white", theme.cardClass)}>
            <CardContent className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className={cn("text-xs font-semibold uppercase tracking-wider", theme.subText)}>
                    {activeCatMeta?.name} · Salary Month Progress ({month})
                  </p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                    {summary?.qualifiedUnits ?? 0}{" "}
                    <span className="text-base font-semibold text-muted-foreground">
                      / {summary?.targetUnits ?? activeCatMeta?.defaultTarget ?? 5} Target Bills
                    </span>
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span
                    className={cn(
                      "inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border",
                      (summary?.achievementPercent ?? 0) >= 100
                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                        : theme.badgeSoft
                    )}
                  >
                    {summary?.achievementPercent ?? 0}% Achieved
                  </span>
                  {summary && summary.qualifiedUnits < summary.targetUnits && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {(summary.targetUnits - summary.qualifiedUnits).toFixed(1).replace(/\.0$/, "")} more bill(s) needed
                    </p>
                  )}
                </div>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    (summary?.achievementPercent ?? 0) >= 100 ? "bg-emerald-600" : theme.dotBg
                  )}
                  style={{ width: `${summary?.achievementPercent ?? 0}%` }}
                />
              </div>
            </CardContent>
          </Card>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card className="border-emerald-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-emerald-700">Qualified Collected</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {summary?.qualifiedUnits ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {summary?.qualified100kCount ?? 0}×{fullMinK}k · {summary?.qualified50kCount ?? 0}×{halfMinK}k
                </p>
              </CardContent>
            </Card>

            <Card className="border-sky-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-sky-700">Created ({month})</span>
                  <FileText className="h-4 w-4 text-sky-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {summary?.createdUnits ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {summary?.created100kCount ?? 0}×{fullMinK}k · {summary?.created50kCount ?? 0}×{halfMinK}k
                </p>
              </CardContent>
            </Card>

            <Card className="border-amber-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-amber-700">Pending Collection</span>
                  <Clock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {summary?.pendingUnits ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {fmtLkr(summary?.pendingAmount ?? 0)} due
                  {summary?.pendingChequeCount ? ` · ${summary.pendingChequeCount} chq` : ""}
                </p>
              </CardContent>
            </Card>

            <Card className="border-red-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-red-700">Disqualified</span>
                  <AlertTriangle className="h-4 w-4 text-red-500" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {summary?.disqualifiedUnits ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {summary?.disqualifiedCount ?? 0} bill(s) &gt;100d / Chq &gt;105d
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Bills Table */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {activeCatMeta?.name} Qualifying Bills Breakdown
                  </CardTitle>
                  <CardDescription className="text-xs">
                    All {activeCatMeta?.code} bills ≥ LKR {(activeCatMeta?.tier1Min ?? 50000).toLocaleString()} related to {month}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${bills.length})` },
                      { id: "qualified", label: "Qualified" },
                      { id: "pending", label: "Pending Collection" },
                      { id: "created", label: "Created This Month" },
                      { id: "disqualified", label: "Disqualified" },
                    ] as { id: FilterTab; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterTab(tab.id)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
                        filterTab === tab.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 sm:p-6 sm:pt-0">
              {loading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-12 bg-muted/40 rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : filteredBills.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground text-sm">
                  No qualifying bills found for this filter.
                </div>
              ) : (
                <div className="overflow-x-auto border-t sm:border sm:rounded-lg">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Bill Date</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="text-center">Target Unit</TableHead>
                        <TableHead>Collection / Cheque</TableHead>
                        <TableHead>Salary Month</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredBills.map((b) => {
                        const badge = STATUS_BADGE[b.status];
                        return (
                          <TableRow key={b.invoiceId}>
                            <TableCell>
                              <button
                                type="button"
                                onClick={() => router.push(`/dashboard/rep/invoices/${b.invoiceId}`)}
                                className="font-mono text-xs font-semibold text-sky-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                {b.invoiceNo}
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            </TableCell>
                            <TableCell className="font-medium text-sm max-w-[180px] truncate">
                              {b.customerName}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {b.invoiceDate}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-sm whitespace-nowrap">
                              {fmtLkr(b.totalAmount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border", theme.badgeSoft)}>
                                {b.units} ({b.tier === "100k" ? `${fullMinK}k` : `${halfMinK}k`})
                              </span>
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="font-medium text-slate-800">
                                {b.collectionDate
                                  ? `${b.collectionDate} (${b.daysToCollect}d)`
                                  : b.chequeRealizeDate
                                  ? `Chq: ${b.chequeRealizeDate}`
                                  : `${b.daysSinceInvoice}d since bill`}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {b.statusReason}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs font-mono">
                              {b.salaryMonth || "Pending"}
                            </TableCell>
                            <TableCell>
                              <span
                                className={cn(
                                  "inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap",
                                  badge.className
                                )}
                              >
                                {badge.label}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

export default function RepChTargetsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading targets…</div>}>
      <RepBillTargetsContent />
    </Suspense>
  );
}

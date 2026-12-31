"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Target,
  Save,
  RefreshCw,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Eye,
  Info,
  Loader2,
  Tags,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { CATEGORY_COLOR_THEME } from "@/lib/bill-categories";
import type { ChBillRecord, RepChTargetSummary, TargetCategoryMeta } from "@/lib/ch-targets";

const fmtLkr = (n: number) => `LKR ${Math.round(n || 0).toLocaleString("en-LK")}`;

const getDefaultMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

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

export default function DistributionBillTargetsPage() {
  const [month, setMonth] = useState<string>(getDefaultMonth());
  const [categories, setCategories] = useState<TargetCategoryMeta[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [reps, setReps] = useState<RepChTargetSummary[]>([]);
  const [defaultTarget, setDefaultTarget] = useState<string>("5");
  const [savingDefault, setSavingDefault] = useState(false);
  const [editingTargets, setEditingTargets] = useState<Record<string, string>>({});
  const [savingRepId, setSavingRepId] = useState<string | null>(null);
  const [selectedRep, setSelectedRep] = useState<RepChTargetSummary | null>(null);
  const [totals, setTotals] = useState({
    targetUnits: 0,
    qualifiedUnits: 0,
    createdUnits: 0,
    pendingUnits: 0,
    disqualifiedUnits: 0,
  });

  const fetchReport = useCallback(async (targetMonth: string, catId: string) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month: targetMonth });
      if (catId) qs.set("categoryId", catId);
      const res = await fetch(`/api/ch-targets?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load bill targets");
      const data = await res.json();

      const cats: TargetCategoryMeta[] = Array.isArray(data.categories) ? data.categories : [];
      setCategories(cats);
      const resolvedCat: TargetCategoryMeta | null = data.selectedCategory ?? cats[0] ?? null;
      if (resolvedCat && resolvedCat.id !== catId) {
        setSelectedCategoryId(resolvedCat.id);
      }

      setReps(data.reps ?? []);
      setTotals(
        data.totals ?? {
          targetUnits: 0,
          qualifiedUnits: 0,
          createdUnits: 0,
          pendingUnits: 0,
          disqualifiedUnits: 0,
        }
      );
      setDefaultTarget(String(resolvedCat?.defaultTarget ?? data.config?.defaultTarget ?? 5));

      const map: Record<string, string> = {};
      for (const r of data.reps ?? []) {
        map[r.repId] = String(r.targetUnits);
      }
      setEditingTargets(map);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load target data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport(month, selectedCategoryId);
  }, [month, selectedCategoryId, fetchReport]);

  const activeCat =
    categories.find((c) => c.id === selectedCategoryId) || categories[0] || null;
  const theme = activeCat
    ? CATEGORY_COLOR_THEME[activeCat.color] || CATEGORY_COLOR_THEME.sky
    : CATEGORY_COLOR_THEME.sky;

  const handleSaveDefaultTarget = async () => {
    if (!activeCat) return;
    const val = parseFloat(defaultTarget);
    if (Number.isNaN(val) || val < 0) {
      toast.error("Please enter a valid target number");
      return;
    }
    setSavingDefault(true);
    try {
      const res = await fetch("/api/ch-targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId: activeCat.id, defaultTarget: val }),
      });
      if (!res.ok) throw new Error("Failed to save default target");
      toast.success(`${activeCat.name} default target updated to ${val} bills`);
      fetchReport(month, activeCat.id);
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSavingDefault(false);
    }
  };

  const handleSaveRepTarget = async (repId: string, repName: string) => {
    if (!activeCat) return;
    const val = parseFloat(editingTargets[repId]);
    if (Number.isNaN(val) || val < 0) {
      toast.error("Please enter a valid target number");
      return;
    }
    setSavingRepId(repId);
    try {
      const res = await fetch("/api/ch-targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId: activeCat.id, repId, monthlyTarget: val }),
      });
      if (!res.ok) throw new Error("Failed to update rep target");
      toast.success(`${repName}'s ${activeCat.name} target set to ${val} bills`);
      fetchReport(month, activeCat.id);
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSavingRepId(null);
    }
  };

  const fullMinK = Math.round((activeCat?.tier2Min ?? 100000) / 1000);
  const halfMinK = Math.round((activeCat?.tier1Min ?? 50000) / 1000);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900">
            <Target className="h-6 w-6 text-sky-600" />
            Bill Targets &amp; Collection Analytics
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage separate monthly bill targets per category and track qualified salary collections
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <Link href="/dashboard/office/distribution/bill-categories">
            <Button variant="outline" size="sm" className="h-9 gap-1.5">
              <Tags className="h-4 w-4" />
              Manage Categories
            </Button>
          </Link>
          <div className="flex items-center gap-1.5 bg-white border rounded-lg px-2.5 h-9">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="border-0 p-0 h-7 w-36 text-sm focus-visible:ring-0"
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => fetchReport(month, selectedCategoryId)}
            disabled={loading}
            className="h-9 w-9"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Category Switcher Tabs */}
      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const cTheme = CATEGORY_COLOR_THEME[cat.color] || CATEGORY_COLOR_THEME.sky;
            const isSelected = cat.id === activeCat?.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
                  isSelected ? cTheme.badgeSolid : cTheme.badgeSoft
                )}
              >
                {cat.name} ({cat.code})
              </button>
            );
          })}
        </div>
      )}

      {!loading && categories.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Target className="h-10 w-10 mx-auto text-muted-foreground opacity-40" />
          <p className="text-sm text-muted-foreground">
            No bill categories have target tracking enabled yet. Enable{" "}
            <strong>Count bills toward Rep Targets</strong> on any category to manage targets here.
          </p>
          <Link href="/dashboard/office/distribution/bill-categories">
            <Button>Open Bill Discount Categories</Button>
          </Link>
        </Card>
      ) : (
        <>
          {/* Rules + Per-Category Default Target Setting */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className={cn("lg:col-span-2 rounded-xl border p-4 flex items-start gap-3 text-xs sm:text-sm", theme.bannerClass)}>
              <Info className={cn("h-4 w-4 shrink-0 mt-0.5", theme.titleText)} />
              <div className="space-y-1">
                <p className={cn("font-semibold", theme.titleText)}>
                  {activeCat?.name} — Target Qualification Rules
                </p>
                <p className={cn("text-xs leading-relaxed opacity-90", theme.subText)}>
                  <strong>LKR {(activeCat?.tier2Min ?? 100000).toLocaleString()}+</strong> bill ={" "}
                  <strong>1.0 target bill</strong> ·{" "}
                  <strong>LKR {(activeCat?.tier1Min ?? 50000).toLocaleString()}+</strong> bill ={" "}
                  <strong>0.5 target bill</strong> (2 × {halfMinK}k = 1 × {fullMinK}k).
                  Counted only <strong>after full collection</strong> and attributed to the{" "}
                  <strong>collected salary month</strong>. Collection must complete within{" "}
                  <strong>100 days</strong>; cheques with realize date over <strong>105 days</strong> are excluded.
                </p>
              </div>
            </div>

            <Card className={cn("border", theme.cardClass)}>
              <CardContent className="p-4 flex flex-col justify-between gap-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    {activeCat?.name} Default Target (All Reps)
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Separate default target for {activeCat?.code} bills
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    value={defaultTarget}
                    onChange={(e) => setDefaultTarget(e.target.value)}
                    className="h-9 text-sm font-semibold"
                  />
                  <Button
                    onClick={handleSaveDefaultTarget}
                    disabled={savingDefault}
                    className="h-9 bg-slate-900 hover:bg-slate-800 text-white shrink-0"
                  >
                    {savingDefault ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Save className="h-4 w-4 mr-1.5" />
                        Save
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Team Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground font-medium">Team Target</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{totals.targetUnits}</p>
                <p className="text-[11px] text-muted-foreground">{activeCat?.code} target bills</p>
              </CardContent>
            </Card>
            <Card className="border-emerald-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-emerald-700 font-medium">Qualified ({month})</p>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold text-emerald-900 mt-1">{totals.qualifiedUnits}</p>
                <p className="text-[11px] text-emerald-700">Salary month collected</p>
              </CardContent>
            </Card>
            <Card className="border-sky-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-sky-700 font-medium">Created ({month})</p>
                  <FileText className="h-4 w-4 text-sky-600" />
                </div>
                <p className="text-2xl font-bold text-sky-900 mt-1">{totals.createdUnits}</p>
                <p className="text-[11px] text-sky-700">New {activeCat?.code} bills</p>
              </CardContent>
            </Card>
            <Card className="border-amber-200/80">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-amber-700 font-medium">Pending Collection</p>
                  <Clock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="text-2xl font-bold text-amber-900 mt-1">{totals.pendingUnits}</p>
                <p className="text-[11px] text-amber-700">Within 100d / 105d</p>
              </CardContent>
            </Card>
            <Card className="border-red-200/80 col-span-2 lg:col-span-1">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-red-700 font-medium">Disqualified</p>
                  <AlertTriangle className="h-4 w-4 text-red-500" />
                </div>
                <p className="text-2xl font-bold text-red-900 mt-1">{totals.disqualifiedUnits}</p>
                <p className="text-[11px] text-red-700">&gt;100d / Chq &gt;105d</p>
              </CardContent>
            </Card>
          </div>

          {/* Reps Performance & Target Table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base sm:text-lg">
                {activeCat?.name} — Sales Rep Targets &amp; Performance ({month})
              </CardTitle>
              <CardDescription>
                Set each rep&apos;s monthly target for <strong>{activeCat?.name}</strong> separately and click Inspect to view bills
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 sm:p-6 sm:pt-0">
              {loading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 bg-muted/40 rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : reps.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground text-sm">
                  No sales reps found.
                </div>
              ) : (
                <div className="overflow-x-auto border-t sm:border sm:rounded-lg">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sales Rep</TableHead>
                        <TableHead className="w-44">{activeCat?.code} Target</TableHead>
                        <TableHead className="text-center">Qualified (Salary)</TableHead>
                        <TableHead className="text-center">Created ({month})</TableHead>
                        <TableHead className="text-center">Pending Collection</TableHead>
                        <TableHead className="text-center">Disqualified</TableHead>
                        <TableHead className="w-32">Progress</TableHead>
                        <TableHead className="text-right">Bills</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reps.map((r) => (
                        <TableRow key={r.repId}>
                          <TableCell>
                            <div className="font-semibold text-sm text-slate-900">{r.repName}</div>
                            <div className="text-xs text-muted-foreground">{r.repEmail}</div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                min="0"
                                step="0.5"
                                value={editingTargets[r.repId] ?? String(r.targetUnits)}
                                onChange={(e) =>
                                  setEditingTargets((prev) => ({ ...prev, [r.repId]: e.target.value }))
                                }
                                className="h-8 w-20 text-sm text-center font-semibold"
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleSaveRepTarget(r.repId, r.repName)}
                                disabled={savingRepId === r.repId}
                                className="h-8 px-2.5 text-xs"
                              >
                                {savingRepId === r.repId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="font-bold text-emerald-700 text-sm">{r.qualifiedUnits}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {r.qualified100kCount}×{fullMinK}k · {r.qualified50kCount}×{halfMinK}k
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="font-semibold text-sky-800 text-sm">{r.createdUnits}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {r.created100kCount}×{fullMinK}k · {r.created50kCount}×{halfMinK}k
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="font-semibold text-amber-800 text-sm">{r.pendingUnits}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {fmtLkr(r.pendingAmount)}
                              {r.pendingChequeCount ? ` (${r.pendingChequeCount} chq)` : ""}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="font-semibold text-red-700 text-sm">
                              {r.disqualifiedUnits}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {r.disqualifiedCount} bill(s)
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <div className="flex justify-between text-[11px] font-semibold">
                                <span>{r.achievementPercent}%</span>
                                <span className="text-muted-foreground">
                                  {r.qualifiedUnits}/{r.targetUnits}
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    r.achievementPercent >= 100 ? "bg-emerald-600" : theme.dotBg
                                  )}
                                  style={{ width: `${r.achievementPercent}%` }}
                                />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedRep(r)}
                              className="h-8 text-xs"
                            >
                              <Eye className="h-3.5 w-3.5 mr-1" />
                              Inspect ({r.bills.length})
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Rep Bill Breakdown Dialog */}
      <Dialog open={!!selectedRep} onOpenChange={(open) => !open && setSelectedRep(null)}>
        <DialogContent className="w-[95vw] max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedRep?.repName} — {selectedRep?.categoryName} Bills ({month})
            </DialogTitle>
            <DialogDescription>
              Qualified: <strong>{selectedRep?.qualifiedUnits}</strong> / Target:{" "}
              <strong>{selectedRep?.targetUnits}</strong> · Pending Collection:{" "}
              <strong>{selectedRep?.pendingUnits}</strong>
            </DialogDescription>
          </DialogHeader>

          {selectedRep && selectedRep.bills.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No qualifying {selectedRep.categoryCode} bills found for this rep in {month}.
            </div>
          ) : (
            <div className="overflow-x-auto border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Bill Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-center">Unit</TableHead>
                    <TableHead>Collection / Cheque</TableHead>
                    <TableHead>Salary Month</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(selectedRep?.bills ?? []).map((b) => {
                    const badge = STATUS_BADGE[b.status];
                    return (
                      <TableRow key={b.invoiceId}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {b.invoiceNo}
                        </TableCell>
                        <TableCell className="text-sm font-medium">{b.customerName}</TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {b.invoiceDate}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold whitespace-nowrap">
                          {fmtLkr(b.totalAmount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className={cn("text-[11px] font-bold px-2 py-0.5 rounded-full border", theme.badgeSoft)}>
                            {b.units} ({b.tier === "100k" ? `${fullMinK}k` : `${halfMinK}k`})
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">
                            {b.collectionDate
                              ? `${b.collectionDate} (${b.daysToCollect}d)`
                              : b.chequeRealizeDate
                              ? `Chq: ${b.chequeRealizeDate}`
                              : `${b.daysSinceInvoice}d elapsed`}
                          </div>
                          <div className="text-[11px] text-muted-foreground">{b.statusReason}</div>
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
        </DialogContent>
      </Dialog>
    </div>
  );
}

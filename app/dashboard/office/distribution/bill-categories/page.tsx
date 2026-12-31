"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Tags,
  Plus,
  Trash2,
  Target,
  Percent,
  Power,
  ArrowRight,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CATEGORY_COLOR_THEME,
  doesProductMatchCategory,
  type BillDiscountCategory,
} from "@/lib/bill-categories";

interface CatalogProduct {
  id: string;
  supplier: string;
  category: string;
}

export default function DistributionBillCategoriesPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<BillDiscountCategory[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [catRes, prodRes] = await Promise.all([
        fetch("/api/bill-categories"),
        fetch("/api/products").catch(() => null),
      ]);

      if (catRes.ok) {
        const catData = await catRes.json();
        setCategories(Array.isArray(catData.categories) ? catData.categories : []);
      }

      if (prodRes && prodRes.ok) {
        const raw = await prodRes.json();
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.products) ? raw.products : [];
        setProducts(
          list
            .filter(
              (p: any) =>
                p.subCategory !== "Retail Exclusive" &&
                p.sub_category !== "Retail Exclusive" &&
                !p.retailOnly &&
                !p.retail_only
            )
            .map((p: any) => ({
              id: p.id,
              supplier: p.supplier_name || p.supplier || "",
              category: p.category || "",
            }))
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load bill categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleToggleActive = async (cat: BillDiscountCategory) => {
    try {
      const res = await fetch("/api/bill-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: { ...cat, isActive: !cat.isActive } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update");
      setCategories(data.categories);
      toast.success(`${cat.name} ${!cat.isActive ? "enabled" : "disabled"}`);
    } catch (err: any) {
      toast.error(err?.message || "Update failed");
    }
  };

  const handleDelete = async (cat: BillDiscountCategory) => {
    if (!confirm(`Delete bill category "${cat.name}"?`)) return;
    try {
      const res = await fetch("/api/bill-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: cat.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete");
      setCategories(data.categories);
      toast.success(`"${cat.name}" deleted`);
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900">
            <Tags className="h-6 w-6 text-sky-600" />
            Bill Discount Categories
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Create &amp; manage bill categories with custom discounts, highlight colors, targets, and dedicated product lists
          </p>
        </div>
        <Button
          onClick={() => router.push("/dashboard/office/distribution/bill-categories/new")}
          className="bg-slate-900 hover:bg-slate-800 text-white shrink-0"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          New Category
        </Button>
      </div>

      {/* Category Cards */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-52 rounded-xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Tags className="h-10 w-10 mx-auto text-muted-foreground opacity-40" />
          <p className="text-sm text-muted-foreground">No bill discount categories configured yet.</p>
          <Button onClick={() => router.push("/dashboard/office/distribution/bill-categories/new")}>
            Create First Category
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {categories.map((cat) => {
            const theme = CATEGORY_COLOR_THEME[cat.color] || CATEGORY_COLOR_THEME.sky;
            const matchedCount = products.filter((p) => doesProductMatchCategory(p, cat)).length;

            return (
              <Card
                key={cat.id}
                className={cn(
                  "overflow-hidden transition-all",
                  cat.isActive ? theme.cardClass : "opacity-65 border-slate-200 bg-slate-50/50"
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span
                          className={cn(
                            "text-xs font-extrabold px-2.5 py-0.5 rounded-full",
                            theme.badgeSolid
                          )}
                        >
                          {cat.code}
                        </span>
                        <CardTitle className="text-base sm:text-lg truncate">{cat.name}</CardTitle>
                        {!cat.isActive && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                            Disabled
                          </span>
                        )}
                        {cat.countsTowardTarget && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            <Target className="h-3 w-3" />
                            Separate Target
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        title={cat.isActive ? "Disable category" : "Enable category"}
                        onClick={() => handleToggleActive(cat)}
                      >
                        <Power
                          className={cn(
                            "h-4 w-4",
                            cat.isActive ? "text-emerald-600" : "text-slate-400"
                          )}
                        />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => handleDelete(cat)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  {/* Discount Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {cat.tier1Min > 0 && cat.tier1Percent > 0 && (
                      <span className={cn("px-2.5 py-1 rounded-full font-semibold border", theme.badgeSoft)}>
                        LKR {cat.tier1Min.toLocaleString()}+ → {cat.tier1Percent}%
                      </span>
                    )}
                    {cat.tier2Min > 0 && cat.tier2Percent > 0 && (
                      <span className={cn("px-2.5 py-1 rounded-full font-semibold border", theme.badgeSoft)}>
                        LKR {cat.tier2Min.toLocaleString()}+ → {cat.tier2Percent}%
                      </span>
                    )}
                    {cat.cashDiscountPercent > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <Percent className="h-3 w-3" />
                        Cash Discount: {cat.cashDiscountPercent}%
                      </span>
                    )}
                  </div>

                  {/* Assigned Rules Summary */}
                  <div className="rounded-lg bg-white/80 border p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Total Matched Products
                      </span>
                      <span className="font-bold text-slate-900">{matchedCount} items</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Whole Suppliers ({cat.suppliers.length}):{" "}
                      </span>
                      <span className="text-slate-800 font-medium">
                        {cat.suppliers.length > 0 ? cat.suppliers.join(", ") : "None"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                        Selected Products ({cat.productIds.length}):{" "}
                      </span>
                      <span className="text-slate-800 font-medium">
                        {cat.productIds.length > 0
                          ? `${cat.productIds.length} individual item(s)`
                          : "None"}
                      </span>
                    </div>
                  </div>

                  {/* Dedicated Manage Page Button */}
                  <Button
                    onClick={() =>
                      router.push(`/dashboard/office/distribution/bill-categories/${cat.id}`)
                    }
                    variant="outline"
                    className="w-full h-9 text-xs font-semibold justify-between bg-white hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-1.5">
                      <Settings2 className="h-3.5 w-3.5 text-sky-600" />
                      Manage Category &amp; Products
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

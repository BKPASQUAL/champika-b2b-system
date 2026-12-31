"use client";

import React, { useState, useEffect, useMemo, use } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Save,
  Loader2,
  Check,
  Search,
  Target,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Power,
  Trash2,
  Pencil,
  ArrowUpDown,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CATEGORY_COLOR_THEME,
  doesProductMatchCategory,
  type BillCategoryColor,
  type BillDiscountCategory,
} from "@/lib/bill-categories";
import { ProductDialogs } from "../../products/_components/ProductDialogs";
import type { Product as CatalogFullProduct, ProductFormData } from "../../products/types";

interface CatalogProduct {
  id: string;
  name: string;
  sku: string;
  supplier: string;
  category: string;
  stock: number;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  mrp: number;
  raw: CatalogFullProduct;
}

const COLOR_OPTIONS: { value: BillCategoryColor; label: string; swatch: string }[] = [
  { value: "sky", label: "Light Blue", swatch: "bg-sky-400" },
  { value: "emerald", label: "Light Green", swatch: "bg-emerald-400" },
  { value: "violet", label: "Light Purple", swatch: "bg-violet-400" },
  { value: "amber", label: "Light Amber", swatch: "bg-amber-400" },
  { value: "rose", label: "Light Rose", swatch: "bg-rose-400" },
];

const emptyForm = (): BillDiscountCategory => ({
  id: "",
  name: "",
  code: "",
  color: "sky",
  isActive: true,
  countsTowardTarget: false,
  suppliers: [],
  productCategories: [],
  productIds: [],
  tier1Min: 50000,
  tier1Percent: 2,
  tier2Min: 100000,
  tier2Percent: 4,
  cashDiscountPercent: 5,
});

const PAGE_SIZE = 50;

export default function ManageBillCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const isNew = id === "new";
  const router = useRouter();

  const [allCategories, setAllCategories] = useState<BillDiscountCategory[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [form, setForm] = useState<BillDiscountCategory>(emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Bulk rule section toggle (optional whole-supplier / whole-category rules)
  const [showBulkRules, setShowBulkRules] = useState(false);

  // Product table filters & sorting
  const [search, setSearch] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [marginFilter, setMarginFilter] = useState<
    "all" | "50plus" | "40plus" | "35plus" | "20to50" | "1to20" | "below1"
  >("all");
  const [sortBy, setSortBy] = useState<
    | "default"
    | "marginPctDesc"
    | "marginPctAsc"
    | "marginValDesc"
    | "marginValAsc"
    | "stockDesc"
    | "stockAsc"
    | "priceDesc"
    | "nameAsc"
  >("default");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"all" | "assigned" | "unassigned">("all");
  const [page, setPage] = useState(1);

  // Full Product Catalog Edit Dialog state (uses exact same ProductDialogs & PATCH /api/products/[id])
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<CatalogFullProduct | null>(null);
  const [dialogCategories, setDialogCategories] = useState<{ id: string; name: string; parent_id?: string }[]>([]);
  const [dialogSuppliers, setDialogSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [productFormData, setProductFormData] = useState<ProductFormData>({
    sku: "",
    companyCode: "",
    name: "",
    category: "",
    subCategory: "",
    brand: "",
    subBrand: "",
    modelType: "",
    subModel: "",
    sizeSpec: "",
    supplier: "",
    stock: "",
    minStock: "",
    mrp: "",
    sellingPrice: "",
    retailPrice: "",
    costPrice: "",
    images: [],
    unitOfMeasure: "Pcs",
    isActive: true,
  });

  const loadProductsAndCategories = async (preserveForm = false) => {
    const [catRes, prodRes, settingCatsRes, rawSupRes, settingSupRes] = await Promise.all([
      fetch("/api/bill-categories"),
      fetch("/api/products").catch(() => null),
      fetch("/api/settings/categories?type=category").catch(() => null),
      fetch("/api/suppliers").catch(() => null),
      fetch("/api/settings/categories?type=supplier").catch(() => null),
    ]);

    let cats: BillDiscountCategory[] = [];
    if (catRes.ok) {
      const catData = await catRes.json();
      cats = Array.isArray(catData.categories) ? catData.categories : [];
      setAllCategories(cats);
    }

    if (!preserveForm && !isNew) {
      const found = cats.find((c) => c.id === id);
      if (found) {
        setForm({
          ...found,
          suppliers: [...found.suppliers],
          productCategories: [...found.productCategories],
          productIds: [...found.productIds],
        });
        if (found.suppliers.length > 0 || found.productCategories.length > 0) {
          setShowBulkRules(true);
        }
      } else {
        toast.error("Bill category not found");
        router.replace("/dashboard/office/distribution/bill-categories");
        return;
      }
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
              !p.retail_only &&
              Number(p.costPrice ?? p.cost_price ?? 0) > 1
          )
          .map((p: any) => ({
            id: p.id,
            name: p.name || "",
            sku: p.sku || "",
            supplier: p.supplier_name || p.supplier || "",
            category: p.category || "",
            stock: Number(p.stock ?? p.stock_quantity ?? 0),
            unit: p.unitOfMeasure || p.unit_of_measure || "",
            costPrice: Number(p.costPrice ?? p.cost_price ?? 0),
            sellingPrice: Number(p.sellingPrice ?? p.selling_price ?? 0),
            mrp: Number(p.mrp ?? 0),
            raw: p as CatalogFullProduct,
          }))
      );
    }

    if (settingCatsRes && settingCatsRes.ok) {
      const d = await settingCatsRes.json();
      if (Array.isArray(d)) setDialogCategories(d);
    }

    const rawSups = rawSupRes && rawSupRes.ok ? await rawSupRes.json().catch(() => []) : [];
    const setSups = settingSupRes && settingSupRes.ok ? await settingSupRes.json().catch(() => []) : [];
    const combinedSups = [
      { id: "orange-orel", name: "Orange (Orel Corporation)" },
      ...(Array.isArray(rawSups) ? rawSups : []),
      ...(Array.isArray(setSups) ? setSups : []),
    ].filter((v, i, a) => v?.name && a.findIndex((t) => t.name === v.name) === i);
    setDialogSuppliers(combinedSups);
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        await loadProductsAndCategories(false);
      } catch (err) {
        console.error(err);
        toast.error("Failed to load category data");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [id, isNew, router]);

  const allSuppliers = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.supplier?.trim()) set.add(p.supplier.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const allProductCategories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category?.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  // Exclusivity map: what is owned by OTHER categories
  const ownedByOther = useMemo(() => {
    const norm = (s: string) => s.trim().toLowerCase();
    const supOwner = new Map<string, string>();
    const catOwner = new Map<string, string>();
    const prodOwner = new Map<string, string>();

    for (const other of allCategories) {
      if (other.id === form.id) continue;
      other.suppliers.forEach((s) => supOwner.set(norm(s), other.name));
      other.productCategories.forEach((c) => catOwner.set(norm(c), other.name));
      other.productIds.forEach((pid) => prodOwner.set(pid, other.name));
    }

    for (const p of products) {
      if (prodOwner.has(p.id)) continue;
      const sOwner = p.supplier ? supOwner.get(norm(p.supplier)) : undefined;
      if (sOwner) {
        prodOwner.set(p.id, sOwner);
        continue;
      }
      const cOwner = p.category ? catOwner.get(norm(p.category)) : undefined;
      if (cOwner) {
        prodOwner.set(p.id, cOwner);
      }
    }

    return { supOwner, catOwner, prodOwner };
  }, [allCategories, form.id, products]);

  const selectedProductIdSet = useMemo(() => new Set(form.productIds), [form.productIds]);

  // Check if product is matched via whole-supplier or whole-category rule on THIS category
  const isMatchedByBulkRule = (p: CatalogProduct) => {
    const norm = (s?: string) => (s || "").trim().toLowerCase();
    const sup = norm(p.supplier);
    if (
      sup &&
      form.suppliers.some((s) => {
        const t = norm(s);
        return t === "china" || t === "ch" ? sup.includes("china") || sup === "ch" : sup === t || sup.includes(t);
      })
    ) {
      return "supplier";
    }
    const cat = norm(p.category);
    if (cat && form.productCategories.some((c) => norm(c) === cat)) {
      return "category";
    }
    return null;
  };

  // Total products currently matched by this category
  const totalMatchedCount = useMemo(
    () => products.filter((p) => doesProductMatchCategory(p, form)).length,
    [products, form]
  );

  const getMarginPct = (p: CatalogProduct) =>
    p.sellingPrice > 0 ? ((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100 : 0;

  // Filtered & sorted products for table
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const terms = q ? q.split(/\s+/) : [];

    const list = products.filter((p) => {
      if (supplierFilter !== "all" && p.supplier !== supplierFilter) return false;
      if (catFilter !== "all" && p.category !== catFilter) return false;
      if (inStockOnly && p.stock <= 0) return false;

      const pct = getMarginPct(p);
      if (marginFilter === "50plus" && pct < 50) return false;
      if (marginFilter === "40plus" && pct < 40) return false;
      if (marginFilter === "35plus" && pct < 35) return false;
      if (marginFilter === "20to50" && (pct < 20 || pct >= 50)) return false;
      if (marginFilter === "1to20" && (pct < 1 || pct >= 20)) return false;
      if (marginFilter === "below1" && pct >= 1) return false;

      const inThis = selectedProductIdSet.has(p.id) || Boolean(isMatchedByBulkRule(p));
      const inOther = ownedByOther.prodOwner.has(p.id);

      if (viewMode === "assigned" && !inThis) return false;
      if (viewMode === "unassigned" && (inThis || inOther)) return false;

      if (terms.length > 0) {
        const hay = `${p.name} ${p.sku} ${p.supplier} ${p.category}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    if (sortBy === "default") return list;

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "marginPctDesc":
          return getMarginPct(b) - getMarginPct(a);
        case "marginPctAsc":
          return getMarginPct(a) - getMarginPct(b);
        case "marginValDesc":
          return (b.sellingPrice - b.costPrice) - (a.sellingPrice - a.costPrice);
        case "marginValAsc":
          return (a.sellingPrice - a.costPrice) - (b.sellingPrice - b.costPrice);
        case "stockDesc":
          return b.stock - a.stock;
        case "stockAsc":
          return a.stock - b.stock;
        case "priceDesc":
          return b.sellingPrice - a.sellingPrice;
        case "nameAsc":
          return a.name.localeCompare(b.name);
        default:
          return 0;
      }
    });
  }, [
    products,
    supplierFilter,
    catFilter,
    inStockOnly,
    marginFilter,
    sortBy,
    viewMode,
    search,
    selectedProductIdSet,
    form.suppliers,
    form.productCategories,
    ownedByOther.prodOwner,
  ]);

  // Reset page when filters or sort change
  useEffect(() => {
    setPage(1);
  }, [search, supplierFilter, catFilter, marginFilter, sortBy, inStockOnly, viewMode]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, page]);

  const toggleProduct = (productId: string) => {
    if (ownedByOther.prodOwner.has(productId)) return;
    setForm((prev) => {
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((x) => x !== productId)
          : [...prev.productIds, productId],
      };
    });
  };

  const toggleBulkRule = (field: "suppliers" | "productCategories", val: string) => {
    setForm((prev) => {
      const list = prev[field];
      const next = list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
      return { ...prev, [field]: next };
    });
  };

  const handleSelectAllFiltered = () => {
    const eligibleIds = filteredProducts
      .filter((p) => !ownedByOther.prodOwner.has(p.id) && !isMatchedByBulkRule(p))
      .map((p) => p.id);

    if (eligibleIds.length === 0) {
      toast.info("No additional unassigned products in current filter");
      return;
    }

    setForm((prev) => {
      const merged = new Set([...prev.productIds, ...eligibleIds]);
      return { ...prev, productIds: Array.from(merged) };
    });
    toast.success(`Selected ${eligibleIds.length} product(s) from current filter`);
  };

  const handleRemoveAllFiltered = () => {
    const filteredSet = new Set(filteredProducts.map((p) => p.id));
    setForm((prev) => ({
      ...prev,
      productIds: prev.productIds.filter((pid) => !filteredSet.has(pid)),
    }));
    toast.success("Removed filtered individual products from this category");
  };

  const handleOpenFullProductEdit = (p: CatalogProduct, e: React.MouseEvent) => {
    e.stopPropagation();
    const full = p.raw;
    setSelectedProduct(full);
    setProductFormData({
      sku: full.sku || "",
      companyCode: full.companyCode || "",
      name: full.name || "",
      category: full.category || "",
      subCategory: full.subCategory || "",
      brand: full.brand || "",
      subBrand: full.subBrand || "",
      modelType: full.modelType || "",
      subModel: full.subModel || "",
      productFamily: full.productFamily || "",
      sizeSpec: full.sizeSpec || "",
      supplier: full.supplier || p.supplier || "",
      stock: String(full.stock ?? p.stock ?? 0),
      minStock: String(full.minStock ?? 0),
      mrp: String(full.mrp ?? p.mrp ?? 0),
      sellingPrice: String(full.sellingPrice ?? p.sellingPrice ?? 0),
      retailPrice: full.retailPrice != null ? String(full.retailPrice) : "",
      costPrice: String(full.costPrice ?? p.costPrice ?? 0),
      images: Array.isArray(full.images) ? full.images : [],
      unitOfMeasure: full.unitOfMeasure || p.unit || "Pcs",
      isActive: full.isActive !== false,
    });
    setEditDialogOpen(true);
  };

  const handleSaveFullProduct = async () => {
    if (!selectedProduct) return;
    if (!productFormData.name || !productFormData.category || !productFormData.supplier) {
      toast.error("Please fill required fields (Name, Category, Supplier)");
      return;
    }

    const payload = {
      ...productFormData,
      stock: Number(productFormData.stock) || 0,
      minStock: Number(productFormData.minStock) || 0,
      mrp: Number(productFormData.mrp) || 0,
      sellingPrice: Number(productFormData.sellingPrice) || 0,
      retailPrice:
        productFormData.retailPrice !== "" && productFormData.retailPrice !== undefined
          ? Number(productFormData.retailPrice)
          : null,
      costPrice: Number(productFormData.costPrice) || 0,
    };

    try {
      const res = await fetch(`/api/products/${selectedProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update product");
      }

      toast.success("Product updated successfully");
      setEditDialogOpen(false);
      setSelectedProduct(null);
      await loadProductsAndCategories(true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update product");
    }
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error("Category name is required");
      return;
    }
    if (
      form.suppliers.length === 0 &&
      form.productCategories.length === 0 &&
      form.productIds.length === 0
    ) {
      toast.error("Select at least one product, supplier, or product category");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/bill-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: form }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save category");

      toast.success(`"${form.name}" saved (${totalMatchedCount} products matched)`);
      if (isNew && data.category?.id) {
        router.replace(`/dashboard/office/distribution/bill-categories/${data.category.id}`);
      } else {
        setAllCategories(data.categories || []);
      }
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isNew || !form.id) return;
    if (!confirm(`Delete bill category "${form.name}"?`)) return;
    try {
      const res = await fetch("/api/bill-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: form.id }),
      });
      if (!res.ok) throw new Error("Failed to delete");
      toast.success(`"${form.name}" deleted`);
      router.push("/dashboard/office/distribution/bill-categories");
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    }
  };

  const theme = CATEGORY_COLOR_THEME[form.color] || CATEGORY_COLOR_THEME.sky;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="outline"
            size="icon"
            onClick={() => router.push("/dashboard/office/distribution/bill-categories")}
            className="h-9 w-9 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {form.code && (
                <span className={cn("text-xs font-extrabold px-2.5 py-0.5 rounded-full", theme.badgeSolid)}>
                  {form.code}
                </span>
              )}
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
                {isNew ? "Create Bill Category" : form.name || "Manage Category"}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              {totalMatchedCount} product(s) currently assigned to this category
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isNew && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDelete}
              className="h-9 text-destructive border-red-200 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4 mr-1.5" />
              Delete
            </Button>
          )}
          <Button
            onClick={handleSave}
            disabled={saving}
            className="h-9 bg-slate-900 hover:bg-slate-800 text-white"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <Save className="h-4 w-4 mr-1.5" />
            )}
            Save Category
          </Button>
        </div>
      </div>

      {/* Section 1: Category Details & Discount Rules */}
      <Card className={cn("border", theme.cardClass)}>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Category Settings &amp; Discount Plan</CardTitle>
          <CardDescription className="text-xs">
            Configure name, highlight color, volume tier discounts, cash discount %, and target tracking
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Name, Code, Status, Targets */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Category Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. CH Bill, Orange Special"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Short Badge Code *</Label>
              <Input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="e.g. CH"
                maxLength={10}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Status</Label>
              <button
                type="button"
                onClick={() => setForm({ ...form, isActive: !form.isActive })}
                className={cn(
                  "w-full h-10 flex items-center justify-between px-3 rounded-md border text-xs font-semibold cursor-pointer transition-colors",
                  form.isActive
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Power className="h-3.5 w-3.5" />
                  {form.isActive ? "Active" : "Disabled"}
                </span>
                <span>{form.isActive ? "ON" : "OFF"}</span>
              </button>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Rep Targets</Label>
              <button
                type="button"
                onClick={() => setForm({ ...form, countsTowardTarget: !form.countsTowardTarget })}
                className={cn(
                  "w-full h-10 flex items-center justify-between px-3 rounded-md border text-xs font-semibold cursor-pointer transition-colors",
                  form.countsTowardTarget
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : "bg-white border-slate-200 text-slate-600"
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5" />
                  Separate Target
                </span>
                <span>{form.countsTowardTarget ? "YES" : "NO"}</span>
              </button>
            </div>
          </div>

          {/* Highlight Color + Discount Tiers */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-5 space-y-1.5">
              <Label className="text-xs font-semibold">Highlight Color</Label>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setForm({ ...form, color: c.value })}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-all",
                      form.color === c.value
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    )}
                  >
                    <span className={cn("h-2.5 w-2.5 rounded-full", c.swatch)} />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px]">Tier 1 Min (LKR)</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.tier1Min}
                  onChange={(e) => setForm({ ...form, tier1Min: Number(e.target.value) || 0 })}
                  className="h-9 bg-white text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Tier 1 Disc %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={form.tier1Percent}
                  onChange={(e) => setForm({ ...form, tier1Percent: Number(e.target.value) || 0 })}
                  className="h-9 bg-white text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Tier 2 Min (LKR)</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.tier2Min}
                  onChange={(e) => setForm({ ...form, tier2Min: Number(e.target.value) || 0 })}
                  className="h-9 bg-white text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Tier 2 Disc %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={form.tier2Percent}
                  onChange={(e) => setForm({ ...form, tier2Percent: Number(e.target.value) || 0 })}
                  className="h-9 bg-white text-xs"
                />
              </div>
              <div className="col-span-2 sm:col-span-1 space-y-1">
                <Label className="text-[11px] text-emerald-700 font-semibold">Cash Disc %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={form.cashDiscountPercent}
                  onChange={(e) =>
                    setForm({ ...form, cashDiscountPercent: Number(e.target.value) || 0 })
                  }
                  className="h-9 bg-white text-xs border-emerald-300 font-bold"
                />
              </div>
            </div>
          </div>

          {/* Optional Whole-Supplier / Whole-Category Auto Rules */}
          <div className="border-t pt-3">
            <button
              type="button"
              onClick={() => setShowBulkRules((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              {showBulkRules ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              Optional: Auto-include entire Supplier(s) or Product Category ({form.suppliers.length} suppliers · {form.productCategories.length} categories)
            </button>

            {showBulkRules && (
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[11px] uppercase text-muted-foreground font-semibold">
                    Whole Suppliers (includes ALL items from supplier)
                  </Label>
                  <div className="rounded-lg border p-2.5 max-h-36 overflow-y-auto flex flex-wrap gap-1.5 bg-white">
                    {allSuppliers.map((sup) => {
                      const active = form.suppliers.includes(sup);
                      const otherOwner = ownedByOther.supOwner.get(sup.trim().toLowerCase());
                      return (
                        <button
                          key={sup}
                          type="button"
                          disabled={Boolean(otherOwner) && !active}
                          onClick={() => toggleBulkRule("suppliers", sup)}
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors",
                            active
                              ? "bg-sky-600 text-white border-sky-600 cursor-pointer"
                              : otherOwner
                              ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer"
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {sup}
                          {otherOwner && !active && (
                            <span className="text-[10px] font-normal text-slate-500">({otherOwner})</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] uppercase text-muted-foreground font-semibold">
                    Whole Product Categories
                  </Label>
                  <div className="rounded-lg border p-2.5 max-h-36 overflow-y-auto flex flex-wrap gap-1.5 bg-white">
                    {allProductCategories.map((catName) => {
                      const active = form.productCategories.includes(catName);
                      const otherOwner = ownedByOther.catOwner.get(catName.trim().toLowerCase());
                      return (
                        <button
                          key={catName}
                          type="button"
                          disabled={Boolean(otherOwner) && !active}
                          onClick={() => toggleBulkRule("productCategories", catName)}
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors",
                            active
                              ? "bg-sky-600 text-white border-sky-600 cursor-pointer"
                              : otherOwner
                              ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer"
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {catName}
                          {otherOwner && !active && (
                            <span className="text-[10px] font-normal text-slate-500">({otherOwner})</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Full-Page Product Selector (Filter by Supplier / Category & Pick Specific Products!) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                Manage Products ({totalMatchedCount} Assigned)
              </CardTitle>
              <CardDescription className="text-xs">
                Filter by supplier or category to select specific products one-by-one, or bulk select all filtered items. Products in another category are locked.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${products.length})` },
                  { id: "assigned", label: `Assigned (${totalMatchedCount})` },
                  { id: "unassigned", label: "Unassigned Only" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors",
                    viewMode === tab.id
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

        <CardContent className="space-y-3.5">
          {/* Row 1: Search, Supplier, Category, Sort */}
          <div className="rounded-xl border bg-slate-50/70 p-3 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
              <div className="lg:col-span-4 relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by product name or SKU..."
                  className="pl-9 h-9 text-xs bg-white"
                />
              </div>

              <div className="lg:col-span-3">
                <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                  <SelectTrigger className="w-full h-9 text-xs bg-white">
                    <SelectValue placeholder="Filter by Supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Suppliers</SelectItem>
                    {allSuppliers.map((sup) => (
                      <SelectItem key={sup} value={sup}>
                        {sup}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="lg:col-span-2">
                <Select value={catFilter} onValueChange={setCatFilter}>
                  <SelectTrigger className="w-full h-9 text-xs bg-white">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {allProductCategories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="lg:col-span-3">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
                  <SelectTrigger className="w-full h-9 text-xs bg-white">
                    <div className="flex items-center gap-1.5 truncate">
                      <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <SelectValue placeholder="Sort by" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Sort: Default</SelectItem>
                    <SelectItem value="marginPctDesc">Margin %: High → Low</SelectItem>
                    <SelectItem value="marginPctAsc">Margin %: Low → High</SelectItem>
                    <SelectItem value="marginValDesc">Margin (LKR): High → Low</SelectItem>
                    <SelectItem value="marginValAsc">Margin (LKR): Low → High</SelectItem>
                    <SelectItem value="stockDesc">Stock: High → Low</SelectItem>
                    <SelectItem value="stockAsc">Stock: Low → High</SelectItem>
                    <SelectItem value="priceDesc">Selling Price: High → Low</SelectItem>
                    <SelectItem value="nameAsc">Name: A → Z</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 2: Margin % Range Pills + In-Stock Toggle + Bulk Select Actions */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-2 border-t border-slate-200/70">
              <div className="flex items-center flex-wrap gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase mr-1">
                  Margin %:
                </span>
                {(
                  [
                    { id: "all", label: "All", activeCls: "bg-slate-900 text-white border-slate-900" },
                    { id: "50plus", label: "50%+", activeCls: "bg-emerald-600 text-white border-emerald-600" },
                    { id: "40plus", label: "40%+", activeCls: "bg-teal-600 text-white border-teal-600" },
                    { id: "35plus", label: "35%+", activeCls: "bg-cyan-600 text-white border-cyan-600" },
                    { id: "20to50", label: "20% – 50%", activeCls: "bg-sky-600 text-white border-sky-600" },
                    { id: "1to20", label: "1% – 20%", activeCls: "bg-amber-600 text-white border-amber-600" },
                    { id: "below1", label: "0% / Loss", activeCls: "bg-red-600 text-white border-red-600" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMarginFilter(m.id)}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors",
                      marginFilter === m.id
                        ? m.activeCls
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                    )}
                  >
                    {m.label}
                  </button>
                ))}

                <span className="h-4 w-px bg-slate-200 mx-1 hidden sm:inline-block" />

                <button
                  type="button"
                  onClick={() => setInStockOnly((v) => !v)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors",
                    inStockOnly
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  In Stock Only
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-muted-foreground mr-1">
                  <strong>{filteredProducts.length}</strong> match{filteredProducts.length !== 1 ? "es" : ""}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectAllFiltered}
                  className="h-8 text-xs bg-white"
                >
                  <CheckSquare className="h-3.5 w-3.5 mr-1 text-sky-600" />
                  Select Filtered
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveAllFiltered}
                  className="h-8 text-xs bg-white"
                >
                  <Square className="h-3.5 w-3.5 mr-1 text-slate-500" />
                  Clear Filtered
                </Button>
              </div>
            </div>
          </div>

          {/* Product Table */}
          <div className="border rounded-lg overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">Pick</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-center w-24">Stock</TableHead>
                  <TableHead className="text-right w-28">Cost</TableHead>
                  <TableHead className="text-right w-28">Selling</TableHead>
                  <TableHead className="text-right w-28">Margin</TableHead>
                  <TableHead className="text-right w-24">Margin %</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                  <TableHead className="w-20 text-right">Edit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProducts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-sm text-muted-foreground">
                      No products match the current filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedProducts.map((p) => {
                    const otherOwner = ownedByOther.prodOwner.get(p.id);
                    const bulkMatch = isMatchedByBulkRule(p);
                    const isPicked = selectedProductIdSet.has(p.id);
                    const isInThis = isPicked || Boolean(bulkMatch);
                    const locked = Boolean(otherOwner) || Boolean(bulkMatch);

                    const marginVal = p.sellingPrice - p.costPrice;
                    const marginPct =
                      p.sellingPrice > 0 ? (marginVal / p.sellingPrice) * 100 : 0;

                    return (
                      <TableRow
                        key={p.id}
                        onClick={() => !locked && toggleProduct(p.id)}
                        className={cn(
                          "transition-colors",
                          locked
                            ? "bg-slate-50/70"
                            : isPicked
                            ? "bg-sky-50/60 hover:bg-sky-50 cursor-pointer"
                            : "hover:bg-slate-50 cursor-pointer"
                        )}
                      >
                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 rounded border items-center justify-center",
                              isInThis
                                ? "bg-sky-600 border-sky-600 text-white"
                                : otherOwner
                                ? "bg-slate-200 border-slate-300 text-slate-400"
                                : "bg-white border-slate-300"
                            )}
                          >
                            {isInThis && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className={cn("font-semibold text-sm", otherOwner && "text-slate-400")}>
                            {p.name}
                          </div>
                          <div className="text-xs font-mono text-muted-foreground">{p.sku}</div>
                        </TableCell>
                        <TableCell className="text-xs text-slate-700">
                          {p.supplier || "-"}
                        </TableCell>
                        <TableCell className="text-xs text-slate-700">
                          {p.category || "-"}
                        </TableCell>
                        <TableCell className="text-center whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border",
                              p.stock <= 0
                                ? "bg-red-50 text-red-700 border-red-200"
                                : p.stock < 10
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-slate-100 text-slate-700 border-slate-200"
                            )}
                          >
                            {p.stock.toLocaleString()}
                            {p.unit ? ` ${p.unit}` : ""}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span className="text-xs text-slate-700 font-medium">
                            LKR {p.costPrice.toLocaleString()}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-900">
                            LKR {p.sellingPrice.toLocaleString()}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span
                            className={cn(
                              "text-xs font-semibold",
                              marginVal > 0
                                ? "text-emerald-700"
                                : marginVal < 0
                                ? "text-red-600"
                                : "text-slate-500"
                            )}
                          >
                            LKR {Math.round(marginVal).toLocaleString()}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border",
                              marginPct >= 20
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : marginPct >= 10
                                ? "bg-sky-50 text-sky-700 border-sky-200"
                                : marginPct > 0
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-red-50 text-red-700 border-red-200"
                            )}
                          >
                            {marginPct.toFixed(1)}%
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {otherOwner ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-600">
                              In {otherOwner}
                            </span>
                          ) : bulkMatch ? (
                            <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border", theme.badgeSoft)}>
                              Via {bulkMatch === "supplier" ? "Supplier" : "Category"}
                            </span>
                          ) : isPicked ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Selected
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Available</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={(e) => handleOpenFullProductEdit(p, e)}
                            className="h-7 w-7 text-sky-600 hover:bg-sky-50"
                            title="Edit Full Product"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {filteredProducts.length > PAGE_SIZE && (
            <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length} products
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  Prev
                </Button>
                <span className="px-2 font-semibold text-slate-700">
                  {page} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-2.5 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Full Product Catalog Edit Dialog (exact same component & PATCH /api/products/[id] API) */}
      <ProductDialogs
        isAddDialogOpen={editDialogOpen}
        setIsAddDialogOpen={(open) => {
          setEditDialogOpen(open);
          if (!open) setSelectedProduct(null);
        }}
        formData={productFormData}
        setFormData={setProductFormData}
        onSave={handleSaveFullProduct}
        selectedProduct={selectedProduct}
        suppliers={dialogSuppliers}
        categories={dialogCategories}
      />
    </div>
  );
}

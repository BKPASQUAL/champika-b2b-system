"use client";

import { smartScore } from "@/lib/smart-search";
import React, { useState, useEffect, useMemo } from "react";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  Package,
  DollarSign,
  TrendingUp,
  Boxes,
  Calendar,
  Loader2,
  Factory,
  ChevronRight,
  RefreshCw,
  Search,
  Users,
  FileText,
  ShoppingBag,
  Menu,
  Building2,
  Layers,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { toast } from "sonner";
import { TablePagination } from "@/components/ui/TablePagination";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8", "#82ca9d", "#ffc658"];

const fmt = (n: number) =>
  n.toLocaleString("en-LK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

function getBusinessBadge(businessName: string) {
  const name = (businessName || "").toLowerCase();
  if (name.includes("sierra")) {
    return "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-50";
  } else if (name.includes("wireman")) {
    return "bg-red-50 text-red-700 border-red-200 hover:bg-red-50";
  } else if (name.includes("distribution")) {
    return "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-50";
  } else if (name.includes("retail")) {
    return "bg-green-50 text-green-700 border-green-200 hover:bg-green-50";
  } else if (name.includes("orange")) {
    return "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-50";
  }
  return "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-50";
}

import {
  ReportDateFilter,
  ReportDateFilterValue,
  calculateRange,
} from "../_components/ReportDateFilter";

// ── Reusable supplier list ────────────────────────────────────────────────────
function SupplierList({
  suppliers,
  selected,
  loading,
  onSelect,
}: {
  suppliers: any[];
  selected: string | null;
  loading: boolean;
  onSelect: (name: string) => void;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-24">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return (
    <ul className="py-1">
      {suppliers.map((s) => (
        <li key={s.name}>
          <button
            onClick={() => onSelect(s.name)}
            className={`w-full text-left px-4 py-3 flex items-center justify-between hover:bg-muted/50 transition-colors border-b border-gray-50 ${
              selected === s.name ? "bg-primary/5 border-l-2 border-l-primary" : ""
            }`}
          >
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{s.name}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {s.productCount} products · LKR {fmt(s.totalRevenue)}
              </p>
            </div>
            {selected === s.name && (
              <ChevronRight className="h-3 w-3 text-primary shrink-0 ml-1" />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function SupplierAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState<ReportDateFilterValue>(() => {
    const range = calculateRange("this-month");
    return {
      from: range.from,
      to: range.to,
      quickSelect: "this-month",
      label: range.label,
    };
  });
  const [selectedSupplier, setSelectedSupplier] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<"products" | "families" | "customers" | "invoices" | "businesses" | "months">("products");
  const [famSort, setFamSort] = useState<{ key: "family" | "stockQty" | "unitsSold" | "revenue" | "cost" | "profit" | "margin"; dir: "asc" | "desc" }>({ key: "revenue", dir: "desc" });

  const PER_PAGE = 10;
  const [productPage, setProductPage] = useState(1);
  const [customerPage, setCustomerPage] = useState(1);
  const [invoicePage, setInvoicePage] = useState(1);

  const from = dateFilter.from;
  const to = dateFilter.to;
  const apiUrl = `/api/reports/suppliers?from=${from}&to=${to}`;

  const {
    data: reportData = { suppliers: [] },
    loading,
    refetch: fetchData,
  } = useCachedFetch<{ suppliers: any[] }>(
    apiUrl,
    { suppliers: [] },
    () => toast.error("Failed to load supplier analytics")
  );

  const suppliers = reportData.suppliers || [];

  // Automatically select the first supplier if none is selected
  useEffect(() => {
    if (suppliers.length > 0) {
      if (!selectedSupplier || !suppliers.some((s) => s.name === selectedSupplier)) {
        setSelectedSupplier(suppliers[0].name);
      }
    }
  }, [suppliers, selectedSupplier]);

  const handleSelectSupplier = (name: string) => {
    setSelectedSupplier(name);
    setSearch("");
    setSheetOpen(false);
  };

  const current = suppliers.find((s) => s.name === selectedSupplier);

  useEffect(() => {
    setProductPage(1); setCustomerPage(1); setInvoicePage(1);
  }, [search, selectedSupplier]);

  const filteredProducts = useMemo(() => {
    if (!current) return [];
    const q = search.toLowerCase();
    if (!q) return current.products;
    return current.products.filter((p: any) =>
      smartScore(q, `${p?.name ?? ""} ${p?.sku ?? ""}`) > 0 || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }, [current, search]);

  const filteredFamilies = useMemo(() => {
    let list: any[] = current?.families || [];
    const q = search.toLowerCase();
    if (q) {
      list = list.filter(
        (f) =>
          f.family?.toLowerCase().includes(q) ||
          f.category?.toLowerCase().includes(q) ||
          f.subCategory?.toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      // "No Family" always last
      if (a.family === "No Family" && b.family !== "No Family") return 1;
      if (b.family === "No Family" && a.family !== "No Family") return -1;
      const av = a[famSort.key];
      const bv = b[famSort.key];
      const cmp = typeof av === "string" ? av.localeCompare(bv) : (Number(av) || 0) - (Number(bv) || 0);
      return famSort.dir === "asc" ? cmp : -cmp;
    });
  }, [current, search, famSort]);

  const famTotals = useMemo(() => {
    const t = filteredFamilies.reduce(
      (s, f) => ({
        stockQty: s.stockQty + (f.stockQty || 0),
        stockCostValue: s.stockCostValue + (f.stockCostValue || 0),
        unitsSold: s.unitsSold + (f.unitsSold || 0),
        revenue: s.revenue + (f.revenue || 0),
        cost: s.cost + (f.cost || 0),
        profit: s.profit + (f.profit || 0),
      }),
      { stockQty: 0, stockCostValue: 0, unitsSold: 0, revenue: 0, cost: 0, profit: 0 }
    );
    return { ...t, margin: t.revenue > 0 ? (t.profit / t.revenue) * 100 : 0 };
  }, [filteredFamilies]);

  const toggleFamSort = (key: typeof famSort.key) =>
    setFamSort((s) =>
      s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "family" ? "asc" : "desc" }
    );

  const filteredCustomers = useMemo(() => {
    if (!current) return [];
    const q = search.toLowerCase();
    if (!q) return current.customers;
    return current.customers.filter((c: any) => c.name.toLowerCase().includes(q));
  }, [current, search]);

  const filteredInvoices = useMemo(() => {
    if (!current) return [];
    const q = search.toLowerCase();
    if (!q) return current.invoices;
    return current.invoices.filter((inv: any) =>
      inv.invoiceNo.toLowerCase().includes(q) ||
      inv.customer.toLowerCase().includes(q) ||
      inv.date.includes(q)
    );
  }, [current, search]);

  const filteredBusinesses = useMemo(() => {
    if (!current) return [];
    const q = search.toLowerCase();
    if (!q) return current.businesses || [];
    return (current.businesses || []).filter((b: any) =>
      b.name.toLowerCase().includes(q)
    );
  }, [current, search]);

  const pagedProducts  = filteredProducts.slice((productPage  - 1) * PER_PAGE, productPage  * PER_PAGE);
  const pagedCustomers = filteredCustomers.slice((customerPage - 1) * PER_PAGE, customerPage * PER_PAGE);
  const pagedInvoices  = filteredInvoices.slice((invoicePage  - 1) * PER_PAGE, invoicePage  * PER_PAGE);

  // ── Date filter controls (shared between sidebar & mobile top bar) ──────────
  const DateControls = () => (
    <ReportDateFilter
      value={dateFilter}
      onChange={setDateFilter}
      loading={loading}
    />
  );

  return (
    <div className="flex flex-col lg:flex-row h-full gap-0 -m-4 md:-m-8">

      {/* ── Desktop Sidebar (lg+) ──────────────────────────────────────── */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r flex-col h-full overflow-hidden">
        <div className="p-4 border-b space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <Factory className="h-5 w-5 text-primary" />
            <h2 className="font-semibold text-sm">Suppliers</h2>
          </div>
          <DateControls />
        </div>
        <div className="flex-1 overflow-y-auto">
          <SupplierList
            suppliers={suppliers}
            selected={selectedSupplier}
            loading={loading}
            onSelect={handleSelectSupplier}
          />
        </div>
      </aside>

      {/* ── Mobile / Tablet top bar (< lg) ────────────────────────────── */}
      <div className="lg:hidden bg-white border-b px-4 py-3 space-y-2.5 shrink-0">
        <div className="flex items-center gap-2">
          {/* Hamburger → Sheet */}
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 px-2 shrink-0">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0 flex flex-col">
              <SheetHeader className="p-4 border-b">
                <SheetTitle className="flex items-center gap-2 text-sm">
                  <Factory className="h-4 w-4 text-primary" />
                  Suppliers
                </SheetTitle>
                <DateControls />
              </SheetHeader>
              <div className="flex-1 overflow-y-auto">
                <SupplierList
                  suppliers={suppliers}
                  selected={selectedSupplier}
                  loading={loading}
                  onSelect={handleSelectSupplier}
                />
              </div>
            </SheetContent>
          </Sheet>

          {/* Supplier quick-select dropdown */}
          <Select
            value={selectedSupplier ?? ""}
            onValueChange={handleSelectSupplier}
          >
            <SelectTrigger className="h-8 text-xs flex-1 min-w-0">
              <Factory className="mr-1 h-3 w-3 shrink-0" />
              <SelectValue placeholder="Select supplier…" />
            </SelectTrigger>
            <SelectContent>
              {suppliers.map((s) => (
                <SelectItem key={s.name} value={s.name} className="text-xs">
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <DateControls />
      </div>

      {/* ── Main Content ───────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 md:space-y-6">
        {!current ? (
          <div className="flex items-center justify-center h-64 text-muted-foreground">
            {loading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <span className="text-sm">Select a supplier to view analytics</span>
            )}
          </div>
        ) : (
          <>
             {/* Header */}
             <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
               <div>
                 <h1 className="text-xl md:text-2xl font-bold leading-tight">{current.name}</h1>
                 <p className="text-xs md:text-sm text-muted-foreground mt-1">
                   {current.productCount} products · {current.customerCount} customers · {current.invoiceCount} invoices
                 </p>
               </div>
               <Button asChild size="sm" className="gap-2 shrink-0">
                 <Link href="/dashboard/admin/reports/suppliers/prediction">
                   <TrendingUp className="h-4 w-4" />
                   Order Prediction Report
                 </Link>
               </Button>
             </div>

            {/* KPI Cards — Restructured into Stock and Financial Rows */}
            <div className="space-y-4">
              {/* Row 1: Stock Overview */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-2">Stock Inventory Overview</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                  <Card>
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className="text-[10px] md:text-xs text-muted-foreground font-medium flex items-center gap-1">
                        <Boxes className="h-3 w-3" /> Total Stock
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className="text-lg md:text-xl font-bold">{fmt(current.totalStock)}</div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">units in warehouse</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className="text-[10px] md:text-xs text-muted-foreground font-medium flex items-center gap-1">
                        <Package className="h-3 w-3" /> Stock Value
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className="text-sm md:text-xl font-bold">LKR {fmt(current.totalStockCostValue)}</div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">cost value</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className="text-[10px] md:text-xs text-muted-foreground font-medium flex items-center gap-1">
                        <ShoppingBag className="h-3 w-3" /> Stock Sell Value
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className="text-sm md:text-xl font-bold">LKR {fmt(current.totalStockSellingValue)}</div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">stock at sell price</p>
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Row 2: Financial Performance & Claims Reconciliation */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-2">Financials & Supplier Claims (Lag Reconciliation)</p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                  <Card className="bg-blue-50 border-blue-200">
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className="text-[10px] md:text-xs text-blue-700 font-medium flex items-center gap-1">
                        <DollarSign className="h-3 w-3" /> Total Sales
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className="text-sm md:text-xl font-bold text-blue-700">LKR {fmt(current.totalRevenue)}</div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {fmt(current.totalUnitsSold)} units sold
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-gray-50 border-gray-200">
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className="text-[10px] md:text-xs text-gray-700 font-medium flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" /> Expected Gross Profit
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className="text-sm md:text-xl font-bold text-gray-700">
                        LKR {fmt(current.totalProfit)}
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {current.margin.toFixed(1)}% expected margin
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-orange-50 border-orange-200">
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className="text-[10px] md:text-xs text-orange-700 font-medium flex items-center gap-1">
                        <Boxes className="h-3 w-3" /> Pending Claims Value
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className="text-sm md:text-xl font-bold text-orange-700">LKR {fmt(current.pendingClaimCost)}</div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {fmt(current.pendingClaimQty)} unclaimed units
                      </p>
                    </CardContent>
                  </Card>

                  <Card className={current.netProfit >= 0 ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}>
                    <CardHeader className="pb-1 pt-3 px-3 md:px-4">
                      <CardTitle className={`text-[10px] md:text-xs font-medium flex items-center gap-1 ${current.netProfit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                        <TrendingUp className="h-3 w-3" /> Realized Net Profit
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 md:px-4 pb-3 md:pb-4">
                      <div className={`text-sm md:text-xl font-bold ${current.netProfit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                        LKR {fmt(current.netProfit)}
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {current.netMargin.toFixed(1)}% margin (actual)
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>

            {/* Charts — stacked on mobile, side-by-side on lg */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm">Top Selling Products</CardTitle>
                </CardHeader>
                <CardContent className="px-2 md:px-4">
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={current.products.slice(0, 8)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" tick={{ fontSize: 9 }} />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={100}
                        tick={{ fontSize: 9 }}
                        tickFormatter={(v) => v.length > 13 ? v.slice(0, 13) + "…" : v}
                      />
                      <Tooltip formatter={(v: any) => `${fmt(v)} units`} />
                      <Bar dataKey="unitsSold" fill="#0088FE" name="Units Sold" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm">Top Customers by Revenue</CardTitle>
                </CardHeader>
                <CardContent className="px-2 md:px-4">
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={current.customers.slice(0, 8)}
                        dataKey="revenue"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={75}
                        label={false}
                      >
                        {current.customers.slice(0, 8).map((_: any, i: number) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: any) => `LKR ${fmt(v)}`} />
                      <Legend
                        formatter={(v) => v.length > 14 ? v.slice(0, 14) + "…" : v}
                        wrapperStyle={{ fontSize: 9 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Detail Tabs: Products / Customers / Invoices / Businesses */}
            <Card>
              <CardHeader className="pb-3 px-4 pt-4 border-b">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-x-auto">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => { setDetailTab("products"); setSearch(""); }}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl gap-2 transition-all flex items-center whitespace-nowrap border ${
                        detailTab === "products"
                          ? "bg-black text-white border-black shadow-sm"
                          : "text-gray-800 hover:bg-gray-100/80 border-transparent"
                      }`}
                    >
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      <span>Products</span>
                      <span className="text-sky-500 font-bold ml-0.5">({filteredProducts.length})</span>
                    </button>

                    <button
                      onClick={() => { setDetailTab("families"); setSearch(""); }}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl gap-2 transition-all flex items-center whitespace-nowrap border ${
                        detailTab === "families"
                          ? "bg-black text-white border-black shadow-sm"
                          : "text-gray-800 hover:bg-gray-100/80 border-transparent"
                      }`}
                    >
                      <Layers className="h-4 w-4 shrink-0" />
                      <span>Product Families</span>
                      <span className="text-sky-500 font-bold ml-0.5">({current?.families?.length || 0})</span>
                    </button>

                    <button
                      onClick={() => { setDetailTab("customers"); setSearch(""); }}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl gap-2 transition-all flex items-center whitespace-nowrap border ${
                        detailTab === "customers"
                          ? "bg-black text-white border-black shadow-sm"
                          : "text-gray-800 hover:bg-gray-100/80 border-transparent"
                      }`}
                    >
                      <Users className="h-4 w-4 shrink-0" />
                      <span>Customers</span>
                      <span className="text-sky-500 font-bold ml-0.5">({filteredCustomers.length})</span>
                    </button>

                    <button
                      onClick={() => { setDetailTab("invoices"); setSearch(""); }}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl gap-2 transition-all flex items-center whitespace-nowrap border ${
                        detailTab === "invoices"
                          ? "bg-black text-white border-black shadow-sm"
                          : "text-gray-800 hover:bg-gray-100/80 border-transparent"
                      }`}
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      <span>Invoices</span>
                      <span className="text-sky-500 font-bold ml-0.5">({filteredInvoices.length})</span>
                    </button>

                    <button
                      onClick={() => { setDetailTab("businesses"); setSearch(""); }}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl gap-2 transition-all flex items-center whitespace-nowrap border ${
                        detailTab === "businesses"
                          ? "bg-black text-white border-black shadow-sm"
                          : "text-gray-800 hover:bg-gray-100/80 border-transparent"
                      }`}
                    >
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span>Businesses</span>
                      <span className="text-sky-500 font-bold ml-0.5">({filteredBusinesses.length})</span>
                    </button>

                    <button
                      onClick={() => { setDetailTab("months"); setSearch(""); }}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl gap-2 transition-all flex items-center whitespace-nowrap border ${
                        detailTab === "months"
                          ? "bg-black text-white border-black shadow-sm"
                          : "text-gray-800 hover:bg-gray-100/80 border-transparent"
                      }`}
                    >
                      <Calendar className="h-4 w-4 shrink-0" />
                      <span>Monthly Breakdown</span>
                    </button>
                  </div>
                  {detailTab !== "months" && (
                    <div className="relative w-full sm:w-60 shrink-0">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="h-8 text-xs pl-8 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="px-0 pt-3">
                {/* Products Tab */}
                {detailTab === "products" && (
                  <>
                    {/* Mobile card list */}
                    <div className="sm:hidden divide-y">
                      {pagedProducts.length === 0 ? (
                        <p className="text-center py-10 text-sm text-muted-foreground">No products found.</p>
                      ) : pagedProducts.map((p: any) => (
                        <div key={p.id} className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-sm leading-tight truncate">{p.name}</p>
                              {p.sku && <p className="text-[10px] text-muted-foreground">{p.sku}</p>}
                            </div>
                            {p.revenue > 0 && (
                              <Badge variant={p.margin >= 20 ? "default" : "secondary"} className="text-[10px] shrink-0">
                                {p.margin.toFixed(1)}%
                              </Badge>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <p className="text-[10px] text-muted-foreground">Category</p>
                              <p className="font-medium truncate">{p.category || "—"}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Stock</p>
                              <p className="font-medium">{fmt(p.stockQty)}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Units Sold</p>
                              <p className="font-medium">{fmt(p.unitsSold)}</p>
                            </div>
                          </div>
                          {(p.freeQty > 0 || p.pendingClaimQty > 0) && (
                            <div className="grid grid-cols-3 gap-2 text-xs bg-orange-50/50 p-1.5 rounded border border-orange-100">
                              <div>
                                <p className="text-[10px] text-muted-foreground">Free Issued</p>
                                <p className="font-medium">{fmt(p.freeQty || 0)} units</p>
                              </div>
                              <div className="col-span-2">
                                <p className="text-[10px] text-muted-foreground">Pending Claims</p>
                                <p className="font-semibold text-orange-700">
                                  {p.pendingClaimQty > 0 ? `${fmt(p.pendingClaimQty)} units (LKR ${fmt(p.pendingClaimCost)})` : "None"}
                                </p>
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <p className="text-[10px] text-muted-foreground">Revenue</p>
                              <p className="font-medium">{p.revenue > 0 ? `LKR ${fmt(p.revenue)}` : "—"}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Cost</p>
                              <p className="font-medium">{p.cost > 0 ? `LKR ${fmt(p.cost)}` : "—"}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Profit</p>
                              <p className={`font-semibold ${p.profit > 0 ? "text-green-600" : p.profit < 0 ? "text-red-600" : "text-muted-foreground"}`}>
                                {p.profit !== 0 ? `LKR ${fmt(p.profit)}` : "—"}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[140px]">Product</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead className="text-right">Stock</TableHead>
                            <TableHead className="text-right hidden md:table-cell">Stock Value</TableHead>
                            <TableHead className="text-right font-medium">Units Sold</TableHead>
                            <TableHead className="text-right">Free Issued</TableHead>
                            <TableHead className="text-right">Pending Claims</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                            <TableHead className="text-right hidden md:table-cell">Cost</TableHead>
                            <TableHead className="text-right">Profit</TableHead>
                            <TableHead className="text-right">Margin</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pagedProducts.map((p: any) => (
                            <TableRow key={p.id} className="hover:bg-muted/30">
                              <TableCell className="min-w-[140px]">
                                <div>
                                  <p className="font-medium text-xs leading-tight">{p.name}</p>
                                  {p.sku && <p className="text-[10px] text-muted-foreground">{p.sku}</p>}
                                </div>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">{p.category || "—"}</TableCell>
                              <TableCell className="text-right text-xs">{fmt(p.stockQty)}</TableCell>
                              <TableCell className="text-right text-xs hidden md:table-cell">
                                {p.stockCostValue > 0 ? `LKR ${fmt(p.stockCostValue)}` : "—"}
                              </TableCell>
                              <TableCell className="text-right text-xs font-medium">{fmt(p.unitsSold)}</TableCell>
                              <TableCell className="text-right text-xs text-muted-foreground">{fmt(p.freeQty || 0)}</TableCell>
                              <TableCell className="text-right text-xs text-orange-700 font-medium">
                                {p.pendingClaimQty > 0 ? (
                                  <span className="flex flex-col items-end">
                                    <span>{fmt(p.pendingClaimQty)}</span>
                                    <span className="text-[9px] text-muted-foreground font-normal">(LKR {fmt(p.pendingClaimCost)})</span>
                                  </span>
                                ) : "—"}
                              </TableCell>
                              <TableCell className="text-right text-xs">
                                {p.revenue > 0 ? `LKR ${fmt(p.revenue)}` : "—"}
                              </TableCell>
                              <TableCell className="text-right text-xs hidden md:table-cell">
                                {p.cost > 0 ? `LKR ${fmt(p.cost)}` : "—"}
                              </TableCell>
                              <TableCell className={`text-right text-xs font-medium ${p.profit > 0 ? "text-green-600" : p.profit < 0 ? "text-red-600" : "text-muted-foreground"}`}>
                                {p.profit !== 0 ? `LKR ${fmt(p.profit)}` : "—"}
                              </TableCell>
                              <TableCell className="text-right">
                                {p.revenue > 0 ? (
                                  <Badge variant={p.margin >= 20 ? "default" : "secondary"} className="text-[10px]">
                                    {p.margin.toFixed(1)}%
                                  </Badge>
                                ) : <span className="text-xs text-muted-foreground">—</span>}
                              </TableCell>
                            </TableRow>
                          ))}
                          {filteredProducts.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={11} className="text-center h-20 text-muted-foreground text-sm">
                                No products found.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <TablePagination
                      currentPage={productPage}
                      totalPages={Math.ceil(filteredProducts.length / PER_PAGE)}
                      onPageChange={setProductPage}
                      totalItems={filteredProducts.length}
                      itemsPerPage={PER_PAGE}
                    />
                  </>
                )}

                {/* Customers Tab */}
                {detailTab === "customers" && (
                  <>
                    {/* Mobile card list */}
                    <div className="sm:hidden divide-y">
                      {pagedCustomers.length === 0 ? (
                        <p className="text-center py-10 text-sm text-muted-foreground">No customers found.</p>
                      ) : pagedCustomers.map((c: any, i: number) => (
                        <div key={c.id} className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs text-muted-foreground shrink-0">{(customerPage - 1) * PER_PAGE + i + 1}.</span>
                              <p className="font-medium text-sm truncate">{c.name}</p>
                            </div>
                            <Badge variant={c.margin >= 20 ? "default" : "secondary"} className="text-[10px] shrink-0">
                              {c.margin.toFixed(1)}%
                            </Badge>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <p className="text-[10px] text-muted-foreground">Orders</p>
                              <p className="font-medium">{c.orders}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Revenue</p>
                              <p className="font-medium">LKR {fmt(c.revenue)}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Cost</p>
                              <p className="font-medium">LKR {fmt(c.cost)}</p>
                            </div>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground">Profit</p>
                            <p className={`text-sm font-semibold ${c.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                              LKR {fmt(c.profit)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-8">#</TableHead>
                            <TableHead className="min-w-[120px]">Customer</TableHead>
                            <TableHead className="text-right">Orders</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                            <TableHead className="text-right">Cost</TableHead>
                            <TableHead className="text-right">Profit</TableHead>
                            <TableHead className="text-right">Margin</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pagedCustomers.map((c: any, i: number) => (
                            <TableRow key={c.id}>
                              <TableCell className="text-xs text-muted-foreground">{(customerPage - 1) * PER_PAGE + i + 1}</TableCell>
                              <TableCell className="font-medium text-xs">{c.name}</TableCell>
                              <TableCell className="text-right text-xs">{c.orders}</TableCell>
                              <TableCell className="text-right text-xs">LKR {fmt(c.revenue)}</TableCell>
                              <TableCell className="text-right text-xs">LKR {fmt(c.cost)}</TableCell>
                              <TableCell className={`text-right text-xs font-medium ${c.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                                LKR {fmt(c.profit)}
                              </TableCell>
                              <TableCell className="text-right">
                                <Badge variant={c.margin >= 20 ? "default" : "secondary"} className="text-[10px]">
                                  {c.margin.toFixed(1)}%
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                          {filteredCustomers.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center h-20 text-muted-foreground text-sm">
                                No customers found.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <TablePagination
                      currentPage={customerPage}
                      totalPages={Math.ceil(filteredCustomers.length / PER_PAGE)}
                      onPageChange={setCustomerPage}
                      totalItems={filteredCustomers.length}
                      itemsPerPage={PER_PAGE}
                    />
                  </>
                )}

                {/* Invoices Tab */}
                {detailTab === "invoices" && (
                  <>
                    {/* Mobile card list */}
                    <div className="sm:hidden divide-y">
                      {pagedInvoices.length === 0 ? (
                        <p className="text-center py-10 text-sm text-muted-foreground">No invoices found.</p>
                      ) : pagedInvoices.map((inv: any) => (
                        <div key={inv.orderId} className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-medium text-sm">{inv.invoiceNo}</p>
                                <Badge variant="outline" className={`text-[9px] px-1 py-0 border ${getBusinessBadge(inv.businessName)}`}>
                                  {inv.businessName || "—"}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground truncate">{inv.date} · {inv.customer}</p>
                            </div>
                            {inv.revenue > 0 && (
                              <Badge variant={inv.margin >= 20 ? "default" : "secondary"} className="text-[10px] shrink-0">
                                {inv.margin.toFixed(1)}%
                              </Badge>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <p className="text-[10px] text-muted-foreground">Revenue</p>
                              <p className="font-medium">LKR {fmt(inv.revenue)}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Cost</p>
                              <p className="font-medium">LKR {fmt(inv.cost)}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-muted-foreground">Profit</p>
                              <p className={`font-semibold ${inv.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                                LKR {fmt(inv.profit)}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[100px]">Invoice</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead>Business</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                            <TableHead className="text-right hidden md:table-cell">Cost</TableHead>
                            <TableHead className="text-right">Profit</TableHead>
                            <TableHead className="text-right">Margin</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pagedInvoices.map((inv: any) => (
                            <TableRow key={inv.orderId}>
                              <TableCell>
                                <p className="font-medium text-xs">{inv.invoiceNo}</p>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">{inv.date}</TableCell>
                              <TableCell className="text-xs">{inv.customer}</TableCell>
                              <TableCell className="text-xs">
                                <Badge variant="outline" className={`text-[10px] font-medium border ${getBusinessBadge(inv.businessName)}`}>
                                  {inv.businessName || "—"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right text-xs">LKR {fmt(inv.revenue)}</TableCell>
                              <TableCell className="text-right text-xs hidden md:table-cell">LKR {fmt(inv.cost)}</TableCell>
                              <TableCell className={`text-right text-xs font-medium ${inv.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                                LKR {fmt(inv.profit)}
                              </TableCell>
                              <TableCell className="text-right">
                                {inv.revenue > 0 ? (
                                  <Badge variant={inv.margin >= 20 ? "default" : "secondary"} className="text-[10px]">
                                    {inv.margin.toFixed(1)}%
                                  </Badge>
                                ) : <span className="text-xs text-muted-foreground">—</span>}
                              </TableCell>
                            </TableRow>
                          ))}
                          {filteredInvoices.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={8} className="text-center h-20 text-muted-foreground text-sm">
                                No invoices found.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <TablePagination
                      currentPage={invoicePage}
                      totalPages={Math.ceil(filteredInvoices.length / PER_PAGE)}
                      onPageChange={setInvoicePage}
                      totalItems={filteredInvoices.length}
                      itemsPerPage={PER_PAGE}
                    />
                  </>
                )}

                {/* Product Families Tab */}
                {detailTab === "families" && (
                  <>
                    {/* Mobile card list */}
                    <div className="sm:hidden divide-y">
                      {filteredFamilies.length === 0 ? (
                        <p className="text-center py-10 text-sm text-muted-foreground">No product families found.</p>
                      ) : (
                        filteredFamilies.map((f: any, i: number) => (
                          <div key={i} className="p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${f.family === "No Family" ? "bg-gray-100 text-gray-500" : "bg-amber-100 text-amber-800"}`}>
                                  {f.family}
                                </span>
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  {f.category}{f.subCategory ? ` › ${f.subCategory}` : ""} · {f.productCount} products
                                </p>
                              </div>
                              <Badge variant={f.margin >= 20 ? "default" : "secondary"} className="text-[10px] shrink-0">
                                {f.margin.toFixed(1)}%
                              </Badge>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-xs">
                              <div>
                                <p className="text-[10px] text-muted-foreground">Revenue</p>
                                <p className="font-medium">LKR {fmt(f.revenue)}</p>
                              </div>
                              <div>
                                <p className="text-[10px] text-muted-foreground">Profit</p>
                                <p className={`font-semibold ${f.profit >= 0 ? "text-green-600" : "text-red-600"}`}>LKR {fmt(f.profit)}</p>
                              </div>
                              <div>
                                <p className="text-[10px] text-muted-foreground">Stock</p>
                                <p className="font-medium">{fmt(f.stockQty)}</p>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {([
                              ["family", "Product Family", false],
                              [null, "Category", false],
                              ["stockQty", "Stock", true],
                              [null, "Stock Value", true],
                              ["unitsSold", "Units Sold", true],
                              ["revenue", "Revenue", true],
                              ["cost", "Cost", true],
                              ["profit", "Profit", true],
                              ["margin", "Margin", true],
                            ] as const).map(([key, label, right]) => (
                              <TableHead
                                key={label}
                                className={`${right ? "text-right" : ""} ${key ? "cursor-pointer select-none hover:bg-muted/50" : ""}`}
                                onClick={key ? () => toggleFamSort(key) : undefined}
                              >
                                <span className={`inline-flex items-center gap-1 ${right ? "justify-end w-full" : ""}`}>
                                  {label}
                                  {key && (famSort.key === key
                                    ? (famSort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
                                    : <ArrowUpDown className="h-3 w-3 opacity-40" />)}
                                </span>
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredFamilies.length > 0 && (
                            <TableRow className="border-b-2 bg-muted/30 font-bold text-xs">
                              <TableCell colSpan={2}>Total — {filteredFamilies.length} families</TableCell>
                              <TableCell className="text-right">{fmt(famTotals.stockQty)}</TableCell>
                              <TableCell className="text-right text-muted-foreground">LKR {fmt(famTotals.stockCostValue)}</TableCell>
                              <TableCell className="text-right">{fmt(famTotals.unitsSold)}</TableCell>
                              <TableCell className="text-right text-blue-700">LKR {fmt(famTotals.revenue)}</TableCell>
                              <TableCell className="text-right text-muted-foreground">LKR {fmt(famTotals.cost)}</TableCell>
                              <TableCell className={`text-right ${famTotals.profit >= 0 ? "text-green-600" : "text-red-600"}`}>LKR {fmt(famTotals.profit)}</TableCell>
                              <TableCell className="text-right">{famTotals.margin.toFixed(1)}%</TableCell>
                            </TableRow>
                          )}
                          {filteredFamilies.map((f: any, i: number) => (
                            <TableRow key={i} className="text-xs hover:bg-muted/30">
                              <TableCell>
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${f.family === "No Family" ? "bg-gray-100 text-gray-500" : "bg-amber-100 text-amber-800"}`}>
                                  {f.family}
                                </span>
                                <span className="ml-1.5 text-[10px] text-muted-foreground">{f.productCount} products</span>
                              </TableCell>
                              <TableCell>
                                {f.category}
                                {f.subCategory && <span className="text-muted-foreground"> › {f.subCategory}</span>}
                              </TableCell>
                              <TableCell className="text-right">{fmt(f.stockQty)}</TableCell>
                              <TableCell className="text-right text-muted-foreground">LKR {fmt(f.stockCostValue)}</TableCell>
                              <TableCell className="text-right">{fmt(f.unitsSold)}</TableCell>
                              <TableCell className="text-right text-blue-700 font-semibold">LKR {fmt(f.revenue)}</TableCell>
                              <TableCell className="text-right text-muted-foreground">LKR {fmt(f.cost)}</TableCell>
                              <TableCell className={`text-right font-semibold ${f.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                                LKR {fmt(f.profit)}
                              </TableCell>
                              <TableCell className="text-right">
                                <Badge variant={f.margin >= 20 ? "default" : "secondary"} className="text-[10px]">
                                  {f.margin.toFixed(1)}%
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                          {filteredFamilies.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={9} className="text-center h-20 text-muted-foreground text-sm">
                                No product families found.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                )}

                {/* Businesses Tab */}
                {detailTab === "businesses" && (
                  <>
                    {/* Mobile card list */}
                    <div className="sm:hidden divide-y">
                      {filteredBusinesses.length === 0 ? (
                        <p className="text-center py-10 text-sm text-muted-foreground">No businesses found.</p>
                      ) : (
                        filteredBusinesses.map((b: any, i: number) => (
                          <div key={b.id || i} className="p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs text-muted-foreground shrink-0">{i + 1}.</span>
                                <Badge variant="outline" className={`text-xs border ${getBusinessBadge(b.name)}`}>
                                  {b.name || "—"}
                                </Badge>
                              </div>
                              <Badge variant={b.margin >= 20 ? "default" : "secondary"} className="text-[10px] shrink-0">
                                {b.margin.toFixed(1)}%
                              </Badge>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <p className="text-[10px] text-muted-foreground">Invoices</p>
                                <p className="font-medium">{b.invoiceCount}</p>
                              </div>
                              <div>
                                <p className="text-[10px] text-muted-foreground">Revenue</p>
                                <p className="font-medium">LKR {fmt(b.revenue)}</p>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <p className="text-[10px] text-muted-foreground">Cost</p>
                                <p className="font-medium text-muted-foreground">LKR {fmt(b.cost)}</p>
                              </div>
                              <div>
                                <p className="text-[10px] text-muted-foreground">Profit</p>
                                <p className={`font-semibold ${b.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                                  LKR {fmt(b.profit)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-8">#</TableHead>
                            <TableHead>Business Unit</TableHead>
                            <TableHead className="text-right">Invoices</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                            <TableHead className="text-right">Cost</TableHead>
                            <TableHead className="text-right">Profit</TableHead>
                            <TableHead className="text-right">Margin</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredBusinesses.map((b: any, i: number) => (
                            <TableRow key={b.id || i} className="text-xs hover:bg-muted/30">
                              <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                              <TableCell className="font-medium">
                                <Badge variant="outline" className={`text-xs font-semibold border ${getBusinessBadge(b.name)}`}>
                                  {b.name || "—"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">{b.invoiceCount}</TableCell>
                              <TableCell className="text-right text-blue-700 font-semibold">
                                LKR {fmt(b.revenue)}
                              </TableCell>
                              <TableCell className="text-right text-muted-foreground">
                                LKR {fmt(b.cost)}
                              </TableCell>
                              <TableCell className={`text-right font-semibold ${b.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                                LKR {fmt(b.profit)}
                              </TableCell>
                              <TableCell className="text-right">
                                <Badge variant={b.margin >= 20 ? "default" : "secondary"} className="text-[10px]">
                                  {b.margin.toFixed(1)}%
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                          {filteredBusinesses.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center h-20 text-muted-foreground text-sm">
                                No business data found.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                )}

                {/* Months Tab — month by month for the selected period */}
                {detailTab === "months" && (() => {
                  const months: any[] = current.months || [];
                  const t = months.reduce(
                    (acc, m) => ({
                      invoiceCount: acc.invoiceCount + (m.invoiceCount || 0),
                      salesQty: acc.salesQty + (m.salesQty || 0),
                      salesAmount: acc.salesAmount + (m.salesAmount || 0),
                      cost: acc.cost + (m.cost || 0),
                      profit: acc.profit + (m.profit || 0),
                      purchaseQty: acc.purchaseQty + (m.purchaseQty || 0),
                      purchaseAmount: acc.purchaseAmount + (m.purchaseAmount || 0),
                    }),
                    { invoiceCount: 0, salesQty: 0, salesAmount: 0, cost: 0, profit: 0, purchaseQty: 0, purchaseAmount: 0 }
                  );
                  const totalMargin = t.salesAmount > 0 ? (t.profit / t.salesAmount) * 100 : 0;
                  const totalDiff = t.salesAmount - t.purchaseAmount;
                  const th = "text-right font-semibold text-slate-800 text-xs py-3 px-3 whitespace-nowrap";
                  const td = "text-right font-mono py-3 px-3 whitespace-nowrap";
                  const cards = [
                    { label: "Total Sales", value: `LKR ${fmt(t.salesAmount)}`, sub: `${t.salesQty.toLocaleString()} units sold`, cls: "text-blue-600" },
                    { label: "Total Profit", value: `LKR ${fmt(t.profit)}`, sub: `${totalMargin.toFixed(1)}% margin`, cls: t.profit >= 0 ? "text-green-600" : "text-rose-600" },
                    { label: "Total Purchases", value: `LKR ${fmt(t.purchaseAmount)}`, sub: `${t.purchaseQty.toLocaleString()} units bought`, cls: "text-emerald-600" },
                    { label: "Months", value: String(months.length), sub: `${t.invoiceCount} invoices`, cls: "text-slate-800" },
                  ];
                  return (
                  <div className="p-4 space-y-6">
                    {/* Period totals */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {cards.map((c) => (
                        <div key={c.label} className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm">
                          <p className="text-[11px] text-slate-500">{c.label}</p>
                          <p className={`text-sm font-bold font-mono ${c.cls}`}>{c.value}</p>
                          <p className="text-[10px] text-slate-400">{c.sub}</p>
                        </div>
                      ))}
                    </div>

                    {/* Visual Chart Comparison */}
                    <div className="h-72 bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                      <h3 className="text-xs font-semibold text-slate-500 mb-4 flex items-center gap-1.5">
                        <TrendingUp className="h-4 w-4 text-blue-500" /> Month by Month — {dateFilter.label} (LKR)
                      </h3>
                      <ResponsiveContainer width="100%" height="90%">
                        <BarChart data={months}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="monthLabel" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} />
                          <YAxis tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} tickFormatter={(v) => `LKR ${(v / 1000).toFixed(0)}k`} />
                          <Tooltip
                            formatter={(v: any) => `LKR ${fmt(v)}`}
                            contentStyle={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", fontSize: "11px" }}
                          />
                          <Legend wrapperStyle={{ fontSize: 9, paddingTop: "10px" }} />
                          <Bar dataKey="salesAmount" fill="#3b82f6" name="Sales" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="profit" fill="#f59e0b" name="Profit" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="purchaseAmount" fill="#10b981" name="Purchases" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Table View */}
                    <div className="overflow-x-auto border rounded-xl bg-white shadow-sm">
                      <Table>
                        <TableHeader className="bg-slate-50/50">
                          <TableRow>
                            <TableHead className="font-semibold text-slate-800 text-xs py-3 px-3">Month</TableHead>
                            <TableHead className={th}>Invoices</TableHead>
                            <TableHead className={th}>Qty Sold</TableHead>
                            <TableHead className={th}>Sales</TableHead>
                            <TableHead className={th}>Cost</TableHead>
                            <TableHead className={th}>Profit</TableHead>
                            <TableHead className={th}>Margin</TableHead>
                            <TableHead className={th}>Purchase Qty</TableHead>
                            <TableHead className={th}>Purchases</TableHead>
                            <TableHead className={th}>Sales − Purchases</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {months.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={10} className="text-center py-10 text-xs text-muted-foreground">
                                No monthly data for this period.
                              </TableCell>
                            </TableRow>
                          ) : (
                            months.map((m: any) => {
                              const diff = m.salesAmount - m.purchaseAmount;
                              return (
                                <TableRow key={m.month} className="hover:bg-slate-50/30 text-xs border-b border-slate-100">
                                  <TableCell className="font-semibold text-slate-700 py-3 px-3 whitespace-nowrap">{m.monthLabel}</TableCell>
                                  <TableCell className={`${td} text-slate-600`}>{m.invoiceCount || 0}</TableCell>
                                  <TableCell className={`${td} text-slate-600`}>{(m.salesQty || 0).toLocaleString()}</TableCell>
                                  <TableCell className={`${td} text-blue-600 font-bold`}>LKR {fmt(m.salesAmount)}</TableCell>
                                  <TableCell className={`${td} text-slate-600`}>LKR {fmt(m.cost || 0)}</TableCell>
                                  <TableCell className={`${td} font-bold ${(m.profit || 0) >= 0 ? "text-green-600" : "text-rose-600"}`}>LKR {fmt(m.profit || 0)}</TableCell>
                                  <TableCell className={`${td} text-slate-600`}>{(m.margin || 0).toFixed(1)}%</TableCell>
                                  <TableCell className={`${td} text-slate-600`}>{(m.purchaseQty || 0).toLocaleString()}</TableCell>
                                  <TableCell className={`${td} text-emerald-600 font-bold`}>LKR {fmt(m.purchaseAmount)}</TableCell>
                                  <TableCell className={`${td} font-bold ${diff >= 0 ? "text-green-600" : "text-rose-600"}`}>
                                    {diff < 0 ? "-" : "+"}LKR {fmt(Math.abs(diff))}
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          )}
                          {months.length > 0 && (
                            <TableRow className="bg-slate-100 text-xs font-bold border-t-2 border-slate-300">
                              <TableCell className="py-3 px-3 text-slate-800 whitespace-nowrap">Total ({months.length} months)</TableCell>
                              <TableCell className={`${td} text-slate-800`}>{t.invoiceCount}</TableCell>
                              <TableCell className={`${td} text-slate-800`}>{t.salesQty.toLocaleString()}</TableCell>
                              <TableCell className={`${td} text-blue-700`}>LKR {fmt(t.salesAmount)}</TableCell>
                              <TableCell className={`${td} text-slate-800`}>LKR {fmt(t.cost)}</TableCell>
                              <TableCell className={`${td} ${t.profit >= 0 ? "text-green-700" : "text-rose-700"}`}>LKR {fmt(t.profit)}</TableCell>
                              <TableCell className={`${td} text-slate-800`}>{totalMargin.toFixed(1)}%</TableCell>
                              <TableCell className={`${td} text-slate-800`}>{t.purchaseQty.toLocaleString()}</TableCell>
                              <TableCell className={`${td} text-emerald-700`}>LKR {fmt(t.purchaseAmount)}</TableCell>
                              <TableCell className={`${td} ${totalDiff >= 0 ? "text-green-700" : "text-rose-700"}`}>
                                {totalDiff < 0 ? "-" : "+"}LKR {fmt(Math.abs(totalDiff))}
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                  );
                })()}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

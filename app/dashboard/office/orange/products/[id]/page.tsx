"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  Package,
  DollarSign,
  TrendingUp,
  BarChart3,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  TrendingDown,
  User,
  RotateCcw,
  Clock,
  Archive,
  Store, // ✅ Added for Branch Icon
  Eye,
  FileText,
  ShoppingCart,
  Pencil,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  PieChart,
  Pie,
  Cell,
  Line,
} from "recharts";
import { Product, ProductFormData } from "../types";
import { ProductDialogs } from "../_components/ProductDialogs";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { toast } from "sonner";
import { BUSINESS_IDS } from "@/app/config/business-constants";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8"];
const ITEMS_PER_PAGE = 10;

interface Transaction {
  id: string;
  date: string;
  type: "SALE" | "PURCHASE" | "RETURN" | "DAMAGE" | "ADJUSTMENT" | "FREE ISSUE";
  quantity: number;
  freeQuantity?: number;
  currentStock?: number;
  customer?: string;
  customerId?: string | null;
  repName?: string;
  businessName?: string;
  businessId?: string;
  reference: string;
  invoiceId?: string | null;
  invoiceNo?: string | null;
  orderId?: string | null;
  orderDbId?: string | null;
  purchaseId?: string | null;
  purchaseRef?: string | null;
  notes: string;
  buyingPrice: number;
  sellingPrice: number;
}

export default function OrangeProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [product, setProduct] = useState<Product | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [transactionPage, setTransactionPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  // Edit Product dialog (same dialog as the products list)
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [formData, setFormData] = useState<ProductFormData>({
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
    supplier: "Orange (Orel Corporation)",
    stock: "",
    minStock: "",
    mrp: "",
    sellingPrice: "",
    costPrice: "",
    images: [],
    unitOfMeasure: "Pcs",
    isActive: true,
  } as ProductFormData);
  const { data: categories = [] } = useCachedFetch<{ id: string; name: string; parent_id?: string }[]>(
    "/api/settings/categories?type=category", []
  );

  const openEdit = () => {
    if (!product) return;
    const p: any = product;
    setFormData({
      sku: p.sku,
      companyCode: p.companyCode || "",
      name: p.name,
      category: p.category,
      subCategory: p.subCategory || "",
      brand: p.brand || "",
      subBrand: p.subBrand || "",
      modelType: p.modelType || "",
      subModel: p.subModel || "",
      productFamily: p.productFamily || "",
      sizeSpec: p.sizeSpec || "",
      supplier: "Orange (Orel Corporation)",
      stock: p.stock,
      minStock: p.minStock,
      mrp: p.mrp,
      sellingPrice: p.sellingPrice,
      costPrice: p.costPrice,
      images: p.images || [],
      unitOfMeasure: p.unitOfMeasure || "Pcs",
      isActive: p.isActive ?? true,
    } as ProductFormData);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!product) return;
    if (!formData.name || !formData.category) {
      toast.error("Please fill required fields (Name, Category)");
      return;
    }
    const fd: any = formData;
    const payload = {
      ...fd,
      supplier: "Orange (Orel Corporation)",
      stock: Number(fd.stock) || 0,
      minStock: Number(fd.minStock) || 0,
      mrp: Number(fd.mrp) || 0,
      sellingPrice: Number(fd.sellingPrice) || 0,
      costPrice: Number(fd.costPrice) || 0,
    };
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Update failed");
      toast.success("Product updated successfully");
      setIsEditOpen(false);
      setReloadKey((k) => k + 1);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const prodRes = await fetch(
          `/api/products/${id}?businessId=${BUSINESS_IDS.ORANGE_AGENCY}`,
        );

        if (prodRes.status === 404) {
          toast.error("Product not found");
          router.push("/dashboard/office/orange/products");
          return;
        }

        if (!prodRes.ok) throw new Error("Failed to fetch product");
        const prodData = await prodRes.json();
        setProduct(prodData);

        // Fetch ALL transactions (No filter)
        const analyticsRes = await fetch(`/api/products/${id}/analytics`);

        if (!analyticsRes.ok) throw new Error("Failed to fetch analytics");
        const analyticsData = await analyticsRes.json();
        setAnalytics(analyticsData);
      } catch (error) {
        toast.error("Error loading data");
        console.error(error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id, router, reloadKey]);

  const getBranchName = (bId?: string) => {
    if (bId === BUSINESS_IDS.WIREMAN_AGENCY) return "Wireman Agency";
    if (bId === BUSINESS_IDS.CHAMPIKA_RETAIL) return "Retail";
    if (bId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION) return "Distribution";
    if (bId === BUSINESS_IDS.ORANGE_AGENCY) return "Orange Agency";
    return "Main Warehouse";
  };

  const getBranchBadgeColor = (bId?: string) => {
    if (bId === BUSINESS_IDS.ORANGE_AGENCY)
      return "bg-orange-100 text-orange-700 border-orange-200";
    if (bId === BUSINESS_IDS.WIREMAN_AGENCY)
      return "bg-red-100 text-red-700 border-red-200";
    if (bId === BUSINESS_IDS.CHAMPIKA_RETAIL)
      return "bg-green-100 text-green-700 border-green-200";
    if (bId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION)
      return "bg-blue-100 text-blue-700 border-blue-200";
    return "bg-gray-100 text-gray-700 border-gray-200";
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!product || !analytics) return <div>Product not found</div>;
  const allTransactions: Transaction[] = analytics.allTransactions || [];

  const handleViewTransaction = (tx: Transaction) => {
    const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
    let prefix = "/dashboard/office/orange";
    if (currentPath.includes("/admin")) prefix = "/dashboard/admin";
    else if (currentPath.includes("/office/distribution")) prefix = "/dashboard/office/distribution";
    else if (currentPath.includes("/office/orange")) prefix = "/dashboard/office/orange";
    else if (currentPath.includes("/office/sierra")) prefix = "/dashboard/office/sierra";
    else if (currentPath.includes("/office/wireman")) prefix = "/dashboard/office/wireman";
    else if (currentPath.includes("/office/retail")) prefix = "/dashboard/office/retail";

    if (tx.type === "SALE") {
      if (tx.invoiceId) {
        router.push(`${prefix}/invoices/${tx.invoiceId}`);
      } else if (tx.orderDbId || tx.orderId) {
        router.push(`${prefix}/orders/${tx.orderDbId || tx.orderId}`);
      } else {
        toast.info(`Invoice Reference: ${tx.reference || tx.invoiceNo || "N/A"}`);
      }
    } else if (tx.type === "PURCHASE" || tx.type === "FREE ISSUE") {
      if (tx.purchaseId) {
        router.push(`${prefix}/purchases/${tx.purchaseId}`);
      } else {
        toast.info(`Purchase Reference: ${tx.reference || "N/A"}`);
      }
    } else if (tx.type === "RETURN" || tx.type === "DAMAGE") {
      router.push(`${prefix}/inventory/returns`);
    } else {
      toast.info(`Adjustment: ${tx.notes || tx.reference || "Manual Stock Change"}`);
    }
  };

  const totalTransactionPages = Math.ceil(
    allTransactions.length / ITEMS_PER_PAGE,
  );
  const startTransactionIndex = (transactionPage - 1) * ITEMS_PER_PAGE;
  const paginatedTransactions = allTransactions.slice(
    startTransactionIndex,
    startTransactionIndex + ITEMS_PER_PAGE,
  );

  // Build price timeline: oldest first, current price as last point
  const priceTimeline = [
    ...[...(product.priceHistory || [])].reverse().map((h: any) => ({
      date: new Date(h.date).toLocaleDateString("en-LK", { day: "2-digit", month: "short", year: "2-digit" }),
      costPrice: h.costPrice,
      sellingPrice: h.sellingPrice,
      mrp: h.mrp || 0,
    })),
    {
      date: "Current",
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      mrp: product.mrp || 0,
    },
  ];

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-LK", {
      style: "currency",
      currency: "LKR",
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-red-950">
            {product.name}
          </h2>
          <div className="flex items-center gap-2 text-muted-foreground mt-1">
            <Badge variant="outline">{product.category}</Badge>
            <span>•</span>
            <span className="text-sm">SKU: {product.sku}</span>
            <span>•</span>
            <span className="text-sm font-medium text-red-700">
              {product.supplier}
            </span>
          </div>
        </div>
        <Button className="ml-auto" onClick={openEdit}>
          <Pencil className="h-4 w-4 mr-2" /> Edit Product
        </Button>
      </div>

      <ProductDialogs
        isAddDialogOpen={isEditOpen}
        setIsAddDialogOpen={setIsEditOpen}
        formData={formData}
        setFormData={setFormData}
        onSave={handleSaveEdit}
        selectedProduct={product}
        isDeleteDialogOpen={false}
        setIsDeleteDialogOpen={() => {}}
        onDeleteConfirm={() => {}}
        categories={categories}
      />

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <Card className="border-t-4 border-t-red-600 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Current Stock</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {product.stock} {product.unitOfMeasure}
            </div>
            {product.stock <= product.minStock && (
              <p className="text-xs text-red-500 font-medium flex items-center mt-1">
                <AlertTriangle className="w-3 h-3 mr-1" /> Low Stock Warning
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Sold</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {analytics.summary.totalUnitsSold}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Lifetime units</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">
              LKR {analytics.summary.totalRevenue.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Lifetime sales</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Profit Margin</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {analytics.summary.margin.toFixed(1)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              LKR {analytics.summary.totalProfit.toLocaleString()} Profit
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="history" className="space-y-4">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="history"><span className="sm:hidden">History</span><span className="hidden sm:inline">Transaction History</span></TabsTrigger>
          <TabsTrigger value="prices"><span className="sm:hidden">Prices</span><span className="hidden sm:inline">Price History</span></TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="details"><span className="sm:hidden">Details</span><span className="hidden sm:inline">Product Details</span></TabsTrigger>
        </TabsList>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Transaction History</CardTitle>
              <CardDescription>
                Detailed movement across all branches (Wireman, Retail,
                Distribution).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Mobile Card View */}
              <div className="md:hidden space-y-2">
                {paginatedTransactions.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">No transactions found.</div>
                ) : (
                  paginatedTransactions.map((transaction) => (
                    <div key={transaction.id} className="border rounded-lg p-3 space-y-2 bg-card">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">{transaction.date}</span>
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            transaction.type === "SALE" ? "bg-black text-white" :
                            transaction.type === "PURCHASE" ? "bg-green-100 text-green-700" :
                            transaction.type === "FREE ISSUE" ? "bg-green-100 text-green-700" :
                            transaction.type === "RETURN" ? "bg-blue-100 text-blue-700" :
                            transaction.type === "DAMAGE" ? "bg-red-100 text-red-700" :
                            "bg-gray-100 text-gray-700"
                          }`}>{transaction.type}</span>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 text-[10px] px-2 gap-1 text-blue-600 border-blue-200 bg-blue-50"
                            onClick={() => handleViewTransaction(transaction)}
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </Button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1 border-t">
                        <span className="text-muted-foreground text-[11px]">Invoice / Ref:</span>
                        {transaction.invoiceNo && (
                          <button
                            onClick={() => {
                              if (transaction.invoiceId) router.push(`/dashboard/office/orange/invoices/${transaction.invoiceId}?fromProduct=${id}`);
                              else toast.info(`Invoice: ${transaction.invoiceNo}`);
                            }}
                            className="font-mono font-semibold text-blue-600 hover:underline flex items-center gap-1 text-[11px] bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200"
                            title="View Invoice"
                          >
                            <FileText className="h-3 w-3 text-blue-500" />
                            Inv: {transaction.invoiceNo}
                          </button>
                        )}
                        {transaction.orderId && (
                          <button
                            onClick={() => {
                              if (transaction.orderDbId || transaction.orderId) router.push(`/dashboard/office/orange/orders/${transaction.orderDbId || transaction.orderId}?fromProduct=${id}`);
                              else toast.info(`Order: ${transaction.orderId}`);
                            }}
                            className="font-mono text-slate-700 hover:text-blue-600 hover:underline flex items-center gap-1 text-[11px] bg-slate-100 px-1.5 py-0.5 rounded"
                            title="View Order"
                          >
                            <ShoppingCart className="h-3 w-3 text-slate-500" />
                            Ord: {transaction.orderId}
                          </button>
                        )}
                        {!transaction.invoiceNo && !transaction.orderId && (
                          <span className="text-muted-foreground text-[11px] font-mono">{transaction.reference || "-"}</span>
                        )}
                      </div>
                      <div className="flex justify-between items-center">
                        <div className="text-sm">
                          <span className="text-muted-foreground text-xs">Qty </span>
                          <span className={`font-semibold ${transaction.quantity < 0 ? "text-red-500" : "text-green-600"}`}>
                            {transaction.quantity > 0 ? "+" : ""}{transaction.quantity}
                          </span>
                          {transaction.freeQuantity && transaction.freeQuantity > 0 && (
                            <span className="text-[10px] text-muted-foreground ml-1">(+{transaction.freeQuantity} free)</span>
                          )}
                        </div>
                        <div className="text-sm">
                          <span className="text-muted-foreground text-xs">Stock </span>
                          <span className="font-bold font-mono">{transaction.currentStock}</span>
                        </div>
                      </div>
                      {transaction.customer && transaction.customer !== "-" && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground truncate">
                          <User className="h-3 w-3 shrink-0" />{transaction.customerId ? (<Link href={`/dashboard/office/orange/customers/${transaction.customerId}`} className="truncate hover:text-blue-600 hover:underline">{transaction.customer}</Link>) : transaction.customer}
                        </div>
                      )}
                      {(transaction.buyingPrice > 0 || transaction.sellingPrice > 0) && (
                        <div className="flex gap-3 text-xs">
                          {transaction.buyingPrice > 0 && (
                            <span className="text-muted-foreground">Buy: <span className="font-mono">{formatCurrency(transaction.buyingPrice)}</span></span>
                          )}
                          {transaction.sellingPrice > 0 && (
                            <span className="text-muted-foreground">Sell: <span className="font-mono text-green-600">{formatCurrency(transaction.sellingPrice)}</span></span>
                          )}
                        </div>
                      )}
                      {transaction.notes && transaction.notes !== "-" && (
                        <div className="text-[11px] text-muted-foreground border-t pt-1">
                          <span>{transaction.notes}</span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
              <Table className="w-full">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px] text-center">
                      Date
                    </TableHead>
                    {/* ✅ Added Branch Column */}
                    <TableHead className="w-[110px] text-center">
                      Branch
                    </TableHead>
                    <TableHead className="w-[100px] text-center">
                      Type
                    </TableHead>
                    <TableHead className="w-[140px] text-center">
                      Invoice / Order
                    </TableHead>
                    <TableHead className="w-[80px] text-center">
                      Quantity
                    </TableHead>
                    {/* ✅ Stock Column */}
                    <TableHead className="w-[80px] text-center font-bold text-black">
                      Stock
                    </TableHead>
                    {/* ✅ Renamed Party to Customer */}
                    <TableHead className="w-[140px] text-center">
                      Customer
                    </TableHead>
                    <TableHead className="w-[90px] text-center">
                      Buy Price
                    </TableHead>
                    <TableHead className="w-[90px] text-center">
                      Sell Price
                    </TableHead>
                    <TableHead className="w-[80px] text-center">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={10}
                        className="text-center h-24 text-muted-foreground"
                      >
                        No transactions found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedTransactions.map((transaction) => (
                      <TableRow key={transaction.id}>
                        <TableCell className="text-muted-foreground whitespace-nowrap text-center text-xs">
                          {transaction.date}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`whitespace-nowrap ${getBranchBadgeColor(transaction.businessId)}`}
                          >
                            <Store className="w-3 h-3 mr-1" />
                            {transaction.businessName || getBranchName(transaction.businessId)}
                          </Badge>
                          {transaction.repName && transaction.repName !== "-" && (
                            <div className="text-[10px] text-muted-foreground mt-0.5">{transaction.repName}</div>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="flex justify-center">
                            {transaction.type === "SALE" && (
                              <Badge className="bg-black text-white hover:bg-black/90 gap-1 whitespace-nowrap">
                                <TrendingDown className="h-3 w-3" />
                                SALE
                              </Badge>
                            )}
                            {transaction.type === "PURCHASE" && (
                              <Badge
                                variant="outline"
                                className="gap-1 border-green-600 text-green-600 whitespace-nowrap"
                              >
                                <TrendingUp className="h-3 w-3" />
                                PURCHASE
                              </Badge>
                            )}
                            {transaction.type === "FREE ISSUE" && (
                              <Badge
                                variant="outline"
                                className="gap-1 border-green-600 text-green-600 whitespace-nowrap"
                              >
                                <TrendingUp className="h-3 w-3" />
                                FREE ISSUE
                              </Badge>
                            )}
                            {transaction.type === "RETURN" && (
                              <Badge className="bg-blue-500 text-white hover:bg-blue-600 gap-1 whitespace-nowrap">
                                <RotateCcw className="h-3 w-3" />
                                RETURN
                              </Badge>
                            )}
                            {transaction.type === "DAMAGE" && (
                              <Badge className="bg-red-500 text-white hover:bg-red-600 gap-1 whitespace-nowrap">
                                <AlertTriangle className="h-3 w-3" />
                                DAMAGE
                              </Badge>
                            )}
                            {transaction.type === "ADJUSTMENT" && (
                              <Badge
                                variant="secondary"
                                className="gap-1 whitespace-nowrap"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                ADJUST
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-center text-xs whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-center justify-center">
                            {transaction.invoiceNo && (
                              <button
                                onClick={() => {
                                  if (transaction.invoiceId) {
                                    router.push(`/dashboard/office/orange/invoices/${transaction.invoiceId}?fromProduct=${id}`);
                                  } else {
                                    toast.info(`Invoice: ${transaction.invoiceNo}`);
                                  }
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 text-[11px]"
                                title="View Invoice"
                              >
                                <FileText className="h-3 w-3 text-blue-500" />
                                <span className="font-mono">Inv: {transaction.invoiceNo}</span>
                              </button>
                            )}
                            {transaction.orderId && (
                              <button
                                onClick={() => {
                                  if (transaction.orderDbId || transaction.orderId) {
                                    router.push(`/dashboard/office/orange/orders/${transaction.orderDbId || transaction.orderId}?fromProduct=${id}`);
                                  } else {
                                    toast.info(`Order: ${transaction.orderId}`);
                                  }
                                }}
                                className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-blue-600 hover:underline cursor-pointer bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded text-[10px]"
                                title="View Order"
                              >
                                <ShoppingCart className="h-3 w-3 text-slate-500" />
                                <span className="font-mono">Ord: {transaction.orderId}</span>
                              </button>
                            )}
                            {!transaction.invoiceNo && !transaction.orderId && (
                              <span className="text-muted-foreground font-mono text-xs">{transaction.reference || "-"}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex flex-col items-center">
                            <span
                              className={`font-semibold ${
                                transaction.quantity < 0
                                  ? "text-red-500"
                                  : "text-green-600"
                              }`}
                            >
                              {transaction.quantity > 0 ? "+" : ""}
                              {transaction.quantity}
                            </span>
                            {transaction.freeQuantity &&
                            transaction.freeQuantity > 0 ? (
                              <span className="text-[10px] text-muted-foreground font-medium">
                                (+{transaction.freeQuantity} Free)
                              </span>
                            ) : null}
                          </div>
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold">
                          {transaction.currentStock}
                        </TableCell>

                        {/* Customer / Party */}
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-2">
                            <User className="h-3 w-3 text-muted-foreground shrink-0" />
                            {transaction.customerId ? (<Link href={`/dashboard/office/orange/customers/${transaction.customerId}`} className="truncate max-w-[130px] hover:text-blue-600 hover:underline underline-offset-2" title={`Open customer profile: ${transaction.customer}`}>{transaction.customer}</Link>) : (<span className="truncate max-w-[130px]" title={transaction.customer}>{transaction.customer || "-"}</span>)}
                          </div>
                        </TableCell>

                        <TableCell className="text-center font-mono text-xs">
                          {transaction.buyingPrice > 0
                            ? formatCurrency(transaction.buyingPrice)
                            : "-"}
                        </TableCell>

                        <TableCell className="text-center font-mono text-xs">
                          {transaction.sellingPrice > 0
                            ? formatCurrency(transaction.sellingPrice)
                            : "-"}
                        </TableCell>

                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs gap-1 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                            onClick={() => handleViewTransaction(transaction)}
                            title="View details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>

              {allTransactions.length > 0 && (
                <div className="flex items-center justify-between py-4 border-t mt-4">
                  <div className="text-sm text-muted-foreground">
                    Page {transactionPage} of {totalTransactionPages}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setTransactionPage((p) => Math.max(1, p - 1))
                      }
                      disabled={transactionPage === 1}
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setTransactionPage((p) =>
                          Math.min(totalTransactionPages, p + 1),
                        )
                      }
                      disabled={transactionPage === totalTransactionPages}
                    >
                      Next <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prices" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Price Change Log</CardTitle>
              <CardDescription>
                Historical record of cost and selling price changes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date Changed</TableHead>
                    <TableHead>Old Cost</TableHead>
                    <TableHead>Old Selling</TableHead>
                    <TableHead>Old MRP</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {product.priceHistory && product.priceHistory.length > 0 ? (
                    product.priceHistory.map((h: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-muted-foreground" />
                          {new Date(h.date).toLocaleDateString()}
                          <span className="text-xs text-muted-foreground">
                            {new Date(h.date).toLocaleTimeString()}
                          </span>
                        </TableCell>
                        <TableCell>{formatCurrency(h.costPrice)}</TableCell>
                        <TableCell>{formatCurrency(h.sellingPrice)}</TableCell>
                        <TableCell>{h.mrp && h.mrp > 0 ? formatCurrency(h.mrp) : "-"}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-muted-foreground h-24"
                      >
                        No price changes recorded yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Price History Line Chart */}
            <Card className="col-span-2">
              <CardHeader>
                <CardTitle>Price History</CardTitle>
                <CardDescription>
                  Cost price and selling price changes over time
                </CardDescription>
              </CardHeader>
              <CardContent>
                {priceTimeline.length < 2 ? (
                  <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">
                    No price changes recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={priceTimeline}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis tickFormatter={(v) => `LKR ${v.toLocaleString()}`} width={100} />
                      <Tooltip formatter={(value: any) => `LKR ${Number(value).toLocaleString()}`} />
                      <Legend />
                      <Line type="monotone" dataKey="costPrice" name="Cost Price" stroke="#ef4444" strokeWidth={2} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="sellingPrice" name="Selling Price" stroke="#22c55e" strokeWidth={2} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="mrp" name="MRP" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4 }} strokeDasharray="4 4" />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="col-span-2">
              <CardHeader>
                <CardTitle>Monthly Sales & Profit</CardTitle>
                <CardDescription>
                  Performance over the last 12 months
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={analytics.monthly}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis yAxisId="left" />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="revenue"
                      name="Revenue"
                      fill="#DC2626"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="profit"
                      name="Profit"
                      stroke="#059669"
                      strokeWidth={2}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Sales by Business Context</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={analytics.business}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label={({ name, percent }) =>
                        `${name ?? ""} ${((percent || 0) * 100).toFixed(0)}%`
                      }
                    >
                      {analytics.business.map((_: any, index: number) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: any) =>
                        `LKR ${(Number(value) || 0).toLocaleString()}`
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Selling Representatives</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={analytics.reps} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" width={100} />
                    <Tooltip
                      formatter={(value: any) =>
                        `LKR ${(Number(value) || 0).toLocaleString()}`
                      }
                    />
                    <Bar dataKey="value" fill="#8884d8" name="Revenue">
                      {analytics.reps.map((_: any, index: number) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="details">
          <Card>
            <CardHeader>
              <CardTitle>Product Information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Description
                  </label>
                  <div className="mt-1">{product.name}</div>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Categories
                  </label>
                  <div className="mt-1 flex gap-2">
                    <Badge>{product.category}</Badge>
                    {product.subCategory && (
                      <Badge variant="outline">{product.subCategory}</Badge>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Brand & Model
                  </label>
                  <div className="mt-1">
                    {product.brand || "N/A"}
                    {product.productFamily ? ` - ${product.productFamily}` : ""}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Pricing
                  </label>
                  <div className="grid grid-cols-2 gap-4 mt-1 p-4 border rounded-lg bg-muted/20">
                    <div>
                      <span className="text-xs text-muted-foreground">
                        Cost Price
                      </span>
                      <div className="font-medium">
                        LKR {product.costPrice.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">
                        Selling Price
                      </span>
                      <div className="font-medium text-green-600">
                        LKR {product.sellingPrice.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">MRP</span>
                      <div className="font-medium">
                        {product.mrp && product.mrp > 0 ? `LKR ${product.mrp.toLocaleString()}` : "-"}
                      </div>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">
                        Commission
                      </span>
                      <div className="font-medium text-orange-600">
                        {product.commissionValue}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Price History Table */}
          {product.priceHistory && product.priceHistory.length > 0 && (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Price Change History
                </CardTitle>
                <CardDescription>
                  Previous cost and selling prices before each update
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date Changed</TableHead>
                      <TableHead className="text-right">Old Cost Price</TableHead>
                      <TableHead className="text-right">Old Selling Price</TableHead>
                      <TableHead className="text-right">Old MRP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {product.priceHistory.map((h: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell className="flex items-center gap-2 text-muted-foreground">
                          <Clock className="w-3 h-3" />
                          {new Date(h.date).toLocaleDateString()}
                          <span className="text-xs">
                            {new Date(h.date).toLocaleTimeString()}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm text-red-600">
                          {formatCurrency(h.costPrice)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm text-green-600">
                          {formatCurrency(h.sellingPrice)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {h.mrp && h.mrp > 0 ? formatCurrency(h.mrp) : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

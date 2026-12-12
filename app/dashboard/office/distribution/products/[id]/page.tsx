"use client";

import { useScrollListOnPageChange } from "@/hooks/useScrollListOnPageChange";
import { ProductAnalyticsCharts } from "@/components/products/ProductAnalyticsCharts";
import { useState, useEffect, useMemo, use } from "react";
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
  History,
  MapPin,
  Building2,
  Layers, // Icon for Stock Balance
  Eye,
  FileText,
  ShoppingCart,
  Pencil,
} from "lucide-react";
import { Product, ProductFormData } from "../types";
import { ProductDialogs } from "../_components/ProductDialogs";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { toast } from "sonner";
import { format } from "date-fns";


const ITEMS_PER_PAGE = 10;

interface ExtendedProduct extends Product {
  stocks?: {
    locationName: string;
    isMainWarehouse: boolean;
    quantity: number;
    damaged: number;
    lastUpdated: string;
  }[];
  priceHistory?: any[];
}

interface Transaction {
  id: string;
  date: string;
  timestamp?: number;
  type: "SALE" | "PURCHASE" | "RETURN" | "DAMAGE" | "ADJUSTMENT" | "FREE ISSUE";
  freeQuantity?: number;
  currentStock?: number;
  buyingPrice?: number;
  sellingPrice?: number;
  reference?: string;
  invoiceId?: string | null;
  invoiceNo?: string | null;
  orderId?: string | null;
  orderDbId?: string | null;
  purchaseId?: string | null;
  purchaseRef?: string | null;
  notes?: string;
  quantity: number;
  customer?: string;
  customerId?: string | null;
  repName?: string;
  businessName?: string;
  location: string;
  stockAfter?: number;
}

export default function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [product, setProduct] = useState<ExtendedProduct | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [packSizes, setPackSizes] = useState<{ id: string; name: string; description?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [transactionPage, setTransactionPage] = useState(1);
  useScrollListOnPageChange(transactionPage);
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
  const { data: categories = [] } = useCachedFetch<{ id: string; name: string; parent_id?: string }[]>(
    "/api/settings/categories?type=category", []
  );
  const { data: rawSuppliers = [] } = useCachedFetch<any[]>("/api/suppliers", []);
  const { data: settingSuppliers = [] } = useCachedFetch<any[]>("/api/settings/categories?type=supplier", []);
  const editSuppliers = useMemo(
    () =>
      [{ id: "orange-orel", name: "Orange (Orel Corporation)" }, ...rawSuppliers, ...settingSuppliers].filter(
        (v, i, a) => a.findIndex((t) => t.name === v.name) === i
      ),
    [rawSuppliers, settingSuppliers]
  );

  const openEdit = () => {
    if (!product) return;
    const p = product;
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
      supplier: p.supplier,
      stock: p.stock,
      minStock: p.minStock,
      mrp: p.mrp,
      sellingPrice: p.sellingPrice,
      retailPrice: p.retailPrice ?? "",
      costPrice: p.costPrice,
      images: p.images || [],
      unitOfMeasure: p.unitOfMeasure || "Pcs",
      isActive: p.isActive ?? true,
    } as ProductFormData);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!product) return;
    if (!formData.name || !formData.category || !formData.supplier) {
      toast.error("Please fill required fields (Name, Category, Supplier)");
      return;
    }
    const payload = {
      ...formData,
      stock: Number(formData.stock) || 0,
      minStock: Number(formData.minStock) || 0,
      mrp: Number(formData.mrp) || 0,
      sellingPrice: Number(formData.sellingPrice) || 0,
      retailPrice: formData.retailPrice !== "" && formData.retailPrice !== undefined ? Number(formData.retailPrice) : null,
      costPrice: Number(formData.costPrice) || 0,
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

  // Secondary Suppliers state
  const [secondarySuppliers, setSecondarySuppliers] = useState<any[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<any[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>("");
  const [newCostPrice, setNewCostPrice] = useState<string>("");
  const [newCommissionValue, setNewCommissionValue] = useState<string>("");
  const [addingSupplier, setAddingSupplier] = useState<boolean>(false);


  const fetchSecondarySuppliers = async () => {
    try {
      const res = await fetch(`/api/products/${id}/suppliers`);
      if (res.ok) {
        const data = await res.json();
        setSecondarySuppliers(data);
      }
    } catch (err) {
      console.error("Error fetching secondary suppliers:", err);
    }
  };

  const handleAddSecondarySupplier = async () => {
    if (!selectedSupplierId) {
      toast.error("Please select a supplier");
      return;
    }
    setAddingSupplier(true);
    try {
      const res = await fetch(`/api/products/${id}/suppliers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: selectedSupplierId,
          costPrice: newCostPrice ? parseFloat(newCostPrice) : null,
          commissionValue: newCommissionValue ? parseFloat(newCommissionValue) : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add supplier");
      }

      toast.success("Secondary supplier added successfully");
      setSelectedSupplierId("");
      setNewCostPrice("");
      setNewCommissionValue("");
      fetchSecondarySuppliers();
    } catch (err: any) {
      toast.error(err.message || "Failed to add supplier");
    } finally {
      setAddingSupplier(false);
    }
  };

  const handleRemoveSecondarySupplier = async (supplierId: string) => {
    if (!confirm("Are you sure you want to remove this supplier?")) return;
    try {
      const res = await fetch(`/api/products/${id}/suppliers?supplierId=${supplierId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to remove supplier");
      }

      toast.success("Supplier removed successfully");
      fetchSecondarySuppliers();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove supplier");
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const prodRes = await fetch(`/api/products/${id}`);
        if (!prodRes.ok) throw new Error("Failed to fetch product");
        const prodData = await prodRes.json();
        setProduct(prodData);

        const analyticsRes = await fetch(`/api/products/${id}/analytics`);
        if (!analyticsRes.ok) throw new Error("Failed to fetch analytics");
        const analyticsData = await analyticsRes.json();
        setAnalytics(analyticsData);

        const packRes = await fetch(`/api/settings/categories?type=pack_size`);
        if (packRes.ok) {
          const packData = await packRes.json();
          if (Array.isArray(packData)) setPackSizes(packData);
        }

        // Fetch secondary suppliers
        const suppliersRes = await fetch(`/api/products/${id}/suppliers`);
        if (suppliersRes.ok) {
          const data = await suppliersRes.json();
          setSecondarySuppliers(data);
        }

        // Fetch all suppliers for dropdown
        const allRes = await fetch(`/api/suppliers`);
        if (allRes.ok) {
          const data = await allRes.json();
          setAllSuppliers(data);
        }
      } catch (error) {
        toast.error("Error loading data");
        console.error(error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id, reloadKey]);


  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!product || !analytics) return <div>Product not found</div>;

  const getPackQuantity = (unit: string) => {
    const pack = packSizes.find((p) => p.name === unit);
    return pack && pack.description ? parseFloat(pack.description) : 1;
  };

  const packQty = getPackQuantity(product.unitOfMeasure);
  const isMultiPack = packQty > 1;

  const allTransactions: Transaction[] = analytics.allTransactions || [];

  const handleViewTransaction = (tx: Transaction) => {
    const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
    let prefix = "/dashboard/office/distribution";
    if (currentPath.includes("/admin")) prefix = "/dashboard/admin";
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
    allTransactions.length / ITEMS_PER_PAGE
  );
  const startTransactionIndex = (transactionPage - 1) * ITEMS_PER_PAGE;
  const paginatedTransactions = allTransactions.slice(
    startTransactionIndex,
    startTransactionIndex + ITEMS_PER_PAGE
  );

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR" }).format(amount);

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

  // Enrich price history with related purchases
  const priceHistoryWithRefs = (product.priceHistory || []).map((h: any) => {
    const changeDate = new Date(h.date).toLocaleDateString("en-LK");
    // Find purchases on the same day (or around the same time)
    const relatedPurchases = allTransactions.filter(
      (tx) =>
        tx.type === "PURCHASE" &&
        new Date(tx.timestamp ?? tx.date).toLocaleDateString("en-LK") === changeDate
    );

    return {
      ...h,
      relatedPurchases,
    };
  });

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
          <Button variant="outline" size="icon" className="shrink-0 mt-0.5 sm:mt-1" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight wrap-break-word leading-tight">
              {product.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground mt-1.5">
              <Badge variant="outline">{product.category}</Badge>
              <span className="hidden sm:inline">•</span>
              <span className="text-xs sm:text-sm whitespace-nowrap">SKU: {product.sku}</span>
              {product.supplier && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span className="text-xs sm:text-sm w-full sm:w-auto">{product.supplier}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <Button className="w-full sm:w-auto shrink-0" onClick={openEdit}>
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
        categories={categories}
        suppliers={editSuppliers}
      />

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-3 pb-2 sm:p-6 sm:pb-2">
            <CardTitle className="text-sm font-medium">Total Stock</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold wrap-break-word">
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
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-3 pb-2 sm:p-6 sm:pb-2">
            <CardTitle className="text-sm font-medium">Total Sold</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold wrap-break-word">
              {analytics.summary.totalUnitsSold}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Lifetime units</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-3 pb-2 sm:p-6 sm:pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold wrap-break-word">
              LKR {analytics.summary.totalRevenue.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Lifetime sales</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-3 pb-2 sm:p-6 sm:pb-2">
            <CardTitle className="text-sm font-medium">Profit Margin</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold wrap-break-word text-green-600">
              {analytics.summary.margin.toFixed(1)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              LKR {analytics.summary.totalProfit.toLocaleString()} Profit
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-2 min-w-0">
          <Tabs defaultValue="history" className="space-y-4">
            <TabsList className="w-full sm:w-auto">
              <TabsTrigger value="history"><span className="sm:hidden">History</span><span className="hidden sm:inline">Transaction History</span></TabsTrigger>
              <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
              <TabsTrigger value="details"><span className="sm:hidden">Details</span><span className="hidden sm:inline">Product Details</span></TabsTrigger>
            </TabsList>


            <TabsContent value="history" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Transaction History</CardTitle>
                  <CardDescription>
                    Sales, Purchases, Returns & Adjustments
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
                                  if (transaction.invoiceId) router.push(`/dashboard/office/distribution/invoices/${transaction.invoiceId}?fromProduct=${id}`);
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
                                  if (transaction.orderDbId || transaction.orderId) router.push(`/dashboard/office/distribution/orders/${transaction.orderDbId || transaction.orderId}?fromProduct=${id}`);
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
                              <span className="font-bold font-mono">{transaction.currentStock ?? transaction.stockAfter}</span>
                            </div>
                          </div>
                          {transaction.customer && transaction.customer !== "-" && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground truncate">
                              <User className="h-3 w-3 shrink-0" />{transaction.customerId ? (<Link href={`/dashboard/office/distribution/customers/${transaction.customerId}`} className="truncate hover:text-blue-600 hover:underline">{transaction.customer}</Link>) : transaction.customer}
                            </div>
                          )}
                          {transaction.businessName && (
                            <div className="text-[11px] text-muted-foreground font-medium">
                              {transaction.businessName}
                              {transaction.repName && transaction.repName !== "-" && ` · ${transaction.repName}`}
                            </div>
                          )}
                          {((transaction.buyingPrice ?? 0) > 0 || (transaction.sellingPrice ?? 0) > 0) && (
                            <div className="flex gap-3 text-xs">
                              {(transaction.buyingPrice ?? 0) > 0 && (
                                <span className="text-muted-foreground">Buy: <span className="font-mono">{formatCurrency(transaction.buyingPrice ?? 0)}</span></span>
                              )}
                              {(transaction.sellingPrice ?? 0) > 0 && (
                                <span className="text-muted-foreground">Sell: <span className="font-mono text-green-600">{formatCurrency(transaction.sellingPrice ?? 0)}</span></span>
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
                        <TableHead className="w-[12%]">Date</TableHead>
                        <TableHead className="w-[12%]">Type</TableHead>
                        <TableHead className="w-[15%]">Invoice / Ref</TableHead>
                        <TableHead className="w-[8%] text-right">Qty</TableHead>
                        <TableHead className="w-[10%] text-right bg-muted/20">Balance</TableHead>
                        <TableHead className="w-[15%] pl-4">Party</TableHead>
                        <TableHead className="w-[14%]">Business</TableHead>
                        <TableHead className="w-[14%]">Location</TableHead>
                        <TableHead className="w-[8%] text-center">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedTransactions.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={9}
                            className="text-center h-24 text-muted-foreground"
                          >
                            No transactions found.
                          </TableCell>
                        </TableRow>
                      ) : (
                        paginatedTransactions.map((transaction) => (
                          <TableRow key={transaction.id}>
                            <TableCell className="text-muted-foreground whitespace-nowrap text-xs">
                              {transaction.date}
                            </TableCell>
                            <TableCell>
                              {transaction.type === "SALE" && (
                                <Badge className="bg-black text-white hover:bg-black/90 gap-1 whitespace-nowrap">
                                  <TrendingDown className="h-3 w-3" /> SALE
                                </Badge>
                              )}
                              {transaction.type === "PURCHASE" && (
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-green-600 text-green-600 whitespace-nowrap"
                                >
                                  <TrendingUp className="h-3 w-3" /> PURCHASE
                                </Badge>
                              )}
                              {transaction.type === "RETURN" && (
                                <Badge className="bg-blue-500 text-white hover:bg-blue-600 gap-1 whitespace-nowrap">
                                  <RotateCcw className="h-3 w-3" /> RETURN
                                </Badge>
                              )}
                              {transaction.type === "DAMAGE" && (
                                <Badge className="bg-red-500 text-white hover:bg-red-600 gap-1 whitespace-nowrap">
                                  <AlertTriangle className="h-3 w-3" /> DAMAGE
                                </Badge>
                              )}
                              {transaction.type === "ADJUSTMENT" && (
                                <Badge
                                  variant="secondary"
                                  className="gap-1 whitespace-nowrap"
                                >
                                  <History className="h-3 w-3" /> ADJUST
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              <div className="flex flex-col gap-1 items-start">
                                {transaction.invoiceNo && (
                                  <button
                                    onClick={() => {
                                      if (transaction.invoiceId) {
                                        router.push(`/dashboard/office/distribution/invoices/${transaction.invoiceId}?fromProduct=${id}`);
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
                                        router.push(`/dashboard/office/distribution/orders/${transaction.orderDbId || transaction.orderId}?fromProduct=${id}`);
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
                            <TableCell
                              className={`font-semibold text-right ${
                                transaction.quantity < 0
                                  ? "text-red-500"
                                  : "text-green-600"
                              }`}
                            >
                              {transaction.quantity > 0 ? "+" : ""}
                              {transaction.quantity}
                            </TableCell>
                            <TableCell className="text-right font-mono text-slate-600 bg-muted/20">
                              {transaction.currentStock ?? transaction.stockAfter ?? "-"}
                            </TableCell>
                            <TableCell className="pl-4">
                              <div className="flex items-center gap-2">
                                <User className="h-3 w-3 text-muted-foreground shrink-0" />
                                {transaction.customerId ? (
                                  <Link
                                    href={`/dashboard/office/distribution/customers/${transaction.customerId}`}
                                    className="truncate max-w-[130px] hover:text-blue-600 hover:underline underline-offset-2"
                                    title={`Open customer profile: ${transaction.customer}`}
                                  >
                                    {transaction.customer}
                                  </Link>
                                ) : (
                                  <span
                                    className="truncate max-w-[130px]"
                                    title={transaction.customer}
                                  >
                                    {transaction.customer || "-"}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-xs font-medium text-muted-foreground block truncate max-w-[120px]" title={transaction.businessName}>
                                {transaction.businessName || "-"}
                              </span>
                              {transaction.repName && transaction.repName !== "-" && (
                                <span className="text-[10px] text-muted-foreground block">{transaction.repName}</span>
                              )}
                            </TableCell>
                            <TableCell className="font-medium text-slate-700">
                              <div className="flex items-center gap-2">
                                <MapPin className="h-3 w-3 text-muted-foreground shrink-0" />
                                <span
                                  className="truncate max-w-[130px]"
                                  title={transaction.location}
                                >
                                  {transaction.location}
                                </span>
                              </div>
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
                              Math.min(totalTransactionPages, p + 1)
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

            <TabsContent value="analytics" className="space-y-4">
              <ProductAnalyticsCharts priceTimeline={priceTimeline} analytics={analytics} />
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
                          <span className="text-xs text-muted-foreground flex items-center justify-between">
                            Cost Price {isMultiPack && <Badge variant="secondary" className="px-1 py-0 h-4 text-[10px]">Per {product.unitOfMeasure}</Badge>}
                          </span>
                          <div className="font-medium text-blue-600">
                            LKR {product.costPrice.toLocaleString()}
                          </div>
                          {isMultiPack && (
                            <div className="text-[10px] text-muted-foreground font-medium mt-1">
                              LKR {(product.costPrice / packQty).toFixed(2)} per pc
                            </div>
                          )}
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground flex items-center justify-between">
                            Selling Price {isMultiPack && <Badge variant="secondary" className="px-1 py-0 h-4 text-[10px]">Per {product.unitOfMeasure}</Badge>}
                          </span>
                          <div className="font-medium text-green-600">
                            LKR {product.sellingPrice.toLocaleString()}
                          </div>
                          {isMultiPack && (
                            <div className="text-[10px] text-muted-foreground font-medium mt-1">
                              LKR {(product.sellingPrice / packQty).toFixed(2)} per pc
                            </div>
                          )}
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground flex items-center justify-between">
                            MRP {isMultiPack && <Badge variant="secondary" className="px-1 py-0 h-4 text-[10px]">Per {product.unitOfMeasure}</Badge>}
                          </span>
                          <div className="font-medium text-slate-700">
                            {product.mrp && product.mrp > 0 ? `LKR ${product.mrp.toLocaleString()}` : "-"}
                          </div>
                          {isMultiPack && (
                            <div className="text-[10px] text-muted-foreground font-medium mt-1">
                              LKR {(product.mrp / packQty).toFixed(2)} per pc
                            </div>
                          )}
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
              {priceHistoryWithRefs.length > 0 && (
                <Card className="mt-4">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <History className="w-4 h-4" />
                      Price Change History
                    </CardTitle>
                    <CardDescription>
                      Previous cost and selling prices before each update, along with related purchases
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {/* Mobile cards */}
                    <div className="md:hidden space-y-2">
                      {priceHistoryWithRefs.map((h: any, i: number) => (
                        <div key={i} className="border rounded-lg p-3 space-y-2 bg-white">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <History className="w-3 h-3 shrink-0" />
                            {new Date(h.date).toLocaleDateString()}
                            <span>{new Date(h.date).toLocaleTimeString()}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <div className="text-muted-foreground">Old Cost</div>
                              <div className="font-mono font-medium text-red-600">{formatCurrency(h.costPrice)}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Old Selling</div>
                              <div className="font-mono font-medium text-green-600">{formatCurrency(h.sellingPrice)}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Old MRP</div>
                              <div className="font-mono font-medium">{h.mrp && h.mrp > 0 ? formatCurrency(h.mrp) : "-"}</div>
                            </div>
                          </div>
                          <div className="pt-2 border-t">
                            {h.relatedPurchases && h.relatedPurchases.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {h.relatedPurchases.map((rp: any, idx: number) => (
                                  <div key={idx} className="flex items-center gap-1.5 text-xs min-w-0">
                                    <Badge variant="outline" className="border-green-200 text-green-700 bg-green-50 text-[10px] px-1.5 py-0 h-4 shrink-0">
                                      {rp.reference}
                                    </Badge>
                                    <span className="text-muted-foreground truncate">{rp.customer}</span>
                                  </div>
                                ))}
                              </div>
                            ) : h.source === "bulk" ? (
                              <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 text-[10px] px-1.5 py-0 h-4">
                                Bulk Price Update
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground italic">Manual Update</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date Changed</TableHead>
                          <TableHead className="text-right">Old Cost</TableHead>
                          <TableHead className="text-right">Old Selling</TableHead>
                          <TableHead className="text-right">Old MRP</TableHead>
                          <TableHead className="pl-6">Related Purchases</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {priceHistoryWithRefs.map((h: any, i: number) => (
                          <TableRow key={i}>
                            <TableCell className="flex items-center gap-2 text-muted-foreground">
                              <History className="w-3 h-3" />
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
                            <TableCell className="pl-6">
                              {h.relatedPurchases && h.relatedPurchases.length > 0 ? (
                                <div className="flex flex-col gap-1">
                                  {h.relatedPurchases.map((rp: any, idx: number) => (
                                    <div key={idx} className="flex items-center gap-1.5 text-xs">
                                      <Badge variant="outline" className="border-green-200 text-green-700 bg-green-50 text-[10px] px-1.5 py-0 h-4">
                                        {rp.reference}
                                      </Badge>
                                      <span className="text-muted-foreground truncate max-w-[120px]" title={rp.customer}>
                                        {rp.customer}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : h.source === "bulk" ? (
                                <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 text-[10px] px-1.5 py-0 h-4">
                                  Bulk Price Update
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground italic">Manual Update</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* --- SUPPLIERS TAB CONTENT --- */}
            <TabsContent value="suppliers" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {/* Primary Supplier Info */}
                <Card className="min-w-0 md:col-span-1">
                  <CardHeader>
                    <CardTitle className="text-lg">Primary Supplier</CardTitle>
                    <CardDescription>Default supplier configured for this product</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase">Supplier Name</label>
                      <div className="text-sm font-medium mt-0.5">{product.supplier || "—"}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 border-t pt-3">
                      <div>
                        <label className="text-xs font-semibold text-muted-foreground uppercase">Cost Price</label>
                        <div className="text-sm font-mono mt-0.5">{formatCurrency(product.costPrice)}</div>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-muted-foreground uppercase">Commission</label>
                        <div className="text-sm font-medium mt-0.5 text-orange-600">
                          {product.commissionValue}% ({product.commissionType || "percentage"})
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Add Secondary Supplier Form */}
                <Card className="min-w-0 md:col-span-2 lg:col-span-1 xl:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-lg">Add Secondary Supplier</CardTitle>
                    <CardDescription>Associate an additional supplier with this product</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 2xl:grid-cols-3 items-end">
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-muted-foreground">Select Supplier</label>
                        <select
                          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          value={selectedSupplierId}
                          onChange={(e) => setSelectedSupplierId(e.target.value)}
                        >
                          <option value="">Choose a Supplier</option>
                          {allSuppliers
                            .filter(
                              (s) =>
                                s.name !== product.supplier &&
                                !secondarySuppliers.some((ss) => ss.supplierId === s.id)
                            )
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.category})
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-muted-foreground">Cost Price Override (LKR)</label>
                        <input
                          type="number"
                          placeholder="e.g. 150 (Optional)"
                          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                          value={newCostPrice}
                          onChange={(e) => setNewCostPrice(e.target.value)}
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-muted-foreground">Commission Override (%)</label>
                        <input
                          type="number"
                          placeholder="e.g. 5 (Optional)"
                          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                          value={newCommissionValue}
                          onChange={(e) => setNewCommissionValue(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="flex justify-end mt-4">
                      <Button
                        onClick={handleAddSecondarySupplier}
                        disabled={!selectedSupplierId || addingSupplier}
                        className="gap-2"
                      >
                        {addingSupplier && <Loader2 className="h-4 w-4 animate-spin" />}
                        Add Supplier
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Secondary Suppliers Table */}
                <Card className="min-w-0 md:col-span-3 lg:col-span-1 xl:col-span-3">
                  <CardHeader>
                    <CardTitle className="text-lg">Associated Secondary Suppliers</CardTitle>
                    <CardDescription>Other suppliers who can provide this product</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {/* Mobile cards */}
                    <div className="md:hidden space-y-2">
                      {secondarySuppliers.length === 0 ? (
                        <div className="text-center py-6 px-3 text-sm text-muted-foreground border-2 border-dashed rounded-lg">
                          No secondary suppliers associated with this product yet.
                        </div>
                      ) : (
                        secondarySuppliers.map((ss) => (
                          <div key={ss.supplierId} className="border rounded-lg p-3 space-y-2 bg-white">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-medium text-sm wrap-break-word">{ss.name}</div>
                                <div className="font-mono text-[11px] text-muted-foreground">{ss.supplierCode}</div>
                              </div>
                              <span
                                className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                  ss.status === "Active"
                                    ? "bg-green-50 text-green-700 ring-1 ring-inset ring-green-600/20"
                                    : "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20"
                                }`}
                              >
                                {ss.status}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <div className="text-muted-foreground">Cost Price</div>
                                <div className="font-mono font-medium">
                                  {ss.costPrice !== null && ss.costPrice !== undefined ? formatCurrency(ss.costPrice) : <span className="text-muted-foreground italic font-sans font-normal">No override</span>}
                                </div>
                              </div>
                              <div>
                                <div className="text-muted-foreground">Commission</div>
                                <div className="font-medium text-orange-600">
                                  {ss.commissionValue !== null && ss.commissionValue !== undefined ? `${ss.commissionValue}%` : <span className="text-muted-foreground italic font-normal">No override</span>}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-end justify-between gap-2 pt-2 border-t">
                              <div className="text-xs text-muted-foreground min-w-0">
                                <div className="truncate">{ss.phone || "—"}</div>
                                <div className="truncate">{ss.email || "—"}</div>
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                className="shrink-0 h-8 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                                onClick={() => handleRemoveSecondarySupplier(ss.supplierId)}
                              >
                                Remove
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Code</TableHead>
                          <TableHead>Supplier Name</TableHead>
                          <TableHead>Custom Cost Price</TableHead>
                          <TableHead>Custom Commission</TableHead>
                          <TableHead>Contact Info</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="w-[100px] text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {secondarySuppliers.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                              No secondary suppliers associated with this product yet.
                            </TableCell>
                          </TableRow>
                        ) : (
                          secondarySuppliers.map((ss) => (
                            <TableRow key={ss.supplierId}>
                              <TableCell className="font-mono text-xs text-muted-foreground">{ss.supplierCode}</TableCell>
                              <TableCell className="font-medium">{ss.name}</TableCell>
                              <TableCell className="font-mono text-sm">
                                {ss.costPrice !== null && ss.costPrice !== undefined ? formatCurrency(ss.costPrice) : <span className="text-muted-foreground italic text-xs">No override</span>}
                              </TableCell>
                              <TableCell className="font-medium text-orange-600">
                                {ss.commissionValue !== null && ss.commissionValue !== undefined ? `${ss.commissionValue}%` : <span className="text-muted-foreground italic text-xs">No override</span>}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                <div>{ss.phone || "—"}</div>
                                <div>{ss.email || "—"}</div>
                              </TableCell>
                              <TableCell>
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                    ss.status === "Active"
                                      ? "bg-green-50 text-green-700 ring-1 ring-inset ring-green-600/20"
                                      : "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20"
                                  }`}
                                >
                                  {ss.status}
                                </span>
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-red-500 hover:text-red-700"
                                  onClick={() => handleRemoveSecondarySupplier(ss.supplierId)}
                                >
                                  Remove
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </div>


        <div>
          <Card className="h-fit lg:sticky lg:top-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-muted-foreground" />
                Stock Breakdown
              </CardTitle>
              <CardDescription>Live quantity by location</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {product.stocks && product.stocks.length > 0 ? (
                  product.stocks.map((stock, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 border rounded-lg bg-muted/10"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`p-2 rounded-full ${
                            stock.isMainWarehouse
                              ? "bg-blue-100 text-blue-700"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-medium text-sm">
                            {stock.locationName}
                          </div>
                          {stock.lastUpdated && (
                            <div className="text-[10px] text-muted-foreground">
                              {format(
                                new Date(stock.lastUpdated),
                                "MMM d, HH:mm"
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-lg">
                          {stock.quantity}
                        </div>
                        {stock.damaged > 0 && (
                          <div className="text-xs text-red-600 font-medium">
                            {stock.damaged} Damaged
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-muted-foreground text-sm border-2 border-dashed rounded-lg">
                    No stock allocated to locations.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

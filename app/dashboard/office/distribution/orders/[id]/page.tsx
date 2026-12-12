"use client";

import { useState, useEffect, use, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  User,
  Phone,
  Briefcase,
  Loader2,
  XCircle,
  Edit,
  Save,
  X,
  Trash2,
  AlertTriangle,
  Plus,
  Package,
  Check,
  ChevronsUpDown,
  ArrowRightLeft,
  FileText,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MrpDiscountInput } from "@/components/ui/mrp-discount-input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { PayToLorryOrderNotice } from "@/components/PayToLorryOrderNotice";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { printOrder } from "@/app/lib/order-html";
import { useOrderPortal } from "@/app/dashboard/office/distribution/orders/_components/useOrderPortal";
import {
  checkDiscountLimit,
  DEFAULT_DISCOUNT_LIMITS,
  type DiscountLimit,
  type DiscountLimitCheck,
} from "@/lib/discount-limits";

interface Product {
  id: string;
  sku: string;
  name: string;
  selling_price: number;
  cost_price: number;
  mrp: number;
  stock_quantity: number;
  unit_of_measure: string;
  sub_category?: string | null;
  category?: string | null;
}

interface OrderItem {
  id: string;
  productId?: string;
  sku: string;
  name: string;
  unit: string;
  price: number;
  sellingPrice: number;
  costPrice: number;
  qty: number;
  free: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
  isNew?: boolean;
  mrp?: number;
  subCategory?: string | null;
  category?: string | null;
}

export default function ViewOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { basePath, businessId } = useOrderPortal();

  const [order, setOrder] = useState<any | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [unpaidInvoices, setUnpaidInvoices] = useState<any[]>([]);
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [deletedReturnIds, setDeletedReturnIds] = useState<Set<string>>(new Set());
  const [editingReturnId, setEditingReturnId] = useState<string | null>(null);
  const [returnProductOpen, setReturnProductOpen] = useState(false);
  const [newReturnItem, setNewReturnItem] = useState({
    productId: "",
    productName: "",
    sku: "",
    unit: "",
    returnType: "Exchange",
    quantity: "1",
    price: "",
  });
  const [invoicesLoaded, setInvoicesLoaded] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Edit Mode
  const [isEditing, setIsEditing] = useState(false);
  const [billingDate, setBillingDate] = useState("");
  const [deletedItemIds, setDeletedItemIds] = useState<Set<string>>(new Set());
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Product Add Form
  const [products, setProducts] = useState<Product[]>([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [outOfStockOverride, setOutOfStockOverride] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState({
    productId: "",
    sku: "",
    quantity: "",
    freeQuantity: "",
    unit: "",
    mrp: 0,
    unitPrice: 0,
    costPrice: 0,
    discountPercent: "",
    stockAvailable: 0,
  });
  const qtyInputRef = useRef<HTMLInputElement>(null);

  // Dialog States
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [discountLimits, setDiscountLimits] = useState<DiscountLimit[]>(DEFAULT_DISCOUNT_LIMITS);

  // Max real discount per sub-category (e.g. Electrical Protection and Control 35.5%)
  useEffect(() => {
    fetch("/api/settings/discount-limits")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.limits)) setDiscountLimits(d.limits);
      })
      .catch(() => {});
  }, []);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showSaveConfirmDialog, setShowSaveConfirmDialog] = useState(false);
  const [showMoveStageDialog, setShowMoveStageDialog] = useState(false);
  const [targetStage, setTargetStage] = useState("");
  const [showCancelRequestDialog, setShowCancelRequestDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showInvoiceSheet, setShowInvoiceSheet] = useState(false);
  const [invoiceDetails, setInvoiceDetails] = useState<any>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  // --- Fetch Order ---
  const fetchOrderDetails = async () => {
    try {
      setLoading(true);
      const user = getUserBusinessContext();
      setIsAdmin(user?.role === "admin");
      const res = await fetch(`/api/orders/${id}`);
      if (!res.ok) throw new Error("Failed to load order");

      const data = await res.json();
      setOrder(data);
      setBillingDate(
        data.date ? new Date(data.date).toISOString().split("T")[0] : ""
      );

      if (data.customerId) {
        const invRes = await fetch(
          `/api/customers/${data.customerId}/invoices?unpaid=true`
        );
        if (invRes.ok) {
          const invData = await invRes.json();
          setUnpaidInvoices(
            invData.filter((inv: any) => inv.invoiceNo !== data.invoiceNo)
          );
        }
      }

      // Fetch returns for this invoice or order
      let fetchedReturns = data.returns || [];
      if (data.invoiceId) {
        const retRes = await fetch(`/api/invoices/${data.invoiceId}/returns`);
        if (retRes.ok) {
          const retData = await retRes.json();
          if (retData && retData.length > 0) {
            fetchedReturns = retData;
          }
        }
      }
      // Use the saved return value ([PRICE:x] in reason) when there is one
      setReturnsList(
        fetchedReturns.map((r: any) => {
          const m = String(r.reason || "").match(/\[PRICE:([\d.]+)\]/);
          return m && r.price == null ? { ...r, price: parseFloat(m[1]) } : r;
        })
      );
      setDeletedReturnIds(new Set());
      setEditingReturnId(null);
      setInvoicesLoaded(true);

      const mappedItems = data.items.map((item: any) => {
        const grossAmount = item.price * item.qty;
        const netAmount = item.total;
        const discountAmount = Math.max(0, grossAmount - netAmount);
        const discountPercent =
          grossAmount > 0 ? (discountAmount / grossAmount) * 100 : 0;
        return {
          ...item,
          sellingPrice: item.sellingPrice ?? item.price,
          costPrice: item.costPrice ?? 0,
          discountPercent: parseFloat(discountPercent.toFixed(2)),
          discountAmount,
        };
      });
      setItems(mappedItems);
      setDeletedItemIds(new Set());
    } catch (error) {
      console.error(error);
      toast.error("Could not fetch order details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrderDetails();
  }, [id]);

  // --- Load Rep Stock When Entering Edit Mode ---
  useEffect(() => {
    if (!isEditing || !order?.salesRepId) return;

    const fetchRepStock = async () => {
      setStockLoading(true);
      try {
        // Fetch override setting
        const overrideRes = await fetch("/api/settings/invoice-override").catch(() => null);
        let overrideEnabled = false;
        if (overrideRes?.ok) {
          const od = await overrideRes.json();
          overrideEnabled = od.enabled ?? false;
          setOutOfStockOverride(overrideEnabled);
        }

        const allowRetailRes = await fetch("/api/settings/distribution-retail-items").catch(() => null);
        let allowRetail = false;
        if (allowRetailRes?.ok) {
          const rd = await allowRetailRes.json();
          allowRetail = rd.enabled ?? false;
        }

        // Override ON: all active products (incl. 0-stock items with no location row)
        // Override OFF: only items stocked at rep's assigned location
        if (overrideEnabled) {
          const res = await fetch("/api/products?active=true");
          if (!res.ok) throw new Error();
          const data = await res.json();
          setProducts(
            data
              .filter((p: any) => allowRetail || (p.subCategory !== "Retail Exclusive" && !p.retailOnly && !p.retail_only))
              .map((p: any) => ({
                id: p.id,
                sku: p.sku || "N/A",
                name: p.name,
                selling_price: p.sellingPrice || 0,
                cost_price: p.costPrice || 0,
                mrp: p.mrp || 0,
                stock_quantity: p.stock || 0,
                unit_of_measure: p.unitOfMeasure || "unit",
                sub_category: p.subCategory ?? p.sub_category ?? null,
                category: p.category ?? null,
              }))
          );
        } else {
          const res = await fetch(`/api/rep/stock?userId=${order.salesRepId}&businessId=${businessId}`);
          if (!res.ok) throw new Error();
          const data = await res.json();
          setProducts(
            data
              .filter((p: any) => allowRetail || (p.subCategory !== "Retail Exclusive" && !p.retailOnly && !p.retail_only))
              .map((p: any) => ({
                id: p.id,
                sku: p.sku || "N/A",
                name: p.name,
                selling_price: p.sellingPrice || p.selling_price || 0,
                cost_price: p.costPrice || p.cost_price || 0,
                mrp: p.mrp || 0,
                stock_quantity: p.stock || p.stock_quantity || 0,
                unit_of_measure: p.unit || p.unit_of_measure || "unit",
                sub_category: p.subCategory ?? p.sub_category ?? null,
                category: p.category ?? null,
              }))
          );
        }
      } catch {
        toast.error("Failed to load product stock");
        setProducts([]);
      } finally {
        setStockLoading(false);
      }
    };

    fetchRepStock();
  }, [isEditing, order?.salesRepId]);

  // --- Product Selection ---
  const handleProductSelect = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setCurrentItem({
      productId: product.id,
      sku: product.sku,
      quantity: "",
      freeQuantity: "",
      unit: product.unit_of_measure,
      mrp: product.mrp,
      unitPrice: product.selling_price,
      costPrice: product.cost_price,
      discountPercent: "",
      stockAvailable: product.stock_quantity,
    });
    setProductOpen(false);
    setTimeout(() => qtyInputRef.current?.focus({ preventScroll: true }), 100);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddItem();
    }
  };

  const resetCurrentItem = () => {
    setCurrentItem({
      productId: "",
      sku: "",
      quantity: "",
      freeQuantity: "",
      unit: "",
      mrp: 0,
      unitPrice: 0,
      costPrice: 0,
      discountPercent: "",
      stockAvailable: 0,
    });
  };

  const handleEditItem = (item: OrderItem) => {
    setEditingItemId(item.id);
    const product = products.find((p) => p.id === item.productId);
    const currentDbStock = product ? product.stock_quantity : 0;
    setCurrentItem({
      productId: item.productId || "",
      sku: item.sku,
      quantity: String(item.qty),
      freeQuantity: String(item.free),
      unit: item.unit,
      mrp: product?.mrp || item.mrp || 0,
      unitPrice: item.price,
      costPrice: item.costPrice ?? product?.cost_price ?? 0,
      discountPercent: String(item.discountPercent),
      stockAvailable: currentDbStock + item.qty + item.free,
    });
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    resetCurrentItem();
  };

  const handleAddItem = () => {
    const qty = parseFloat(currentItem.quantity);
    const free = parseFloat(currentItem.freeQuantity) || 0;
    const discPerc = parseFloat(currentItem.discountPercent) || 0;

    if (!currentItem.productId) {
      toast.error("Please select a product");
      return;
    }
    if (!qty || qty <= 0) {
      toast.error("Quantity must be greater than 0");
      return;
    }
    if (!outOfStockOverride && qty + free > currentItem.stockAvailable) {
      toast.error(`Insufficient stock! Available: ${currentItem.stockAvailable}`);
      return;
    }

    const product = products.find((p) => p.id === currentItem.productId);
    const grossTotal = currentItem.unitPrice * qty;
    const discountAmount = (grossTotal * discPerc) / 100;
    const total = grossTotal - discountAmount;

    if (editingItemId) {
      // Update existing item
      const original = items.find((i) => i.id === editingItemId);
      setItems((prev) =>
        prev.map((i) =>
          i.id === editingItemId
            ? {
                ...i,
                qty,
                free,
                price: currentItem.unitPrice,
                sellingPrice: product?.selling_price ?? i.sellingPrice,
                costPrice: currentItem.costPrice ?? i.costPrice,
                discountPercent: discPerc,
                discountAmount,
                total,
                isNew: original?.isNew,
              }
            : i
        )
      );
      setEditingItemId(null);
    } else {
      // Add new item
      const newItem: OrderItem = {
        id: "new-" + Date.now(),
        productId: currentItem.productId,
        sku: currentItem.sku,
        name: product?.name || currentItem.sku,
        unit: currentItem.unit,
        price: currentItem.unitPrice,
        sellingPrice: product?.selling_price || currentItem.unitPrice,
        costPrice: currentItem.costPrice,
        qty,
        free,
        discountPercent: discPerc,
        discountAmount,
        total,
        isNew: true,
        mrp: product?.mrp || currentItem.mrp || 0,
        subCategory: product?.sub_category ?? null,
        category: product?.category ?? null,
      };
      setItems((prev) => [...prev, newItem]);
    }

    resetCurrentItem();
  };

  const handleRemoveItem = (itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (item && !item.isNew) {
      setDeletedItemIds((prev) => new Set([...prev, itemId]));
    }
    if (editingItemId === itemId) {
      setEditingItemId(null);
      resetCurrentItem();
    }
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    toast.info("Item removed. Save changes to apply.");
  };

  // --- Returns Editing Handlers ---
  const handleReturnQtyChange = (returnId: string, value: string) => {
    const qty = Math.max(1, parseInt(value) || 1);
    setReturnsList((prev) =>
      prev.map((ret) => (ret.id === returnId ? { ...ret, quantity: qty } : ret))
    );
  };

  const handleReturnFieldChange = (returnId: string, field: "returnType" | "price", value: string) => {
    setReturnsList((prev) =>
      prev.map((ret) => {
        if (ret.id !== returnId) return ret;
        if (field === "returnType") return { ...ret, return_type: value, returnType: value };
        return { ...ret, price: Math.max(0, parseFloat(value) || 0), priceEdited: true };
      })
    );
  };

  const handleRemoveReturnItem = (returnId: string) => {
    setReturnsList((prev) => prev.filter((ret) => ret.id !== returnId));
    setDeletedReturnIds((prev) => new Set(prev).add(returnId));
    toast.info("Returned item removed. Save changes to apply.");
  };

  const handleAddReturnItem = () => {
    if (!newReturnItem.productId) {
      toast.error("Please select a product to return");
      return;
    }
    const qty = parseInt(newReturnItem.quantity);
    if (!qty || qty <= 0) {
      toast.error("Quantity must be greater than 0");
      return;
    }

    const newItem = {
      id: `new-ret-${Date.now()}`,
      productId: newReturnItem.productId,
      productName: newReturnItem.productName,
      sku: newReturnItem.sku,
      unit: newReturnItem.unit,
      return_type: newReturnItem.returnType,
      returnType: newReturnItem.returnType,
      quantity: qty,
      price: parseFloat(newReturnItem.price) || 0,
      isNew: true,
      products: {
        name: newReturnItem.productName,
        sku: newReturnItem.sku,
        unit_of_measure: newReturnItem.unit,
      },
    };

    setReturnsList((prev) => [...prev, newItem]);
    setNewReturnItem({
      productId: "",
      productName: "",
      sku: "",
      unit: "",
      returnType: "Exchange",
      quantity: "1",
      price: "",
    });
    toast.success("Return item added. Save changes to apply.");
  };

  // --- Save Changes ---
  const saveChanges = async () => {
    if (!order) return;
    setProcessing(true);

    const existingItems = items.filter((i) => !i.isNew);
    const newItems = items
      .filter((i) => i.isNew)
      .map((i) => ({
        productId: i.productId,
        qty: i.qty,
        free: i.free,
        price: i.price,
        total: i.total,
        discountPercent: i.discountPercent,
        discountAmount: i.discountAmount,
      }));

    const returnsDeduction = returnsList.reduce(
      (sum, r) => {
        const rType = r.return_type || r.returnType || "Exchange";
        if (rType === "Exchange") return sum;
        const price = Number(r.price || r.products?.selling_price || r.sellingPrice || 0);
        return sum + (Number(r.quantity) || 0) * price;
      },
      0
    );
    const totalAmount = Math.max(
      0,
      items.reduce((acc, item) => acc + (item.total || 0), 0) - returnsDeduction
    );

    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_items",
          items: existingItems,
          newItems,
          deletedItemIds: Array.from(deletedItemIds),
          returnsList: returnsList.map((r) => ({
            id: r.id,
            productId: r.productId || r.product_id,
            quantity: r.quantity,
            returnType: r.return_type || r.returnType || "Exchange",
            price: Number(r.price || r.products?.selling_price || r.sellingPrice || 0),
            isNew: r.isNew,
          })),
          deletedReturnIds: Array.from(deletedReturnIds),
          totalAmount,
          orderDate: billingDate,
          userId: user?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update order");

      toast.success("Order updated successfully!");
      setIsEditing(false);
      fetchOrderDetails();
    } catch (error: any) {
      toast.error(error.message || "Failed to save changes");
    } finally {
      setProcessing(false);
      setShowSaveConfirmDialog(false);
    }
  };

  // --- Approve / Reject ---
  const executeApprove = async () => {
    setProcessing(true);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Approved", userId: user?.id }),
      });
      if (!res.ok) throw new Error("Failed to approve order");
      toast.success("Order Approved!");
      router.push(`${basePath}/orders/pending`);
    } catch (error: any) {
      toast.error(error.message || "Failed to update status");
    } finally {
      setProcessing(false);
      setShowApproveDialog(false);
    }
  };

  const executeReject = async () => {
    setProcessing(true);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Cancelled", userId: user?.id }),
      });
      if (!res.ok) throw new Error("Failed to cancel order");
      toast.success("Order Cancelled.");
      router.push(`${basePath}/orders/pending`);
    } catch (error: any) {
      toast.error(error.message || "Failed to cancel order");
    } finally {
      setProcessing(false);
      setShowRejectDialog(false);
    }
  };

  const executeMoveToStage = async () => {
    if (!targetStage) return;
    setProcessing(true);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStage, userId: user?.id }),
      });
      if (!res.ok) throw new Error("Failed to move order");
      toast.success(`Order moved to ${targetStage}.`);
      await fetchOrderDetails();
    } catch (error: any) {
      toast.error(error.message || "Failed to update status");
    } finally {
      setProcessing(false);
      setShowMoveStageDialog(false);
      setTargetStage("");
    }
  };

  const cancelRequestReason = order?.notes
    ? order.notes.match(/\[CANCEL_REQUEST:\s*(.*?)\]/)?.[1]
    : null;
  const isCancelPending = !!cancelRequestReason;

  const handleRequestCancel = async () => {
    if (!cancelReason.trim()) {
      toast.error("Please provide a reason for cancellation");
      return;
    }
    setProcessing(true);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_cancel",
          reason: cancelReason,
          userId: user?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to request cancellation");

      toast.success("Cancellation request submitted successfully");
      setShowCancelRequestDialog(false);
      setCancelReason("");
      fetchOrderDetails();
    } catch (error: any) {
      toast.error(error.message || "Failed to request cancellation");
    } finally {
      setProcessing(false);
    }
  };

  const openInvoiceSheet = async () => {
    if (!order?.invoiceId) {
      toast.error("No invoice associated with this order");
      return;
    }
    setShowInvoiceSheet(true);
    setLoadingInvoice(true);
    try {
      const res = await fetch(`/api/invoices/${order.invoiceId}`);
      if (!res.ok) throw new Error("Failed to fetch invoice details");
      const data = await res.json();
      setInvoiceDetails(data);
    } catch (error: any) {
      toast.error(error.message || "Failed to load invoice");
    } finally {
      setLoadingInvoice(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!order) {
    return <div className="p-10 text-center text-red-500">Order not found</div>;
  }

  const totalItemGross = items.reduce((acc, item) => acc + item.price * item.qty, 0);
  // Lines whose real price (incl. free items) is below the sub-category limit
  const discountIssues = new Map<string, DiscountLimitCheck>();
  for (const it of items) {
    const c = checkDiscountLimit(it, discountLimits);
    if (c) discountIssues.set(it.id, c);
  }
  const showDiscountIssues = order.status === "Pending" || isEditing;
  const discountIssueItems = showDiscountIssues
    ? items.filter((it) => discountIssues.has(it.id))
    : [];
  const fmtLkr = (n: number) =>
    n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const describeIssue = (c: DiscountLimitCheck) =>
    c.mode === "mrp"
      ? `${(c.realDiscountPercent ?? 0).toFixed(2)}% off MRP (max ${c.maxDiscountPercent}%)`
      : `real LKR ${fmtLkr(c.realUnitPrice)}/unit, below item price LKR ${fmtLkr(c.minUnitPrice)}`;

  const totalItemDiscounts = items.reduce((acc, item) => acc + item.discountAmount, 0);
  const subtotal = items.reduce((acc, item) => acc + item.total, 0);
  const returnsTotal = (returnsList || []).reduce(
    (sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.price || r.products?.selling_price || r.sellingPrice || 0)),
    0
  );
  const returnsDeduction = (returnsList || []).reduce(
    (sum, r) => {
      const rType = r.return_type || r.returnType || "Exchange";
      if (rType === "Exchange") return sum;
      return sum + (Number(r.quantity) || 0) * (Number(r.price || r.products?.selling_price || r.sellingPrice || 0));
    },
    0
  );
  const netAmountAfterReturns = Math.max(0, subtotal - returnsDeduction);
  const finalGrandTotal = isEditing ? netAmountAfterReturns : (order.totalAmount ?? netAmountAfterReturns);
  const cashDiscountAmt = Number(order?.cashDiscountAmount || 0);
  const totalDiff = Math.max(0, netAmountAfterReturns - finalGrandTotal);
  const extraDiscountAmount = isEditing ? 0 : Math.max(0, totalDiff - cashDiscountAmt);
  const extraDiscountPercent =
    netAmountAfterReturns > 0 ? (extraDiscountAmount / netAmountAfterReturns) * 100 : 0;

  // Cost & profit calculations
  const totalCost = items.reduce(
    (acc, item) => acc + (item.costPrice ?? 0) * (item.qty + item.free),
    0
  );
  const grossProfit = finalGrandTotal - totalCost;
  const grossMargin = finalGrandTotal > 0 ? (grossProfit / finalGrandTotal) * 100 : 0;

  // Products already in the order (exclude from add dropdown)
  const availableProducts = products.filter(
    (p) => !items.some((i) => i.productId === p.id)
  );

  const qtyNum = parseFloat(currentItem.quantity) || 0;
  const discPercNum = parseFloat(currentItem.discountPercent) || 0;
  const currentDiscountAmt = (currentItem.unitPrice * qtyNum * discPercNum) / 100;
  const currentTotal = currentItem.unitPrice * qtyNum - currentDiscountAmt;

  return (
    <div className="space-y-4 mx-auto pb-20">
      {/* Header */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-start gap-2 sm:gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="h-9 w-9 shrink-0 -ml-2 sm:ml-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-blue-900 leading-tight">
              {isEditing ? "Edit Order" : "Order Details"}
            </h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <p className="text-xs sm:text-sm text-muted-foreground font-mono break-all">
                Order #{order.orderId}
              </p>
              <Badge
                variant={order.status === "Pending" ? "secondary" : "outline"}
              >
                {order.status}
              </Badge>
            </div>
          </div>
        </div>

        {/* Actions: wrap on phones/tablets, equal-width buttons on phones */}
        <div className="flex flex-wrap gap-2 [&>button]:flex-1 sm:[&>button]:flex-none [&>button]:min-w-[calc(50%-0.25rem)] sm:[&>button]:min-w-0 xl:justify-end">
          {isEditing ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsEditing(false);
                  setEditingItemId(null);
                  resetCurrentItem();
                  fetchOrderDetails();
                }}
                disabled={processing}
              >
                <X className="w-4 h-4 mr-2" /> Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => setShowSaveConfirmDialog(true)}
                disabled={processing || items.length === 0}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {processing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Save Changes
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => printOrder(order, items)}
                disabled={!["Loading", "In Transit", "Delivered"].includes(order.status)}
                title={
                  !["Loading", "In Transit", "Delivered"].includes(order.status)
                    ? "Printing is only available once the order reaches Loading, In Transit, or Delivered"
                    : undefined
                }
              >
                <Printer className="w-4 h-4 mr-2" /> Print
              </Button>
              {!["Cancelled", "Completed", "Delivered"].includes(order.status) && !isCancelPending && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowMoveStageDialog(true)}
                  disabled={processing}
                  className="bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 hover:text-purple-800"
                >
                  <ArrowRightLeft className="w-4 h-4 mr-2" /> Move Stage
                </Button>
              )}
              {["Processing", "Checking", "Loading"].includes(order.status) && !isCancelPending && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCancelRequestDialog(true)}
                  disabled={processing}
                  className="bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 hover:text-orange-800"
                >
                  <XCircle className="w-4 h-4 mr-2" /> Request Cancellation
                </Button>
              )}
              {order.status === "Pending" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    className="bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:text-blue-800"
                  >
                    <Edit className="w-4 h-4 mr-2" /> Edit Order
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                    onClick={() => setShowRejectDialog(true)}
                    disabled={processing}
                  >
                    <XCircle className="w-4 h-4 mr-2" /> Reject
                  </Button>
                  <Button
                    size="sm"
                    className="bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => setShowApproveDialog(true)}
                    disabled={processing}
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Approve
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {isEditing && outOfStockOverride && (
        <div className="flex items-start gap-2 bg-orange-50 border border-orange-300 rounded-lg px-4 py-3 text-sm text-orange-800">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-orange-500" />
          <span>
            <strong>Out-of-stock override is active:</strong> Products with 0 stock are visible and can be added to the order.
          </span>
        </div>
      )}

      {isCancelPending && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-amber-50 border border-amber-300 rounded-lg p-4 text-amber-800 shadow-sm animate-pulse">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500 mt-0.5 animate-bounce" />
            <div>
              <h4 className="font-semibold text-amber-900">Cancellation request pending Admin approval</h4>
              <p className="text-sm text-amber-800 mt-1">
                <strong>Reason:</strong> {cancelRequestReason}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <Button
              variant="outline"
              size="sm"
              className="text-amber-800 border-amber-300 hover:bg-amber-100"
              onClick={openInvoiceSheet}
            >
              <FileText className="w-4 h-4 mr-1" /> View Associated Invoice
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          {/* Customer & Invoice Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Customer & Invoice</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-linear-to-r from-blue-50 to-blue-100/50 p-3 sm:p-4 rounded-lg border border-blue-200">
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
                  <div className="min-w-0">
                    <Label className="text-xs text-blue-600 font-semibold uppercase tracking-wide">
                      Invoice Number
                    </Label>
                    <div className="text-xl sm:text-2xl font-bold text-blue-900 mt-1 font-mono whitespace-nowrap">
                      {order.invoiceNo || "N/A"}
                    </div>
                  </div>
                  <div className="sm:text-right space-y-1 min-w-0">
                    <div className="text-xs text-muted-foreground break-all">
                      Order ID:{" "}
                      <span className="font-mono font-medium text-foreground">
                        {order.orderId}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-y-1 sm:justify-end">
                      Payment:{" "}
                      <Badge
                        variant={
                          order.paymentStatus === "Paid"
                            ? "default"
                            : "destructive"
                        }
                        className="ml-1 text-[10px] h-5"
                      >
                        {order.paymentStatus}
                      </Badge>
                      {order?.paymentMethod ? (
                        <Badge variant="outline" className="ml-1.5 text-[10px] h-5 border-blue-300 text-blue-700 bg-blue-50 font-semibold">
                          {order.paymentMethod}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground font-semibold uppercase">
                    Customer
                  </Label>
                  <div className="p-3 border rounded-lg bg-muted/30">
                    <div className="flex items-start gap-2">
                      <User className="w-4 h-4 text-muted-foreground mt-0.5" />
                      <div>
                        <div className="font-semibold">
                          {order.customer?.shopName || "Unknown"}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {order.customer?.name}
                        </div>
                        <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                          <Phone className="w-3 h-3" />
                          {order.customer?.phone || "N/A"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground font-semibold uppercase">
                    Sales Rep
                  </Label>
                  <div className="p-3 border rounded-lg bg-muted/30">
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">{order.salesRep}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Billing Date */}
              <div className="space-y-2">
                <Label>Billing Date</Label>
                {isEditing ? (
                  <Input
                    type="date"
                    value={billingDate}
                    onChange={(e) => setBillingDate(e.target.value)}
                    className="w-full sm:w-1/2"
                  />
                ) : (
                  <div className="text-sm font-medium">
                    {billingDate
                      ? new Date(billingDate).toLocaleDateString()
                      : "—"}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Add / Edit Products (edit mode only) */}
          {isEditing && (
            <Card className={editingItemId ? "border-blue-500 border-2" : ""}>
              <CardHeader>
                <CardTitle>{editingItemId ? "Edit Item" : "Add Products"}</CardTitle>
                <CardDescription>
                  {editingItemId
                    ? "Update the item details below"
                    : "Search and add products to the order"}
                  {stockLoading && (
                    <Loader2 className="inline h-3 w-3 animate-spin ml-2" />
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Product Selector */}
                <div className="col-span-4 space-y-2">
                  <Label>Product</Label>
                  <Popover open={productOpen} onOpenChange={setProductOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={productOpen}
                        className="w-full justify-between"
                        disabled={stockLoading || !!editingItemId}
                      >
                        {currentItem.productId
                          ? products.find((p) => p.id === currentItem.productId)
                              ?.name
                          : stockLoading
                          ? "Loading stock..."
                          : "Select Product"}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                      <Command>
                        <CommandInput placeholder="Search product..." />
                        <CommandList>
                          <CommandEmpty>No products found in this rep's stock.</CommandEmpty>
                          <CommandGroup>
                            {availableProducts.map((product) => (
                              <CommandItem
                                key={product.id}
                                value={`${product.name} ${product.sku}`}
                                onSelect={() => handleProductSelect(product.id)}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    currentItem.productId === product.id
                                      ? "opacity-100"
                                      : "opacity-0"
                                  )}
                                />
                                <div className="flex-1">
                                  <div className="font-medium">{product.name}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {product.sku} • Stock: {product.stock_quantity}{" "}
                                    • LKR {product.selling_price}
                                  </div>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Qty / Free / Unit / Stock */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                  <div className="space-y-2">
                    <Label>Quantity</Label>
                    <Input
                      ref={qtyInputRef}
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={currentItem.quantity}
                      onChange={(e) =>
                        setCurrentItem({ ...currentItem, quantity: e.target.value })
                      }
                      onKeyDown={handleKeyDown}
                      disabled={!currentItem.productId}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Free Qty</Label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={currentItem.freeQuantity}
                      onChange={(e) =>
                        setCurrentItem({
                          ...currentItem,
                          freeQuantity: e.target.value,
                        })
                      }
                      onKeyDown={handleKeyDown}
                      disabled={!currentItem.productId}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Unit</Label>
                    <Input
                      value={currentItem.unit || "-"}
                      disabled
                      className="bg-muted"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Stock</Label>
                    <Input
                      value={currentItem.stockAvailable || "-"}
                      disabled
                      className={
                        !outOfStockOverride &&
                        currentItem.stockAvailable > 0 &&
                        currentItem.stockAvailable < 10
                          ? "text-destructive font-bold bg-muted"
                          : currentItem.stockAvailable === 0 && outOfStockOverride
                          ? "text-orange-600 font-bold bg-muted"
                          : "bg-muted"
                      }
                    />
                  </div>
                </div>

                {/* MRP / Unit Price / Cost / Discount / Total / Profit */}
                <div className={`grid gap-4 ${isAdmin ? "grid-cols-4" : "grid-cols-3"}`}>
                  <div className="space-y-2">
                    <Label>MRP</Label>
                    <Input
                      type="number"
                      value={currentItem.mrp || ""}
                      onChange={(e) =>
                        setCurrentItem({
                          ...currentItem,
                          mrp: Number(e.target.value),
                        })
                      }
                      onKeyDown={handleKeyDown}
                      placeholder="0.00"
                      disabled={!currentItem.productId}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>MRP Disc %</Label>
                    <MrpDiscountInput
                      mrp={currentItem.mrp || 0}
                      unitPrice={currentItem.unitPrice || 0}
                      onUnitPriceChange={(v) => setCurrentItem((c: any) => ({ ...c, unitPrice: v }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Unit Price</Label>
                    <Input
                      type="number"
                      value={currentItem.unitPrice || ""}
                      onChange={(e) =>
                        setCurrentItem({
                          ...currentItem,
                          unitPrice: Number(e.target.value),
                        })
                      }
                      onKeyDown={handleKeyDown}
                      placeholder="0.00"
                      disabled={!currentItem.productId}
                    />
                  </div>
                  {isAdmin && (
                    <div className="space-y-2">
                      <Label className="text-orange-600">Cost Price</Label>
                      <Input
                        value={currentItem.costPrice || "—"}
                        disabled
                        className="bg-orange-50 text-orange-700 font-medium"
                      />
                    </div>
                  )}
                </div>
                <div className={`grid gap-4 ${isAdmin ? "grid-cols-3" : "grid-cols-2"}`}>
                  <div className="space-y-2">
                    <Label>Discount %</Label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="0"
                      value={currentItem.discountPercent}
                      onChange={(e) =>
                        setCurrentItem({
                          ...currentItem,
                          discountPercent: e.target.value,
                        })
                      }
                      onKeyDown={handleKeyDown}
                      disabled={!currentItem.productId}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Total</Label>
                    <Input
                      value={currentTotal.toFixed(2)}
                      disabled
                      className="font-bold bg-muted"
                    />
                  </div>
                  {isAdmin && (
                    <div className="space-y-2">
                      <Label className="text-green-600">Est. Profit</Label>
                      {(() => {
                        const qty = parseFloat(currentItem.quantity) || 0;
                        const free = parseFloat(currentItem.freeQuantity) || 0;
                        const profit = currentItem.costPrice > 0
                          ? currentTotal - currentItem.costPrice * (qty + free)
                          : null;
                        const margin = profit !== null && currentTotal > 0
                          ? (profit / currentTotal) * 100
                          : null;
                        return (
                          <Input
                            value={
                              profit !== null
                                ? `${profit.toFixed(2)} (${margin?.toFixed(1)}%)`
                                : "—"
                            }
                            disabled
                            className={`font-bold ${
                              profit === null ? "bg-muted" :
                              profit >= 0 ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
                            }`}
                          />
                        );
                      })()}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  {editingItemId && (
                    <Button variant="outline" onClick={handleCancelEdit}>
                      <X className="w-4 h-4 mr-2" /> Cancel Edit
                    </Button>
                  )}
                  <Button
                    onClick={handleAddItem}
                    className="flex-1 bg-blue-600 hover:bg-blue-700"
                    disabled={!currentItem.productId}
                  >
                    {editingItemId ? (
                      <>
                        <Save className="w-4 h-4 mr-2" /> Update Item
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4 mr-2" /> Add to Order
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Order Items Table */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg">Order Items</CardTitle>
                  <CardDescription className="text-xs mt-1">
                    {isEditing
                      ? "Modify quantities, prices or discounts"
                      : `${items.length} items in this order`}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {discountIssueItems.length > 0 && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" />
                  <span>
                    <strong>{discountIssueItems.length} line{discountIssueItems.length > 1 ? "s" : ""} below the allowed price.</strong>{" "}
                    The real price (including free items) is below the category limit. Check the discount / free qty before approving.
                  </span>
                </div>
              )}
              {/* Mobile: item cards */}
              <div className="space-y-2 md:hidden">
                {items.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground border rounded-md">
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    No items in this order
                  </div>
                ) : (
                  items.map((item, idx) => {
                    const priceChanged = item.price !== item.sellingPrice;
                    const hasDiscount = item.discountPercent > 0;
                    const isModified = priceChanged || hasDiscount;
                    const isBeingEdited = editingItemId === item.id;
                    const issue = showDiscountIssues ? discountIssues.get(item.id) : undefined;
                    const itemCost = item.costPrice * (item.qty + item.free);
                    const profit = item.total - itemCost;
                    const margin = item.total > 0 ? (profit / item.total) * 100 : 0;
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "rounded-lg border p-3",
                          isBeingEdited
                            ? "bg-blue-50 border-blue-300"
                            : issue
                            ? "bg-red-100 border-red-300 border-l-4 border-l-red-500"
                            : item.isNew
                            ? "bg-green-50 border-green-200"
                            : isModified && !isEditing
                            ? "bg-red-50 border-red-200"
                            : "bg-white"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-start gap-1.5 font-medium text-sm leading-snug">
                              <span className="text-muted-foreground shrink-0">{idx + 1}.</span>
                              <span className="min-w-0">
                                {item.name}
                                {item.isNew && (
                                  <span className="ml-1.5 text-[10px] bg-green-100 text-green-700 border border-green-200 rounded px-1 py-0.5 font-semibold align-middle">
                                    NEW
                                  </span>
                                )}
                                {isModified && !item.isNew && (
                                  <span className="ml-1.5 text-[10px] bg-red-100 text-red-600 border border-red-200 rounded px-1 py-0.5 font-semibold align-middle">
                                    Modified
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className="text-xs text-muted-foreground font-mono pl-4">{item.sku}</div>
                          </div>
                          {isEditing && (
                            <div className="flex gap-1 shrink-0 -mr-1 -mt-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                onClick={() => handleEditItem(item)}
                                disabled={editingItemId !== null && !isBeingEdited}
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleRemoveItem(item.id)}
                                disabled={!!editingItemId && !isBeingEdited}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          )}
                        </div>

                        {issue && (
                          <div className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold text-red-700">
                            <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                            Price too low: {describeIssue(issue)} · short LKR {fmtLkr(issue.shortBy)}
                          </div>
                        )}

                        <div className="mt-2 grid grid-cols-4 gap-2 text-xs">
                          <div>
                            <div className="text-[10px] text-muted-foreground uppercase">Price</div>
                            {priceChanged ? (
                              <>
                                <div className="font-semibold text-red-600">{item.price.toLocaleString()}</div>
                                <div className="text-[10px] text-muted-foreground line-through">
                                  {item.sellingPrice.toLocaleString()}
                                </div>
                              </>
                            ) : (
                              <div className="font-medium">{item.price.toLocaleString()}</div>
                            )}
                          </div>
                          <div className="text-center">
                            <div className="text-[10px] text-muted-foreground uppercase">Qty</div>
                            <div className="font-semibold">{item.qty}</div>
                          </div>
                          <div className="text-center">
                            <div className="text-[10px] text-green-600 uppercase">Free</div>
                            <div className={item.free > 0 ? "font-semibold text-green-600" : "text-muted-foreground"}>
                              {item.free > 0 ? item.free : "-"}
                            </div>
                          </div>
                          <div className="text-center">
                            <div className="text-[10px] text-muted-foreground uppercase">Disc%</div>
                            {item.discountPercent > 0 ? (
                              <>
                                <div className="font-semibold text-red-600">{item.discountPercent}%</div>
                                <div className="text-[10px] text-muted-foreground">
                                  (-{item.discountAmount.toLocaleString()})
                                </div>
                              </>
                            ) : (
                              <div className="text-muted-foreground">-</div>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 pt-2 border-t flex items-center justify-between gap-2 text-sm">
                          {isAdmin && item.costPrice > 0 ? (
                            <div className="text-[11px] leading-tight">
                              <span className="text-orange-600">Cost {itemCost.toLocaleString()}</span>
                              <span className={cn("ml-2 font-semibold", profit >= 0 ? "text-green-700" : "text-red-600")}>
                                Profit {profit.toLocaleString()} ({margin.toFixed(1)}%)
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Total</span>
                          )}
                          <span className="font-bold whitespace-nowrap">LKR {item.total.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="hidden md:block border rounded-md overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right w-24">Price</TableHead>
                      <TableHead className="text-center w-20">Qty</TableHead>
                      <TableHead className="text-center w-20 text-green-600">
                        Free
                      </TableHead>
                      <TableHead className="text-center w-24">Disc%</TableHead>
                      <TableHead className="text-right w-28">Total</TableHead>
                      {isAdmin && <TableHead className="text-right w-28 text-orange-600">Cost</TableHead>}
                      {isAdmin && <TableHead className="text-right w-28 text-green-600">Profit</TableHead>}
                      {isEditing && (
                        <TableHead className="w-12"></TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={
                            (isAdmin ? 9 : 7) + (isEditing ? 1 : 0)
                          }
                          className="text-center py-8 text-muted-foreground"
                        >
                          <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                          No items in this order
                        </TableCell>
                      </TableRow>
                    ) : (
                      items.map((item, idx) => {
                        const priceChanged = item.price !== item.sellingPrice;
                        const hasDiscount = item.discountPercent > 0;
                        const isModified = priceChanged || hasDiscount;
                        const isBeingEdited = editingItemId === item.id;
                        return (
                          <TableRow
                            key={item.id}
                            className={
                              isBeingEdited
                                ? "bg-blue-50"
                                : showDiscountIssues && discountIssues.has(item.id)
                                ? "bg-red-100 hover:bg-red-200 border-l-4 border-l-red-500"
                                : item.isNew
                                ? "bg-green-50"
                                : isModified && !isEditing
                                ? "bg-red-50 hover:bg-red-100"
                                : ""
                            }
                          >
                            <TableCell className="text-muted-foreground">
                              {idx + 1}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2 font-medium text-sm">
                                {item.name}
                                {item.isNew && (
                                  <span className="text-[10px] bg-green-100 text-green-700 border border-green-200 rounded px-1 py-0.5 font-semibold">
                                    NEW
                                  </span>
                                )}
                                {isModified && !item.isNew && (
                                  <span className="text-[10px] bg-red-100 text-red-600 border border-red-200 rounded px-1 py-0.5 font-semibold">
                                    Modified
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground font-mono">
                                {item.sku}
                              </div>
                              {showDiscountIssues && discountIssues.has(item.id) && (() => {
                                const c = discountIssues.get(item.id)!;
                                return (
                                  <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-red-700">
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                    Price too low: {describeIssue(c)} · short LKR {fmtLkr(c.shortBy)}
                                  </div>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="text-right">
                              {priceChanged ? (
                                <div>
                                  <div className="font-semibold text-red-600 text-sm">
                                    {item.price.toLocaleString()}
                                  </div>
                                  <div className="text-xs text-muted-foreground line-through">
                                    {item.sellingPrice.toLocaleString()}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-sm">{item.price.toLocaleString()}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-center font-medium">
                              {item.qty}
                            </TableCell>
                            <TableCell className="text-center text-green-600">
                              {item.free > 0 ? (
                                <span className="font-medium">{item.free}</span>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              {item.discountPercent > 0 ? (
                                <div className="flex flex-col items-center">
                                  <span className="text-xs font-semibold text-red-600">
                                    {item.discountPercent}%
                                  </span>
                                  <span className="text-[10px] text-muted-foreground">
                                    (-{item.discountAmount.toLocaleString()})
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-bold text-sm">
                              {item.total.toLocaleString()}
                            </TableCell>
                            {isAdmin && (
                              <TableCell className="text-right text-sm text-orange-600 tabular-nums">
                                {item.costPrice > 0
                                  ? ((item.costPrice * (item.qty + item.free))).toLocaleString()
                                  : <span className="text-muted-foreground text-xs">—</span>}
                              </TableCell>
                            )}
                            {isAdmin && (
                              <TableCell className="text-right text-sm tabular-nums">
                                {item.costPrice > 0 ? (() => {
                                  const itemCost = item.costPrice * (item.qty + item.free);
                                  const profit = item.total - itemCost;
                                  const margin = item.total > 0 ? (profit / item.total) * 100 : 0;
                                  return (
                                    <div className={profit >= 0 ? "text-green-700" : "text-red-600"}>
                                      <div className="font-semibold">{profit.toLocaleString()}</div>
                                      <div className="text-[10px] opacity-70">{margin.toFixed(1)}%</div>
                                    </div>
                                  );
                                })() : <span className="text-muted-foreground text-xs">—</span>}
                              </TableCell>
                            )}
                            {isEditing && (
                              <TableCell>
                                <div className="flex gap-1 justify-end">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                    onClick={() => handleEditItem(item)}
                                    disabled={editingItemId !== null && !isBeingEdited}
                                  >
                                    <Edit className="w-4 h-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                                    onClick={() => handleRemoveItem(item.id)}
                                    disabled={!!editingItemId && !isBeingEdited}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Returned Goods Card */}
          {(returnsList.length > 0 || isEditing) && (
            <Card className="border-orange-200 bg-white shadow-xs rounded-xl overflow-hidden">
              <CardHeader className="pb-3 border-b border-orange-100 bg-orange-50/30">
                <CardTitle className="text-base flex items-center gap-1.5 text-orange-950 font-bold">
                  <Undo2 className="w-5 h-5 text-orange-600" />
                  Add Customer Returns
                </CardTitle>
                <CardDescription className="text-xs text-orange-600/90 font-medium">
                  Select items being returned by the customer for exchange or refund
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 space-y-6">
                {/* Add Return Form in Edit Mode */}
                {isEditing && (
                  <div className="p-4 bg-orange-50/20 border border-orange-200/70 rounded-xl space-y-4">
                    {/* Return Product Row */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-800">Return Product</Label>
                      <Popover open={returnProductOpen} onOpenChange={setReturnProductOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={returnProductOpen}
                            className="w-full justify-between bg-white text-left font-normal h-10 text-sm border-orange-200/80 hover:bg-orange-50/40"
                          >
                            <span className="truncate">
                              {newReturnItem.productId
                                ? products.find((p) => p.id === newReturnItem.productId)?.name
                                : "Select Product to Return"}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50 text-orange-500" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                          <Command>
                            <CommandInput placeholder="Search product..." />
                            <CommandList>
                              <CommandEmpty>No product found.</CommandEmpty>
                              <CommandGroup>
                                {products.map((product) => (
                                  <CommandItem
                                    key={product.id}
                                    value={product.name}
                                    onSelect={() => {
                                      setNewReturnItem({
                                        ...newReturnItem,
                                        productId: product.id,
                                        productName: product.name,
                                        sku: product.sku,
                                        unit: product.unit_of_measure,
                                        price: String(product.selling_price || 0),
                                      });
                                      setReturnProductOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4 text-orange-600",
                                        newReturnItem.productId === product.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    <div className="flex flex-col">
                                      <span className="font-medium text-xs text-slate-900">{product.name}</span>
                                      <span className="text-[10px] text-muted-foreground font-mono">{product.sku}</span>
                                    </div>
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>

                    {/* 4 Field Grid Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {/* Return Type */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-slate-800">Return Type</Label>
                        <Select
                          value={newReturnItem.returnType}
                          onValueChange={(val) => setNewReturnItem({ ...newReturnItem, returnType: val })}
                        >
                          <SelectTrigger className="w-full h-10 text-xs border-orange-200/80 bg-white">
                            <SelectValue placeholder="Return Type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Exchange">Exchange Return</SelectItem>
                            <SelectItem value="Good">Good Return</SelectItem>
                            <SelectItem value="Damage">Damage Return</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Quantity */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-slate-800">Quantity</Label>
                        <Input
                          type="number"
                          min="1"
                          placeholder="Qty"
                          value={newReturnItem.quantity}
                          onChange={(e) => setNewReturnItem({ ...newReturnItem, quantity: e.target.value })}
                          className="h-10 text-xs border-orange-200/80 bg-white"
                        />
                      </div>

                      {/* Value (LKR) */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-slate-800">Value (LKR)</Label>
                        <Input
                          type="number"
                          placeholder="Price"
                          value={newReturnItem.price}
                          onChange={(e) => setNewReturnItem({ ...newReturnItem, price: e.target.value })}
                          className="h-10 text-xs border-orange-200/80 bg-white"
                        />
                      </div>

                      {/* Total Return */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-slate-800">Total Return</Label>
                        <Input
                          readOnly
                          value={(
                            (parseFloat(newReturnItem.quantity) || 0) *
                            (parseFloat(newReturnItem.price) || 0)
                          ).toFixed(2)}
                          className="h-10 text-xs border-orange-200/80 bg-slate-50 font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    {/* Full Width Orange Add Button */}
                    <Button
                      type="button"
                      onClick={handleAddReturnItem}
                      className="w-full bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold h-10 rounded-lg flex items-center justify-center gap-2 text-sm shadow-xs transition-colors mt-2"
                    >
                      <Plus className="w-4 h-4" /> Add Return Item
                    </Button>
                  </div>
                )}

                {/* Returns Table */}
                {returnsList.length > 0 ? (
                  <>
                  {/* Mobile: return cards */}
                  <div className="space-y-2 md:hidden">
                    {returnsList.map((item, idx) => {
                        const returnType = item.return_type || item.returnType || "Exchange";
                        const productName = item.products?.name || item.productName || "Unknown Product";
                        const sku = item.products?.sku || item.sku || "";
                        const unit = item.products?.unit_of_measure || item.unit || "";
                        const unitValue = Number(item.price || item.products?.selling_price || item.sellingPrice || 0);
                        const rowEditing = isEditing && editingReturnId === item.id;
                        return (
                        <div
                          key={item.id || idx}
                          className={cn(
                            "rounded-lg border border-orange-100 bg-white p-3 shadow-2xs",
                            rowEditing && "bg-orange-50/40 border-orange-300"
                          )}
                        >
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5 text-xs text-muted-foreground">{idx + 1}.</span>
                            <div className="min-w-0 flex-1">
                              <div className="break-words text-sm font-semibold leading-snug text-slate-900">{productName}</div>
                              <div className="font-mono text-[10px] text-muted-foreground">{sku}</div>
                            </div>
                            {rowEditing ? (
                              <Select
                                value={returnType}
                                onValueChange={(val) => handleReturnFieldChange(item.id, "returnType", val)}
                              >
                                <SelectTrigger className="h-8 w-28 shrink-0 text-xs border-orange-200">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Exchange">Exchange</SelectItem>
                                  <SelectItem value="Good">Good</SelectItem>
                                  <SelectItem value="Damage">Damage</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                                  returnType === "Good"
                                    ? "bg-green-50 text-green-700 border-green-200"
                                    : returnType === "Exchange"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                )}
                              >
                                {returnType}
                              </span>
                            )}
                          </div>

                          {rowEditing ? (
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              <label className="space-y-1">
                                <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Qty ({unit})</span>
                                <Input
                                  type="number"
                                  inputMode="numeric"
                                  min="1"
                                  className="h-9 text-center border-orange-200"
                                  value={item.quantity}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) => handleReturnQtyChange(item.id, e.target.value)}
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Value (LKR)</span>
                                <Input
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  step="0.01"
                                  className="h-9 text-right border-orange-200"
                                  value={unitValue}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) => handleReturnFieldChange(item.id, "price", e.target.value)}
                                />
                              </label>
                            </div>
                          ) : null}

                          <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-orange-50/50 px-2 py-1.5">
                            <div className="flex items-center gap-4 text-xs">
                              {!rowEditing && (
                                <>
                                  <div>
                                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Qty</div>
                                    <div className="font-semibold">{item.quantity} {unit}</div>
                                  </div>
                                  <div>
                                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Value</div>
                                    <div className="font-mono">{unitValue.toLocaleString()}</div>
                                  </div>
                                </>
                              )}
                              <div>
                                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Total</div>
                                <div className="font-mono font-bold text-orange-900">
                                  {((Number(item.quantity) || 0) * unitValue).toLocaleString()}
                                </div>
                              </div>
                            </div>
                            {isEditing && (
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={cn(
                                    "h-9 w-9",
                                    rowEditing
                                      ? "text-green-600 hover:text-green-700 hover:bg-green-50"
                                      : "text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                  )}
                                  title={rowEditing ? "Done" : "Edit return"}
                                  onClick={() => setEditingReturnId(rowEditing ? null : item.id)}
                                >
                                  {rowEditing ? <Check className="w-4 h-4" /> : <Edit className="w-4 h-4" />}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 text-red-500 hover:text-red-700 hover:bg-red-50"
                                  onClick={() => handleRemoveReturnItem(item.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                        );
                    })}
                  </div>

                  <div className="hidden md:block border border-orange-100 rounded-lg overflow-x-auto bg-white shadow-2xs">
                    <Table>
                      <TableHeader className="bg-orange-50/40">
                        <TableRow>
                          <TableHead className="w-10 pl-4">#</TableHead>
                          <TableHead>Product</TableHead>
                          <TableHead className="text-center w-28">Type</TableHead>
                          <TableHead className="text-center w-24">Qty</TableHead>
                          <TableHead className="text-right w-28">Value (LKR)</TableHead>
                          <TableHead className="text-right w-28 pr-4">Total</TableHead>
                          {isEditing && <TableHead className="w-20 text-center"></TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {returnsList.map((item, idx) => {
                          const returnType = item.return_type || item.returnType || "Exchange";
                          const productName = item.products?.name || item.productName || "Unknown Product";
                          const sku = item.products?.sku || item.sku || "";
                          const unit = item.products?.unit_of_measure || item.unit || "";
                          const unitValue = Number(item.price || item.products?.selling_price || item.sellingPrice || 0);
                          const rowEditing = isEditing && editingReturnId === item.id;
                          return (
                            <TableRow key={item.id || idx} className={rowEditing ? "bg-orange-50/40" : undefined}>
                              <TableCell className="pl-4 text-muted-foreground">{idx + 1}</TableCell>
                              <TableCell>
                                <div className="font-semibold text-slate-900">{productName}</div>
                                <div className="text-xs text-muted-foreground font-mono">{sku}</div>
                              </TableCell>
                              <TableCell className="text-center">
                                {rowEditing ? (
                                  <Select
                                    value={returnType}
                                    onValueChange={(val) => handleReturnFieldChange(item.id, "returnType", val)}
                                  >
                                    <SelectTrigger className="h-8 w-28 text-xs border-orange-200">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="Exchange">Exchange</SelectItem>
                                      <SelectItem value="Good">Good</SelectItem>
                                      <SelectItem value="Damage">Damage</SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                <span
                                  className={cn(
                                    "text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider",
                                    returnType === "Good"
                                      ? "bg-green-50 text-green-700 border-green-200"
                                      : returnType === "Exchange"
                                      ? "bg-blue-50 text-blue-700 border-blue-200"
                                      : "bg-red-50 text-red-700 border-red-200"
                                  )}
                                >
                                  {returnType}
                                </span>
                                )}
                              </TableCell>
                              <TableCell className="text-center font-semibold">
                                {rowEditing ? (
                                  <div className="flex items-center justify-center gap-1">
                                    <Input
                                      type="number"
                                      min="1"
                                      className="w-20 text-center h-8 border-orange-200"
                                      value={item.quantity}
                                      onChange={(e) => handleReturnQtyChange(item.id, e.target.value)}
                                    />
                                    <span className="text-xs text-muted-foreground">{unit}</span>
                                  </div>
                                ) : (
                                  <span>
                                    {item.quantity} {unit}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                {rowEditing ? (
                                  <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="w-24 ml-auto text-right h-8 border-orange-200"
                                    value={unitValue}
                                    onChange={(e) => handleReturnFieldChange(item.id, "price", e.target.value)}
                                  />
                                ) : (
                                  <span>{unitValue.toLocaleString()}</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-semibold pr-4">
                                {((Number(item.quantity) || 0) * unitValue).toLocaleString()}
                              </TableCell>
                              {isEditing && (
                                <TableCell className="text-center whitespace-nowrap">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn(
                                      "h-8 w-8",
                                      rowEditing
                                        ? "text-green-600 hover:text-green-700 hover:bg-green-50"
                                        : "text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                    )}
                                    title={rowEditing ? "Done" : "Edit return"}
                                    onClick={() => setEditingReturnId(rowEditing ? null : item.id)}
                                  >
                                    {rowEditing ? <Check className="w-4 h-4" /> : <Edit className="w-4 h-4" />}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                                    onClick={() => handleRemoveReturnItem(item.id)}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  </>
                ) : (
                  <div className="text-xs text-muted-foreground italic text-center py-3 border border-dashed rounded-md bg-white">
                    No return items added yet. Use the form above to add customer returns/exchanges.
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-1 space-y-4 sm:space-y-6 min-w-0 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Items</span>
                  <span className="font-medium">{items.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Units</span>
                  <span className="font-medium">
                    {items.reduce(
                      (a, b) => a + (Number(b.qty) || 0) + (Number(b.free) || 0),
                      0
                    )}
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Gross Amount</span>
                  <span className="font-medium">
                    LKR {totalItemGross.toLocaleString()}
                  </span>
                </div>
                {totalItemDiscounts > 0 && (
                  <div className="flex justify-between text-sm text-red-600">
                    <span>Item Discounts</span>
                    <span>- LKR {totalItemDiscounts.toLocaleString()}</span>
                  </div>
                )}
                <Separator className="opacity-50" />
                <div className="flex justify-between text-sm">
                  <span className="text-slate-700 font-medium">Subtotal</span>
                  <span className="font-bold">
                    LKR {subtotal.toLocaleString()}
                  </span>
                </div>
                {returnsDeduction > 0 && (
                  <div className="flex justify-between text-sm text-orange-700 font-medium">
                    <span className="flex items-center gap-1">
                      Customer Returns
                    </span>
                    <span>- LKR {returnsDeduction.toLocaleString()}</span>
                  </div>
                )}
                {returnsTotal > returnsDeduction && (
                  <div className="flex justify-between text-xs text-blue-600 font-medium">
                    <span>Exchange Items ({returnsList.filter((r: any) => (r.return_type || r.returnType || "Exchange") === "Exchange").length})</span>
                    <span>(No bill reduction)</span>
                  </div>
                )}
                {extraDiscountAmount > 0 && (
                  <div className="flex justify-between text-sm text-red-600">
                    <span>
                      Extra Discount{" "}
                      <span className="text-xs ml-1 bg-red-50 px-1 rounded">
                        ({extraDiscountPercent.toFixed(1)}%)
                      </span>
                    </span>
                    <span>- LKR {extraDiscountAmount.toLocaleString()}</span>
                  </div>
                )}
                {(order?.cashDiscountAmount || 0) > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600 font-medium">
                    <span>
                      Cash Discount{" "}
                      {(order?.cashDiscountPercent || 0) > 0 && (
                        <span className="text-xs ml-1 bg-emerald-50 px-1 rounded text-emerald-700">
                          ({order.cashDiscountPercent}%)
                        </span>
                      )}
                    </span>
                    <span>- LKR {(order.cashDiscountAmount || 0).toLocaleString()}</span>
                  </div>
                )}

                <Separator className="border-t-2" />
                <div className="flex justify-between items-center pt-1">
                  <span className="font-bold text-lg">Grand Total</span>
                  <span className="font-bold text-2xl text-blue-600">
                    LKR {finalGrandTotal.toLocaleString()}
                  </span>
                </div>
                {order?.paymentMethod ? (
                  <div className="flex justify-between text-xs text-muted-foreground pt-1">
                    <span>Payment Terms</span>
                    <span className="font-semibold text-slate-800">{order.paymentMethod}</span>
                  </div>
                ) : null}
              </div>

              {isAdmin && totalCost > 0 && (
                <div className="mt-4 pt-4 border-t space-y-2.5">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Cost & Profit
                  </p>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total Cost</span>
                    <span className="font-medium text-orange-600">
                      LKR {totalCost.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Gross Profit</span>
                    <span className={`font-bold ${grossProfit >= 0 ? "text-green-700" : "text-red-600"}`}>
                      LKR {grossProfit.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Profit Margin</span>
                    <span className={`font-semibold text-sm px-2 py-0.5 rounded-full ${
                      grossMargin >= 20 ? "bg-green-100 text-green-800" :
                      grossMargin >= 10 ? "bg-yellow-100 text-yellow-800" :
                      grossMargin >= 0  ? "bg-orange-100 text-orange-800" :
                                          "bg-red-100 text-red-800"
                    }`}>
                      {grossMargin.toFixed(1)}%
                    </span>
                  </div>
                </div>
              )}

              {!isEditing && (
                <Button
                  className="w-full mt-4"
                  variant="outline"
                  onClick={() => router.back()}
                >
                  Back to Orders
                </Button>
              )}
            </CardContent>
          </Card>

          <PayToLorryOrderNotice customerId={order.customerId} invoiceId={order.invoiceId} />

          {invoicesLoaded && (
            <Card
              className={
                unpaidInvoices.length > 0
                  ? "border-orange-200 bg-orange-50/50"
                  : "border-green-200 bg-green-50/50"
              }
            >
              <CardHeader className="pb-3">
                <CardTitle
                  className={`text-base flex items-center gap-2 ${
                    unpaidInvoices.length > 0
                      ? "text-orange-700"
                      : "text-green-700"
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  Outstanding Invoices
                </CardTitle>
                {unpaidInvoices.length > 0 && (
                  <CardDescription className="text-xs text-orange-600">
                    {unpaidInvoices.length} unpaid invoice
                    {unpaidInvoices.length > 1 ? "s" : ""} for this customer
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {unpaidInvoices.length === 0 ? (
                  <p className="text-xs text-green-700 text-center py-2">
                    No unpaid invoices for this customer
                  </p>
                ) : (
                  <>
                    <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                      {unpaidInvoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="p-2.5 rounded-md border border-orange-200 bg-white text-sm space-y-1"
                        >
                          <div className="flex justify-between items-center">
                            <span className="font-mono font-semibold text-orange-800 text-xs">
                              {inv.invoiceNo}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] h-4 border-orange-300 text-orange-700"
                            >
                              {inv.status}
                            </Badge>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">
                              Invoice Date
                            </span>
                            <span className="font-medium">
                              {new Date(inv.date).toLocaleDateString()}{" "}
                              <span className="text-muted-foreground">
                                (
                                {Math.floor(
                                  (Date.now() -
                                    new Date(inv.date).getTime()) /
                                    86400000
                                )}{" "}
                                days ago)
                              </span>
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">
                              Due Amount
                            </span>
                            <span className="font-semibold text-red-600">
                              LKR {(inv.dueAmount ?? inv.amount).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between text-xs font-semibold pt-2 border-t border-orange-200">
                      <span className="text-orange-700">Total Outstanding</span>
                      <span className="text-red-600">
                        LKR{" "}
                        {unpaidInvoices
                          .reduce(
                            (sum, inv) =>
                              sum + (inv.dueAmount ?? inv.amount),
                            0
                          )
                          .toLocaleString()}
                      </span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Approve Dialog */}
      <AlertDialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve Order</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm approval of order #{order.orderId}? This will move it to{" "}
              <strong>Approved</strong> status.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {discountIssueItems.length > 0 && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              <div className="mb-2 flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                Price below limit on {discountIssueItems.length} line{discountIssueItems.length > 1 ? "s" : ""}
              </div>
              <ul className="space-y-1">
                {discountIssueItems.map((it) => {
                  const c = discountIssues.get(it.id)!;
                  return (
                    <li key={it.id} className="text-xs">
                      <span className="font-medium">{it.name}</span> — {it.qty}
                      {it.free > 0 ? ` + ${it.free} free` : ""} · {describeIssue(c)} · short LKR {fmtLkr(c.shortBy)}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeApprove}
              className="bg-green-600 hover:bg-green-700"
            >
              Approve Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject Dialog */}
      <AlertDialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject Order</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to reject order #{order.orderId}? This will
              mark it as <strong>Cancelled</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeReject}
              className="bg-red-600 hover:bg-red-700"
            >
              Reject Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Move to Stage Dialog */}
      {order && (
        <Dialog open={showMoveStageDialog} onOpenChange={(open) => { setShowMoveStageDialog(open); if (!open) setTargetStage(""); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Move Order to Stage</DialogTitle>
              <DialogDescription>
                Select a stage to move order #{order.orderId} to. Current status:{" "}
                <strong>{order.status}</strong>
              </DialogDescription>
            </DialogHeader>
            <div className="py-2">
              <Label className="mb-2 block">Target Stage</Label>
              <Select value={targetStage} onValueChange={setTargetStage}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a stage..." />
                </SelectTrigger>
                <SelectContent className="w-full">
                  {(["Processing", "Checking", "Loading"] as const)
                    .filter((s) => s !== order.status)
                    .map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => { setShowMoveStageDialog(false); setTargetStage(""); }}
              >
                Cancel
              </Button>
              <Button
                onClick={executeMoveToStage}
                disabled={!targetStage || processing}
                className="bg-purple-600 hover:bg-purple-700 text-white"
              >
                {processing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <ArrowRightLeft className="w-4 h-4 mr-2" />
                )}
                Move to {targetStage || "Stage"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Save Confirmation Dialog */}
      <AlertDialog
        open={showSaveConfirmDialog}
        onOpenChange={setShowSaveConfirmDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save Changes</AlertDialogTitle>
            <AlertDialogDescription>
              Save all changes to this order? Stock levels and the customer
              balance will be updated accordingly.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={saveChanges}
              className="bg-blue-600 hover:bg-blue-700"
            >
              Save Changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Request Cancellation Dialog */}
      {order && (
        <Dialog open={showCancelRequestDialog} onOpenChange={(open) => { setShowCancelRequestDialog(open); if (!open) setCancelReason(""); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-orange-600">
                <XCircle className="h-5 w-5" />
                Request Cancellation for Order #{order.orderId}
              </DialogTitle>
              <DialogDescription>
                Please provide a reason for requesting order/invoice cancellation. An admin must accept this request before the cancellation is finalized.
              </DialogDescription>
            </DialogHeader>
            <div className="py-2 space-y-2">
              <Label htmlFor="cancel-reason">Reason for Cancellation</Label>
              <textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Customer requested changes, delivery details incorrect..."
                className="w-full min-h-[100px] border border-slate-200 rounded-md p-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent resize-none"
                required
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => { setShowCancelRequestDialog(false); setCancelReason(""); }}
                disabled={processing}
              >
                Cancel
              </Button>
              <Button
                onClick={handleRequestCancel}
                disabled={processing || !cancelReason.trim()}
                className="bg-orange-600 hover:bg-orange-700 text-white"
              >
                {processing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <XCircle className="w-4 h-4 mr-2" />
                )}
                Submit Request
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Invoice Details Sidebar (Sheet) */}
      <Sheet open={showInvoiceSheet} onOpenChange={setShowInvoiceSheet}>
        <SheetContent className="sm:max-w-xl overflow-y-auto h-full">
          <SheetHeader className="pb-4 border-b">
            <SheetTitle className="text-xl font-bold flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-600" />
              Invoice Details
            </SheetTitle>
          </SheetHeader>

          {loadingInvoice ? (
            <div className="flex justify-center items-center h-[300px]">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : invoiceDetails ? (
            <div className="py-4 space-y-6">
              {isCancelPending && (
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg p-4 text-amber-800 shadow-sm">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500 mt-0.5 animate-bounce" />
                  <div>
                    <h4 className="font-semibold text-amber-900 text-sm">Cancellation Pending Approval</h4>
                    <p className="text-xs text-amber-800 mt-1">
                      <strong>Reason:</strong> {cancelRequestReason}
                    </p>
                  </div>
                </div>
              )}
              {/* Invoice Meta */}
              <div className="bg-slate-50 p-4 rounded-lg border space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground uppercase font-semibold">Invoice No</span>
                  <span className="font-mono font-bold text-sm text-slate-900">{invoiceDetails.invoiceNo}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground uppercase font-semibold">Invoice Date</span>
                  <span className="text-sm font-medium">{new Date(invoiceDetails.date).toLocaleDateString()}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground uppercase font-semibold">Payment Status</span>
                  <Badge className={invoiceDetails.status === "Paid" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                    {invoiceDetails.status}
                  </Badge>
                </div>
              </div>

              {/* Customer Info */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Bill To</h4>
                <div className="p-3 border rounded-lg bg-slate-50/50">
                  <p className="font-semibold text-sm">{invoiceDetails.customerName || invoiceDetails.customers?.shop_name}</p>
                  <p className="text-xs text-muted-foreground mt-1">Rep: {invoiceDetails.salesRepName}</p>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Items</h4>
                <div className="border rounded-md overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">Item</TableHead>
                        <TableHead className="text-center text-xs font-semibold">Qty</TableHead>
                        <TableHead className="text-right text-xs font-semibold">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoiceDetails.items?.map((item: any) => (
                        <TableRow key={item.productId || item.sku}>
                          <TableCell className="py-2.5">
                            <p className="text-sm font-medium leading-none">{item.productName || item.sku}</p>
                            <p className="text-[10px] text-muted-foreground font-mono mt-1">{item.sku}</p>
                          </TableCell>
                          <TableCell className="text-center py-2.5 text-sm">
                            {item.quantity} {item.unit}
                            {item.freeQuantity > 0 && (
                              <span className="text-[10px] text-green-600 block">+{item.freeQuantity} free</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right py-2.5 font-mono text-sm font-medium">
                            LKR {item.total?.toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Summary */}
              <div className="border-t pt-4 space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium font-mono">LKR {invoiceDetails.totalAmount?.toLocaleString()}</span>
                </div>
                {invoiceDetails.extraDiscountAmount > 0 && (
                  <div className="flex justify-between text-sm text-red-600">
                    <span>Discount</span>
                    <span className="font-medium font-mono">-LKR {invoiceDetails.extraDiscountAmount?.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2 border-t border-dashed">
                  <span className="font-bold text-sm">Grand Total</span>
                  <span className="font-bold font-mono text-lg text-blue-600">
                    LKR {invoiceDetails.totalAmount?.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Paid Amount</span>
                  <span className="font-medium font-mono text-green-600">LKR {invoiceDetails.paidAmount?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm pt-1 border-t">
                  <span className="font-semibold text-slate-700">Due Amount</span>
                  <span className="font-bold font-mono text-red-600">LKR {invoiceDetails.dueAmount?.toLocaleString()}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Failed to load invoice details.
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

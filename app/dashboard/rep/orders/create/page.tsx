"use client";

import { getAgencySupplierKeyword } from "@/app/config/business-constants";
import { postNewInvoice } from "@/lib/invoice-submit";
import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Package,
  Loader2,
  Check,
  ChevronsUpDown,
  User,
  AlertTriangle,
  UserPlus,
  MapPin,
  ShoppingCart,
  FileText,
  BadgeCheck,
  Clock,
  RotateCcw,
  Pencil,
  Undo2,
  Lock,
  Percent,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MrpDiscountInput } from "@/components/ui/mrp-discount-input";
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
import { Label } from "@/components/ui/label";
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useFormDraft } from "@/hooks/useFormDraft";
import { CustomerOverdueAlert } from "@/components/CustomerOverdueAlert";
import { CustomerOverdueStatusResult } from "@/lib/customer-overdue";
import {
  CATEGORY_COLOR_THEME,
  DEFAULT_BILL_CATEGORIES,
  detectBillCategory,
  doesProductMatchCategory,
  getCategoryTierDiscount,
  type BillDiscountCategory,
} from "@/lib/bill-categories";

// --- Types ---

interface Product {
  id: string;
  sku: string;
  name: string;
  selling_price: number;
  mrp: number;
  stock_quantity: number;
  unit_of_measure: string;
  supplier?: string;
  category?: string;
}

interface ReturnItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  returnType: "Good" | "Damage" | "Exchange";
  unit: string;
  price: number;
  totalValue: number;
  supplier?: string;
  invoiceNo?: string;
}

interface OrderItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  freeQuantity: number;
  unit: string;
  mrp: number;
  unitPrice: number;
  defaultUnitPrice?: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
  supplier?: string;
  category?: string;
}

const getTodayLocalDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const FIXED_SUPPLIERS = [
  { id: "orange-orel", name: "Orange (Orel Corporation)" },
  { id: "sierra-cables", name: "Sierra Cables" },
  { id: "wireman", name: "Wireman" }
];

const getSupplierCleanName = (name?: string | null) => {
  if (!name) return "General";
  const s = name.toLowerCase();
  if (s.includes("china") || s.trim() === "ch") return "CH";
  if (s.includes("sierra")) return "Sierra Cables";
  if (s.includes("wireman")) return "Wireman";
  if (s.includes("orange")) return "Orange";
  if (s.includes("chint")) return "Chint";
  if (s.includes("kelani")) return "Kelani";
  if (s.includes("acl")) return "ACL";
  return name;
};

const getSupplierColorStyles = (supplier?: string | null) => {
  if (!supplier) {
    return {
      dot: "⚪",
      bgActive: "bg-slate-800 hover:bg-slate-900 text-white border-slate-800 shadow-sm",
      borderInactive: "border-slate-200 text-slate-700 hover:bg-slate-50",
      badge: "bg-slate-100 text-slate-700 border-slate-200",
      borderLeft: "border-l-slate-200 bg-slate-50/10",
    };
  }
  const s = supplier.toLowerCase();
  if (s.includes("china") || s.trim() === "ch") {
    return {
      dot: "🔹",
      bgActive: "bg-sky-500 hover:bg-sky-600 text-white border-sky-500 shadow-sm shadow-sky-200",
      borderInactive: "border-sky-200 text-sky-700 hover:bg-sky-50",
      badge: "bg-sky-100 text-sky-700 border-sky-200",
      borderLeft: "border-l-sky-400 bg-sky-50/20",
    };
  }
  if (s.includes("sierra")) {
    return {
      dot: "🟣",
      bgActive: "bg-purple-600 hover:bg-purple-700 text-white border-purple-600 shadow-sm",
      borderInactive: "border-purple-200 text-purple-700 hover:bg-purple-50",
      badge: "bg-purple-100 text-purple-700 border-purple-200",
      borderLeft: "border-l-purple-500 bg-purple-50/10",
    };
  }
  if (s.includes("wireman")) {
    return {
      dot: "🔴",
      bgActive: "bg-red-600 hover:bg-red-700 text-white border-red-600 shadow-sm",
      borderInactive: "border-red-200 text-red-700 hover:bg-red-50",
      badge: "bg-red-100 text-red-700 border-red-200",
      borderLeft: "border-l-red-500 bg-red-50/10",
    };
  }
  if (s.includes("orange")) {
    return {
      dot: "🟠",
      bgActive: "bg-orange-500 hover:bg-orange-600 text-white border-orange-500 shadow-sm",
      borderInactive: "border-orange-200 text-orange-700 hover:bg-orange-50",
      badge: "bg-orange-100 text-orange-700 border-orange-200",
      borderLeft: "border-l-orange-500 bg-orange-50/10",
    };
  }
  if (s.includes("chint")) {
    return {
      dot: "🔵",
      bgActive: "bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-sm",
      borderInactive: "border-blue-200 text-blue-700 hover:bg-blue-50",
      badge: "bg-blue-100 text-blue-700 border-blue-200",
      borderLeft: "border-l-blue-500 bg-blue-50/10",
    };
  }
  if (s.includes("kelani")) {
    return {
      dot: "🟢",
      bgActive: "bg-green-600 hover:bg-green-700 text-white border-green-600 shadow-sm",
      borderInactive: "border-green-200 text-green-700 hover:bg-green-50",
      badge: "bg-green-100 text-green-700 border-green-200",
      borderLeft: "border-l-green-500 bg-green-50/10",
    };
  }
  if (s.includes("acl")) {
    return {
      dot: "🟡",
      bgActive: "bg-amber-500 hover:bg-amber-600 text-white border-amber-500 shadow-sm",
      borderInactive: "border-amber-200 text-amber-700 hover:bg-amber-50",
      badge: "bg-amber-100 text-amber-700 border-amber-200",
      borderLeft: "border-l-amber-500 bg-amber-50/10",
    };
  }
  return {
    dot: "⚪",
    bgActive: "bg-slate-800 hover:bg-slate-900 text-white border-slate-800 shadow-sm",
    borderInactive: "border-slate-200 text-slate-700 hover:bg-slate-50",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    borderLeft: "border-l-slate-500 bg-slate-50/10",
  };
};

interface UserData {
  id: string;
  name: string;
  email: string;
  role: string;
}

export default function CreateOrderPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState(0); // 0=idle 1=validating 2=saving 3=done
  const [outOfStockOverride, setOutOfStockOverride] = useState(false);
  const [canCreateCustomer, setCanCreateCustomer] = useState(false);
  const [userBusinessId, setUserBusinessId] = useState<string | null>(null);

  // Draft restore state
  const [draftRestoreOpen, setDraftRestoreOpen] = useState(false);
  const [draftAge, setDraftAge] = useState("");

  // New Customer Dialog
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [routes, setRoutes] = useState<{ id: string; name: string; phone?: string; ownerName?: string; }[]>([]);
  const [newCustomer, setNewCustomer] = useState({
    shopName: "",
    ownerName: "",
    phone: "",
    email: "",
    address: "",
    route: "",
    creditLimit: 0,
    status: "Active",
  });

  // Data State
  const [products, setProducts] = useState<Product[]>([]);
  // All products (incl. out of stock) for the exchange return picker
  const [returnProducts, setReturnProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string; phone?: string; ownerName?: string; }[]>([]);

  // User State
  const [currentUser, setCurrentUser] = useState<UserData | null>(null);

  // Form State
  const [customerId, setCustomerId] = useState<string | null>(null);
  const orderDate = getTodayLocalDate();
  // Customer 60+ Days Overdue Status State
  const [customerOverdueStatus, setCustomerOverdueStatus] = useState<CustomerOverdueStatusResult | null>(null);
  const [overdueLoading, setOverdueLoading] = useState(false);

  const fetchCustomerOverdueStatus = async (cId: string) => {
    setOverdueLoading(true);
    try {
      const uId = currentUser?.id || "";
      const uRole = currentUser?.role || "rep";
      const params = new URLSearchParams();
      if (uId) params.set("userId", uId);
      if (uRole) params.set("role", uRole);
      params.set("isRep", "true");
      const queryStr = params.toString() ? `?${params.toString()}` : "";

      const res = await fetch(`/api/customers/${cId}/overdue-status${queryStr}`);
      if (res.ok) {
        const data = await res.json();
        setCustomerOverdueStatus(data);
      } else {
        setCustomerOverdueStatus(null);
      }
    } catch (err) {
      console.error("Error checking customer overdue status:", err);
      setCustomerOverdueStatus(null);
    } finally {
      setOverdueLoading(false);
    }
  };

  useEffect(() => {
    if (customerId) {
      fetchCustomerOverdueStatus(customerId);
    } else {
      setCustomerOverdueStatus(null);
    }
  }, [customerId, currentUser?.id]);

  // Fetch customer's permanently unlocked bill-category discount tiers (prior 50k+ => 2%, prior 100k+ => 4%)
  useEffect(() => {
    if (!customerId) {
      setCustomerCategoryTiers({});
      return;
    }
    let cancelled = false;
    fetch(`/api/customers/${customerId}/bill-category-tiers`)
      .then((r) => (r.ok ? r.json() : { tiers: {} }))
      .then((data) => {
        if (!cancelled) {
          setCustomerCategoryTiers(data?.tiers && typeof data.tiers === "object" ? data.tiers : {});
        }
      })
      .catch(() => {
        if (!cancelled) setCustomerCategoryTiers({});
      });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  // Items State
  const [items, setItems] = useState<OrderItem[]>([]);
  const [extraDiscount, setExtraDiscount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  const [cashDiscount, setCashDiscount] = useState<string>("");
  // Dynamic Bill Discount Categories (managed by Distribution Office, e.g. CH, custom supplier plans)
  const [billCategories, setBillCategories] = useState<BillDiscountCategory[]>(DEFAULT_BILL_CATEGORIES);
  const [customerCategoryTiers, setCustomerCategoryTiers] = useState<
    Record<
      string,
      {
        unlockedTier: 0 | 1 | 2;
        unlockedPercent: number;
        highestBillAmount: number;
        qualifyingBillCount: number;
      }
    >
  >({});
  const [lockedCategoryId, setLockedCategoryId] = useState<string | null>(null);
  const [cashConfirmOpen, setCashConfirmOpen] = useState<boolean>(false);
  const autoExtraRef = useRef<string | null>(null);
  const autoCashRef = useRef<number | null>(null);
  const prevActiveCatIdRef = useRef<string | null>(null);
  // "MRP" = bill prints MRP | Disc % | Unit Price (also when printed at loading)
  const [printFormat, setPrintFormat] = useState<"STANDARD" | "MRP">("STANDARD");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Returns State
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [editingReturnId, setEditingReturnId] = useState<string | null>(null);
  const [returnProductOpen, setReturnProductOpen] = useState(false);
  const returnQtyInputRef = useRef<HTMLInputElement>(null);
  const addReturnCardRef = useRef<HTMLDivElement>(null);

  const [currentReturnItem, setCurrentReturnItem] = useState({
    productId: "",
    sku: "",
    quantity: "",
    returnType: "Exchange" as "Good" | "Damage" | "Exchange",
    unit: "",
    price: 0,
    supplier: "",
  });

  const [customerPurchasedProducts, setCustomerPurchasedProducts] = useState<any[]>([]);
  const [loadingPurchasedProducts, setLoadingPurchasedProducts] = useState(false);

  useEffect(() => {
    if (!customerId) {
      setCustomerPurchasedProducts([]);
      return;
    }
    setLoadingPurchasedProducts(true);
    fetch(`/api/customers/${customerId}/purchased-products`)
      .then((r) => r.json())
      .then((rawData) => {
        const list = Array.isArray(rawData) ? rawData : [];
        const normalized: any[] = [];

        list.forEach((p: any) => {
          if (Array.isArray(p.history) && p.history.length > 0) {
            p.history.forEach((h: any) => {
              normalized.push({
                productId: p.id || p.productId,
                productName: p.name || p.productName || "Unknown Product",
                sku: p.sku || "",
                unitOfMeasure: p.unit || p.unitOfMeasure || "unit",
                unitPrice: Number(h.unitPrice) || Number(p.latestUnitPrice) || Number(p.unitPrice) || 0,
                purchasedQuantity: Number(h.quantity) || Number(h.totalQuantity) || Number(p.totalPurchasedQty) || 0,
                invoiceNo: h.invoiceNo || p.latestInvoiceNo || p.invoiceNo || "-",
                manualInvoiceNo: h.manualInvoiceNo || p.latestManualInvoiceNo || null,
                invoiceId: h.invoiceId || null,
                orderId: h.orderId || null,
                invoiceTotal: Number(h.invoiceTotal) || Number(p.latestInvoiceTotal) || Number(h.totalPrice) || 0,
                lastPurchasedDate: h.date || p.lastPurchasedDate || undefined,
              });
            });
          } else {
            normalized.push({
              productId: p.id || p.productId,
              productName: p.name || p.productName || "Unknown Product",
              sku: p.sku || "",
              unitOfMeasure: p.unit || p.unitOfMeasure || "unit",
              unitPrice: Number(p.latestUnitPrice ?? p.unitPrice ?? 0),
              purchasedQuantity: Number(p.totalPurchasedQty ?? p.purchasedQuantity ?? 0),
              invoiceNo: p.latestInvoiceNo || p.invoiceNo || "-",
              manualInvoiceNo: p.latestManualInvoiceNo || null,
              invoiceTotal: Number(p.latestInvoiceTotal) || Number(p.totalSpent) || 0,
              lastPurchasedDate: p.lastPurchasedDate || undefined,
            });
          }
        });

        setCustomerPurchasedProducts(normalized);
      })
      .catch((err) => {
        console.error(err);
        setCustomerPurchasedProducts([]);
      })
      .finally(() => setLoadingPurchasedProducts(false));
  }, [customerId]);

  // Popover States
  const [customerOpen, setCustomerOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [returnProductSearch, setReturnProductSearch] = useState("");

  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [productSort, setProductSort] = useState<
    "default" | "nameAsc" | "priceAsc" | "priceDesc" | "stockDesc"
  >("default");

  // Current Item Being Added — string-based inputs like distribution
  const [currentItem, setCurrentItem] = useState({
    productId: "",
    sku: "",
    quantity: "",
    freeQuantity: "",
    unit: "",
    mrp: 0,
    unitPrice: 0,
    discountPercent: "",
    stockAvailable: 0,
    supplier: "",
  });

  const qtyInputRef = useRef<HTMLInputElement>(null);
  const addProductCardRef = useRef<HTMLDivElement>(null);

  // --- Draft Auto-Save ---
  const hasDraftInput = (items.length > 0 || returnItems.length > 0 || customerId !== null) && !submitting;
  const { clearDraft, loadDraft } = useFormDraft(
    "invoice_draft_rep",
    { customerId, orderDate, items, returnItems, extraDiscount, paymentMethod, cashDiscount, lockedCategoryId, printFormat },
    !loading && hasDraftInput
  );

  // Check for saved draft once initial data finishes loading
  useEffect(() => {
    if (loading || customers.length === 0) return;
    const draft = loadDraft();
    if (!draft) return;
    if (!draft.items?.length && !draft.returnItems?.length && !draft.customerId) return;

    const mins = Math.floor((Date.now() - draft._savedAt) / 60000);
    setDraftAge(mins < 1 ? "just now" : `${mins} minute${mins !== 1 ? "s" : ""} ago`);
    setDraftRestoreOpen(true);
  }, [loading, customers.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRestoreDraft = () => {
    const draft = loadDraft();
    if (!draft) return;
    if (draft.customerId !== undefined) setCustomerId(draft.customerId);
    if (draft.items?.length) setItems(draft.items);
    if (draft.returnItems?.length) setReturnItems(draft.returnItems);
    if (draft.extraDiscount !== undefined) setExtraDiscount(draft.extraDiscount);
    if (draft.paymentMethod !== undefined) setPaymentMethod(draft.paymentMethod);
    if (draft.cashDiscount !== undefined) setCashDiscount(draft.cashDiscount);
    if (draft.lockedCategoryId !== undefined) setLockedCategoryId(draft.lockedCategoryId || null);
    if (draft.printFormat === "MRP" || draft.printFormat === "STANDARD") setPrintFormat(draft.printFormat);
    setDraftRestoreOpen(false);
    toast.success("Draft restored successfully");
  };

  // --- Return Handlers ---
  const handleReturnProductSelect = (
    productId: string,
    invoiceNo?: string,
    price?: number,
    itemObj?: any
  ) => {
    const purchased =
      itemObj ||
      customerPurchasedProducts.find(
        (p) => p.productId === productId && (!invoiceNo || p.invoiceNo === invoiceNo)
      );
    const product = products.find((p) => p.id === productId);
    if (!product && !purchased) return;

    const rate = price ?? purchased?.unitPrice ?? product?.selling_price ?? 0;
    const sku = purchased?.sku || product?.sku || "";
    const unit = purchased?.unitOfMeasure || product?.unit_of_measure || "unit";
    const supplier = purchased?.category || product?.supplier || "";

    setCurrentReturnItem({
      productId,
      sku,
      quantity: "",
      returnType: "Exchange",
      unit,
      price: rate,
      supplier,
      invoiceNo: invoiceNo || purchased?.invoiceNo || "",
    } as any);

    setReturnProductOpen(false);
    setTimeout(() => returnQtyInputRef.current?.focus({ preventScroll: true }), 100);
  };

  const handleAddReturnItem = () => {
    const qty = parseFloat(currentReturnItem.quantity);
    if (!currentReturnItem.productId) {
      toast.error("Please select a product to return");
      return;
    }
    if (!qty || qty <= 0) {
      toast.error("Quantity must be greater than 0");
      return;
    }

    const product =
      products.find((p) => p.id === currentReturnItem.productId) ||
      returnProducts.find((p) => p.id === currentReturnItem.productId);
    const purchased = customerPurchasedProducts.find(
      (p) => p.productId === currentReturnItem.productId
    );
    const productName =
      (currentReturnItem as any).name ||
      purchased?.productName ||
      product?.name ||
      "Return Product";

    const newReturn: ReturnItem = {
      id: editingReturnId || Date.now().toString(),
      productId: currentReturnItem.productId,
      sku: currentReturnItem.sku,
      productName,
      unit: currentReturnItem.unit,
      quantity: qty,
      returnType: currentReturnItem.returnType,
      price: currentReturnItem.price,
      totalValue: currentReturnItem.price * qty,
      supplier: currentReturnItem.supplier,
      invoiceNo: (currentReturnItem as any).invoiceNo || undefined,
    };

    if (editingReturnId) {
      setReturnItems(returnItems.map((ri) => (ri.id === editingReturnId ? newReturn : ri)));
      setEditingReturnId(null);
      toast.success("Return item updated");
    } else {
      setReturnItems([...returnItems, newReturn]);
      toast.success("Return item added");
    }

    // Reset
    setCurrentReturnItem({
      productId: "",
      sku: "",
      quantity: "",
      returnType: "Exchange",
      unit: "",
      price: 0,
      supplier: "",
    });
  };

  const handleRemoveReturnItem = (id: string) => {
    setReturnItems(returnItems.filter((ri) => ri.id !== id));
    if (editingReturnId === id) {
      setEditingReturnId(null);
      setCurrentReturnItem({
        productId: "",
        sku: "",
        quantity: "",
        returnType: "Exchange",
        unit: "",
        price: 0,
        supplier: "",
      });
    }
  };

  const handleEditReturnItem = (item: ReturnItem) => {
    setEditingReturnId(item.id);
    setCurrentReturnItem({
      productId: item.productId,
      sku: item.sku,
      quantity: item.quantity.toString(),
      returnType: "Exchange",
      unit: item.unit,
      price: item.price,
      supplier: item.supplier || "",
    });

    if (typeof window !== "undefined") {
      addReturnCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }

    setTimeout(() => returnQtyInputRef.current?.focus({ preventScroll: true }), 100);
  };

  const handleCancelReturnEdit = () => {
    setEditingReturnId(null);
    setCurrentReturnItem({
      productId: "",
      sku: "",
      quantity: "",
      returnType: "Exchange",
      unit: "",
      price: 0,
      supplier: "",
    });
  };

  const handleDiscardDraft = () => {
    clearDraft();
    setDraftRestoreOpen(false);
  };

  // --- Fetch Data on Mount ---
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // 1. Load Current User from Local Storage
        let userId = "";
        let bizId: string | null = null;

        if (typeof window !== "undefined") {
          const storedUser = localStorage.getItem("currentUser");
          if (storedUser) {
            const parsedUser = JSON.parse(storedUser);
            if (!parsedUser.id) {
              const userRes = await fetch("/api/users");
              const users = await userRes.json();
              const found = users.find((u: any) => u.email === parsedUser.email);
              if (found) parsedUser.id = found.id;
            }
            setCurrentUser(parsedUser);
            userId = parsedUser.id;
            bizId = parsedUser.businessId || null;
            setUserBusinessId(bizId);
          }
        }

        if (!userId) {
          toast.error("User not identified. Please login.");
          setLoading(false);
          return;
        }

        // 2. Start everything at once. Stock lists start as soon as the
        //    override setting is known; customers don't wait for anything.
        const overridePromise = fetch("/api/settings/invoice-override").then((r) => r.json()).catch(() => ({ enabled: false }));
        // Full list (incl. out-of-stock) is needed either way: for returns, or as the main list when override is on
        const allStockPromise = fetch(`/api/rep/stock?userId=${userId}&includeOutOfStock=true`);
        const inStockPromise = overridePromise.then((od: any) =>
          (od?.enabled ?? false) ? null : fetch(`/api/rep/stock?userId=${userId}`)
        );
        const customersPromise = fetch(bizId ? `/api/customers?businessId=${bizId}` : "/api/customers");
        // Avoid "unhandled rejection" warnings if we bail out before awaiting these
        allStockPromise.catch(() => null);
        inStockPromise.catch(() => null);
        customersPromise.catch(() => null);

        const [overrideData, customerCreateData, distRetailData, routesData, suppliersData, settingSuppliersData, billCatData] = await Promise.all([
          overridePromise,
          fetch("/api/settings/rep-customer-creation").then((r) => r.json()).catch(() => ({ enabled: false })),
          fetch("/api/settings/distribution-retail-items").then((r) => r.json()).catch(() => ({ enabled: false })),
          fetch("/api/settings/categories?type=route").then((r) => r.json()).catch(() => []),
          fetch("/api/suppliers").then((r) => r.json()).catch(() => []),
          fetch("/api/settings/categories?type=supplier").then((r) => r.json()).catch(() => []),
          fetch("/api/bill-categories").then((r) => r.json()).catch(() => ({ categories: DEFAULT_BILL_CATEGORIES })),
        ]);

        if (Array.isArray(billCatData?.categories) && billCatData.categories.length > 0) {
          setBillCategories(billCatData.categories);
        }

        const overrideEnabled = overrideData.enabled ?? false;
        const allowRetail = distRetailData.enabled ?? false;
        setOutOfStockOverride(overrideEnabled);
        setCanCreateCustomer(customerCreateData.enabled ?? false);

        const routes = Array.isArray(routesData) ? routesData.filter((r: any) => r.name) : [];
        setRoutes(routes);

        const suppliersArr = Array.isArray(suppliersData) ? suppliersData : [];
        const settingSuppliersArr = Array.isArray(settingSuppliersData) ? settingSuppliersData : [];
        setSuppliers([...suppliersArr, ...settingSuppliersArr]);

        // 3. Fetch Products (Specific to Rep's Location)
        const productsRes = overrideEnabled ? await allStockPromise : (await inStockPromise)!;
        if (!productsRes.ok) throw new Error("Failed to load rep stock");
        const productsData = await productsRes.json();
        const productsList = Array.isArray(productsData) ? productsData : [];

        const toProducts = (list: any[]): Product[] =>
          list
            .filter((p: any) => allowRetail || (p.subCategory !== "Retail Exclusive" && !p.retailOnly && !p.retail_only))
            .map((p: any) => ({
              id: p.id,
              sku: p.sku,
              name: p.name,
              selling_price: p.selling_price,
              mrp: p.mrp,
              stock_quantity: p.stock_quantity,
              unit_of_measure: p.unit_of_measure || "unit",
              supplier: p.supplier,
              category: p.category,
            }));
        setProducts(toProducts(productsList));

        // Exchange returns can be any product, even with 0 stock
        if (overrideEnabled) {
          setReturnProducts(toProducts(productsList));
        } else {
          const allRes = await allStockPromise.catch(() => null);
          const allData = allRes?.ok ? await allRes.json() : productsList;
          setReturnProducts(toProducts(Array.isArray(allData) ? allData : productsList));
        }

        // 4. Fetch Customers — filtered to rep's own business
        const customersRes = await customersPromise;
        const customersData = await customersRes.json();
        const customersList = Array.isArray(customersData) ? customersData : [];

        setCustomers(
          customersList.map((c: any) => ({ id: c.id, name: c.shopName, phone: c.phone || "", ownerName: c.ownerName || "" }))
        );
      } catch (error) {
        console.error("Error fetching data:", error);
        toast.error("Failed to load data");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // --- Product Selection Handler ---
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
      discountPercent: "",
      stockAvailable: product.stock_quantity,
      supplier: product.supplier || "",
    });

    setProductOpen(false);
    setTimeout(() => qtyInputRef.current?.focus({ preventScroll: true }), 100);
  };

  // Enter key to add item quickly
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddItem();
    }
  };

  // --- Add Item to Order ---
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

    if (!outOfStockOverride) {
      const totalReqQty = qty + free;
      if (totalReqQty > currentItem.stockAvailable) {
        toast.error(`Insufficient stock! Available: ${currentItem.stockAvailable}`);
        return;
      }
    }

    const product = products.find((p) => p.id === currentItem.productId);
    if (!product) return;

    const grossTotal = currentItem.unitPrice * qty;
    const discountAmount = (grossTotal * discPerc) / 100;
    const netTotal = grossTotal - discountAmount;

    const newItem: OrderItem = {
      id: editingItemId || Date.now().toString(),
      productId: currentItem.productId,
      sku: product.sku,
      productName: product.name,
      unit: product.unit_of_measure,
      quantity: qty,
      freeQuantity: free,
      mrp: currentItem.mrp,
      unitPrice: currentItem.unitPrice,
      defaultUnitPrice: product.selling_price,
      discountPercent: discPerc,
      discountAmount: discountAmount,
      total: netTotal,
      supplier: product.supplier,
      category: product.category,
    };

    if (editingItemId) {
      setItems(items.map((i) => i.id === editingItemId ? newItem : i));
      setEditingItemId(null);
      toast.success("Item updated");
    } else {
      setItems([...items, newItem]);
    }

    // Reset
    setCurrentItem({
      productId: "",
      sku: "",
      quantity: "",
      freeQuantity: "",
      unit: "",
      mrp: 0,
      unitPrice: 0,
      discountPercent: "",
      stockAvailable: 0,
      supplier: "",
    });
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter((item) => item.id !== id));
    if (editingItemId === id) {
      setEditingItemId(null);
      setCurrentItem({
        productId: "",
        sku: "",
        quantity: "",
        freeQuantity: "",
        unit: "",
        mrp: 0,
        unitPrice: 0,
        discountPercent: "",
        stockAvailable: 0,
        supplier: "",
      });
    }
  };

  const handleEditItem = (item: OrderItem) => {
    setEditingItemId(item.id);
    const product = products.find((p) => p.id === item.productId);
    const currentStock = product ? product.stock_quantity : 0;

    setCurrentItem({
      productId: item.productId,
      sku: item.sku,
      quantity: item.quantity.toString(),
      freeQuantity: item.freeQuantity > 0 ? item.freeQuantity.toString() : "",
      unit: item.unit,
      mrp: item.mrp,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent > 0 ? item.discountPercent.toString() : "",
      stockAvailable: currentStock + item.quantity + item.freeQuantity,
      supplier: item.supplier || "",
    });

    if (typeof window !== "undefined") {
      addProductCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }

    setTimeout(() => qtyInputRef.current?.focus({ preventScroll: true }), 100);
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    setCurrentItem({
      productId: "",
      sku: "",
      quantity: "",
      freeQuantity: "",
      unit: "",
      mrp: 0,
      unitPrice: 0,
      discountPercent: "",
      stockAvailable: 0,
      supplier: "",
    });
  };

  // --- Create New Customer ---
  const handleCreateCustomer = async () => {
    if (!newCustomer.phone.trim() || newCustomer.phone.trim().length < 9) {
      toast.error("A valid phone number is required");
      return;
    }
    if (!newCustomer.shopName.trim()) {
      toast.error("Shop name is required");
      return;
    }
    if (!userBusinessId) {
      toast.error("Business ID not found — please re-login");
      return;
    }

    setCreatingCustomer(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: newCustomer.shopName.trim(),
          ownerName: newCustomer.ownerName.trim() || undefined,
          phone: newCustomer.phone.trim(),
          email: newCustomer.email.trim() || undefined,
          address: newCustomer.address.trim() || undefined,
          route: newCustomer.route || "General",
          creditLimit: newCustomer.creditLimit || 0,
          businessId: userBusinessId,
          status: newCustomer.status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create customer");

      const created = { id: data.data.id, name: newCustomer.shopName.trim() };
      setCustomers((prev) => [created, ...prev]);
      setCustomerId(created.id);
      setNewCustomerOpen(false);
      setNewCustomer({ shopName: "", ownerName: "", phone: "", email: "", address: "", route: "", creditLimit: 0, status: "Active" });
      toast.success(`Customer "${created.name}" created and selected`);
    } catch (err: any) {
      toast.error(err.message || "Failed to create customer");
    } finally {
      setCreatingCustomer(false);
    }
  };

  // --- Totals & Dynamic Bill Category Logic ---
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const totalItemDiscount = items.reduce((sum, item) => sum + item.discountAmount, 0);
  const grossTotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const returnsTotal = returnItems.reduce((sum, item) => sum + item.totalValue, 0);

  const activeCategoriesList = React.useMemo(
    () => billCategories.filter((c) => c.isActive),
    [billCategories]
  );

  // Categories that actually have at least one product in the rep's catalog
  const availableBillCategories = React.useMemo(
    () =>
      activeCategoriesList.filter((cat) =>
        products.some((p) => doesProductMatchCategory(p, cat))
      ),
    [activeCategoriesList, products]
  );

  // Check whether any item in the bill has a modified unit price, item discount %, or free qty.
  // In CH / category bills, any of these disqualifies the bill from category & cash discounts (switches to Normal Bill).
  const isItemPriceModified = React.useCallback(
    (item: OrderItem) => {
      const standardPrice =
        item.defaultUnitPrice ??
        products.find((p) => p.id === item.productId)?.selling_price;
      const priceChanged =
        standardPrice !== undefined &&
        standardPrice !== null &&
        Math.abs(Number(item.unitPrice) - Number(standardPrice)) > 0.009;
      const hasItemDisc = (Number(item.discountPercent) || 0) > 0;
      const hasFreeQty = (Number(item.freeQuantity) || 0) > 0;
      return priceChanged || hasItemDisc || hasFreeQty;
    },
    [products]
  );

  const hasModifiedUnitPrice = React.useMemo(
    () => items.some((it) => isItemPriceModified(it)),
    [items, isItemPriceModified]
  );

  // Categories that can be enabled for the current bill (when no items yet, all available;
  // when items exist, only categories that ALL current items belong to AND no item has a modified unit price)
  const eligibleBillCategories = React.useMemo(() => {
    if (hasModifiedUnitPrice) return [];
    if (items.length === 0) return availableBillCategories;
    return availableBillCategories.filter((cat) =>
      items.every((it) => doesProductMatchCategory(it, cat))
    );
  }, [availableBillCategories, items, hasModifiedUnitPrice]);

  const activeCategory = React.useMemo(
    () =>
      hasModifiedUnitPrice
        ? null
        : detectBillCategory(items, billCategories, lockedCategoryId),
    [items, billCategories, lockedCategoryId, hasModifiedUnitPrice]
  );

  const lockedCategory = React.useMemo(
    () => (lockedCategoryId ? activeCategoriesList.find((c) => c.id === lockedCategoryId) || null : null),
    [lockedCategoryId, activeCategoriesList]
  );

  const activeTheme = activeCategory
    ? CATEGORY_COLOR_THEME[activeCategory.color] || CATEGORY_COLOR_THEME.sky
    : null;

  const hasItems = items.length > 0;
  const allItemsMatchCategory = Boolean(hasItems && activeCategory);
  const subtotalTierDiscount = allItemsMatchCategory
    ? getCategoryTierDiscount(activeCategory, subtotal)
    : 0;
  const customerUnlockedInfo =
    activeCategory && customerId ? customerCategoryTiers[activeCategory.id] ?? null : null;
  const customerUnlockedPercent = customerUnlockedInfo?.unlockedPercent ?? 0;
  const activeTierDiscount = allItemsMatchCategory
    ? Math.max(subtotalTierDiscount, customerUnlockedPercent)
    : 0;
  const isAppliedFromCustomerHistory = Boolean(
    allItemsMatchCategory &&
    customerUnlockedPercent > 0 &&
    customerUnlockedPercent >= subtotalTierDiscount &&
    activeTierDiscount === customerUnlockedPercent
  );
  const activeCashDiscountPercent = activeCategory?.cashDiscountPercent ?? 0;
  const categoryCashDiscountActive = Boolean(
    activeCategory &&
    activeCashDiscountPercent > 0 &&
    paymentMethod === "Cash & Discount" &&
    parseFloat(cashDiscount) === activeCashDiscountPercent
  );

  // Automatically manage active category tier discounts and clean up when mixed items are added
  useEffect(() => {
    const prevCatId = prevActiveCatIdRef.current;
    const currCatId = activeCategory?.id ?? null;

    // If locked category no longer matches current items, unlock it
    if (lockedCategoryId && hasItems && (!activeCategory || activeCategory.id !== lockedCategoryId)) {
      setLockedCategoryId(null);
    }

    if (!activeCategory) {
      if (prevCatId !== null) {
        if (
          hasModifiedUnitPrice ||
          (autoExtraRef.current !== null && extraDiscount === autoExtraRef.current)
        ) {
          setExtraDiscount("");
        }
        autoExtraRef.current = null;

        if (
          hasModifiedUnitPrice ||
          (autoCashRef.current !== null && parseFloat(cashDiscount) === autoCashRef.current)
        ) {
          setCashDiscount("");
          autoCashRef.current = null;
          if (hasModifiedUnitPrice && paymentMethod === "Cash & Discount") {
            setPaymentMethod("");
          }
        }
        setCashConfirmOpen(false);
        if (hasItems) {
          toast.info(
            hasModifiedUnitPrice
              ? "Custom price, item disc %, or free qty applied — CH/category & cash discounts removed (Normal Bill)"
              : "Mixed supplier/category item added — switched to standard bill"
          );
        }
      }
      prevActiveCatIdRef.current = null;
      return;
    }

    // Active category present
    if (allItemsMatchCategory) {
      const nextAutoStr = activeTierDiscount > 0 ? String(activeTierDiscount) : "";
      const canAutoUpdate =
        extraDiscount === "" ||
        extraDiscount === "0" ||
        extraDiscount === autoExtraRef.current;

      if (canAutoUpdate && extraDiscount !== nextAutoStr) {
        setExtraDiscount(nextAutoStr);
      }
      autoExtraRef.current = nextAutoStr || null;

      if (
        prevCatId !== currCatId &&
        activeCashDiscountPercent > 0 &&
        paymentMethod === "Cash & Discount" &&
        (!cashDiscount || cashDiscount === "0" || parseFloat(cashDiscount) === autoCashRef.current)
      ) {
        setCashDiscount(String(activeCashDiscountPercent));
        autoCashRef.current = activeCashDiscountPercent;
      }
    }

    prevActiveCatIdRef.current = currCatId;
  }, [
    activeCategory,
    allItemsMatchCategory,
    hasItems,
    lockedCategoryId,
    activeTierDiscount,
    activeCashDiscountPercent,
    extraDiscount,
    paymentMethod,
    cashDiscount,
    hasModifiedUnitPrice,
  ]);

  const handleToggleCategoryMode = (cat: BillDiscountCategory) => {
    if (lockedCategoryId === cat.id) {
      setLockedCategoryId(null);
      return;
    }
    if (hasModifiedUnitPrice) {
      toast.error(`Remove modified unit prices, item disc %, and free qty first to enable ${cat.name}`);
      return;
    }
    if (items.length > 0 && !items.every((it) => doesProductMatchCategory(it, cat))) {
      toast.error(`Remove non-${cat.code} items first to enable ${cat.name}`);
      return;
    }
    setLockedCategoryId(cat.id);
    if (paymentMethod === "Cash & Discount" && cat.cashDiscountPercent > 0 && !cashDiscount) {
      setCashDiscount(String(cat.cashDiscountPercent));
      autoCashRef.current = cat.cashDiscountPercent;
    }
    toast.success(`${cat.code} Items Only bill mode enabled`);
  };

  const handleToggleCategoryCashDiscount = () => {
    if (!activeCategory || activeCashDiscountPercent <= 0) return;
    if (categoryCashDiscountActive) {
      setCashDiscount("");
      autoCashRef.current = null;
      setPaymentMethod("Cash Only");
    } else {
      setCashConfirmOpen(true);
    }
  };

  const handleConfirmCategoryCashDiscount = () => {
    if (!activeCategory || activeCashDiscountPercent <= 0) return;
    setPaymentMethod("Cash & Discount");
    setCashDiscount(String(activeCashDiscountPercent));
    autoCashRef.current = activeCashDiscountPercent;
    setCashConfirmOpen(false);
    toast.success(`${activeCashDiscountPercent}% ${activeCategory.code} Cash Discount applied`);
  };

  const extraDiscPercVal = parseFloat(extraDiscount) || 0;
  const extraDiscountAmount = (subtotal * extraDiscPercVal) / 100;
  const subtotalAfterExtra = Math.max(0, subtotal - extraDiscountAmount);

  const cashDiscPercVal = paymentMethod === "Cash & Discount" ? (parseFloat(cashDiscount) || 0) : 0;
  const cashDiscountAmount = (subtotalAfterExtra * cashDiscPercVal) / 100;
  const grandTotal = Math.max(0, subtotalAfterExtra - cashDiscountAmount);

  // Current item live totals
  const qtyNum = parseFloat(currentItem.quantity) || 0;
  const discPercNum = parseFloat(currentItem.discountPercent) || 0;
  const currentDiscountAmt = (currentItem.unitPrice * qtyNum * discPercNum) / 100;
  const currentTotal = currentItem.unitPrice * qtyNum - currentDiscountAmt;

  // --- Save Order ---
  const handleSaveOrder = async () => {
    if (!customerId) {
      toast.error("Please select a customer.");
      return;
    }
    if (customerOverdueStatus?.isBlocked) {
      toast.error(
        customerOverdueStatus.blockReason ||
        "Invoicing blocked: Customer has 60+ days overdue bills. Please settle bills or request Admin unlock."
      );
      return;
    }
    if (items.length === 0) {
      toast.error("Please add items to the order.");
      return;
    }
    if (!paymentMethod) {
      toast.error("Please select a payment method / payment terms.");
      return;
    }
    if (!currentUser?.id) {
      toast.error("User session invalid. Please re-login.");
      return;
    }

    setSubmitting(true);
    setSubmitStep(1);

    const orderData = {
      customerId,
      salesRepId: currentUser.id,
      businessId: userBusinessId,
      invoiceDate: orderDate,
      orderStatus: "Pending",
      paymentType: "Cash",
      paymentMethod,
      cashDiscountPercent: cashDiscPercVal,
      cashDiscountAmount: cashDiscountAmount,
      paymentStatus: "Unpaid",
      paidAmount: 0,
      items,
      returnItems: returnItems.map((ri: any) => {
        const invTag = ri.invoiceNo ? `[INV:${ri.invoiceNo}]` : "";
        const priceTag = `[PRICE:${ri.price}]`;
        return {
          productId: ri.productId,
          quantity: ri.quantity,
          returnType: ri.returnType,
          reason: `${invTag} ${priceTag} Returned during invoice creation`.trim(),
        };
      }),
      subTotal: subtotal,
      extraDiscountPercent: extraDiscPercVal,
      extraDiscountAmount: extraDiscountAmount,
      grandTotal: grandTotal,
      notes: "",
      printFormat,
      performedByName: currentUser.name ?? null,
      performedByEmail: currentUser.email ?? null,
      performedByRole: currentUser.role ?? "rep",
    };

    try {
      // Step 1 → Step 2 after a short beat so user sees the transition
      await new Promise((r) => setTimeout(r, 600));
      setSubmitStep(2);

      const res = await postNewInvoice(orderData);

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to place order");

      clearDraft();
      setSubmitStep(3);
      await new Promise((r) => setTimeout(r, 1200));
      router.push(`/dashboard/rep/invoices/${data.data.id}`);
    } catch (error: any) {
      toast.error(error.message || "Failed to create order");
      setSubmitting(false);
      setSubmitStep(0);
    }
  };

  const combinedSuppliers = React.useMemo(() => {
    const rawList = [...FIXED_SUPPLIERS, ...suppliers];
    const cleaned: { id: string; name: string }[] = [];
    const seen = new Set<string>();

    rawList.forEach((sup) => {
      const cleanName = getSupplierCleanName(sup.name);
      if (!seen.has(cleanName)) {
        seen.add(cleanName);
        cleaned.push({
          id: sup.id || cleanName,
          name: cleanName
        });
      }
    });
    // Orange / Sierra reps only sell one agency, so the supplier buttons are hidden
    const agencyKeyword = getAgencySupplierKeyword(userBusinessId);
    if (agencyKeyword) {
      return [];
    }
    return cleaned;
  }, [suppliers, userBusinessId]);

  const availableProducts = React.useMemo(() => {
    const addedIds = new Set(items.map((i) => i.productId));
    return products.filter((p) => !addedIds.has(p.id));
  }, [products, items]);

  const filteredAvailableProducts = React.useMemo(() => {
    const filtered = availableProducts.filter((product) => {
      if (lockedCategory) {
        return doesProductMatchCategory(product, lockedCategory);
      }
      if (supplierFilter === "all") return true;
      return product.supplier && getSupplierCleanName(product.supplier) === supplierFilter;
    });

    if (productSort === "default") return filtered;
    return [...filtered].sort((a, b) => {
      switch (productSort) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "priceAsc":
          return a.selling_price - b.selling_price;
        case "priceDesc":
          return b.selling_price - a.selling_price;
        case "stockDesc":
          return b.stock_quantity - a.stock_quantity;
        default:
          return 0;
      }
    });
  }, [availableProducts, lockedCategory, supplierFilter, productSort]);

  // Keep dropdown rendering small & fast (max 50 items at a time)
  const PRODUCT_RENDER_LIMIT = 50;
  const visibleProducts = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return filteredAvailableProducts.slice(0, PRODUCT_RENDER_LIMIT);
    const terms = q.split(/\s+/);
    const matches: Product[] = [];
    for (const p of filteredAvailableProducts) {
      const hay = `${p.name} ${p.sku} ${p.supplier || ""}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        matches.push(p);
        if (matches.length >= PRODUCT_RENDER_LIMIT) break;
      }
    }
    return matches;
  }, [filteredAvailableProducts, productSearch]);

  const visibleReturnProducts = React.useMemo(() => {
    const q = returnProductSearch.trim().toLowerCase();
    if (!q) return returnProducts.slice(0, PRODUCT_RENDER_LIMIT);
    const terms = q.split(/\s+/);
    const matches: Product[] = [];
    for (const p of returnProducts) {
      const hay = `${p.name} ${p.sku}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        matches.push(p);
        if (matches.length >= PRODUCT_RENDER_LIMIT) break;
      }
    }
    return matches;
  }, [returnProducts, returnProductSearch]);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // ── Submission overlay ─────────────────────────────────────────────────────
  const steps = [
    { icon: ShoppingCart, label: "Validating order", desc: "Checking items & customer details" },
    { icon: FileText, label: "Creating invoice", desc: "Saving your order to the system" },
    { icon: BadgeCheck, label: "Order confirmed!", desc: "Everything is set — redirecting…" },
  ];

  if (submitting) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white">
        {/* Subtle animated background */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-primary/5 blur-3xl animate-pulse" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-primary/5 blur-3xl animate-pulse [animation-delay:1s]" />
        </div>

        <div className="relative z-10 flex flex-col items-center gap-10 w-full max-w-sm px-6">
          {/* Central icon ring */}
          <div className="relative flex items-center justify-center">
            {/* Outer pulse rings */}
            {submitStep < 3 && (
              <>
                <span className="absolute inline-flex h-28 w-28 rounded-full bg-primary/10 animate-ping [animation-duration:1.4s]" />
                <span className="absolute inline-flex h-24 w-24 rounded-full bg-primary/15 animate-ping [animation-duration:1.4s] [animation-delay:0.3s]" />
              </>
            )}
            {/* Icon circle */}
            <div className={cn(
              "relative h-20 w-20 rounded-full flex items-center justify-center shadow-xl transition-all duration-700",
              submitStep === 3
                ? "bg-emerald-500 scale-110 shadow-emerald-200"
                : "bg-primary shadow-primary/30"
            )}>
              {submitStep === 3 ? (
                <BadgeCheck className="h-10 w-10 text-white animate-[scale-in_0.3s_ease-out]" strokeWidth={1.8} />
              ) : (
                <Loader2 className="h-10 w-10 text-white animate-spin" strokeWidth={1.8} />
              )}
            </div>
          </div>

          {/* Steps list */}
          <div className="w-full space-y-3">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              const stepNum = idx + 1;
              const isDone = submitStep > stepNum;
              const isActive = submitStep === stepNum;
              const isPending = submitStep < stepNum;

              return (
                <div
                  key={idx}
                  className={cn(
                    "flex items-center gap-4 rounded-2xl px-5 py-4 transition-all duration-500",
                    isActive && "bg-primary/8 border border-primary/20 shadow-sm scale-[1.02]",
                    isDone && "bg-emerald-50 border border-emerald-100",
                    isPending && "opacity-35"
                  )}
                >
                  {/* Step icon / check */}
                  <div className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-500",
                    isActive && "bg-primary text-white",
                    isDone && "bg-emerald-500 text-white",
                    isPending && "bg-muted text-muted-foreground"
                  )}>
                    {isDone
                      ? <Check className="h-4 w-4" strokeWidth={2.5} />
                      : <Icon className={cn("h-4 w-4", isActive && "animate-pulse")} />
                    }
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <p className={cn(
                      "text-sm font-semibold leading-tight",
                      isActive && "text-primary",
                      isDone && "text-emerald-700",
                      isPending && "text-muted-foreground"
                    )}>
                      {step.label}
                    </p>
                    {(isActive || isDone) && (
                      <p className={cn(
                        "text-xs mt-0.5",
                        isDone && "text-emerald-600",
                        isActive && "text-muted-foreground"
                      )}>
                        {step.desc}
                      </p>
                    )}
                  </div>

                  {/* Active spinner dot */}
                  {isActive && (
                    <div className="flex gap-1">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce"
                          style={{ animationDelay: `${i * 0.15}s` }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Progress bar */}
          <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-700 ease-out"
              style={{
                width: submitStep === 0 ? "0%" : submitStep === 1 ? "33%" : submitStep === 2 ? "66%" : "100%",
                backgroundColor: submitStep === 3 ? "rgb(16 185 129)" : undefined
              }}
            />
          </div>
        </div>
      </div>
    );
  }
  // ── End overlay ─────────────────────────────────────────────────────────────

  return (
    <div
      className={cn(
        "space-y-4 mx-auto pb-28 lg:pb-6 w-full max-w-full min-w-0 px-1 sm:px-2 transition-all duration-500",
        activeTheme?.pageClass
      )}
    >

      {/* Dynamic Category Cash Discount Confirmation Dialog */}
      <Dialog open={cashConfirmOpen} onOpenChange={setCashConfirmOpen}>
        <DialogContent className="w-[92vw] max-w-md rounded-2xl p-5 sm:p-6">
          <DialogHeader className="space-y-2 text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
                <Percent className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-slate-900">
                  Apply {activeCashDiscountPercent}% {activeCategory?.code || ""} Cash Discount?
                </DialogTitle>
                <p className="text-xs text-sky-700 font-medium">
                  {activeCategory?.name || "Special Bill"} · Cash &amp; Discount
                </p>
              </div>
            </div>
            <DialogDescription className="text-sm text-slate-600 pt-1 leading-relaxed">
              Are you sure you want to apply the <strong>{activeCashDiscountPercent}% Cash Discount</strong> to this {activeCategory?.name || "bill"}? Payment terms will be updated to <strong>Cash &amp; Discount</strong>.
            </DialogDescription>
          </DialogHeader>

          {subtotalAfterExtra > 0 && activeCashDiscountPercent > 0 && (
            <div className="rounded-xl bg-sky-50/80 border border-sky-200/80 p-3.5 space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Current Total</span>
                <span className="font-medium text-slate-900">
                  LKR {subtotalAfterExtra.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between text-emerald-700">
                <span>{activeCashDiscountPercent}% Cash Discount</span>
                <span className="font-semibold">
                  - LKR {((subtotalAfterExtra * activeCashDiscountPercent) / 100).toLocaleString()}
                </span>
              </div>
              <div className="border-t border-sky-200/80 pt-1.5 flex items-center justify-between font-bold text-slate-950">
                <span>New Grand Total</span>
                <span className="text-base text-sky-900">
                  LKR {(subtotalAfterExtra - (subtotalAfterExtra * activeCashDiscountPercent) / 100).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          <DialogFooter className="grid grid-cols-2 gap-3 pt-2 sm:flex sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCashConfirmOpen(false)}
              className="h-10 rounded-xl border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold sm:px-5"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmCategoryCashDiscount}
              className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm sm:px-5"
            >
              Yes, Apply {activeCashDiscountPercent}%
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Draft Restore Dialog */}
      <Dialog open={draftRestoreOpen} onOpenChange={setDraftRestoreOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-primary" />
              Unsaved Draft Found
            </DialogTitle>
            <DialogDescription>
              You have an unsaved order draft from <strong>{draftAge}</strong>.
              Would you like to restore it and continue where you left off?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={handleDiscardDraft}>
              Discard Draft
            </Button>
            <Button onClick={handleRestoreDraft}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Restore Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Page header ── */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          onClick={() => router.push("/dashboard/rep")}
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight truncate">
            New Sales Order
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 hidden sm:block">
            Create a new order for your customer
          </p>
        </div>
        {hasDraftInput && (
          <span className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full shrink-0">
            <Clock className="h-3 w-3" />
            Draft auto-saving
          </span>
        )}
        {/* Desktop Place Order button — hidden on mobile (uses sticky bar below) */}
        {!customerOverdueStatus?.isBlocked && (
          <Button
            onClick={handleSaveOrder}
            disabled={items.length === 0 || submitting}
            className="hidden lg:flex bg-black hover:bg-gray-800 text-white shrink-0"
          >
            <Save className="w-4 h-4 mr-2" />
            Place Order
          </Button>
        )}
      </div>

      {/* Dynamic Bill Category Status Banner */}
      {activeCategory && activeTheme && (
        <div className={cn("relative overflow-hidden rounded-xl border transition-all duration-500", activeTheme.bannerClass)}>
          <div className="px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span className="relative flex h-3 w-3 shrink-0 mt-1 sm:mt-0">
                <span className={cn("animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 [animation-duration:2s]", activeTheme.dotPing)} />
                <span className={cn("relative inline-flex rounded-full h-3 w-3", activeTheme.dotBg)} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-2">
                  <span className={cn("text-sm sm:text-base font-extrabold tracking-tight uppercase", activeTheme.titleText)}>
                    {activeCategory.name}
                  </span>
                  <span className={cn("text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs", activeTheme.badgeSolid)}>
                    {lockedCategory?.id === activeCategory.id ? `${activeCategory.code}-Only Mode` : `${activeCategory.code} Active`}
                  </span>
                </div>
                <p className={cn("text-xs sm:text-sm font-medium mt-0.5", activeTheme.subText)}>
                  {!allItemsMatchCategory
                    ? customerUnlockedPercent > 0
                      ? `Customer unlocked ${customerUnlockedPercent}% ${activeCategory.code} discount (always applies on ${activeCategory.code} bills)`
                      : `${activeCategory.code}-only bill active${activeCategory.tier1Min > 0 && activeCategory.tier1Percent > 0 ? ` · ${(activeCategory.tier1Min / 1000).toFixed(0)}k+ gets ${activeCategory.tier1Percent}%` : ""}${activeCategory.tier2Min > 0 && activeCategory.tier2Percent > 0 ? `, ${(activeCategory.tier2Min / 1000).toFixed(0)}k+ gets ${activeCategory.tier2Percent}%` : ""}${activeCashDiscountPercent > 0 ? `, Cash ${activeCashDiscountPercent}%` : ""}`
                    : activeCategory.tier2Min > 0 && activeTierDiscount === activeCategory.tier2Percent && activeTierDiscount > 0
                      ? isAppliedFromCustomerHistory && subtotal < activeCategory.tier2Min
                        ? `${activeTierDiscount}% ${activeCategory.code} discount applied (Unlocked from customer's prior ${(activeCategory.tier2Min / 1000).toFixed(0)}k+ bill)`
                        : `${activeTierDiscount}% ${activeCategory.code} bill discount applied (Subtotal LKR ${subtotal.toLocaleString()})`
                      : activeCategory.tier1Min > 0 && activeTierDiscount === activeCategory.tier1Percent && activeTierDiscount > 0
                        ? isAppliedFromCustomerHistory && subtotal < activeCategory.tier1Min
                          ? `${activeTierDiscount}% ${activeCategory.code} discount applied (Unlocked from customer's prior ${(activeCategory.tier1Min / 1000).toFixed(0)}k+ bill)${activeCategory.tier2Min > 0 && activeCategory.tier2Percent > 0 ? ` · Reach ${(activeCategory.tier2Min / 1000).toFixed(0)}k+ for ${activeCategory.tier2Percent}%` : ""}`
                          : `${activeTierDiscount}% ${activeCategory.code} bill discount applied${activeCategory.tier2Min > 0 && activeCategory.tier2Percent > 0 ? ` · Add LKR ${(activeCategory.tier2Min - subtotal).toLocaleString()} more for ${activeCategory.tier2Percent}%` : ""}`
                        : activeCategory.tier1Min > 0 && activeCategory.tier1Percent > 0
                          ? `${activeCategory.code} bill active · Add LKR ${(activeCategory.tier1Min - subtotal).toLocaleString()} more for ${activeCategory.tier1Percent}% discount`
                          : `${activeCategory.name} active${activeCashDiscountPercent > 0 ? ` · ${activeCashDiscountPercent}% Cash Discount available` : ""}`}
                </p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5 shrink-0">
              {activeCategory.tier1Min > 0 && activeCategory.tier1Percent > 0 && (
                <span
                  className={cn(
                    "text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors",
                    activeTierDiscount >= activeCategory.tier1Percent
                      ? activeTheme.tierActive
                      : activeTheme.tierInactive
                  )}
                >
                  {(activeCategory.tier1Min / 1000).toFixed(0)}k+ → {activeCategory.tier1Percent}%
                </span>
              )}
              {activeCategory.tier2Min > 0 && activeCategory.tier2Percent > 0 && (
                <span
                  className={cn(
                    "text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors",
                    activeTierDiscount >= activeCategory.tier2Percent
                      ? activeTheme.tierActive
                      : activeTheme.tierInactive
                  )}
                >
                  {(activeCategory.tier2Min / 1000).toFixed(0)}k+ → {activeCategory.tier2Percent}%
                </span>
              )}
              {activeCashDiscountPercent > 0 && (
                <button
                  type="button"
                  onClick={handleToggleCategoryCashDiscount}
                  className={cn(
                    "text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1 cursor-pointer",
                    categoryCashDiscountActive
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-white text-slate-800 border-slate-300 hover:bg-slate-50"
                  )}
                >
                  <Percent className="h-3 w-3" />
                  {categoryCashDiscountActive
                    ? `${activeCashDiscountPercent}% Cash Active ✓`
                    : `${activeCashDiscountPercent}% Cash Disc`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3 w-full max-w-full min-w-0">

        {/* ── LEFT COLUMN ── */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6 w-full min-w-0">

          {/* 1. Customer Details */}
          <Card className={cn("w-full min-w-0 overflow-hidden transition-all duration-500", activeTheme?.cardClass)}>
            <CardHeader className="pb-1 sm:pb-2">
              <CardTitle className="text-base sm:text-lg">Customer Details</CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                Select the customer for this order
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 sm:space-y-4">

              {/* Customer + Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs sm:text-sm">Customer</Label>
                    {canCreateCustomer && (
                      <button
                        type="button"
                        onClick={() => setNewCustomerOpen(true)}
                        className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        New Customer
                      </button>
                    )}
                  </div>
                  <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={customerOpen}
                        className="w-full justify-between text-sm"
                      >
                        <span className="truncate">
                          {customerId
                            ? customers.find((c) => c.id === customerId)?.name
                            : "Select Customer"}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-[var(--radix-popover-trigger-width)] p-0"
                      align="start"
                    >
                      <Command>
                        <CommandInput placeholder="Search customer..." />
                        <CommandList>
                          <CommandEmpty>No customer found.</CommandEmpty>
                          <CommandGroup>
                            {customers.map((customer) => (
                              <CommandItem
                                key={customer.id}
                                value={`${customer.name} ${customer.phone || ""} ${customer.ownerName || ""}`}
                                onSelect={() => {
                                  setCustomerId(customer.id);
                                  setCustomerOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4 shrink-0",
                                    customerId === customer.id
                                      ? "opacity-100"
                                      : "opacity-0"
                                  )}
                                />
                                {customer.name}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs sm:text-sm">Order Date</Label>
                  <Input
                    type="date"
                    value={orderDate}
                    readOnly
                    disabled
                    className="text-sm bg-muted cursor-not-allowed opacity-90"
                  />
                </div>
              </div>

              {/* 60+ Days Overdue Warning / Admin Unlock Alert */}
              <CustomerOverdueAlert
                status={customerOverdueStatus}
                loading={overdueLoading}
                onStatusUpdated={() => customerId && fetchCustomerOverdueStatus(customerId)}
                currentUser={currentUser}
              />

              {/* Rep info & Payment Method row (2 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-1">
                <div className="flex items-center gap-2 sm:gap-3 p-2 sm:p-3 rounded-md border bg-muted/20">
                  <User className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] sm:text-xs text-muted-foreground uppercase">
                      Sales Rep
                    </span>
                    <span className="font-medium text-xs sm:text-sm truncate">
                      {currentUser ? currentUser.name : "Loading..."}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs sm:text-sm font-semibold">Payment Method / Credit Terms</Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(val) => {
                      setPaymentMethod(val);
                      if (val !== "Cash & Discount") {
                        setCashDiscount("");
                        autoCashRef.current = null;
                      } else if (activeCategory && activeCashDiscountPercent > 0) {
                        setCashDiscount(String(activeCashDiscountPercent));
                        autoCashRef.current = activeCashDiscountPercent;
                      }
                    }}
                  >
                    <SelectTrigger className="w-full text-sm">
                      <SelectValue placeholder="Select Payment Terms" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Cash Only">Cash Only</SelectItem>
                      <SelectItem value="Cash & Discount">Cash & Discount</SelectItem>
                      <SelectItem value="15 Days Credit">15 Days Credit</SelectItem>
                      <SelectItem value="30 Days Credit">30 Days Credit</SelectItem>
                      <SelectItem value="45 Days Credit">45 Days Credit</SelectItem>
                      <SelectItem value="60 Days Credit">60 Days Credit</SelectItem>
                      <SelectItem value="Cheque">Cheque</SelectItem>
                      <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Bill print style */}
              <div className="space-y-2">
                <Label className="text-xs sm:text-sm font-semibold">Bill Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { value: "STANDARD", label: "Normal Bill", hint: "Price | Disc | Total" },
                    { value: "MRP", label: "MRP Bill", hint: "MRP | Disc % | Unit Price" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPrintFormat(opt.value)}
                      className={cn(
                        "rounded-md border px-3 py-2 text-left transition-colors",
                        printFormat === opt.value
                          ? opt.value === "MRP"
                            ? "border-purple-500 bg-purple-50 ring-1 ring-purple-500"
                            : "border-primary bg-primary/5 ring-1 ring-primary"
                          : "hover:bg-muted/50"
                      )}
                    >
                      <div className="text-xs sm:text-sm font-semibold">{opt.label}</div>
                      <div className="text-[10px] sm:text-xs text-muted-foreground">{opt.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

            </CardContent>
          </Card>

          {/* If customer is blocked due to 60+ days overdue bills, HIDE product selection and ordering UI */}
          {customerOverdueStatus?.isBlocked ? (
            <Card className="border-2 border-dashed border-red-300 bg-red-50/20 p-5 sm:p-8 text-center rounded-2xl shadow-sm w-full min-w-0">
              <div className="flex flex-col items-center justify-center max-w-lg mx-auto space-y-3 py-4 sm:py-6">
                <div className="p-3 sm:p-4 bg-red-100 text-red-700 rounded-2xl shadow-inner">
                  <Lock className="w-8 h-8 sm:w-10 sm:h-10" />
                </div>
                <h3 className="font-bold text-base sm:text-lg text-slate-900 tracking-tight">
                  Product Selection & Ordering Locked
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed break-words">
                  Product catalog, stock, and ordering are hidden for <strong>{customerOverdueStatus.customerName}</strong> because of unsettled 60+ days overdue bills.
                </p>
                <p className="text-xs text-red-700 font-medium break-words">
                  Click <strong>Request Admin Unlock</strong> above or settle the overdue bills to unlock and view the product catalog.
                </p>
              </div>
            </Card>
          ) : (
            <>
              {/* 2. Add Products */}
              <div ref={addProductCardRef} className="scroll-mt-4 w-full">
                <Card className={cn("w-full min-w-0 overflow-hidden transition-all duration-500", editingItemId ? "border-blue-500 border-2" : activeTheme?.cardClass || "")}>
                  <CardHeader className="pb-1 sm:pb-2">
                    <CardTitle className="text-base sm:text-lg">
                      {editingItemId ? "Edit Item" : "Add Products"}
                    </CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      {editingItemId
                        ? "Update item details, then click Update Item"
                        : outOfStockOverride
                          ? "All items available — including out-of-stock products"
                          : "Search and add products to the order"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 sm:space-y-4">

                    {/* Product search */}
                    <div className="space-y-2">
                      <Label className="text-xs sm:text-sm">Product</Label>

                      {/* Supplier & Bill Category Filter Buttons Row (single clean row) */}
                      {(combinedSuppliers.length > 0 || availableBillCategories.length > 0) && (
                        lockedCategory ? (
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold border px-3 py-1 rounded-full", activeTheme?.badgeSoft)}>
                              {lockedCategory.name} Filter Active
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setLockedCategoryId(null)}
                              className="h-7 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                            >
                              Show All Products
                            </Button>
                          </div>
                        ) : (
                          <div className={cn("flex flex-row flex-nowrap items-center overflow-x-auto gap-2 pb-2 border-b border-slate-100 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]", editingItemId && "opacity-50 pointer-events-none")}>
                            <Button
                              type="button"
                              variant={supplierFilter === "all" && !lockedCategoryId ? "default" : "outline"}
                              size="sm"
                              onClick={() => {
                                setSupplierFilter("all");
                                setLockedCategoryId(null);
                              }}
                              disabled={editingItemId !== null}
                              className={cn(
                                "h-8 text-xs font-semibold rounded-full shrink-0 transition-all duration-200",
                                supplierFilter === "all" && !lockedCategoryId
                                  ? "bg-slate-900 text-white shadow-sm hover:bg-slate-800"
                                  : "border-gray-200 text-gray-700 bg-white hover:bg-gray-50"
                              )}
                            >
                              🌐 All Products
                            </Button>
                            {!getAgencySupplierKeyword(userBusinessId) &&
                              availableBillCategories.map((cat) => {
                                const cTheme = CATEGORY_COLOR_THEME[cat.color] || CATEGORY_COLOR_THEME.sky;
                                const canEnable =
                                  items.length === 0 || items.every((it) => doesProductMatchCategory(it, cat));
                                return (
                                  <Button
                                    key={cat.id}
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={editingItemId !== null || !canEnable}
                                    onClick={() => handleToggleCategoryMode(cat)}
                                    className={cn(
                                      "h-8 text-xs font-semibold rounded-full shrink-0 transition-all duration-200",
                                      !canEnable
                                        ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                                        : cn("bg-white", cTheme.badgeSoft)
                                    )}
                                  >
                                    {cat.name}
                                  </Button>
                                );
                              })}
                            {combinedSuppliers
                              .filter((sup) => {
                                const clean = getSupplierCleanName(sup.name).toLowerCase();
                                return !availableBillCategories.some(
                                  (c) => c.code.toLowerCase() === clean || c.name.toLowerCase() === clean
                                );
                              })
                              .map((sup) => {
                                const styles = getSupplierColorStyles(sup.name);
                                const isSelected = supplierFilter === sup.name;
                                return (
                                  <Button
                                    key={sup.id || sup.name}
                                    type="button"
                                    variant={isSelected ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setSupplierFilter(sup.name)}
                                    disabled={editingItemId !== null}
                                    className={cn(
                                      "h-8 text-xs font-semibold rounded-full shrink-0 transition-all duration-200",
                                      isSelected ? styles.bgActive : cn("bg-white", styles.borderInactive)
                                    )}
                                  >
                                    {styles.dot} {getSupplierCleanName(sup.name)}
                                  </Button>
                                );
                              })}
                          </div>
                        )
                      )}

                      <Popover
                        open={productOpen}
                        onOpenChange={(open) => {
                          if (editingItemId) return;
                          setProductOpen(open);
                          if (!open) setProductSearch("");
                          if (open && typeof window !== "undefined" && window.innerWidth < 1024) {
                            addProductCardRef.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "start",
                            });
                          }
                        }}
                      >
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={productOpen}
                            disabled={editingItemId !== null}
                            className="w-full justify-between text-sm"
                          >
                            <span className="truncate">
                              {currentItem.productId
                                ? products.find((p) => p.id === currentItem.productId)?.name
                                : "Select Product"}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-[var(--radix-popover-trigger-width)] p-0"
                          align="start"
                        >
                          <Command shouldFilter={false}>
                            <CommandInput
                              placeholder="Search product by name or SKU..."
                              value={productSearch}
                              onValueChange={setProductSearch}
                            />
                            <CommandList>
                              {visibleProducts.length === 0 ? (
                                <div className="py-6 text-center text-sm text-muted-foreground">
                                  {filteredAvailableProducts.length === 0
                                    ? "No products found for this supplier"
                                    : "No matching product found."}
                                </div>
                              ) : (
                                <CommandGroup>
                                  {visibleProducts.map((product) => {
                                    const styles = product.supplier ? getSupplierColorStyles(product.supplier) : null;
                                    const matchedBillCat = availableBillCategories.find((c) =>
                                      doesProductMatchCategory(product, c)
                                    );
                                    const matchedBillTheme = matchedBillCat
                                      ? CATEGORY_COLOR_THEME[matchedBillCat.color] || CATEGORY_COLOR_THEME.sky
                                      : null;
                                    return (
                                      <CommandItem
                                        key={product.id}
                                        value={product.id}
                                        onSelect={() => {
                                          handleProductSelect(product.id);
                                          setProductSearch("");
                                        }}
                                        className={cn(
                                          "flex items-center px-3 py-2 cursor-pointer transition-colors duration-150",
                                          product.supplier && cn("border-l-4", styles?.borderLeft)
                                        )}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-4 w-4 shrink-0",
                                            currentItem.productId === product.id
                                              ? "opacity-100"
                                              : "opacity-0"
                                          )}
                                        />
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-slate-900 truncate">
                                              {product.name}
                                            </span>
                                            <div className="flex items-center gap-1 shrink-0">
                                              {matchedBillCat && matchedBillTheme && (
                                                <span className={cn(
                                                  "text-[9px] font-bold px-1.5 py-0.5 rounded-full border",
                                                  matchedBillTheme.badgeSoft
                                                )}>
                                                  {matchedBillCat.code}
                                                </span>
                                              )}
                                              {product.supplier && (
                                                <span className={cn(
                                                  "text-[9px] font-bold px-2 py-0.5 rounded-full border",
                                                  styles?.badge
                                                )}>
                                                  {getSupplierCleanName(product.supplier)}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                          <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5 font-sans">
                                            <span className="font-mono">{product.sku}</span>
                                            <span>•</span>
                                            <span>Stock: <strong className={cn(product.stock_quantity === 0 ? "text-red-500 font-bold" : "text-slate-700")}>{product.stock_quantity}</strong></span>
                                            <span>•</span>
                                            <span>LKR {product.selling_price.toLocaleString()}</span>
                                          </div>
                                        </div>
                                      </CommandItem>
                                    );
                                  })}
                                  {filteredAvailableProducts.length > visibleProducts.length && (
                                    <div className="px-3 py-2 text-center text-[11px] text-muted-foreground border-t">
                                      Showing {visibleProducts.length} of {filteredAvailableProducts.length} products — type to search
                                    </div>
                                  )}
                                </CommandGroup>
                              )}
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>

                    {/* Qty / Free / Unit / Stock — 2 cols on mobile, 4 on md+ */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Quantity</Label>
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
                          className="text-sm"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Free Qty</Label>
                        <Input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={currentItem.freeQuantity}
                          onChange={(e) =>
                            setCurrentItem({ ...currentItem, freeQuantity: e.target.value })
                          }
                          onKeyDown={handleKeyDown}
                          className="text-sm"
                        />
                        {activeCategory && (parseFloat(currentItem.freeQuantity) || 0) > 0 && (
                          <p className="text-[11px] text-amber-600 font-medium leading-tight">
                            Adding free qty switches to Normal Bill &amp; removes {activeCategory.code} / cash discounts
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Unit</Label>
                        <Input
                          value={currentItem.unit || "-"}
                          disabled
                          className="bg-muted text-sm"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Stock</Label>
                        <Input
                          value={currentItem.productId ? currentItem.stockAvailable : "-"}
                          disabled
                          className={cn(
                            "text-sm",
                            !outOfStockOverride &&
                              currentItem.stockAvailable > 0 &&
                              currentItem.stockAvailable < 10
                              ? "text-destructive font-bold bg-muted"
                              : "bg-muted"
                          )}
                        />
                      </div>
                    </div>

                    {/* MRP / Unit Price / Discount / Total — 2 cols on mobile, 4 on md+ */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">MRP</Label>
                        <Input
                          type="number"
                          value={currentItem.mrp || ""}
                          onChange={(e) =>
                            setCurrentItem({ ...currentItem, mrp: Number(e.target.value) })
                          }
                          onKeyDown={handleKeyDown}
                          placeholder="0.00"
                          className="text-sm"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">MRP Disc %</Label>
                        <MrpDiscountInput
                          mrp={currentItem.mrp}
                          unitPrice={currentItem.unitPrice}
                          onUnitPriceChange={(price) => setCurrentItem((prev) => ({ ...prev, unitPrice: price }))}
                          onKeyDown={handleKeyDown}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Unit Price</Label>
                        <Input
                          type="number"
                          value={currentItem.unitPrice || ""}
                          onChange={(e) =>
                            setCurrentItem({ ...currentItem, unitPrice: Number(e.target.value) })
                          }
                          onKeyDown={handleKeyDown}
                          placeholder="0.00"
                          className="text-sm"
                        />
                        {(() => {
                          if (!currentItem.productId || !activeCategory) return null;
                          const prod = products.find((p) => p.id === currentItem.productId);
                          if (!prod) return null;
                          const isChanged =
                            Math.abs(Number(currentItem.unitPrice) - Number(prod.selling_price)) > 0.009;
                          if (!isChanged) return null;
                          return (
                            <p className="text-[11px] text-amber-600 font-medium leading-tight">
                              Price changed (default LKR {prod.selling_price.toLocaleString()}) — switches to Normal Bill &amp; removes {activeCategory.code} / cash discounts
                            </p>
                          );
                        })()}
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Disc %</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          placeholder="0"
                          value={currentItem.discountPercent}
                          onChange={(e) =>
                            setCurrentItem({ ...currentItem, discountPercent: e.target.value })
                          }
                          onKeyDown={handleKeyDown}
                          className="text-sm"
                        />
                        {activeCategory && (parseFloat(currentItem.discountPercent) || 0) > 0 && (
                          <p className="text-[11px] text-amber-600 font-medium leading-tight">
                            Adding item disc % switches to Normal Bill &amp; removes {activeCategory.code} / cash discounts
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs sm:text-sm">Total</Label>
                        <Input
                          value={currentTotal.toFixed(2)}
                          disabled
                          className="font-bold bg-muted text-sm"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {editingItemId && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleCancelEdit}
                        >
                          Cancel
                        </Button>
                      )}
                      <Button
                        onClick={handleAddItem}
                        className="flex-1 bg-blue-600 hover:bg-blue-700"
                        disabled={!currentItem.productId}
                      >
                        {editingItemId ? (
                          <>
                            <Save className="w-4 h-4 mr-2" />
                            Update Item
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4 mr-2" />
                            Add to Order
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>



              {/* 3. Order Items */}
              <Card className={cn("w-full min-w-0 overflow-hidden transition-all duration-500", activeTheme?.cardClass)}>
                <CardHeader className="pb-1 sm:pb-2">
                  <CardTitle className="text-base sm:text-lg">Order Items</CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    {items.length} item(s) added
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 sm:p-6 sm:pt-0">

                  {/* ── Mobile card list (hidden on sm+) ── */}
                  <div className="sm:hidden divide-y">
                    {items.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                        <Package className="w-8 h-8 mb-2 opacity-40" />
                        <p className="text-sm">No items added yet</p>
                      </div>
                    ) : (
                      items.map((item, idx) => {
                        const styles = item.supplier ? getSupplierColorStyles(item.supplier) : null;
                        return (
                          <div key={item.id} className={cn("flex items-start gap-3 px-4 py-3", item.supplier && cn("border-l-4", styles?.borderLeft))}>
                            <span className="text-xs text-muted-foreground pt-0.5 w-5 shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-medium text-sm leading-tight truncate">
                                  {item.productName}
                                </p>
                                {item.supplier && (
                                  <span className={cn(
                                    "text-[8px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider",
                                    styles?.badge
                                  )}>
                                    {getSupplierCleanName(item.supplier)}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">{item.sku}</p>
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                <span>Qty: <span className="text-foreground font-medium">{item.quantity} {item.unit}</span></span>
                                {item.freeQuantity > 0 && (
                                  <span>Free: <span className="text-foreground font-medium">{item.freeQuantity}</span></span>
                                )}
                                <span>Price: <span className="text-foreground font-medium">LKR {item.unitPrice.toLocaleString()}</span></span>
                                {item.discountPercent > 0 && (
                                  <span>Disc: <span className="text-foreground font-medium">{item.discountPercent}%</span></span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="font-bold text-sm">
                                LKR {item.total.toLocaleString()}
                              </span>
                              <div className="flex gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  disabled={editingItemId !== null}
                                  onClick={() => handleEditItem(item)}
                                >
                                  <Pencil className="w-3.5 h-3.5 text-blue-500" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  disabled={editingItemId !== null}
                                  onClick={() => handleRemoveItem(item.id)}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* ── Desktop table (hidden on mobile) ── */}
                  <div className="hidden sm:block border rounded-md overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">#</TableHead>
                          <TableHead>Product</TableHead>
                          <TableHead className="text-center w-20">Qty</TableHead>
                          <TableHead className="text-center w-16">Free</TableHead>
                          <TableHead className="text-right w-24">Unit Price</TableHead>
                          <TableHead className="text-center w-16">Disc%</TableHead>
                          <TableHead className="text-right w-28">Total</TableHead>
                          <TableHead className="w-10"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="text-center text-muted-foreground py-8"
                            >
                              <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                              No items added yet
                            </TableCell>
                          </TableRow>
                        ) : (
                          items.map((item, idx) => {
                            const styles = item.supplier ? getSupplierColorStyles(item.supplier) : null;
                            return (
                              <TableRow key={item.id} className={cn(item.supplier && cn("border-l-4", styles?.borderLeft), editingItemId === item.id && "bg-blue-50/50")}>
                                <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                                <TableCell>
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    <span className="font-medium text-slate-900">{item.productName}</span>
                                    {item.supplier && (
                                      <span className={cn(
                                        "text-[9px] font-bold px-2 py-0.5 rounded-full border",
                                        styles?.badge
                                      )}>
                                        {getSupplierCleanName(item.supplier)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">{item.sku}</div>
                                </TableCell>
                                <TableCell className="text-center">
                                  {item.quantity} {item.unit}
                                </TableCell>
                                <TableCell className="text-center">
                                  {item.freeQuantity || "-"}
                                </TableCell>
                                <TableCell className="text-right">
                                  {item.unitPrice.toLocaleString()}
                                </TableCell>
                                <TableCell className="text-center">
                                  {item.discountPercent > 0
                                    ? `${item.discountPercent}%`
                                    : "-"}
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                  {item.total.toLocaleString()}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1 justify-end">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={editingItemId !== null}
                                      onClick={() => handleEditItem(item)}
                                    >
                                      <Pencil className="w-4 h-4 text-blue-500" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={editingItemId !== null}
                                      onClick={() => handleRemoveItem(item.id)}
                                    >
                                      <Trash2 className="w-4 h-4 text-destructive" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              {/* Customer Returns Section */}
              <Card className={cn("w-full min-w-0 overflow-hidden transition-all border-orange-200 bg-white shadow-xs rounded-xl", editingReturnId ? "border-orange-500 border-2" : "")}>
                <CardHeader className="pb-3 border-b border-orange-100 bg-orange-50/30">
                  <CardTitle className="text-base flex items-center gap-1.5 text-orange-950 font-bold">
                    <Undo2 className="w-5 h-5 text-orange-600" />
                    {editingReturnId ? "Edit Return Item" : "Add Customer Returns"}
                  </CardTitle>
                  <CardDescription className="text-xs text-orange-600/90 font-medium">
                    Select items being returned by the customer for exchange or refund
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 space-y-4">
                  {/* Return Product — all products (exchange returns don't need a bill) */}
                  <div className="space-y-1.5">
                    <Label className="text-xs sm:text-sm font-bold text-slate-800">
                      Return Product *
                    </Label>
                    <Popover
                      open={returnProductOpen}
                      onOpenChange={(open) => {
                        setReturnProductOpen(open);
                        if (!open) setReturnProductSearch("");
                      }}
                    >
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={returnProductOpen}
                          className="w-full justify-between bg-white text-left font-normal h-10 text-sm border-orange-200/80 hover:bg-orange-50/40"
                          disabled={!customerId}
                        >
                          <span className="truncate">
                            {currentReturnItem.productId
                              ? returnProducts.find((p) => p.id === currentReturnItem.productId)?.name ||
                              products.find((p) => p.id === currentReturnItem.productId)?.name ||
                              (currentReturnItem as any).name
                              : customerId
                                ? "Select Product to Exchange"
                                : "Select a customer first"}
                          </span>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50 text-orange-500" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        className="w-(--radix-popover-trigger-width) min-w-[340px] p-0"
                        align="start"
                      >
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search product name or SKU..."
                            value={returnProductSearch}
                            onValueChange={setReturnProductSearch}
                          />
                          <CommandList>
                            {visibleReturnProducts.length === 0 ? (
                              <div className="py-6 text-center text-sm text-muted-foreground">
                                No product found.
                              </div>
                            ) : (
                              <CommandGroup className="max-h-72 overflow-y-auto">
                                {visibleReturnProducts.map((p) => (
                                  <CommandItem
                                    key={p.id}
                                    value={p.id}
                                    onSelect={() => {
                                      const lastPrice = customerPurchasedProducts.find(
                                        (cp: any) => cp.productId === p.id
                                      )?.unitPrice;
                                      handleReturnProductSelect(p.id, undefined, lastPrice ?? p.selling_price, {
                                        sku: p.sku,
                                        unitOfMeasure: p.unit_of_measure,
                                        category: p.supplier,
                                        invoiceNo: "",
                                      });
                                      setReturnProductSearch("");
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4 shrink-0 text-orange-600",
                                        currentReturnItem.productId === p.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    <div className="flex flex-col flex-1 truncate">
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                                          {p.name}
                                        </span>
                                        <span className="text-xs font-mono font-bold text-emerald-700 ml-2">
                                          LKR {Number(p.selling_price || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                      </div>
                                      <span className="font-mono text-[10px] sm:text-xs text-muted-foreground">{p.sku}</span>
                                    </div>
                                  </CommandItem>
                                ))}
                                {returnProducts.length > visibleReturnProducts.length && (
                                  <div className="px-3 py-2 text-center text-[11px] text-muted-foreground border-t">
                                    Showing {visibleReturnProducts.length} of {returnProducts.length} products — type to search
                                  </div>
                                )}
                              </CommandGroup>
                            )}
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Return Type, Quantity, Value (LKR), Total Return */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    {/* Return Type */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-800">Return Type</Label>
                      <Select
                        value={currentReturnItem.returnType}
                        onValueChange={(val: "Good" | "Damage" | "Exchange") =>
                          setCurrentReturnItem({ ...currentReturnItem, returnType: val })
                        }
                        disabled={!currentReturnItem.productId}
                      >
                        <SelectTrigger className="w-full h-10 text-xs border-orange-200/80 bg-white">
                          <SelectValue placeholder="Return Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Exchange">Exchange Return</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Quantity */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-800">Quantity</Label>
                      <Input
                        ref={returnQtyInputRef}
                        type="number"
                        min="0.001"
                        placeholder="Qty"
                        value={currentReturnItem.quantity}
                        onChange={(e) =>
                          setCurrentReturnItem({ ...currentReturnItem, quantity: e.target.value })
                        }
                        disabled={!currentReturnItem.productId}
                        className="h-10 text-xs border-orange-200/80 bg-white"
                      />
                    </div>

                    {/* Return Price / Value */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-800">Value (LKR)</Label>
                      <Input
                        type="number"
                        placeholder="Price"
                        value={currentReturnItem.price || ""}
                        onChange={(e) =>
                          setCurrentReturnItem({ ...currentReturnItem, price: Number(e.target.value) })
                        }
                        disabled={!currentReturnItem.productId}
                        className="h-10 text-xs border-orange-200/80 bg-white"
                      />
                    </div>

                    {/* Total Value Preview */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-800">Total Return</Label>
                      <Input
                        readOnly
                        value={((parseFloat(currentReturnItem.quantity) || 0) * currentReturnItem.price).toFixed(2)}
                        className="h-10 text-xs border-orange-200/80 bg-slate-50 font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    {editingReturnId && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancelReturnEdit}
                        className="border-orange-200 text-orange-700 hover:bg-orange-50 h-10 px-4"
                      >
                        Cancel
                      </Button>
                    )}
                    <Button
                      onClick={handleAddReturnItem}
                      className="w-full bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold h-10 rounded-lg flex items-center justify-center gap-2 text-sm shadow-xs transition-colors"
                      disabled={!currentReturnItem.productId}
                    >
                      {editingReturnId ? (
                        <>
                          <Save className="w-4 h-4 mr-2" /> Update Return
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 mr-2" /> Add Return Item
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* 3.5 Returned Items Table */}
              <Card className="w-full min-w-0 overflow-hidden border-orange-200 bg-orange-50/5">
                <CardHeader className="pb-1 sm:pb-2">
                  <CardTitle className="text-base sm:text-lg font-bold text-orange-800 flex items-center gap-2">
                    <Undo2 className="w-5 h-5 text-orange-600" />
                    Customer Returned Goods
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm text-orange-600/80">
                    {returnItems.length} item(s) being returned/exchanged
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 sm:p-6 sm:pt-0">

                  {/* Mobile returns card list */}
                  <div className="sm:hidden divide-y divide-orange-100">
                    {returnItems.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <Undo2 className="w-8 h-8 mb-2 opacity-30 text-orange-400" />
                        <p className="text-sm">No returned items added yet</p>
                      </div>
                    ) : (
                      returnItems.map((item, idx) => (
                        <div key={item.id} className="flex items-start gap-3 px-4 py-3 bg-white">
                          <span className="text-xs text-muted-foreground pt-0.5 w-5 shrink-0">
                            {idx + 1}
                          </span>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-medium text-sm leading-tight truncate">
                                {item.productName}
                              </p>
                              <span className={cn(
                                "text-[8px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider",
                                item.returnType === "Good"
                                  ? "bg-green-50 text-green-700 border-green-200"
                                  : item.returnType === "Exchange"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                              )}>
                                {item.returnType} Return
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">{item.sku}</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                              <span>Qty: <span className="text-foreground font-medium">{item.quantity} {item.unit}</span></span>
                              <span>Price: <span className="text-foreground font-medium">LKR {item.price.toLocaleString()}</span></span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className="font-bold text-sm text-orange-600">
                              LKR {item.totalValue.toLocaleString()}
                            </span>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-orange-600 hover:bg-orange-50"
                                disabled={editingReturnId !== null}
                                onClick={() => handleEditReturnItem(item)}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 hover:bg-red-50 text-red-600"
                                disabled={editingReturnId !== null}
                                onClick={() => handleRemoveReturnItem(item.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Desktop returns table */}
                  <div className="hidden sm:block border border-orange-100 rounded-md overflow-x-auto bg-white">
                    <Table>
                      <TableHeader className="bg-orange-50/50">
                        <TableRow>
                          <TableHead className="w-10">#</TableHead>
                          <TableHead>Product</TableHead>
                          <TableHead className="text-center w-28">Return Type</TableHead>
                          <TableHead className="text-center w-24">Qty</TableHead>
                          <TableHead className="text-right w-32">Return Value</TableHead>
                          <TableHead className="text-right w-32">Total Worth</TableHead>
                          <TableHead className="w-10"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {returnItems.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={7}
                              className="text-center text-muted-foreground py-8"
                            >
                              <Undo2 className="w-8 h-8 mx-auto mb-2 opacity-30 text-orange-400" />
                              No returned items added yet
                            </TableCell>
                          </TableRow>
                        ) : (
                          returnItems.map((item, idx) => (
                            <TableRow key={item.id} className={cn(editingReturnId === item.id && "bg-orange-50/30")}>
                              <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                              <TableCell>
                                <div className="font-medium text-slate-900">{item.productName}</div>
                                <div className="text-xs text-muted-foreground">{item.sku}</div>
                              </TableCell>
                              <TableCell className="text-center">
                                <span className={cn(
                                  "text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider",
                                  item.returnType === "Good"
                                    ? "bg-green-50 text-green-700 border-green-200"
                                    : item.returnType === "Exchange"
                                      ? "bg-blue-50 text-blue-700 border-blue-200"
                                      : "bg-red-50 text-red-700 border-red-200"
                                )}>
                                  {item.returnType}
                                </span>
                              </TableCell>
                              <TableCell className="text-center font-medium">
                                {item.quantity} {item.unit}
                              </TableCell>
                              <TableCell className="text-right">
                                {item.price.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-bold text-orange-600">
                                {item.totalValue.toLocaleString()}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1 justify-end">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-orange-600 hover:bg-orange-50"
                                    disabled={editingReturnId !== null}
                                    onClick={() => handleEditReturnItem(item)}
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 hover:bg-red-50 text-red-600"
                                    disabled={editingReturnId !== null}
                                    onClick={() => handleRemoveReturnItem(item.id)}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {/* ── RIGHT COLUMN — Summary (desktop sidebar) ── */}
        <div className="lg:col-span-1 hidden lg:block">
          {customerOverdueStatus?.isBlocked ? (
            <Card className="border-red-200 bg-red-50/20 p-6 text-center space-y-3 sticky top-6">
              <div className="p-3 bg-red-100 text-red-700 rounded-full w-fit mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-sm text-slate-900">Ordering Locked</p>
                <p className="text-xs text-muted-foreground">
                  Order summary will become active once an Admin unlocks this customer.
                </p>
              </div>
            </Card>
          ) : (
            <Card className={cn("sticky top-6 overflow-hidden transition-all duration-500", activeTheme?.cardClass)}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Order Summary</CardTitle>
                  {activeCategory && activeTheme && (
                    <span className={cn("inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full border", activeTheme.badgeSoft)}>
                      {activeCategory.code} Bill
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Customer:</span>
                    <span className="font-medium truncate ml-2 text-right">
                      {customers.find((c) => c.id === customerId)?.name || "-"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date:</span>
                    <span className="font-medium">{orderDate}</span>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Items:</span>
                    <span>{items.length}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Gross Total:</span>
                    <span>LKR {grossTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Item Discounts:</span>
                    <span className="text-destructive">
                      - LKR {totalItemDiscount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-medium">
                    <span>Subtotal:</span>
                    <span>LKR {subtotal.toLocaleString()}</span>
                  </div>
                </div>



                <div className="border-t pt-4 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Terms:</span>
                    <span className="font-semibold text-blue-700">{paymentMethod}</span>
                  </div>

                  {activeCategory && activeTheme && (
                    <div className={cn("rounded-lg border p-2.5 space-y-2", activeTheme.summaryBox)}>
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span>{activeCategory.name} Plan</span>
                        <span>
                          {activeTierDiscount > 0
                            ? isAppliedFromCustomerHistory && subtotal < (activeTierDiscount === activeCategory.tier2Percent ? activeCategory.tier2Min : activeCategory.tier1Min)
                              ? `${activeTierDiscount}% Unlocked`
                              : `${activeTierDiscount}% Auto Tier`
                            : activeCategory.tier1Min > 0
                              ? `0% (< ${(activeCategory.tier1Min / 1000).toFixed(0)}k)`
                              : "Active"}
                        </span>
                      </div>
                      {activeCashDiscountPercent > 0 && (
                        <button
                          type="button"
                          onClick={handleToggleCategoryCashDiscount}
                          className={cn(
                            "w-full flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                            categoryCashDiscountActive
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-slate-800 border-slate-200 hover:bg-slate-50"
                          )}
                        >
                          <span className="flex items-center gap-1.5">
                            <Percent className="h-3.5 w-3.5" />
                            {activeCategory.code} Cash Discount ({activeCashDiscountPercent}%)
                          </span>
                          <span>{categoryCashDiscountActive ? "Applied ✓" : "Apply"}</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className={cn("grid gap-2", paymentMethod === "Cash & Discount" ? "grid-cols-2" : "grid-cols-1")}>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs">Extra Disc %</Label>
                        {activeCategory && activeTierDiscount > 0 && (
                          <span className="text-[10px] font-semibold text-sky-600">
                            Auto {activeTierDiscount}%
                          </span>
                        )}
                      </div>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        placeholder="0%"
                        value={extraDiscount}
                        onChange={(e) => setExtraDiscount(e.target.value)}
                      />
                    </div>
                    {paymentMethod === "Cash & Discount" && (
                      <div className="space-y-1">
                        <Label className="text-xs text-emerald-700 font-semibold">Cash Disc %</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          placeholder="0%"
                          value={cashDiscount}
                          onChange={(e) => {
                            setCashDiscount(e.target.value);
                            if (parseFloat(e.target.value) !== activeCashDiscountPercent) {
                              autoCashRef.current = null;
                            }
                          }}
                          className="border-emerald-300 focus:border-emerald-500"
                        />
                      </div>
                    )}
                  </div>

                  {extraDiscountAmount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Extra Discount:</span>
                      <span className="text-destructive">
                        - LKR {extraDiscountAmount.toLocaleString()}
                      </span>
                    </div>
                  )}

                  {cashDiscountAmount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Cash Discount:</span>
                      <span className="text-destructive">
                        - LKR {cashDiscountAmount.toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="border-t pt-4">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-bold">Grand Total:</span>
                    <span className="text-2xl font-bold text-primary">
                      LKR {grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                <Button
                  onClick={handleSaveOrder}
                  disabled={items.length === 0 || submitting}
                  className="w-full bg-black hover:bg-gray-800 text-white mt-2"
                >
                  <Save className="w-4 h-4 mr-2" />
                  Place Order
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* ── Mobile / Tablet sticky bottom bar ── */}
      {!customerOverdueStatus?.isBlocked && (
        <div
          className={cn(
            "lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t shadow-lg px-4 py-3 safe-area-inset-bottom transition-colors duration-500",
            activeTheme ? cn(activeTheme.mobileBar, "backdrop-blur-sm") : "bg-white"
          )}
        >
          <div className="flex items-center gap-2.5 max-w-2xl mx-auto">
            {/* Mini totals */}
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-muted-foreground">Total</span>
                <span className="font-bold text-base text-primary truncate">
                  LKR {grandTotal.toLocaleString()}
                </span>
                {activeCategory && activeTheme && (
                  <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0", activeTheme.badgeSoft)}>
                    {activeCategory.code}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span>{items.length} item{items.length !== 1 ? "s" : ""}</span>
                {extraDiscountAmount > 0 && (
                  <span>· Disc: LKR {extraDiscountAmount.toLocaleString()}</span>
                )}
                {cashDiscountAmount > 0 && (
                  <span className="text-emerald-700 font-medium">· Cash {cashDiscPercVal}%</span>
                )}
                {returnItems.length > 0 && (
                  <span className="text-orange-600 font-medium">· Returns: {returnItems.length} item(s)</span>
                )}
              </div>
            </div>

            {/* Dynamic Category Cash quick toggle on mobile */}
            {activeCategory && activeCashDiscountPercent > 0 && (
              <button
                type="button"
                onClick={handleToggleCategoryCashDiscount}
                className={cn(
                  "h-9 px-2.5 rounded-md border text-[11px] font-semibold shrink-0 transition-colors",
                  categoryCashDiscountActive
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-800 border-slate-300"
                )}
              >
                {categoryCashDiscountActive
                  ? `${activeCashDiscountPercent}% ✓`
                  : `${activeCashDiscountPercent}% Cash`}
              </button>
            )}

            {/* Extra discount quick input */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Label className="text-xs text-muted-foreground whitespace-nowrap">
                Extra %
              </Label>
              <Input
                type="number"
                min="0"
                max="100"
                placeholder="0"
                value={extraDiscount}
                onChange={(e) => setExtraDiscount(e.target.value)}
                className="w-16 h-9 text-sm text-center bg-white"
              />
            </div>

            {/* Place Order */}
            <Button
              onClick={handleSaveOrder}
              disabled={items.length === 0 || submitting}
              className="bg-black hover:bg-gray-800 text-white shrink-0"
            >
              <Save className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Place Order</span>
            </Button>
          </div>
        </div>
      )}

      {/* New Customer Dialog */}
      <Dialog open={newCustomerOpen} onOpenChange={setNewCustomerOpen}>
        <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Add New Customer</DialogTitle>
            <DialogDescription>
              Enter new customer information below.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 py-4">
            {/* Shop Name */}
            <div className="sm:col-span-2 space-y-2">
              <Label>Shop Name *</Label>
              <Input
                value={newCustomer.shopName}
                onChange={(e) => setNewCustomer({ ...newCustomer, shopName: e.target.value })}
                placeholder="e.g. Singer Plus - Galle"
              />
            </div>

            {/* Owner / Phone */}
            <div className="space-y-2">
              <Label>Owner / Contact Person</Label>
              <Input
                value={newCustomer.ownerName}
                onChange={(e) => setNewCustomer({ ...newCustomer, ownerName: e.target.value })}
                placeholder="e.g. Mr. Perera"
              />
            </div>
            <div className="space-y-2">
              <Label>Phone Number *</Label>
              <Input
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                placeholder="077xxxxxxx"
              />
            </div>

            {/* Email */}
            <div className="sm:col-span-2 space-y-2">
              <Label>Email (Optional)</Label>
              <Input
                value={newCustomer.email}
                onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                placeholder="email@example.com"
              />
            </div>

            {/* Address */}
            <div className="sm:col-span-2 space-y-2">
              <Label>Address</Label>
              <Input
                value={newCustomer.address}
                onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                placeholder="Full Street address"
              />
            </div>

            {/* Route */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Route / Area *
              </Label>
              <Select
                value={newCustomer.route}
                onValueChange={(v) => setNewCustomer({ ...newCustomer, route: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Route" />
                </SelectTrigger>
                <SelectContent>
                  {routes.length === 0 && (
                    <SelectItem value="General">General (Default)</SelectItem>
                  )}
                  {routes.map((r) => (
                    <SelectItem key={r.id} value={r.name}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Credit Limit */}
            <div className="space-y-2">
              <Label>Credit Limit (LKR)</Label>
              <Input
                type="number"
                min="0"
                value={newCustomer.creditLimit}
                onChange={(e) =>
                  setNewCustomer({
                    ...newCustomer,
                    creditLimit: parseFloat(e.target.value) || 0,
                  })
                }
              />
            </div>

            {/* Status */}
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={newCustomer.status}
                onValueChange={(v) => setNewCustomer({ ...newCustomer, status: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                  <SelectItem value="Blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter className="flex-row gap-2 sm:flex-row">
            <Button
              variant="outline"
              onClick={() => setNewCustomerOpen(false)}
              disabled={creatingCustomer}
              className="flex-1 sm:flex-none"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateCustomer}
              disabled={creatingCustomer}
              className="flex-1 sm:flex-none bg-black hover:bg-gray-800 text-white"
            >
              {creatingCustomer && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

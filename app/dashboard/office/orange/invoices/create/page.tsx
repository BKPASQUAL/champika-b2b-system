"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { invalidatePaymentCaches } from "@/hooks/useCachedFetch";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Package,
  Loader2,
  Check,
  ChevronsUpDown,
  Printer,
  Download,
  Paperclip,
  Camera,
  ImageIcon,
  FileText,
  File,
  Upload,
  Share2,
  Copy,
  AlertTriangle,
  Edit,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MrpDiscountInput } from "@/components/ui/mrp-discount-input";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import { CustomerOverdueAlert } from "@/components/CustomerOverdueAlert";
import type { CustomerOverdueStatusResult } from "@/lib/customer-overdue";
import { printInvoice, downloadInvoice } from "../print-utils";
import { DocumentAttachments } from "@/components/ui/DocumentAttachments";
import { CustomerDialogs } from "../../customers/_components/CustomerDialogs";
import { CustomerFormData } from "../../customers/types";
import { ProductDialogs } from "../../products/_components/ProductDialogs";
import { ProductFormData } from "../../products/types";

// --- Types ---

interface Product {
  id: string;
  sku: string;
  name: string;
  selling_price: number;
  mrp: number;
  stock_quantity: number;
  unit_of_measure: string;
}

interface InvoiceItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  freeQuantity: number;
  unit: string;
  mrp: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
}

export default function CreateInvoicePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [stockLoading, setStockLoading] = useState(false);

  // Business Context
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [outOfStockOverride, setOutOfStockOverride] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);

  // Data State
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string; phone?: string; ownerName?: string; }[]>(
    []
  );
  const [categories, setCategories] = useState<{ id: string; name: string; parent_id?: string }[]>([]);

  // Inline Creation states
  const [isAddCustomerDialogOpen, setIsAddCustomerDialogOpen] = useState(false);
  const [customerFormData, setCustomerFormData] = useState<CustomerFormData>({
    shopName: "",
    ownerName: "",
    phone: "",
    email: "",
    address: "",
    route: "General",
    status: "Active",
    creditLimit: 0,
    businessId: BUSINESS_IDS.ORANGE_AGENCY,
  });

  const [isAddProductDialogOpen, setIsAddProductDialogOpen] = useState(false);
  const [productFormData, setProductFormData] = useState<ProductFormData>({
    sku: "",
    companyCode: "",
    name: "Orange ",
    category: "",
    subCategory: "",
    brand: "",
    subBrand: "",
    modelType: "",
    subModel: "",
    sizeSpec: "",
    supplier: "Orange (Orel Corporation)",
    stock: "0",
    minStock: "0",
    mrp: "",
    sellingPrice: "",
    costPrice: "",
    images: [],
    unitOfMeasure: "Pcs",
    isActive: true,
  });

  // Form State
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [invoiceDate, setInvoiceDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [manualInvoiceNo, setManualInvoiceNo] = useState("");
  const [noManualRef, setNoManualRef] = useState(false); // ticked = use the auto CINV number
  const [nextInvoiceNo, setNextInvoiceNo] = useState("");
  const [nextManualRef, setNextManualRef] = useState("");

  // Show the next auto invoice number (final number is assigned when saving)
  useEffect(() => {
    fetch(`/api/invoices/next-number?businessId=${BUSINESS_IDS.ORANGE_AGENCY}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.invoiceNo) setNextInvoiceNo(d.invoiceNo);
        if (d?.manualRef) setNextManualRef(d.manualRef);
      })
      .catch(() => {});
  }, []);
  const [isIncorrect, setIsIncorrect] = useState(false);

  // Customer overdue block (60d Orange) + unlock requests — same rules as Distribution
  const [customerOverdueStatus, setCustomerOverdueStatus] = useState<CustomerOverdueStatusResult | null>(null);
  const [overdueLoading, setOverdueLoading] = useState(false);
  const fetchCustomerOverdueStatus = async (cId: string) => {
    setOverdueLoading(true);
    try {
      const user = getUserBusinessContext();
      const params = new URLSearchParams();
      if (user?.id) params.set("userId", user.id);
      if (user?.role) params.set("role", user.role);
      params.set("businessId", BUSINESS_IDS.ORANGE_AGENCY);
      const res = await fetch(`/api/customers/${cId}/overdue-status?${params.toString()}`);
      setCustomerOverdueStatus(res.ok ? await res.json() : null);
    } catch (err) {
      console.error("Error checking customer overdue status:", err);
      setCustomerOverdueStatus(null);
    } finally {
      setOverdueLoading(false);
    }
  };
  useEffect(() => {
    if (customerId) fetchCustomerOverdueStatus(customerId);
    else setCustomerOverdueStatus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);
  const isCustomerBlocked = Boolean(customerOverdueStatus?.isBlocked);

  // Temporary Upload Link & Sync State
  const [tempInvoiceId, setTempInvoiceId] = useState(() => {
    if (typeof window !== "undefined" && window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  });

  // Hardcoded / Auto-assigned States
  const salesRepId = currentUser?.id || "";
  const orderStatus = "Delivered"; // Always Delivered

  // Items State
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [extraDiscount, setExtraDiscount] = useState<number>(0);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Popover States
  const [customerOpen, setCustomerOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);

  const [currentItem, setCurrentItem] = useState<{
    productId: string;
    sku: string;
    quantity: number | "";
    freeQuantity: number | "";
    unit: string;
    mrp: number | "";
    unitPrice: number | "";
    discountPercent: number | "";
    stockAvailable: number;
  }>({
    productId: "",
    sku: "",
    quantity: "",
    freeQuantity: "",
    unit: "",
    mrp: "",
    unitPrice: "",
    discountPercent: "",
    stockAvailable: 0,
  });

  const qtyInputRef = useRef<HTMLInputElement>(null);

  // --- Global Keyboard Shortcuts ---
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Shift + F to focus product search in the dropdown
      if (e.shiftKey && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        // The first combobox is the customer search.
        // Product is the second one in the Orange portal since there's no Sales Rep dropdown.
        const triggers = document.querySelectorAll('button[role="combobox"]');
        if(triggers && triggers.length > 1) { 
            (triggers[1] as HTMLElement).click();
        } else if (triggers && triggers.length > 0) {
            (triggers[0] as HTMLElement).click();
        }
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  // --- 1. Fetch Initial Data (User & Customers) ---
  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        // 1. Get Logged-in User
        const user = getUserBusinessContext();
        if (!user) {
          toast.error("Session missing. Please log in again.");
          router.push("/login");
          return;
        }

        setBusinessId(BUSINESS_IDS.ORANGE_AGENCY);
        setCurrentUser({ id: user.id, name: user.name, email: user.email });

        // 2. Fetch Customers (Filtered by Business)
        const customersRes = await fetch(
          `/api/customers?businessId=${BUSINESS_IDS.ORANGE_AGENCY}`
        );
        const customersData = await customersRes.json();
        setCustomers(
          customersData.map((c: any) => ({
            id: c.id,
            name: c.shopName, phone: c.phone || "", ownerName: c.ownerName || "" }))
        );

        // Fetch categories for product creation
        const catRes = await fetch("/api/settings/categories?type=category");
        if (catRes.ok) {
          setCategories(await catRes.json());
        }

        // 3. Load stock override setting
        try {
          const overrideRes = await fetch("/api/settings/portal-stock-override");
          if (overrideRes.ok) {
            const overrideData = await overrideRes.json();
            setOutOfStockOverride(overrideData.orange ?? false);
          }
        } catch (err) {
          console.error("Error loading portal stock overrides:", err);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        toast.error("Failed to load initial data");
      } finally {
        setLoading(false);
      }
    };

    fetchInitialData();
  }, [router]);

  // --- 2. Fetch Products for Current User ---
  useEffect(() => {
    const fetchUserStock = async () => {
      if (!salesRepId) return;

      setStockLoading(true);
      try {
        // Fetch stock specifically for the logged-in user (filtered to Orange products)
        const res = await fetch(`/api/rep/stock?userId=${salesRepId}&supplierLike=Orange${outOfStockOverride ? "&includeOutOfStock=true" : ""}`);
        if (!res.ok) throw new Error("Failed to load stock");

        const productsData = await res.json();

        setProducts(
          productsData.map((p: any) => ({
            id: p.id,
            sku: p.sku,
            name: p.name,
            selling_price: p.selling_price,
            mrp: p.mrp,
            stock_quantity: p.stock_quantity,
            unit_of_measure: p.unit_of_measure || "unit",
          }))
        );
      } catch (error) {
        console.error("Error fetching stock:", error);
        toast.error("Failed to load your product stock");
        setProducts([]);
      } finally {
        setStockLoading(false);
      }
    };

    fetchUserStock();
  }, [salesRepId, outOfStockOverride]);

  // --- Product Selection Handler ---
  const handleProductSelect = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    let additionalStock = 0;
    if (editingItemId) {
      const editingItem = items.find((i) => i.id === editingItemId);
      if (editingItem && editingItem.productId === productId) {
        additionalStock = editingItem.quantity + editingItem.freeQuantity;
      }
    }

    setCurrentItem({
      productId: product.id,
      sku: product.sku,
      quantity: editingItemId ? currentItem.quantity : "",
      freeQuantity: editingItemId ? currentItem.freeQuantity : "",
      unit: product.unit_of_measure,
      mrp: product.mrp,
      unitPrice: product.selling_price,
      discountPercent: editingItemId ? currentItem.discountPercent : "",
      stockAvailable: product.stock_quantity + additionalStock,
    });

    setProductOpen(false);
    if (!editingItemId) {
      setTimeout(() => {
        qtyInputRef.current?.focus({ preventScroll: true });
      }, 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddItem();
    }
  };

  // --- Add Item to Invoice ---
  const handleAddItem = () => {
    if (!currentItem.productId) {
      toast.error("Please select a product");
      return;
    }

    const qty = currentItem.quantity === "" ? 0 : Number(currentItem.quantity);
    const freeQty = currentItem.freeQuantity === "" ? 0 : Number(currentItem.freeQuantity);

    if (qty <= 0) {
      toast.error("Quantity must be greater than 0");
      return;
    }

    const totalReqQty = qty + freeQty;
    if (!outOfStockOverride && !editingItemId && totalReqQty > currentItem.stockAvailable) {
      toast.error(
        `Insufficient stock! Available: ${currentItem.stockAvailable}`
      );
      return;
    }

    const product = products.find((p) => p.id === currentItem.productId);
    if (!product && !editingItemId) return;

    const unitPrice = currentItem.unitPrice === "" ? 0 : Number(currentItem.unitPrice);
    const mrp = currentItem.mrp === "" ? 0 : Number(currentItem.mrp);
    const discountPercent = currentItem.discountPercent === "" ? 0 : Number(currentItem.discountPercent);

    const grossTotal = unitPrice * qty;
    const discountAmount = (grossTotal * discountPercent) / 100;
    const netTotal = grossTotal - discountAmount;

    const newItem: InvoiceItem = {
      id: editingItemId || Date.now().toString(),
      productId: currentItem.productId,
      sku: product?.sku || currentItem.sku,
      productName: product?.name || "",
      unit: product?.unit_of_measure || currentItem.unit,
      quantity: qty,
      freeQuantity: freeQty,
      mrp: mrp,
      unitPrice: unitPrice,
      discountPercent: discountPercent,
      discountAmount: discountAmount,
      total: netTotal,
    };

    if (editingItemId) {
      setItems(items.map((i) => (i.id === editingItemId ? newItem : i)));
      setEditingItemId(null);
    } else {
      setItems([...items, newItem]);
    }

    setCurrentItem({
      productId: "",
      sku: "",
      quantity: "",
      freeQuantity: "",
      unit: "",
      mrp: "",
      unitPrice: "",
      discountPercent: "",
      stockAvailable: 0,
    });
  };

  const handleEditItem = (item: InvoiceItem) => {
    setEditingItemId(item.id);
    const product = products.find((p) => p.id === item.productId);
    setCurrentItem({
      productId: item.productId,
      sku: item.sku,
      quantity: item.quantity,
      freeQuantity: item.freeQuantity,
      unit: item.unit,
      mrp: item.mrp,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent,
      stockAvailable: (product?.stock_quantity || 0) + item.quantity + item.freeQuantity,
    });
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    setCurrentItem({
      productId: "",
      sku: "",
      quantity: "",
      freeQuantity: "",
      unit: "",
      mrp: "",
      unitPrice: "",
      discountPercent: "",
      stockAvailable: 0,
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
        mrp: "",
        unitPrice: "",
        discountPercent: "",
        stockAvailable: 0,
      });
    }
  };

  const handleSaveCustomer = async () => {
    if (!customerFormData.shopName || !customerFormData.route) {
      toast.error("Please fill required fields (Shop Name, Route)");
      return;
    }

    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customerFormData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create customer");
      toast.success("Customer created successfully!");
      setIsAddCustomerDialogOpen(false);
      
      // Reset form
      setCustomerFormData({
        shopName: "",
        ownerName: "",
        phone: "",
        email: "",
        address: "",
        route: "General",
        status: "Active",
        creditLimit: 0,
        businessId: BUSINESS_IDS.ORANGE_AGENCY,
      });

      // Refetch customer list
      const customersRes = await fetch(
        `/api/customers?businessId=${BUSINESS_IDS.ORANGE_AGENCY}`
      );
      if (customersRes.ok) {
        const customersData = await customersRes.json();
        setCustomers(
          customersData.map((c: any) => ({
            id: c.id,
            name: c.shopName, phone: c.phone || "", ownerName: c.ownerName || "" }))
        );
      }

      // Auto-select the newly created customer
      setCustomerId(data.data.id);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleSaveProduct = async () => {
    if (!productFormData.name || !productFormData.category) {
      toast.error("Please fill required fields (Name, Category)");
      return;
    }

    const payload = {
      ...productFormData,
      supplier: "Orange (Orel Corporation)",
      stock: Number(productFormData.stock) || 0,
      minStock: Number(productFormData.minStock) || 0,
      mrp: Number(productFormData.mrp) || 0,
      sellingPrice: Number(productFormData.sellingPrice) || 0,
      costPrice: Number(productFormData.costPrice) || 0,
    };

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create product");
      toast.success("Product created successfully!");
      setIsAddProductDialogOpen(false);
      
      // Reset form
      setProductFormData({
        sku: "",
        companyCode: "",
        name: "Orange ",
        category: "",
        subCategory: "",
        brand: "",
        subBrand: "",
        modelType: "",
        subModel: "",
        sizeSpec: "",
        supplier: "Orange (Orel Corporation)",
        stock: "0",
        minStock: "0",
        mrp: "",
        sellingPrice: "",
        costPrice: "",
        images: [],
        unitOfMeasure: "Pcs",
        isActive: true,
      });

      // Refetch products list
      if (salesRepId) {
        const stockRes = await fetch(`/api/rep/stock?userId=${salesRepId}&supplierLike=Orange${outOfStockOverride ? "&includeOutOfStock=true" : ""}`);
        if (stockRes.ok) {
          const productsData = await stockRes.json();
          setProducts(
            productsData.map((p: any) => ({
              id: p.id,
              sku: p.sku,
              name: p.name,
              selling_price: p.selling_price,
              mrp: p.mrp,
              stock_quantity: p.stock_quantity,
              unit_of_measure: p.unit_of_measure || "unit",
            }))
          );
        }
      }
    } catch (error: any) {
      toast.error(error.message || "Operation failed");
    }
  };

  const handleSaveAction = async (action: "save" | "print" | "download") => {
    if (!customerId) {
      toast.error("Please select a customer.");
      return;
    }
    if (items.length === 0) {
      toast.error("Please add items to the invoice.");
      return;
    }
    if (!businessId) {
      toast.error("Business context missing.");
      return;
    }
    if (isCustomerBlocked) {
      toast.error(
        customerOverdueStatus?.blockReason ||
          "Invoicing blocked: customer has overdue bills. Settle the bills or request an unlock."
      );
      return;
    }

    if (!noManualRef && !manualInvoiceNo.trim()) {
      toast.error("Enter the manual invoice number, or tick 'Auto number'.");
      return;
    }

    setLoading(true);

    const invoiceData = {
      customerId,
      salesRepId,
      items,
      manual_invoice_no: noManualRef ? "" : manualInvoiceNo.trim(),
      invoiceDate,
      subTotal: subtotal,
      extraDiscountPercent: extraDiscount,
      extraDiscountAmount: extraDiscountAmount,
      grandTotal: grandTotal,
      orderStatus, // Automatically set to "Delivered"
      businessId,
      performedByName: currentUser?.name ?? null,
      performedByEmail: currentUser?.email ?? null,
      isIncorrect,
    };

    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(invoiceData),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create invoice");
      }

      toast.success("Invoice Created Successfully!");
      invalidatePaymentCaches();

      // Transfer mobile attachments from temp ID to real ID
      try {
        await fetch("/api/attachments", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tempEntityId: tempInvoiceId,
            realEntityId: data.data.id,
            entityType: "invoice",
          }),
        });
      } catch (patchErr) {
        console.error("Error patching attachments:", patchErr);
      }

      if (action === "print") {
        printInvoice(data.data.id);
      } else if (action === "download") {
        downloadInvoice(data.data.id);
      } else {
        router.push("/dashboard/office/orange/invoices");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to create invoice");
    } finally {
      setLoading(false);
    }
  };

  const handleShareTempLink = async () => {
    const tempUrl = `${window.location.origin}/invoice/${tempInvoiceId}?draft=true`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Upload Proof for Orange Invoice",
          text: "Please open this link on your mobile to upload delivery proof / images:",
          url: tempUrl,
        });
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          toast.error("Failed to share upload link");
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(tempUrl);
        toast.success("Mobile upload link copied! Send it via WhatsApp or SMS.");
      } catch {
        toast.error("Failed to copy link");
      }
    }
  };

  // --- Totals Calculation ---
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const totalItemDiscount = items.reduce(
    (sum, item) => sum + item.discountAmount,
    0
  );
  const grossTotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const extraDiscountAmount = (subtotal * extraDiscount) / 100;
  const grandTotal = subtotal - extraDiscountAmount;

  const availableProducts = editingItemId
    ? products
    : products.filter((p) => !items.some((i) => i.productId === p.id));

  const safeUnitPrice = currentItem.unitPrice === "" ? 0 : Number(currentItem.unitPrice);
  const safeQuantity = currentItem.quantity === "" ? 0 : Number(currentItem.quantity);
  const safeDiscount = currentItem.discountPercent === "" ? 0 : Number(currentItem.discountPercent);

  const currentDiscountAmt = (safeUnitPrice * safeQuantity * safeDiscount) / 100;

  if (loading && !salesRepId) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4 mx-auto">
      <div className="flex flex-col md:flex-row items-center gap-4">
        <div className="flex items-center gap-4 w-full md:w-auto">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/dashboard/office/orange/invoices")}
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold tracking-tight">New Customer Bill</h1>
            <p className="text-muted-foreground mt-1">Orange Agency - Create a new customer invoice</p>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <Button
            variant="outline"
            onClick={() => handleSaveAction("download")}
            disabled={items.length === 0 || loading || isCustomerBlocked}
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Save & Download
          </Button>
          <Button
            variant="outline"
            onClick={() => handleSaveAction("print")}
            disabled={items.length === 0 || loading || isCustomerBlocked}
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Printer className="w-4 h-4 mr-2" />}
            Save & Print
          </Button>
          <Button
            onClick={() => handleSaveAction("save")}
            disabled={items.length === 0 || loading || isCustomerBlocked}
            className="bg-orange-600 hover:bg-orange-700"
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
            Save Invoice
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Invoice Details */}
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Customer</Label>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto p-0 text-xs text-orange-600 hover:text-orange-700 hover:bg-transparent font-medium"
                      type="button"
                      onClick={() => setIsAddCustomerDialogOpen(true)}
                    >
                      <Plus className="w-3 h-3 mr-1" /> New Customer
                    </Button>
                  </div>
                  <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={customerOpen}
                        className="w-full justify-between"
                      >
                        {customerId
                          ? customers.find((c) => c.id === customerId)?.name
                          : "Select Customer"}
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
                                value={`${customer.id} ${customer.name} ${customer.phone || ""} ${customer.ownerName || ""}`}
                                onSelect={() => {
                                  setCustomerId(customer.id);
                                  setCustomerOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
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
                  <Label>Date</Label>
                  <Input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                  />
                </div>
              </div>
              {/* Manual Invoice No — typed from the paper bill, or the auto CINV number */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="font-semibold text-red-600">
                      Manual Invoice No <span>*</span>
                    </Label>
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={noManualRef}
                        onChange={(e) => {
                          setNoManualRef(e.target.checked);
                          if (e.target.checked) setManualInvoiceNo("");
                        }}
                        className="rounded"
                      />
                      Auto number
                    </label>
                  </div>
                  {!noManualRef ? (
                    <Input
                      value={manualInvoiceNo}
                      onChange={(e) => setManualInvoiceNo(e.target.value)}
                      placeholder="Enter manual invoice number"
                      className="border-red-300 focus:border-red-500"
                    />
                  ) : (
                    <div className="h-9 flex items-center px-3 border rounded-md bg-muted font-mono text-sm text-blue-700">
                      {nextManualRef || "Generated on save"}
                    </div>
                  )}
                  {nextInvoiceNo && (
                    <p className="text-xs text-muted-foreground">
                      Invoice No: <span className="font-mono">{nextInvoiceNo}</span>
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Sales Rep (Current User)</Label>
                  <Input
                    value={currentUser?.name || ""}
                    disabled
                    className="bg-muted"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Order Status</Label>
                  <Input
                    value="Delivered"
                    disabled
                    className="bg-green-50 text-green-700 font-medium border-green-200"
                  />
                </div>
              </div>

              {/* Overdue block warning + Request Unlock (incl. Pay to Lorry) */}
              <CustomerOverdueAlert
                status={customerOverdueStatus}
                loading={overdueLoading}
                onStatusUpdated={() => customerId && fetchCustomerOverdueStatus(customerId)}
                currentUser={
                  currentUser
                    ? {
                        id: currentUser.id,
                        name: currentUser.name,
                        email: currentUser.email,
                        role: getUserBusinessContext()?.role || "office",
                      }
                    : null
                }
              />
            </CardContent>
          </Card>

          {/* 2. Add Items */}
          {isCustomerBlocked ? (
            <Card className="border-2 border-dashed border-red-300 bg-red-50/40">
              <CardContent className="py-10 text-center space-y-2">
                <p className="font-bold text-red-900">Product Selection & Invoicing Locked</p>
                <p className="text-sm text-red-800/80">
                  Products are hidden for <strong>{customerOverdueStatus?.customerName}</strong> because of unsettled overdue bills.
                  Use <strong>Request Unlock</strong> above, or settle the overdue bills.
                </p>
              </CardContent>
            </Card>
          ) : (
          <Card className={editingItemId ? "border-orange-500 border-2" : ""}>
            <CardHeader>
              <CardTitle>{editingItemId ? "Edit Item" : "Add Products"}</CardTitle>
              <CardDescription>
                {editingItemId ? "Update item details, then click Update Item" : "Showing stock for your assigned location"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Product Selection */}
              <div className="grid grid-cols-4 gap-4">
                <div className="col-span-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>
                      Product{" "}
                      {stockLoading && (
                        <Loader2 className="inline h-3 w-3 animate-spin ml-2" />
                      )}
                    </Label>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto p-0 text-xs text-orange-600 hover:text-orange-700 hover:bg-transparent font-medium"
                      type="button"
                      onClick={() => setIsAddProductDialogOpen(true)}
                    >
                      <Plus className="w-3 h-3 mr-1" /> New Product
                    </Button>
                  </div>
                  <Popover open={!editingItemId && productOpen} onOpenChange={setProductOpen}>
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
                    <PopoverContent
                      className="w-[var(--radix-popover-trigger-width)] p-0"
                      align="start"
                    >
                      <Command>
                        <CommandInput placeholder="Search product..." />
                        <CommandList>
                          <CommandEmpty>
                            No products found in stock.
                          </CommandEmpty>
                          <CommandGroup>
                            {availableProducts.map((product) => (
                              <CommandItem
                                key={product.id}
                                value={`${product.name} ${product.sku}`}
                                onSelect={() => {
                                  handleProductSelect(product.id);
                                  setProductOpen(false);
                                }}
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
                                  <div className="font-medium">
                                    {product.name}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {product.sku} • Stock:{" "}
                                    {product.stock_quantity} • LKR{" "}
                                    {product.selling_price}
                                  </div>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  {outOfStockOverride && (
                    <div className="flex items-center gap-2 text-amber-600 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 rounded-lg p-3 text-xs mt-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                      <span>
                        Out-of-stock invoicing is active. You can search, select, and bill items with 0 stock.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Quantity and Free Quantity Row */}
              <div className="grid grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>Quantity</Label>
                  <Input
                    ref={qtyInputRef}
                    type="number"
                    min="1"
                    value={currentItem.quantity}
                    onChange={(e) =>
                      setCurrentItem({
                        ...currentItem,
                        quantity: e.target.value === "" ? "" : Number(e.target.value),
                      })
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
                    value={currentItem.freeQuantity}
                    onChange={(e) =>
                      setCurrentItem({
                        ...currentItem,
                        freeQuantity: e.target.value === "" ? "" : Number(e.target.value),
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
                      currentItem.stockAvailable > 0 &&
                      currentItem.stockAvailable < 10
                        ? "text-destructive font-bold bg-muted"
                        : "bg-muted"
                    }
                  />
                </div>
              </div>

              {/* Price Row */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="space-y-2">
                  <Label>MRP</Label>
                  <Input
                    type="number"
                    value={currentItem.mrp || ""}
                    onChange={(e) =>
                      setCurrentItem({
                        ...currentItem,
                        mrp: e.target.value === "" ? "" : Number(e.target.value),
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
                    mrp={currentItem.mrp}
                    unitPrice={currentItem.unitPrice}
                    onUnitPriceChange={(price) => setCurrentItem((prev) => ({ ...prev, unitPrice: price }))}
                    onKeyDown={handleKeyDown}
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
                        unitPrice: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    onKeyDown={handleKeyDown}
                    placeholder="0.00"
                    disabled={!currentItem.productId}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Discount %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={currentItem.discountPercent || ""}
                    onChange={(e) =>
                      setCurrentItem({
                        ...currentItem,
                        discountPercent: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    onKeyDown={handleKeyDown}
                    placeholder="0"
                    disabled={!currentItem.productId}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Total</Label>
                  <Input
                    value={(
                      safeUnitPrice * safeQuantity -
                      currentDiscountAmt
                    ).toFixed(2)}
                    disabled
                    className="font-bold bg-muted"
                  />
                </div>
              </div>

              {/* Add Button */}
              <div className="flex gap-2">
                {editingItemId && (
                  <Button variant="outline" onClick={handleCancelEdit}>
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </Button>
                )}
                <Button
                  onClick={handleAddItem}
                  className="flex-1 bg-orange-600 hover:bg-orange-700"
                  variant="default"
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
                      Add to Bill
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
          )}

          {/* 3. Items Table */}
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
              <CardDescription>{items.length} item(s) added</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-center w-20">Qty</TableHead>
                      <TableHead className="text-center w-20">Free</TableHead>
                      <TableHead className="text-right w-24">
                        Unit Price
                      </TableHead>
                      <TableHead className="text-center w-20">Disc%</TableHead>
                      <TableHead className="text-right w-28">Total</TableHead>
                      <TableHead className="w-16"></TableHead>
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
                      items.map((item, idx) => (
                        <TableRow key={item.id} className={editingItemId === item.id ? "bg-orange-50" : ""}>
                          <TableCell>{idx + 1}</TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {item.productName}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {item.sku}
                            </div>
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
                            <div className="flex gap-1 justify-end">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => handleEditItem(item)}
                                disabled={editingItemId !== null}
                              >
                                <Edit className="w-4 h-4 text-blue-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => handleRemoveItem(item.id)}
                                disabled={editingItemId !== null}
                              >
                                <Trash2 className="w-4 h-4 text-destructive" />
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

          {/* Images & Attachments with Mobile Upload sharing */}
          <DocumentAttachments
            entityType="invoice"
            entityId={tempInvoiceId}
            title="Images & Attachments"
            allowUpload={true}
            pollInterval={5000}
            showMobileUpload={true}
            onShareLink={handleShareTempLink}
          />
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-1">
          <Card className="sticky top-6">
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Customer:</span>
                  <span className="font-medium">
                    {customers.find((c) => c.id === customerId)?.name || "-"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bill By:</span>
                  <span className="font-medium">
                    {currentUser?.name || "-"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Date:</span>
                  <span className="font-medium">{invoiceDate}</span>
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
                <div className="space-y-2">
                  <Label className="text-xs">Extra Discount %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={extraDiscount}
                    onChange={(e) => setExtraDiscount(Number(e.target.value))}
                  />
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Extra Discount:</span>
                  <span className="text-destructive">
                    - LKR {extraDiscountAmount.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="border-t pt-4">
                <div className="flex justify-between items-center">
                  <span className="text-lg font-bold">Grand Total:</span>
                  <span className="text-2xl font-bold text-orange-700">
                    LKR {grandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="border-t pt-4 bg-red-50/50 dark:bg-red-950/20 p-3.5 rounded-lg border border-red-200/60 mt-4">
                <div className="flex gap-2.5 items-start">
                  <Checkbox
                    id="incorrect-checkbox"
                    checked={isIncorrect}
                    onCheckedChange={(checked) => setIsIncorrect(!!checked)}
                    className="data-[state=checked]:bg-red-600 data-[state=checked]:border-red-600 border-red-300 mt-1 cursor-pointer"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="incorrect-checkbox" className="text-sm font-semibold text-red-950 dark:text-red-300 leading-tight block cursor-pointer select-none">
                      Mark Incorrect (Mistake)
                    </Label>
                    <p className="text-[11px] text-red-700/80 dark:text-red-400/80 leading-normal">
                      Check this if there is a mistake in this invoice's manual entries.
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t pt-4 space-y-3 mt-4">
                <Button
                  onClick={() => handleSaveAction("save")}
                  disabled={items.length === 0 || loading || isCustomerBlocked}
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white font-medium"
                >
                  {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Save Invoice
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => handleSaveAction("print")}
                    disabled={items.length === 0 || loading || isCustomerBlocked}
                    className="w-full text-xs"
                  >
                    {loading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Printer className="w-3 h-3 mr-1" />}
                    Save & Print
                  </Button>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => handleSaveAction("download")}
                    disabled={items.length === 0 || loading || isCustomerBlocked}
                    className="w-full text-xs"
                  >
                    {loading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Download className="w-3 h-3 mr-1" />}
                    Save & PDF
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <CustomerDialogs
        isAddDialogOpen={isAddCustomerDialogOpen}
        setIsAddDialogOpen={setIsAddCustomerDialogOpen}
        formData={customerFormData}
        setFormData={setCustomerFormData}
        onSave={handleSaveCustomer}
        selectedCustomer={null}
        isDeleteDialogOpen={false}
        setIsDeleteDialogOpen={() => {}}
        onDeleteConfirm={() => {}}
      />

      <ProductDialogs
        isAddDialogOpen={isAddProductDialogOpen}
        setIsAddDialogOpen={setIsAddProductDialogOpen}
        formData={productFormData}
        setFormData={setProductFormData}
        onSave={handleSaveProduct}
        selectedProduct={null}
        isDeleteDialogOpen={false}
        setIsDeleteDialogOpen={() => {}}
        onDeleteConfirm={() => {}}
        categories={categories}
      />
    </div>
  );
}

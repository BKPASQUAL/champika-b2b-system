"use client";

import React, { useState, useEffect, useRef, use } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Plus, Trash2, Save, Loader2, Factory,
  RefreshCcw, X, Search, Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import { ProductDialogs } from "../../../products/_components/ProductDialogs";
import { ProductFormData } from "../../../products/types";
import { SupplierDialogs } from "../../../suppliers/_components/SupplierDialogs";
import { SupplierFormData } from "../../../suppliers/types";

interface Product {
  id: string; sku: string; companyCode?: string; name: string;
  sellingPrice: number; costPrice: number; mrp: number;
  stock: number; unitOfMeasure: string; supplier: string;
}
interface Supplier { id: string; name: string; }
interface PurchaseItem {
  id: string; productId: string; sku: string; productName: string;
  quantity: number; freeQuantity: number; unit: string;
  mrp: number; sellingPrice: number; unitPrice: number;
  discountPercent: number; discountAmount: number; finalPrice: number; total: number;
  // Own extra discount % (bills where items had different Cash / Additional %).
  // undefined = use the bill's Extra Discount %.
  extraPct?: number;
}

const parseNumber = (val: string | number) => {
  if (val === "" || val === undefined || val === null) return 0;
  return Number(val);
};

export default function EditOrangePurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [supplierCategories, setSupplierCategories] = useState<{ id: string; name: string }[]>([]);
  const [submittingProduct, setSubmittingProduct] = useState(false);

  const [formData, setFormData] = useState<ProductFormData>({
    sku: "", companyCode: "", name: "Orange ", category: "", subCategory: "",
    brand: "", subBrand: "", modelType: "", subModel: "", sizeSpec: "",
    supplier: "Orange (Orel Corporation)", stock: "0", minStock: "0",
    mrp: "", sellingPrice: "", costPrice: "", images: [], unitOfMeasure: "Pcs", isActive: true,
  });

  const [isAddSupplierDialogOpen, setIsAddSupplierDialogOpen] = useState(false);
  const [supplierFormData, setSupplierFormData] = useState<SupplierFormData>({
    name: "", contactPerson: "", email: "", phone: "", address: "",
    category: "", status: "Active", duePayment: 0, businessId: BUSINESS_IDS.ORANGE_AGENCY,
  });
  const [submittingSupplier, setSubmittingSupplier] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split("T")[0]);
  const [arrivalDate, setArrivalDate] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [extraDiscountPercent, setExtraDiscountPercent] = useState<number | string>("");
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const qtyInputRef = useRef<HTMLInputElement>(null);

  const [currentItem, setCurrentItem] = useState<{
    productId: string; sku: string; quantity: number | string; freeQuantity: number | string;
    mrp: number; sellingPrice: number; unitPrice: number | string;
    discountPercent: number | string; unit: string;
  }>({ productId: "", sku: "", quantity: "", freeQuantity: "", mrp: 0, sellingPrice: 0, unitPrice: "", discountPercent: "", unit: "" });

  const loadData = async () => {
    setLoadingData(true);
    try {
      const [prodRes, supRes, catRes, supCatRes, purchaseRes] = await Promise.all([
        fetch("/api/products?active=true"),
        fetch(`/api/suppliers?businessId=${BUSINESS_IDS.ORANGE_AGENCY}`),
        fetch("/api/settings/categories?type=category"),
        fetch("/api/settings/categories?type=supplier"),
        fetch(`/api/purchases/${id}`),
      ]);

      if (catRes.ok) setCategories(await catRes.json());
      if (supCatRes.ok) setSupplierCategories(await supCatRes.json());

      if (prodRes.ok) {
        const all: Product[] = await prodRes.json();
        setProducts(all.filter((p) => p.supplier?.toLowerCase().includes("orange")));
      }
      if (supRes.ok) setSuppliers(await supRes.json());

      if (purchaseRes.ok) {
        const purchase = await purchaseRes.json();
        setSupplierId(purchase.supplierId);
        setPurchaseDate(purchase.purchaseDate?.split("T")[0] || new Date().toISOString().split("T")[0]);
        setArrivalDate(purchase.arrivalDate?.split("T")[0] || "");
        setInvoiceNumber(purchase.invoiceNo === "-" ? "" : purchase.invoiceNo || "");

        const gross = purchase.totalAmount + purchase.extraDiscount;
        const pct = gross > 0 ? (purchase.extraDiscount / gross) * 100 : 0;
        setExtraDiscountPercent(pct > 0 ? parseFloat(pct.toFixed(4)) : "");

        // Each line's extra discount % from its saved actual cost
        const linePct = (item: any): number | null => {
          const total = Number(item.totalCost) || 0;
          const units = (item.quantity || 0) + (item.freeQuantity || 0);
          if (total <= 0 || item.actualUnitCost == null) return null;
          return Math.max(0, (1 - (Number(item.actualUnitCost) * units) / total) * 100);
        };
        const pcts = purchase.items.map(linePct).filter((p: number | null): p is number => p !== null);
        // Lines differ → keep each line's own % so saving does not even them out
        const mixed = pcts.length > 1 && Math.max(...pcts) - Math.min(...pcts) > 0.05;

        setItems(purchase.items.map((item: any) => {
          const qty = item.quantity;
          const unitPrice = item.unitCost;
          const discPct = item.discountPercent || 0;
          const discAmt = item.discount || 0;
          const finalPrice = unitPrice - discAmt / (qty || 1);
          return {
            id: item.id, productId: item.productId, sku: item.sku,
            productName: item.productName, quantity: qty,
            freeQuantity: item.freeQuantity || 0, unit: item.unit,
            mrp: item.mrp || 0, sellingPrice: item.sellingPrice || 0,
            unitPrice, discountPercent: discPct, discountAmount: discAmt,
            finalPrice, total: item.totalCost,
            extraPct: mixed ? (() => { const p = linePct(item); return p === null ? undefined : parseFloat(p.toFixed(4)); })() : undefined,
          };
        }));
      } else {
        toast.error("Failed to load purchase");
        router.push("/dashboard/office/orange/purchases");
      }
    } catch {
      toast.error("Failed to load data");
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => { loadData(); }, [id]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setIsDropdownOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.shiftKey && (e.key === "f" || e.key === "F")) { e.preventDefault(); searchInputRef.current?.focus({ preventScroll: true }); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const filteredProducts = products.filter((p) => {
    if (!searchTerm) return true;
    const words = searchTerm.toLowerCase().trim().split(/\s+/);
    return words.every((w) =>
      (p.name?.toLowerCase() || "").includes(w) ||
      (p.sku?.toLowerCase() || "").includes(w) ||
      (p.companyCode?.toLowerCase() || "").includes(w)
    );
  });

  const handleProductSelect = (product: Product) => {
    setCurrentItem({ ...currentItem, productId: product.id, sku: product.sku, mrp: product.mrp || 0, sellingPrice: product.sellingPrice || 0, unitPrice: product.costPrice > 0 ? product.costPrice : "", discountPercent: "", freeQuantity: "", quantity: "", unit: product.unitOfMeasure || "Pcs" });
    setSearchTerm(product.name);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    setTimeout(() => qtyInputRef.current?.focus({ preventScroll: true }), 100);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen) { if (e.key === "ArrowDown" || e.key === "Enter") setIsDropdownOpen(true); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlightedIndex((p) => { const n = p < filteredProducts.length - 1 ? p + 1 : p; itemRefs.current[n]?.scrollIntoView({ behavior: "smooth", block: "nearest" }); return n; }); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightedIndex((p) => { const n = p > 0 ? p - 1 : p; itemRefs.current[n]?.scrollIntoView({ behavior: "smooth", block: "nearest" }); return n; }); }
    else if (e.key === "Enter") { e.preventDefault(); if (highlightedIndex >= 0 && highlightedIndex < filteredProducts.length) handleProductSelect(filteredProducts[highlightedIndex]); }
    else if (e.key === "Escape") setIsDropdownOpen(false);
  };

  const handleAddItem = () => {
    const qty = parseNumber(currentItem.quantity);
    const unitPrice = parseNumber(currentItem.unitPrice);
    if (!currentItem.productId || qty <= 0) return toast.error("Please enter a valid quantity");
    if (unitPrice < 0) return toast.error("Invalid Cost Price");

    const product = products.find((p) => p.id === currentItem.productId);
    if (!product) return;

    const discountPct = parseNumber(currentItem.discountPercent);
    const freeQty = parseNumber(currentItem.freeQuantity);
    const unitDiscountAmount = (unitPrice * discountPct) / 100;
    const netUnitPrice = unitPrice - unitDiscountAmount;
    const total = netUnitPrice * qty;
    const totalDiscountAmount = unitDiscountAmount * qty;

    const newItem: PurchaseItem = {
      id: Date.now().toString(), productId: currentItem.productId, sku: product.sku,
      productName: product.name, quantity: qty, freeQuantity: freeQty, unit: currentItem.unit,
      mrp: currentItem.mrp, sellingPrice: currentItem.sellingPrice, unitPrice,
      discountPercent: discountPct, discountAmount: totalDiscountAmount, finalPrice: netUnitPrice, total,
    };

    if (editingItemId) {
      setItems(items.map((i) => i.id === editingItemId ? { ...newItem, id: editingItemId, extraPct: i.extraPct } : i));
      setEditingItemId(null);
    } else {
      setItems([...items, newItem]);
    }
    setCurrentItem({ productId: "", sku: "", quantity: "", freeQuantity: "", mrp: 0, sellingPrice: 0, unitPrice: "", discountPercent: "", unit: "" });
    setSearchTerm("");
  };

  const handleRemoveItem = (itemId: string) => {
    setItems(items.filter((item) => item.id !== itemId));
    if (editingItemId === itemId) { setEditingItemId(null); setCurrentItem({ productId: "", sku: "", quantity: "", freeQuantity: "", mrp: 0, sellingPrice: 0, unitPrice: "", discountPercent: "", unit: "" }); setSearchTerm(""); }
  };

  const addItemsRef = useRef<HTMLDivElement>(null);

  const handleEditItem = (item: PurchaseItem) => {
    setCurrentItem({ productId: item.productId, sku: item.sku, quantity: item.quantity, freeQuantity: item.freeQuantity, mrp: item.mrp, sellingPrice: item.sellingPrice, unitPrice: item.unitPrice, discountPercent: item.discountPercent, unit: item.unit });
    setSearchTerm(item.productName);
    setIsDropdownOpen(false);
    setEditingItemId(item.id);
    setTimeout(() => {
      addItemsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      qtyInputRef.current?.focus({ preventScroll: true });
    }, 50);
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    setCurrentItem({ productId: "", sku: "", quantity: "", freeQuantity: "", mrp: 0, sellingPrice: 0, unitPrice: "", discountPercent: "", unit: "" });
    setSearchTerm("");
  };

  const totalGross = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const totalLineDiscount = items.reduce((s, i) => s + i.discountAmount, 0);
  const subtotal = totalGross - totalLineDiscount;
  const lineExtraPct = (i: PurchaseItem) => i.extraPct ?? parseNumber(extraDiscountPercent);
  const extraDiscountAmount = items.reduce((s, i) => s + (i.total * lineExtraPct(i)) / 100, 0);
  const hasLinePct = items.some((i) => i.extraPct !== undefined);
  const finalTotal = subtotal - extraDiscountAmount;

  const currentLineDiscountAmount = ((parseNumber(currentItem.unitPrice) * parseNumber(currentItem.discountPercent)) / 100) * parseNumber(currentItem.quantity);

  const handleSavePurchase = async () => {
    if (items.length === 0) return toast.error("Add at least one item");
    if (!supplierId) return toast.error("Select a supplier");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/purchases/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: supplierId, purchase_date: purchaseDate,
          arrival_date: arrivalDate || "", invoice_number: invoiceNumber || "",
          total_amount: finalTotal, extra_discount: extraDiscountAmount,
          extra_discount_percent: parseNumber(extraDiscountPercent),
          items: items.map((i) => {
            if (i.extraPct === undefined) return i;
            const units = i.quantity + (i.freeQuantity || 0);
            return { ...i, actualUnitCost: units > 0 ? (i.total * (1 - i.extraPct / 100)) / units : i.finalPrice };
          }),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update purchase");
      toast.success("Bill Updated Successfully!");
      router.push(`/dashboard/office/orange/purchases/${id}`);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProduct = async () => {
    if (!formData.name || !formData.category) return toast.error("Please fill required fields (Name, Category)");
    setSubmittingProduct(true);
    try {
      const res = await fetch("/api/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...formData, supplier: suppliers.find((s) => s.id === supplierId)?.name || "Orange (Orel Corporation)", stock: Number(formData.stock) || 0, minStock: Number(formData.minStock) || 0, mrp: Number(formData.mrp) || 0, sellingPrice: Number(formData.sellingPrice) || 0, costPrice: Number(formData.costPrice) || 0 }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Operation failed");
      toast.success("Product created!"); setIsAddDialogOpen(false); await loadData();
    } catch (error: any) { toast.error(error.message); } finally { setSubmittingProduct(false); }
  };

  const handleCreateSupplier = async () => {
    if (!supplierFormData.name || !supplierFormData.contactPerson || !supplierFormData.phone) return toast.error("Please fill required fields");
    setSubmittingSupplier(true);
    try {
      const res = await fetch("/api/suppliers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...supplierFormData, businessId: BUSINESS_IDS.ORANGE_AGENCY }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create supplier");
      toast.success("Supplier created!"); setIsAddSupplierDialogOpen(false); await loadData();
    } catch (error: any) { toast.error(error.message); } finally { setSubmittingSupplier(false); }
  };

  if (loadingData) return <div className="flex justify-center items-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4 mx-auto pb-10">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/dashboard/office/orange/purchases/${id}`)}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight text-orange-900">Edit Bill</h1>
          <p className="text-muted-foreground mt-1">Update supplier bill for Orange Agency</p>
        </div>
        <Button onClick={handleSavePurchase} disabled={items.length === 0 || submitting} className="bg-orange-600 hover:bg-orange-700">
          {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Update Bill
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          {/* Bill Details */}
          <Card className="border-orange-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Factory className="w-4 h-4 text-orange-600" /> Bill Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Supplier</Label>
                    <Button variant="ghost" size="sm" className="h-auto p-0 text-xs text-orange-600 hover:text-orange-700 hover:bg-transparent" onClick={() => setIsAddSupplierDialogOpen(true)}>
                      <Plus className="w-3 h-3 mr-1" /> New
                    </Button>
                  </div>
                  <Select value={supplierId || ""} onValueChange={setSupplierId}>
                    <SelectTrigger><SelectValue placeholder="Select Supplier" /></SelectTrigger>
                    <SelectContent>
                      {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Bill Date</Label>
                  <Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Invoice Number</Label>
                  <Input placeholder="Enter Invoice No" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Arrival Date</Label>
                  <Input type="date" value={arrivalDate} onChange={(e) => setArrivalDate(e.target.value)} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Add Items */}
          <Card ref={addItemsRef}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Add Items</CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsAddDialogOpen(true)} className="text-xs border-dashed border-orange-300 text-orange-600 hover:bg-orange-50">
                  <Plus className="w-3 h-3 mr-1" /> New Item
                </Button>
                <Button variant="ghost" size="sm" onClick={loadData} className="text-xs">
                  <RefreshCcw className="w-3 h-3 mr-1" /> Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="w-full relative" ref={dropdownRef}>
                  <Label className="mb-2 block">
                    Product Search ({products.length} Orange products) — <span className="text-xs text-muted-foreground">Shift+F to focus</span>
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input ref={searchInputRef} placeholder="Type product name or SKU..." className="pl-8" value={searchTerm}
                      onChange={(e) => { setSearchTerm(e.target.value); setIsDropdownOpen(true); setHighlightedIndex(-1); }}
                      onFocus={() => setIsDropdownOpen(true)} onKeyDown={handleSearchKeyDown} />
                    {searchTerm && (
                      <button onClick={() => { setSearchTerm(""); setCurrentItem((p) => ({ ...p, productId: "" })); setHighlightedIndex(-1); }} className="absolute right-2 top-2.5 text-muted-foreground hover:text-black">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {isDropdownOpen && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-lg max-h-60 overflow-y-auto">
                      {filteredProducts.length === 0 ? (
                        <div className="p-3 text-sm text-center text-gray-500">No products found</div>
                      ) : (
                        filteredProducts.map((product, index) => (
                          <div key={product.id} ref={(el) => { itemRefs.current[index] = el; }}
                            className={`p-2 cursor-pointer border-b border-gray-50 last:border-0 ${highlightedIndex === index ? "bg-orange-100" : "hover:bg-orange-50"}`}
                            onMouseEnter={() => setHighlightedIndex(index)} onClick={() => handleProductSelect(product)}>
                            <div className="font-medium text-sm border-b border-gray-100 pb-1 mb-1">{product.name}</div>
                            <div className="text-xs text-gray-600 grid grid-cols-2 gap-1 font-medium">
                              <div><span className="text-gray-400 font-normal">Item Code:</span> {product.sku}</div>
                              {product.companyCode && <div><span className="text-gray-400 font-normal">Company Code:</span> <span className="text-blue-600">{product.companyCode}</span></div>}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 items-end">
                  <div><Label className="mb-2 block text-xs">Item Code</Label><Input value={currentItem.sku || ""} disabled className="h-9 bg-muted text-xs" /></div>
                  <div><Label className="mb-2 block text-xs">Unit</Label><Input value={currentItem.unit || ""} disabled className="h-9 bg-muted text-xs" /></div>
                  <div><Label className="mb-2 block text-xs">Quantity</Label>
                    <Input ref={qtyInputRef} type="number" min="1" value={currentItem.quantity}
                      onChange={(e) => setCurrentItem({ ...currentItem, quantity: e.target.value === "" ? "" : parseInt(e.target.value) })}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddItem())} className="h-9 text-xs" />
                  </div>
                  <div><Label className="mb-2 block text-xs text-green-600">Free Qty</Label>
                    <Input type="number" min="0" value={currentItem.freeQuantity}
                      onChange={(e) => setCurrentItem({ ...currentItem, freeQuantity: e.target.value === "" ? "" : parseInt(e.target.value) })}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddItem())} className="h-9 border-green-200 text-xs" />
                  </div>
                  <div><Label className="mb-2 block text-xs font-semibold text-blue-600">Cost Price</Label>
                    <Input type="number" min="0" step="0.01" value={currentItem.unitPrice}
                      onChange={(e) => setCurrentItem({ ...currentItem, unitPrice: e.target.value === "" ? "" : parseFloat(e.target.value) })}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddItem())} className="h-9 border-blue-200 text-xs" />
                  </div>
                  <div><Label className="mb-2 block text-xs">Disc %</Label>
                    <Input type="number" min="0" max="100" step="0.01" value={currentItem.discountPercent}
                      onChange={(e) => setCurrentItem({ ...currentItem, discountPercent: e.target.value === "" ? "" : parseFloat(e.target.value) })}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddItem())} className="h-9 text-xs" />
                  </div>
                  <div><Label className="mb-2 block text-xs text-muted-foreground">Disc Amt</Label>
                    <Input value={currentLineDiscountAmount > 0 ? currentLineDiscountAmount.toFixed(2) : ""} disabled className="h-9 bg-muted text-xs" placeholder="0.00" />
                  </div>
                  <div><Label className="mb-2 block text-xs">Selling Price</Label>
                    <Input type="number" min="0" step="0.01" value={currentItem.sellingPrice || ""}
                      onChange={(e) => setCurrentItem({ ...currentItem, sellingPrice: parseFloat(e.target.value) || 0 })} className="h-9 text-xs" />
                  </div>
                  <div>
                    <Label className="mb-2 block text-xs opacity-0">Add</Label>
                    <Button onClick={handleAddItem} className="w-full h-9 bg-orange-600 hover:bg-orange-700" disabled={!currentItem.productId}>
                      {editingItemId ? <><Pencil className="w-3.5 h-3.5 mr-1" /> Update</> : <><Plus className="w-4 h-4 mr-1" /> Add</>}
                    </Button>
                  </div>
                  {editingItemId && (
                    <div>
                      <Label className="mb-2 block text-xs opacity-0">Cancel</Label>
                      <Button variant="outline" className="w-full h-9 text-xs" onClick={handleCancelEdit}>
                        <X className="w-3.5 h-3.5 mr-1" /> Cancel
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Items Table */}
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-orange-50/50">
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Free</TableHead>
                    <TableHead className="text-right">Disc</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    {hasLinePct && (
                      <TableHead className="text-right text-amber-700" title="This item's own Cash + Additional discount %">
                        Extra %
                      </TableHead>
                    )}
                    <TableHead className="w-[60px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow><TableCell colSpan={hasLinePct ? 8 : 7} className="text-center py-8 text-muted-foreground">No items added</TableCell></TableRow>
                  ) : (
                    items.map((item) => (
                      <TableRow key={item.id} className={editingItemId === item.id ? "bg-amber-50 border-l-2 border-l-amber-400" : ""}>
                        <TableCell><div className="font-medium">{item.productName}</div><div className="text-xs text-muted-foreground">{item.sku}</div></TableCell>
                        <TableCell className="text-right">{item.unitPrice}</TableCell>
                        <TableCell className="text-right">{item.quantity}</TableCell>
                        <TableCell className="text-right text-green-600">{item.freeQuantity || "-"}</TableCell>
                        <TableCell className="text-right text-red-500">{item.discountAmount > 0 ? item.discountAmount.toFixed(2) : "-"}</TableCell>
                        <TableCell className="text-right font-bold">{item.total.toLocaleString()}</TableCell>
                        {hasLinePct && (
                          <TableCell className="text-right">
                            <Input type="number" min="0" max="100" step="0.01"
                              value={item.extraPct ?? ""}
                              placeholder={String(parseNumber(extraDiscountPercent))}
                              title="Empty = bill Extra Discount %"
                              onChange={(e) => {
                                const v = e.target.value === "" ? undefined : parseFloat(e.target.value);
                                setItems((prev) => prev.map((x) => x.id === item.id ? { ...x, extraPct: v } : x));
                              }}
                              className="h-7 w-20 ml-auto text-right text-xs" />
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon-sm" onClick={() => handleEditItem(item)} className="hover:bg-amber-100 hover:text-amber-700"><Pencil className="w-3.5 h-3.5" /></Button>
                            <Button variant="ghost" size="icon-sm" onClick={() => handleRemoveItem(item.id)}><Trash2 className="w-3.5 h-3.5 text-red-500" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Summary */}
        <div className="lg:col-span-1">
          <Card className="sticky top-6 border-orange-200 shadow-md">
            <CardHeader className="bg-orange-50/30 pb-4">
              <CardTitle className="text-lg">Bill Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Supplier:</span><span className="font-medium">{suppliers.find((s) => s.id === supplierId)?.name || "None"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Date:</span><span className="font-medium">{new Date(purchaseDate).toLocaleDateString()}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Invoice #:</span><span className="font-medium">{invoiceNumber || "-"}</span></div>
              </div>
              <div className="border-t pt-4 space-y-3">
                <div className="flex justify-between text-sm font-medium border-t border-dashed pt-2">
                  <span>Subtotal:</span><span>LKR {subtotal.toLocaleString()}</span>
                </div>
                <div className="space-y-2 bg-orange-50 p-3 rounded-md border border-orange-100">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-orange-800">{hasLinePct ? "Extra Discount % (new items)" : "Extra Discount (%)"}</Label>
                    <Input type="number" min="0" max="100" value={extraDiscountPercent}
                      onChange={(e) => setExtraDiscountPercent(e.target.value === "" ? "" : parseFloat(e.target.value))}
                      placeholder="0%" className="h-7 w-20 text-right text-xs bg-white" />
                  </div>
                  {extraDiscountAmount > 0 && (
                    <div className="flex justify-between text-xs text-orange-600 font-medium">
                      <span>Amount:</span><span>- LKR {extraDiscountAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  )}
                </div>
                <div className="flex justify-between items-center pt-4 border-t-2 border-orange-100 mt-2">
                  <span className="font-bold text-lg">Net Payable:</span>
                  <span className="text-2xl font-bold text-orange-600">LKR {Math.max(0, finalTotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
              <Button onClick={handleSavePurchase} className="w-full bg-orange-600 hover:bg-orange-700 mt-4" size="lg" disabled={items.length === 0 || submitting}>
                {submitting ? "Updating..." : <><Save className="w-4 h-4 mr-2" /> Update Bill</>}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <ProductDialogs isAddDialogOpen={isAddDialogOpen} setIsAddDialogOpen={setIsAddDialogOpen} formData={formData} setFormData={setFormData} onSave={handleCreateProduct} selectedProduct={null} isDeleteDialogOpen={false} setIsDeleteDialogOpen={() => {}} onDeleteConfirm={async () => {}} categories={categories} />
      <SupplierDialogs isAddDialogOpen={isAddSupplierDialogOpen} setIsAddDialogOpen={setIsAddSupplierDialogOpen} formData={supplierFormData} setFormData={setSupplierFormData} onSave={handleCreateSupplier} selectedSupplier={null} categoryOptions={supplierCategories} isDeleteDialogOpen={false} setIsDeleteDialogOpen={() => {}} onDeleteConfirm={() => {}} />
    </div>
  );
}

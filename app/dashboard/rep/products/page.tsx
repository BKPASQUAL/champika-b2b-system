"use client";

import { smartScore } from "@/lib/smart-search";
import React, { useState, useEffect } from "react";
import {
  Search,
  Filter,
  Plus,
  Package,
  ImageIcon,
  Layers,
  Box,
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  ShoppingCart,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { getAgencySupplierKeyword } from "@/app/config/business-constants";

// --- Types ---
interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  brand?: string;
  sellingPrice: number;
  stock: number;
  minStock: number;
  unitOfMeasure: string;
  images: string[];
  supplier?: string;
}

const FIXED_SUPPLIERS = [
  { id: "orange-orel", name: "Orange (Orel Corporation)" },
  { id: "sierra-cables", name: "Sierra Cables" },
  { id: "wireman", name: "Wireman" }
];

const getSupplierCleanName = (name?: string | null) => {
  if (!name) return "General";
  const s = name.toLowerCase();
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

const NUMBER_WORDS: Record<string, string> = {
  "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
  "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine",
  "10": "ten", "11": "eleven", "12": "twelve", "13": "thirteen",
  "14": "fourteen", "15": "fifteen", "16": "sixteen", "17": "seventeen",
  "18": "eighteen", "19": "nineteen", "20": "twenty", "24": "twenty four",
  "30": "thirty", "40": "forty", "50": "fifty", "100": "hundred",
};
const WORD_NUMBERS: Record<string, string> = Object.fromEntries(
  Object.entries(NUMBER_WORDS).map(([n, w]) => [w, n])
);
function getSearchTerms(query: string): string[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const terms = new Set<string>([q]);
  if (NUMBER_WORDS[q]) terms.add(NUMBER_WORDS[q]);
  if (WORD_NUMBERS[q]) terms.add(WORD_NUMBERS[q]);
  Object.entries(NUMBER_WORDS).forEach(([num, word]) => {
    if (word.includes(q)) { terms.add(word); terms.add(num); }
  });
  Object.entries(NUMBER_WORDS).forEach(([num, word]) => {
    if (num.startsWith(q)) { terms.add(num); terms.add(word); }
  });
  return Array.from(terms);
}

export default function RepProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");

  // --- Preview Modal State ---
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const [productsRes, suppliersRes, settingSuppliersRes] = await Promise.all([
          fetch("/api/products"),
          fetch("/api/suppliers").catch(() => null),
          fetch("/api/settings/categories?type=supplier").catch(() => null),
        ]);
        if (!productsRes.ok) throw new Error("Failed to load products");
        const data = await productsRes.json();
        const suppliersData = suppliersRes && suppliersRes.ok ? await suppliersRes.json() : [];
        const settingSuppliersData = settingSuppliersRes && settingSuppliersRes.ok ? await settingSuppliersRes.json() : [];

        // Orange / Sierra reps only see their own agency's products
        const agencyKeyword = getAgencySupplierKeyword(getUserBusinessContext()?.businessId);
        const b2bData = data.filter(
          (p: any) =>
            p.subCategory !== "Retail Exclusive" &&
            !p.retailOnly &&
            (!agencyKeyword || (p.supplier || "").toLowerCase().includes(agencyKeyword))
        );
        setProducts(b2bData);
        setSuppliers([...suppliersData, ...settingSuppliersData]);
      } catch (error) {
        toast.error("Could not load product catalog");
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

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
    const agencyKeyword = getAgencySupplierKeyword(getUserBusinessContext()?.businessId);
    if (agencyKeyword) {
      return [];
    }
    return cleaned;
  }, [suppliers]);

  // --- Filters ---
  const uniqueCategories = [
    "all",
    ...Array.from(new Set(products.map((p) => p.category))),
  ];

  const filteredProducts = products.filter((product) => {
    const searchTerms = getSearchTerms(searchQuery);
    const haystack = [
      product.name, product.sku, product.category,
      product.brand ?? "", product.supplier ?? "",
    ].join(" ").toLowerCase();
    const matchesSearch =
      searchQuery.trim() === "" ||
      (searchTerms.some((term) => haystack.includes(term)) || smartScore(searchQuery, haystack) > 0);

    const matchesCategory =
      categoryFilter === "all" || product.category === categoryFilter;

    const matchesSupplier =
      supplierFilter === "all" ||
      (!!product.supplier && getSupplierCleanName(product.supplier) === supplierFilter);

    return matchesSearch && matchesCategory && matchesSupplier;
  });

  // --- Helpers ---
  const getStockStatus = (stock: number, min: number) => {
    if (stock === 0)
      return { label: "Out", color: "text-red-600 bg-red-50 border-red-100" };
    if (stock <= min)
      return {
        label: "Low",
        color: "text-amber-600 bg-amber-50 border-amber-100",
      };
    return {
      label: "In Stock",
      color: "text-green-600 bg-green-50 border-green-100",
    };
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("en-LK", {
      style: "currency",
      currency: "LKR",
      minimumFractionDigits: 0,
    }).format(val);

  // --- Preview Handlers ---
  const openPreview = (product: Product) => {
    setPreviewProduct(product);
    setCurrentImageIndex(0);
  };

  const closePreview = () => {
    setPreviewProduct(null);
  };

  const nextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (previewProduct && previewProduct.images.length > 1) {
      setCurrentImageIndex((prev) =>
        prev === previewProduct.images.length - 1 ? 0 : prev + 1
      );
    }
  };

  const prevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (previewProduct && previewProduct.images.length > 1) {
      setCurrentImageIndex((prev) =>
        prev === 0 ? previewProduct.images.length - 1 : prev - 1
      );
    }
  };

  const nextProduct = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!previewProduct) return;
    const currentIndex = filteredProducts.findIndex(
      (p) => p.id === previewProduct.id
    );
    const nextIndex =
      currentIndex === filteredProducts.length - 1 ? 0 : currentIndex + 1;
    setPreviewProduct(filteredProducts[nextIndex]);
    setCurrentImageIndex(0);
  };

  const prevProduct = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!previewProduct) return;
    const currentIndex = filteredProducts.findIndex(
      (p) => p.id === previewProduct.id
    );
    const prevIndex =
      currentIndex === 0 ? filteredProducts.length - 1 : currentIndex - 1;
    setPreviewProduct(filteredProducts[prevIndex]);
    setCurrentImageIndex(0);
  };

  const handleDownloadImage = async () => {
    if (!previewProduct || !previewProduct.images[currentImageIndex]) return;

    const imageUrl = previewProduct.images[currentImageIndex];
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${previewProduct.name.replace(/\s+/g, "_")}_${
        currentImageIndex + 1
      }.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("Image downloaded");
    } catch (error) {
      console.error("Download failed:", error);
      toast.error("Failed to download image");
      window.open(imageUrl, "_blank");
    }
  };

  const handleAddToCart = (product: Product) => {
    if (product.stock === 0) return;
    toast.success(`Added ${product.name} to order`);
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Header & Filters */}
      <div className="sticky top-0 z-20 bg-gray-50/95 backdrop-blur supports-[backdrop-filter]:bg-gray-50/60 -mx-4 px-4 sm:mx-0 sm:px-0 mb-4 border-b border-gray-200 sm:border-0">
        <div className="flex flex-col gap-3 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-gray-900 flex items-center gap-2">
                <Box className="h-5 w-5 text-blue-600" />
                Catalog
              </h1>
            </div>

            <div className="flex flex-row gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  className="pl-8 h-9 text-sm bg-white border-gray-200 shadow-sm"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[140px] h-9 text-xs bg-white border-gray-200 shadow-sm">
                  <div className="flex items-center gap-2 text-muted-foreground truncate">
                    <Filter className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {categoryFilter === "all" ? "Category" : categoryFilter}
                    </span>
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {uniqueCategories.map((cat) => (
                    <SelectItem
                      key={cat}
                      value={cat}
                      className="capitalize text-xs"
                    >
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Supplier Horizontal Scroll Filter */}
          {combinedSuppliers.length > 0 && (
            <div className="flex flex-row flex-nowrap items-center overflow-x-auto gap-2 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              <Button
                type="button"
                variant={supplierFilter === "all" ? "default" : "outline"}
                size="sm"
                onClick={() => setSupplierFilter("all")}
                className={cn(
                  "h-8 text-xs font-semibold rounded-full shrink-0 transition-all duration-200",
                  supplierFilter === "all"
                    ? "bg-slate-900 text-white shadow-sm hover:bg-slate-800"
                    : "border-gray-200 text-gray-700 bg-white hover:bg-gray-50"
                )}
              >
                🌐 All Suppliers
              </Button>
              {combinedSuppliers.map((sup) => {
                const styles = getSupplierColorStyles(sup.name);
                const isSelected = supplierFilter === sup.name;
                return (
                  <Button
                    key={sup.id || sup.name}
                    type="button"
                    variant={isSelected ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSupplierFilter(sup.name)}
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
          )}
        </div>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3">
        {loading
          ? [...Array(12)].map((_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="aspect-square rounded-lg bg-gray-200 animate-pulse" />
                <div className="h-3 w-2/3 bg-gray-200 rounded animate-pulse" />
                <div className="h-3 w-1/2 bg-gray-200 rounded animate-pulse" />
              </div>
            ))
          : filteredProducts.map((product) => {
              const stockStatus = getStockStatus(
                product.stock,
                product.minStock
              );

              return (
                <div
                  key={product.id}
                  className="group flex flex-col gap-1.5 cursor-pointer bg-white p-2 rounded-lg border border-gray-100 hover:border-blue-200 hover:shadow-sm transition-all duration-200"
                  onClick={() => openPreview(product)}
                >
                  {/* Image Card Box */}
                  <div className="relative aspect-square w-full bg-gray-50 rounded-md overflow-hidden mb-1 border border-gray-100">
                    {/* Top Right: Stock Status Badge */}
                    <div className="absolute top-1 right-1 z-10">
                      <span
                        className={cn(
                          "text-[8px] font-bold px-1 py-0.5 rounded border uppercase tracking-wider bg-white/90 backdrop-blur-sm",
                          stockStatus.color
                        )}
                      >
                        {stockStatus.label}
                      </span>
                    </div>

                    {/* Center: Image */}
                    <div className="w-full h-full flex items-center justify-center bg-white">
                      {product.images && product.images.length > 0 ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="w-full h-full object-contain p-2 mix-blend-multiply transition-transform duration-300 group-hover:scale-110"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-gray-300">
                          <ImageIcon className="h-6 w-6 mb-1" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Details Footer */}
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider truncate leading-none">
                            {product.brand || product.category}
                          </p>
                          {product.supplier && (
                            <span className={cn(
                              "text-[8px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider",
                              getSupplierColorStyles(product.supplier).badge
                            )}>
                              {getSupplierCleanName(product.supplier)}
                            </span>
                          )}
                        </div>
                        <h3
                          className="text-[11px] font-medium text-gray-900 leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors"
                          title={product.name}
                        >
                          {product.name}
                        </h3>
                      </div>
                      <div>
                        {product.stock} {product.unitOfMeasure}
                      </div>
                    </div>

                    <div className="flex justify-between items-center mt-1 pt-1 border-t border-gray-50">
                      <span className="text-xs font-bold text-orange-600">
                        {formatCurrency(product.sellingPrice)}
                      </span>

                      <Button
                        size="icon"
                        className={cn(
                          "h-6 w-6 rounded-full shrink-0 transition-all shadow-sm",
                          product.stock === 0
                            ? "bg-gray-100 text-gray-300 hover:bg-gray-100 cursor-not-allowed"
                            : "bg-black text-white hover:bg-gray-800 hover:shadow-md"
                        )}
                        disabled={product.stock === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddToCart(product);
                        }}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
      </div>

      {/* Empty State */}
      {!loading && filteredProducts.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12 text-center border-2 border-dashed border-gray-200 rounded-xl bg-gray-50/50">
          <Package className="h-8 w-8 text-gray-300 mb-2" />
          <p className="text-sm text-muted-foreground">No products found.</p>
          <Button
            variant="link"
            className="text-xs h-auto p-0 mt-1"
            onClick={() => {
              setSearchQuery("");
              setCategoryFilter("all");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      {/* FULL SCREEN PREVIEW DIALOG */}
      {previewProduct && (
        <Dialog
          open={!!previewProduct}
          onOpenChange={(open) => !open && closePreview()}
        >
          <DialogContent className="max-w-md w-full p-0 overflow-hidden bg-white border-0 shadow-2xl rounded-xl gap-0 max-h-[90vh] flex flex-col outline-none">
            <VisuallyHidden>
              <DialogTitle>Product Preview: {previewProduct.name}</DialogTitle>
            </VisuallyHidden>

            {/* Close Button */}
            <div className="absolute top-3 right-3 z-50">
              <Button
                variant="ghost"
                size="icon"
                className="bg-white/90 hover:bg-white rounded-full backdrop-blur-md shadow-sm h-8 w-8"
                onClick={closePreview}
              >
                <X className="h-4 w-4 text-gray-700" />
              </Button>
            </div>

            {/* Content Container - Scrollable Vertical Layout */}
            <div className="flex flex-col overflow-y-auto">
              {/* Image Viewer (Top) */}
              <div className="relative bg-gray-50 flex items-center justify-center h-[420px] w-full border-b border-gray-100 shrink-0">
                {/* Product Navigation Arrows (Left/Right of Image) */}
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full shadow-md z-20 h-9 w-9 border border-gray-100"
                  onClick={prevProduct}
                  title="Previous Product"
                >
                  <ChevronLeft className="h-5 w-5 text-gray-700" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full shadow-md z-20 h-9 w-9 border border-gray-100"
                  onClick={nextProduct}
                  title="Next Product"
                >
                  <ChevronRight className="h-5 w-5 text-gray-700" />
                </Button>

                {/* Main Image Area */}
                <div className="w-full h-full flex items-center justify-center p-8 relative group">
                  {previewProduct.images && previewProduct.images.length > 0 ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewProduct.images[currentImageIndex]}
                        alt={previewProduct.name}
                        className="max-w-full max-h-full object-contain mix-blend-multiply"
                      />

                      {/* Multiple Images Navigation (Tap/Click zones could be implemented, using arrows for now if multiple) */}
                      {previewProduct.images.length > 1 && (
                        <>
                          {/* Internal Image Arrows - Hidden by default, visible on hover or always on mobile if needed
                               For cleanliness, using dots below is standard, but adding small inner arrows for clarity */}
                        </>
                      )}

                      {/* Dots Indicator for Images */}
                      {previewProduct.images.length > 1 && (
                        <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 pointer-events-auto z-10">
                          {previewProduct.images.map((_, idx) => (
                            <button
                              key={idx}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCurrentImageIndex(idx);
                              }}
                              className={cn(
                                "h-1.5 rounded-full transition-all shadow-sm",
                                currentImageIndex === idx
                                  ? "w-4 bg-black"
                                  : "w-1.5 bg-gray-300 hover:bg-gray-400"
                              )}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col items-center text-gray-300">
                      <ImageIcon className="h-16 w-16 mb-2 opacity-40" />
                      <span className="text-xs font-medium text-gray-400">
                        No Image
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Details Panel (Bottom) */}
              <div className="flex flex-col bg-white p-5 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge
                      variant="outline"
                      className="text-[10px] font-bold uppercase tracking-wider text-gray-500 border-gray-200 px-1.5 py-0"
                    >
                      {previewProduct.brand || previewProduct.category}
                    </Badge>
                    <div
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1",
                        previewProduct.stock === 0
                          ? "bg-red-50 text-red-700"
                          : previewProduct.stock <= previewProduct.minStock
                          ? "bg-amber-50 text-amber-700"
                          : "bg-green-50 text-green-700"
                      )}
                    >
                      {previewProduct.stock === 0 ? "OUT OF STOCK" : "IN STOCK"}
                    </div>
                  </div>

                  <h2 className="text-lg font-bold text-gray-900 leading-tight pt-1">
                    {previewProduct.name}
                  </h2>
                  <p className="text-xs text-gray-400 font-mono">
                    SKU: {previewProduct.sku}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-b border-gray-50 py-3">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">
                      Price
                    </p>
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-bold text-orange-600">
                        {formatCurrency(previewProduct.sellingPrice)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">
                      Available
                    </p>
                    <p className="text-sm font-medium text-gray-900">
                      {previewProduct.stock} Units
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <Button
                    variant="outline"
                    className="flex-1 border-gray-200 text-gray-600 hover:bg-gray-50 h-11"
                    onClick={handleDownloadImage}
                    disabled={
                      !previewProduct.images ||
                      previewProduct.images.length === 0
                    }
                  >
                    <Download className="h-4 w-4" />
                  </Button>

                  <Button
                    className="flex-[3] h-11 text-sm font-semibold bg-black hover:bg-gray-800 text-white shadow-lg active:scale-[0.98]"
                    disabled={previewProduct.stock === 0}
                    onClick={() => handleAddToCart(previewProduct)}
                  >
                    <ShoppingCart className="mr-2 h-4 w-4" />
                    Add to Order
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

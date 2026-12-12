"use client";

import { readSessionValue, writeSessionValue, useSessionScroll } from "@/hooks/useSessionState";
import { smartScore } from "@/lib/smart-search";
import React, { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

import { Product, SortField, SortOrder, ProductFormData } from "./types";
import {
  generateCostAndPriceReport,
  generatePriceListReport,
  exportProductsToExcel,
} from "./product-reports";
import { ProductStats } from "./_components/ProductStats";
import { ProductHeader } from "./_components/ProductHeader";
import { ProductFilters } from "./_components/ProductFilters";
import { ProductTable } from "./_components/ProductTable";
import { ProductDialogs } from "./_components/ProductDialogs";
import { ProductReportDialog } from "@/app/dashboard/office/distribution/products/_components/ProductReportDialog";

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

export default function ProductsPage() {
  const { data: products = [], loading: l1, refetch: refetchProducts } =
    useCachedFetch<Product[]>("/api/products", [], () =>
      toast.error("Failed to load product data")
    );
  const { data: categories = [], loading: l2, refetch: refetchCategories } =
    useCachedFetch<{ id: string; name: string; parent_id?: string }[]>(
      "/api/settings/categories?type=category",
      []
    );
  const { data: rawSuppliers = [], loading: l3, refetch: refetchSuppliers } =
    useCachedFetch<{ id: string; name: string }[]>("/api/suppliers", []);
  const { data: settingSuppliers = [], loading: l4, refetch: refetchSettingSuppliers } =
    useCachedFetch<{ id: string; name: string }[]>(
      "/api/settings/categories?type=supplier",
      []
    );

  const loading = l1 || l2 || l3 || l4;
  const FIXED_SUPPLIERS = [{ id: "orange-orel", name: "Orange (Orel Corporation)" }];

  const suppliers = useMemo(
    () =>
      [...FIXED_SUPPLIERS, ...rawSuppliers, ...settingSuppliers].filter(
        (v, i, a) => a.findIndex((t) => t.name === v.name) === i
      ),
    [rawSuppliers, settingSuppliers]
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [showCost, setShowCost] = useState(true);

  // Sorting & Pagination
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [currentPage, setCurrentPage] = useState(1);

  // Remember search / filters / sort / page for this tab, so opening a product and
  // pressing Back returns to the same results.
  const LIST_KEY = "admin-products-list";
  type ListState = {
    searchQuery: string; categoryFilter: string; supplierFilter: string; stockFilter: string;
    showCost: boolean; sortField: SortField; sortOrder: SortOrder; currentPage: number;
  };
  const [listRestored, setListRestored] = useState(false);
  const lastFilterKey = useRef(JSON.stringify(["", "all", "all", "all"]));
  const pageRootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readSessionValue<ListState>(LIST_KEY);
    if (saved) {
      lastFilterKey.current = JSON.stringify([saved.searchQuery, saved.categoryFilter, saved.supplierFilter, saved.stockFilter]);
      setSearchQuery(saved.searchQuery ?? "");
      setCategoryFilter(saved.categoryFilter ?? "all");
      setSupplierFilter(saved.supplierFilter ?? "all");
      setStockFilter(saved.stockFilter ?? "all");
      if (typeof saved.showCost === "boolean") setShowCost(saved.showCost);
      if (saved.sortField) setSortField(saved.sortField);
      if (saved.sortOrder) setSortOrder(saved.sortOrder);
      if (saved.currentPage > 0) setCurrentPage(saved.currentPage);
    }
    setListRestored(true);
  }, []);
  const itemsPerPage = 10;

  // Dialogs
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Form Data
  const [formData, setFormData] = useState<ProductFormData>({
    sku: "",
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
    costPrice: "",
    images: [],
    unitOfMeasure: "Pcs",
    isActive: true,
    retailOnly: false,
    trackSerial: false,
    retailPrice: "",
    companyCode: "",
  });

  const fetchData = useCallback(() => {
    refetchProducts();
    refetchCategories();
    refetchSuppliers();
    refetchSettingSuppliers();
  }, [refetchProducts, refetchCategories, refetchSuppliers, refetchSettingSuppliers]);

  // --- Filter Logic ---
  const filteredProducts = products.filter((product) => {
    const searchTerms = getSearchTerms(searchQuery);
    const haystack = [
      product.name, product.category, product.sku, product.supplier,
      product.brand ?? "", product.subCategory ?? "",
      product.modelType ?? "", product.productFamily ?? "", product.sizeSpec ?? "",
      product.companyCode ?? "",
    ].join(" ").toLowerCase();
    const matchesSearch =
      searchQuery.trim() === "" ||
      (searchTerms.some((term) => haystack.includes(term)) || smartScore(searchQuery, haystack) > 0);

    const matchesCategory =
      categoryFilter === "all" || product.category === categoryFilter;
    const matchesSupplier =
      supplierFilter === "all" || product.supplier === supplierFilter;

    let matchesStock = true;
    if (stockFilter === "out-of-stock") matchesStock = product.stock === 0;
    else if (stockFilter === "low")
      matchesStock = product.stock > 0 && product.stock < product.minStock;
    else if (stockFilter === "no-cost")
      matchesStock = !(Number(product.costPrice) > 0);
    else if (stockFilter === "in-stock")
      matchesStock = product.stock >= product.minStock;

    return matchesSearch && matchesCategory && matchesSupplier && matchesStock;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    let aValue: any = a[sortField];
    let bValue: any = b[sortField];
    if (typeof aValue === "string") {
      aValue = aValue.toLowerCase();
      bValue = bValue.toLowerCase();
    }
    if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
    if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(sortedProducts.length / itemsPerPage);
  const paginatedProducts = sortedProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Back to page 1 only when the user changes a filter (not when the saved list is restored)
  useEffect(() => {
    const key = JSON.stringify([searchQuery, categoryFilter, supplierFilter, stockFilter]);
    if (key === lastFilterKey.current) return;
    lastFilterKey.current = key;
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, supplierFilter, stockFilter]);

  useEffect(() => {
    if (!listRestored) return;
    writeSessionValue(LIST_KEY, {
      searchQuery, categoryFilter, supplierFilter, stockFilter, showCost, sortField, sortOrder, currentPage,
    } satisfies ListState);
  }, [listRestored, searchQuery, categoryFilter, supplierFilter, stockFilter, showCost, sortField, sortOrder, currentPage]);

  // Keep the page number valid if the list got shorter
  useEffect(() => {
    if (!loading && totalPages > 0 && currentPage > totalPages) setCurrentPage(totalPages);
  }, [loading, totalPages, currentPage]);

  useSessionScroll(LIST_KEY, listRestored && !loading && products.length > 0, pageRootRef);

  // --- Actions ---
  const handleSort = (field: SortField) => {
    if (sortField === field) setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const handleSaveProduct = async () => {
    if (!formData.name || !formData.category || !formData.supplier) {
      toast.error("Please fill required fields (Name, Category, Supplier)");
      return;
    }

    // Convert empty strings to 0 or appropriate numbers for the API
    const payload = {
      ...formData,
      stock: Number(formData.stock) || 0,
      minStock: Number(formData.minStock) || 0,
      mrp: Number(formData.mrp) || 0,
      sellingPrice: Number(formData.sellingPrice) || 0,
      costPrice: Number(formData.costPrice) || 0,
      retailPrice: formData.retailPrice !== "" ? Number(formData.retailPrice) : null,
      companyCode: formData.companyCode || "",
    };

    try {
      if (selectedProduct) {
        // UPDATE
        const res = await fetch(`/api/products/${selectedProduct.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Failed update");
        }

        toast.success("Product updated successfully");
      } else {
        // CREATE
        const res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Failed create");
        }

        toast.success("Product created successfully");
      }

      setIsAddDialogOpen(false);
      resetForm();
      fetchData(); // Refresh data
    } catch (error: any) {
      toast.error(error.message || "Operation failed");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!selectedProduct) return;
    try {
      const res = await fetch(`/api/products/${selectedProduct.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed delete");

      toast.success("Product deleted");
      setIsDeleteDialogOpen(false);
      setSelectedProduct(null);
      fetchData();
    } catch (error) {
      toast.error("Delete failed");
    }
  };

  const resetForm = () => {
    setFormData({
      sku: "",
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
      costPrice: "",
      images: [],
      unitOfMeasure: "Pcs",
      isActive: true,
      retailOnly: false,
      trackSerial: false,
      retailPrice: "",
      companyCode: "",
    });
    setSelectedProduct(null);
  };

  const handleExportExcel = () => {
    exportProductsToExcel(sortedProducts, {
      supplierFilter,
      categoryFilter,
      includeCost: true,
    });
  };

  const handleExportPDF = () => {
    generatePriceListReport(sortedProducts, {
      action: "download",
      supplierFilter,
      categoryFilter,
    });
  };

  return (
    <div ref={pageRootRef} className="space-y-4">
      <ProductHeader
        onAddClick={() => {
          resetForm();
          setIsAddDialogOpen(true);
        }}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onPriceListReport={() =>
          generatePriceListReport(sortedProducts, {
            action: "download",
            supplierFilter,
            categoryFilter,
          })
        }
        onPrintPriceListReport={() =>
          generatePriceListReport(sortedProducts, {
            action: "print",
            supplierFilter,
            categoryFilter,
          })
        }
        onCostPriceDownload={() =>
          generateCostAndPriceReport(sortedProducts, {
            action: "download",
            supplierFilter,
            categoryFilter,
            stockFilter,
          })
        }
        onCostPricePrint={() =>
          generateCostAndPriceReport(sortedProducts, {
            action: "print",
            supplierFilter,
            categoryFilter,
            stockFilter,
          })
        }
        onOpenReportDialog={() => setIsReportDialogOpen(true)}
      />
      <ProductStats products={products} />

      <Card className="min-w-0 overflow-hidden gap-0 py-0">
        <CardHeader className="p-3 sm:px-4 sm:py-3 border-b [.border-b]:pb-3">
          <ProductFilters
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            supplierFilter={supplierFilter}
            setSupplierFilter={setSupplierFilter}
            stockFilter={stockFilter}
            setStockFilter={setStockFilter}
            categories={[
              "all",
              ...Array.from(new Set(categories.map((c) => c.name))),
            ]}
            suppliers={[
              "all",
              ...Array.from(new Set(suppliers.map((s) => s.name))),
            ]}
            showCost={showCost}
            onToggleCost={() => setShowCost((v) => !v)}
          />
        </CardHeader>
        <CardContent className="p-0">
          <ProductTable
            products={paginatedProducts}
            loading={loading}
            showCost={showCost}
            sortField={sortField}
            sortOrder={sortOrder}
            onSort={handleSort}
            onEdit={(p) => {
              setFormData({
                sku: p.sku,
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
                costPrice: p.costPrice,
                images: p.images || [],
                unitOfMeasure: p.unitOfMeasure || "Pcs",
                isActive: p.isActive,
                retailOnly: p.retailOnly ?? false,
                trackSerial: p.trackSerial ?? false,
                retailPrice: p.retailPrice ?? "",
                companyCode: p.companyCode || "",
              });
              setSelectedProduct(p);
              setIsAddDialogOpen(true);
            }}
            onDelete={(p) => {
              setSelectedProduct(p);
              setIsDeleteDialogOpen(true);
            }}
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </CardContent>
      </Card>

      <ProductDialogs
        isAddDialogOpen={isAddDialogOpen}
        setIsAddDialogOpen={setIsAddDialogOpen}
        formData={formData}
        setFormData={setFormData}
        onSave={handleSaveProduct}
        selectedProduct={selectedProduct}
        isDeleteDialogOpen={isDeleteDialogOpen}
        setIsDeleteDialogOpen={setIsDeleteDialogOpen}
        onDeleteConfirm={handleDeleteConfirm}
        categories={categories}
        suppliers={suppliers}
      />

      <ProductReportDialog
        open={isReportDialogOpen}
        onOpenChange={setIsReportDialogOpen}
        products={sortedProducts}
        suppliers={suppliers}
        categories={categories}
      />
    </div>
  );
}

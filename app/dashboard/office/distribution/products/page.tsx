"use client";

import { smartScore } from "@/lib/smart-search";
import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { readSessionValue, writeSessionValue, useSessionScroll } from "@/hooks/useSessionState";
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
} from "@/app/dashboard/admin/products/product-reports";
import { ProductStats } from "./_components/ProductStats";
import { ProductHeader } from "./_components/ProductHeader";
import { ProductFilters } from "./_components/ProductFilters";
import { ProductTable } from "./_components/ProductTable";
import { ProductDialogs } from "./_components/ProductDialogs";
import { ProductReportDialog } from "./_components/ProductReportDialog";
import { BulkEditDialog } from "./_components/BulkEditDialog";
import { SelectionDiscountDialog } from "@/components/SelectionDiscountDialog";
import { useDiscountFeature } from "@/hooks/useDiscountFeature";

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
  const { enabled: discountEnabled } = useDiscountFeature("distribution");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [showCost, setShowCost] = useState(true);

  // Sorting & Pagination
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Remember search / filters / sort / page for this tab, so opening a product and
  // pressing Back returns to the same results.
  const LIST_KEY = "dist-products-list";
  type ListState = {
    searchQuery: string; categoryFilter: string; subCategoryFilter: string; supplierFilter: string;
    stockFilter: string; showCost: boolean; sortField: SortField; sortOrder: SortOrder; currentPage: number;
  };
  const filterKeyOf = (v: Pick<ListState, "searchQuery" | "categoryFilter" | "subCategoryFilter" | "supplierFilter" | "stockFilter">) =>
    JSON.stringify([v.searchQuery, v.categoryFilter, v.subCategoryFilter, v.supplierFilter, v.stockFilter]);
  const [listRestored, setListRestored] = useState(false);
  const lastFilterKey = useRef(filterKeyOf({ searchQuery: "", categoryFilter: "all", subCategoryFilter: "all", supplierFilter: "all", stockFilter: "all" }));
  const pageRootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readSessionValue<ListState>(LIST_KEY);
    if (saved) {
      lastFilterKey.current = filterKeyOf(saved);
      setSearchQuery(saved.searchQuery ?? "");
      setCategoryFilter(saved.categoryFilter ?? "all");
      setSubCategoryFilter(saved.subCategoryFilter ?? "all");
      setSupplierFilter(saved.supplierFilter ?? "all");
      setStockFilter(saved.stockFilter ?? "all");
      if (typeof saved.showCost === "boolean") setShowCost(saved.showCost);
      if (saved.sortField) setSortField(saved.sortField);
      if (saved.sortOrder) setSortOrder(saved.sortOrder);
      if (saved.currentPage > 0) setCurrentPage(saved.currentPage);
    }
    setListRestored(true);
  }, []);

  useEffect(() => {
    if (!listRestored) return;
    writeSessionValue(LIST_KEY, {
      searchQuery, categoryFilter, subCategoryFilter, supplierFilter, stockFilter,
      showCost, sortField, sortOrder, currentPage,
    } satisfies ListState);
  }, [listRestored, searchQuery, categoryFilter, subCategoryFilter, supplierFilter, stockFilter, showCost, sortField, sortOrder, currentPage]);

  // Dialogs
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isDiscountDialogOpen, setIsDiscountDialogOpen] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Row selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectAllMode, setSelectAllMode] = useState(false);

  // Form Data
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

  const { data: products = [], loading: l1, refetch: refetchProducts } = useCachedFetch<Product[]>("/api/products", []);
  const { data: categories = [], loading: l2 } = useCachedFetch<{ id: string; name: string; parent_id?: string }[]>(
    "/api/settings/categories?type=category", []
  );
  const { data: rawSuppliers = [], loading: l3 } = useCachedFetch<any[]>("/api/suppliers", []);
  const { data: settingSuppliers = [], loading: l4 } = useCachedFetch<any[]>(
    "/api/settings/categories?type=supplier", []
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

  // Available sub-categories based on selected category
  const availableSubCategories = useMemo(() => {
    const pool =
      categoryFilter === "all"
        ? products
        : products.filter(
            (p) => p.category?.toLowerCase().trim() === categoryFilter.toLowerCase().trim()
          );
    const unique = Array.from(
      new Set(pool.map((p) => p.subCategory?.trim()).filter((s): s is string => Boolean(s)))
    );
    return ["all", ...unique.sort((a, b) => a.localeCompare(b))];
  }, [products, categoryFilter]);

  const fetchData = useCallback(() => {
    refetchProducts();
  }, [refetchProducts]);

  // Filter Logic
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
    const matchesSubCategory =
      subCategoryFilter === "all" || product.subCategory === subCategoryFilter;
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

    return matchesSearch && matchesCategory && matchesSubCategory && matchesSupplier && matchesStock && !product.retailOnly;
  });

  // Sort Logic
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    let aValue: any = a[sortField];
    let bValue: any = b[sortField];

    if (aValue === null || aValue === undefined) aValue = "";
    if (bValue === null || bValue === undefined) bValue = "";

    if (typeof aValue === "string") aValue = aValue.toLowerCase().trim();
    if (typeof bValue === "string") bValue = bValue.toLowerCase().trim();

    // Blank text values (e.g. no Product Family) always go last
    if (aValue === "" && bValue !== "") return 1;
    if (bValue === "" && aValue !== "") return -1;

    if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
    if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
    // Same value → keep products in name order
    return a.name.localeCompare(b.name);
  });

  const totalPages = Math.ceil(sortedProducts.length / itemsPerPage);
  const paginatedProducts = sortedProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );

  // Back to page 1 only when the user changes a filter (not when the saved list is restored)
  useEffect(() => {
    const key = filterKeyOf({ searchQuery, categoryFilter, subCategoryFilter, supplierFilter, stockFilter });
    if (key === lastFilterKey.current) return;
    lastFilterKey.current = key;
    setCurrentPage(1);
    setSelectedIds(new Set());
    setSelectAllMode(false);
  }, [searchQuery, categoryFilter, subCategoryFilter, supplierFilter, stockFilter]);

  // Keep the page number valid if the list got shorter
  useEffect(() => {
    if (!loading && totalPages > 0 && currentPage > totalPages) setCurrentPage(totalPages);
  }, [loading, totalPages, currentPage]);

  useSessionScroll(LIST_KEY, listRestored && !loading && products.length > 0, pageRootRef);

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
      let res;
      if (selectedProduct) {
        // UPDATE
        res = await fetch(`/api/products/${selectedProduct.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        // CREATE
        res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      // ✅ Parse response to capture specific errors (e.g. Duplicate Name)
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Operation failed");
      }

      toast.success(
        selectedProduct
          ? "Product updated successfully"
          : "Product created successfully",
      );
      setIsAddDialogOpen(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      // ✅ Display the specific error message from API
      toast.error(error.message);
    }
  };

  const resetForm = () => {
    setFormData({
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
    setSelectedProduct(null);
  };

  const handleExportExcel = () => {
    exportProductsToExcel(sortedProducts, {
      supplierFilter,
      categoryFilter,
      subCategoryFilter,
      includeCost: true,
    });
  };

  const handleExportPDF = () => {
    generatePriceListReport(sortedProducts, {
      action: "download",
      supplierFilter,
      categoryFilter,
      subCategoryFilter,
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
            subCategoryFilter,
          })
        }
        onPrintPriceListReport={() =>
          generatePriceListReport(sortedProducts, {
            action: "print",
            supplierFilter,
            categoryFilter,
            subCategoryFilter,
          })
        }
        onCostPriceDownload={() =>
          generateCostAndPriceReport(sortedProducts, {
            action: "download",
            supplierFilter,
            categoryFilter,
            subCategoryFilter,
            stockFilter,
          })
        }
        onCostPricePrint={() =>
          generateCostAndPriceReport(sortedProducts, {
            action: "print",
            supplierFilter,
            categoryFilter,
            subCategoryFilter,
            stockFilter,
          })
        }
        onOpenReportDialog={() => setIsReportDialogOpen(true)}
      />
      <ProductStats products={products} />

      {/* ── Selection Action Bar ── */}
      {selectedIds.size > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-purple-200 bg-purple-50 px-4 py-3">
          <span className="text-sm font-medium text-purple-800">
            {selectAllMode
              ? `All ${sortedProducts.length} products selected`
              : `${selectedIds.size} product${selectedIds.size !== 1 ? "s" : ""} selected`}
          </span>
          <div className="flex items-center gap-2">
            {!selectAllMode && selectedIds.size < sortedProducts.length && (
              <button
                className="text-xs text-purple-700 font-medium underline hover:text-purple-900"
                onClick={() => {
                  setSelectedIds(new Set(sortedProducts.map((p) => p.id)));
                  setSelectAllMode(true);
                }}
              >
                Select all {sortedProducts.length} products
              </button>
            )}
            <button
              className="text-xs text-purple-600 underline hover:text-purple-800"
              onClick={() => { setSelectedIds(new Set()); setSelectAllMode(false); }}
            >
              Clear selection
            </button>
            <button
              className="inline-flex items-center gap-1.5 rounded-md border border-purple-300 bg-white px-3 py-1.5 text-sm font-medium text-purple-700 hover:bg-purple-100 transition-colors"
              onClick={() => setIsBulkEditOpen(true)}
            >
              Bulk Edit
            </button>
            {discountEnabled && (
              <button
                className="inline-flex items-center gap-1.5 rounded-md bg-purple-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-purple-700 transition-colors"
                onClick={() => setIsDiscountDialogOpen(true)}
              >
                Apply Discount
              </button>
            )}
          </div>
        </div>
      )}

      <Card className="min-w-0 overflow-hidden gap-0 py-0 rounded-xl border-slate-200 shadow-sm">
        <CardHeader className="p-3 sm:px-4 sm:py-3 border-b border-slate-100 bg-white [.border-b]:pb-3">
          <ProductFilters
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            categoryFilter={categoryFilter}
            setCategoryFilter={(val) => {
              setCategoryFilter(val);
              setSubCategoryFilter("all");
            }}
            subCategoryFilter={subCategoryFilter}
            setSubCategoryFilter={setSubCategoryFilter}
            subCategories={availableSubCategories}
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
            products={selectAllMode ? sortedProducts : paginatedProducts}
            loading={loading}
            showCost={showCost}
            sortField={sortField}
            sortOrder={sortOrder}
            onSort={handleSort}
            selectedIds={selectedIds}
            onSelectionChange={(ids) => {
              setSelectedIds(ids);
              if (ids.size === 0) setSelectAllMode(false);
            }}
            showPagination={!selectAllMode}
            allFilteredCount={sortedProducts.length}
            onSelectAll={() => {
              setSelectedIds(new Set(sortedProducts.map((p) => p.id)));
              setSelectAllMode(true);
            }}
            onEdit={(p) => {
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
              });
              setSelectedProduct(p);
              setIsAddDialogOpen(true);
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
        categories={categories}
        suppliers={suppliers}
      />

      <SelectionDiscountDialog
        open={isDiscountDialogOpen}
        onOpenChange={setIsDiscountDialogOpen}
        selectedIds={Array.from(selectedIds)}
        onSuccess={() => {
          setSelectedIds(new Set());
          setSelectAllMode(false);
          fetchData();
        }}
      />

      <BulkEditDialog
        open={isBulkEditOpen}
        onOpenChange={setIsBulkEditOpen}
        products={products.filter((p) => selectedIds.has(p.id))}
        categories={categories}
        onSuccess={() => {
          setSelectedIds(new Set());
          setSelectAllMode(false);
          fetchData();
        }}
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

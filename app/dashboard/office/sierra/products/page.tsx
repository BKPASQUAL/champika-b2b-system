"use client";

import { readSessionValue, writeSessionValue, useSessionScroll } from "@/hooks/useSessionState";
import { smartScore } from "@/lib/smart-search";
import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

import { Product, SortField, SortOrder, ProductFormData } from "./types";
import { ProductStats } from "./_components/ProductStats";
import { ProductHeader } from "./_components/ProductHeader";
import { ProductFilters } from "./_components/ProductFilters";
import { ProductTable } from "./_components/ProductTable";
import { ProductDialogs } from "./_components/ProductDialogs";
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

export default function SierraProductsPage() {
  const SIERRA_SUPPLIER_NAME = "Sierra Cables Plc";
  const { enabled: discountEnabled } = useDiscountFeature("sierra");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [showCost, setShowCost] = useState(true);

  // Sorting & Pagination
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [currentPage, setCurrentPage] = useState(1);

  // Remember search / filters / sort / page for this tab, so opening a product and
  // pressing Back returns to the same results.
  const LIST_KEY = "sierra-products-list";
  type ListState = {
    searchQuery: string; categoryFilter: string; stockFilter: string;
    showCost: boolean; sortField: SortField; sortOrder: SortOrder; currentPage: number;
  };
  const [listRestored, setListRestored] = useState(false);
  const lastFilterKey = useRef(JSON.stringify(["", "all", "all"]));
  const pageRootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readSessionValue<ListState>(LIST_KEY);
    if (saved) {
      lastFilterKey.current = JSON.stringify([saved.searchQuery, saved.categoryFilter, saved.stockFilter]);
      setSearchQuery(saved.searchQuery ?? "");
      setCategoryFilter(saved.categoryFilter ?? "all");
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
  const [isDiscountDialogOpen, setIsDiscountDialogOpen] = useState(false);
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
    supplier: SIERRA_SUPPLIER_NAME,
    stock: "",
    minStock: "",
    mrp: "",
    sellingPrice: "",
    costPrice: "",
    images: [],
    unitOfMeasure: "Pcs",
    isActive: true,
  });

  const { data: allProductsRaw = [], loading: l1, refetch: refetchProducts } = useCachedFetch<Product[]>("/api/products", []);
  const { data: categories = [], loading: l2 } = useCachedFetch<{ id: string; name: string; parent_id?: string }[]>(
    "/api/settings/categories?type=category", []
  );

  const loading = l1 || l2;

  const products = useMemo(
    () => allProductsRaw.filter((p) => (p.supplier || "").toLowerCase().includes("sierra") && !p.retailOnly),
    [allProductsRaw]
  );

  const fetchData = useCallback(() => {
    refetchProducts();
  }, [refetchProducts]);

  // Filters Logic
  const filteredProducts = products.filter((product) => {
    const searchTerms = getSearchTerms(searchQuery);
    const haystack = [
      product.name, product.category, product.sku,
      product.brand ?? "", product.subCategory ?? "",
      product.modelType ?? "", product.productFamily ?? "", product.sizeSpec ?? "",
      product.companyCode ?? "",
    ].join(" ").toLowerCase();
    const matchesSearch =
      searchQuery.trim() === "" ||
      (searchTerms.some((term) => haystack.includes(term)) || smartScore(searchQuery, haystack) > 0);

    const matchesCategory =
      categoryFilter === "all" || product.category === categoryFilter;

    let matchesStock = true;
    if (stockFilter === "out-of-stock") matchesStock = product.stock === 0;
    else if (stockFilter === "low")
      matchesStock = product.stock > 0 && product.stock < product.minStock;
    else if (stockFilter === "in-stock")
      matchesStock = product.stock >= product.minStock;

    return matchesSearch && matchesCategory && matchesStock;
  });

  // Sorting Logic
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
    const key = JSON.stringify([searchQuery, categoryFilter, stockFilter]);
    if (key === lastFilterKey.current) return;
    lastFilterKey.current = key;
    setCurrentPage(1);
    setSelectedIds(new Set());
    setSelectAllMode(false);
  }, [searchQuery, categoryFilter, stockFilter]);

  useEffect(() => {
    if (!listRestored) return;
    writeSessionValue(LIST_KEY, {
      searchQuery, categoryFilter, stockFilter, showCost, sortField, sortOrder, currentPage,
    } satisfies ListState);
  }, [listRestored, searchQuery, categoryFilter, stockFilter, showCost, sortField, sortOrder, currentPage]);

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
    if (!formData.name || !formData.category) {
      toast.error("Please fill required fields (Name, Category)");
      return;
    }

    const payload = {
      ...formData,
      supplier: SIERRA_SUPPLIER_NAME,
      stock: Number(formData.stock) || 0,
      minStock: Number(formData.minStock) || 0,
      mrp: Number(formData.mrp) || 0,
      sellingPrice: Number(formData.sellingPrice) || 0,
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

      // ✅ Parse response for specific errors
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Operation failed");
      }

      toast.success(selectedProduct ? "Product updated" : "Product created");
      setIsAddDialogOpen(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      // ✅ Display specific error from API
      toast.error(error.message);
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
      companyCode: "",
      name: "",
      category: "",
      subCategory: "",
      brand: "",
      subBrand: "",
      modelType: "",
      subModel: "",
      sizeSpec: "",
      supplier: SIERRA_SUPPLIER_NAME,
      stock: "",
      minStock: "",
      mrp: "",
      sellingPrice: "",
      costPrice: "",
      images: [],
      unitOfMeasure: "Pcs",
      isActive: true,
    });
    setSelectedProduct(null);
  };

  const generateExcel = () => {
    if (sortedProducts.length === 0) {
      toast.error("No data");
      return;
    }
    const data = sortedProducts.map((p) => ({
      Code: p.sku,
      "Company Code": p.companyCode || "-",
      Name: p.name,
      Category: p.category,
      Stock: p.stock,
      Price: p.sellingPrice,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sierra_Products");
    XLSX.writeFile(wb, "sierra_inventory.xlsx");
  };

  const generatePDF = () => {
    if (sortedProducts.length === 0) {
      toast.error("No data");
      return;
    }
    const doc = new jsPDF();
    doc.text("Sierra Agency Inventory", 14, 15);
    autoTable(doc, {
      head: [["Code", "Company Code", "Name", "Category", "Stock", "Price"]],
      body: sortedProducts.map((p) => [
        p.sku,
        p.companyCode || "-",
        p.name,
        p.category,
        p.stock,
        p.sellingPrice,
      ]),
      startY: 20,
    });
    doc.save("sierra_inventory.pdf");
  };

  return (
    <div ref={pageRootRef} className="space-y-4">
      <ProductHeader
        onAddClick={() => {
          resetForm();
          setIsAddDialogOpen(true);
        }}
        onExportExcel={generateExcel}
        onExportPDF={generatePDF}
      />
      <ProductStats products={products} />

      {/* ── Selection Action Bar ── */}
      {discountEnabled && selectedIds.size > 0 && (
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
              className="inline-flex items-center gap-1.5 rounded-md bg-purple-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-purple-700 transition-colors"
              onClick={() => setIsDiscountDialogOpen(true)}
            >
              Apply Discount
            </button>
          </div>
        </div>
      )}

      <Card className="min-w-0 overflow-hidden gap-0 py-0 border-red-100">
        <CardHeader className="p-3 sm:px-4 sm:py-3 border-b [.border-b]:pb-3">
          <ProductFilters
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            stockFilter={stockFilter}
            setStockFilter={setStockFilter}
            categories={[
              "all",
              ...Array.from(new Set(categories.map((c) => c.name))),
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
            selectedIds={discountEnabled ? selectedIds : new Set<string>()}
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
                supplier: SIERRA_SUPPLIER_NAME,
                stock: p.stock,
                minStock: p.minStock,
                mrp: p.mrp,
                sellingPrice: p.sellingPrice,
                costPrice: p.costPrice,
                images: p.images || [],
                unitOfMeasure: p.unitOfMeasure || "Pcs",
                isActive: p.isActive ?? true,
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
      />

      <SelectionDiscountDialog
        open={isDiscountDialogOpen}
        onOpenChange={setIsDiscountDialogOpen}
        selectedIds={Array.from(selectedIds)}
        onSuccess={() => {
          setSelectedIds(new Set());
          fetchData();
        }}
      />
    </div>
  );
}

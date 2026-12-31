"use client";

import React, { useState, useEffect } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Eye,
  Edit,
  AlertTriangle,
  Building2,
  Tag,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  Percent,
  X,
  ImageIcon,
  PackageSearch,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Product, SortField, SortOrder } from "../types";
import { ProductMobileCard, ProductCardGrid, fmtQty } from "@/components/products/ProductMobileCard";
import { TablePagination } from "@/components/ui/TablePagination";


interface ProductTableProps {
  products: Product[];
  loading: boolean;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
  onEdit: (product: Product) => void;
  showCost: boolean;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  showPagination?: boolean;
  allFilteredCount?: number;
  onSelectAll?: () => void;
}

export function ProductTable({
  products,
  loading,
  sortField,
  sortOrder,
  onSort,
  onEdit,
  showCost,
  currentPage,
  totalPages,
  onPageChange,
  selectedIds,
  onSelectionChange,
  showPagination = true,
  allFilteredCount = 0,
  onSelectAll,
}: ProductTableProps) {
  const router = useRouter();

  // Click anywhere on a row / card opens the product — except on its own controls
  // (checkbox, image, view/edit buttons) or when the user is selecting text.
  const openProduct = (e: React.MouseEvent, id: string) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, label, [role='checkbox'], [role='menuitem']")) return;
    if (window.getSelection()?.toString()) return;
    const href = `/dashboard/office/distribution/products/${id}`;
    if (e.ctrlKey || e.metaKey) {
      window.open(href, "_blank");
      return;
    }
    router.push(href);
  };
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const pageIds = products.map((p) => p.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageIds.some((id) => selectedIds.has(id));

  const toggleAll = () => {
    const next = new Set(selectedIds);
    if (allPageSelected) {
      pageIds.forEach((id) => next.delete(id));
    } else {
      pageIds.forEach((id) => next.add(id));
    }
    onSelectionChange(next);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  };
  const [packSizes, setPackSizes] = useState<{ id: string; name: string; description?: string }[]>([]);

  useEffect(() => {
    fetch("/api/settings/categories?type=pack_size")
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setPackSizes(data); })
      .catch((err) => console.error(err));
  }, []);

  const getPackQuantity = (unit: string) => {
    const pack = packSizes.find((p) => p.name === unit);
    return pack && pack.description ? parseFloat(pack.description) : 1;
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field)
      return <ArrowUpDown className="w-3 h-3 ml-1 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="w-3 h-3 ml-1 text-blue-600" />
    ) : (
      <ArrowDown className="w-3 h-3 ml-1 text-blue-600" />
    );
  };

  const HEAD_TXT = "text-[11px] font-semibold uppercase tracking-wider text-slate-500";
  const headCell = (label: string, field: SortField, align: "left" | "right" = "left") => (
    <TableHead
      className={`${HEAD_TXT} cursor-pointer select-none hover:text-slate-800 transition-colors ${align === "right" ? "text-right" : ""} ${sortField === field ? "text-slate-900" : ""}`}
      onClick={() => onSort(field)}
    >
      <div className={`flex items-center ${align === "right" ? "justify-end" : ""}`}>
        {label} {getSortIcon(field)}
      </div>
    </TableHead>
  );

  const colCount = showCost ? 11 : 10;

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  

  return (
    <>
      {/* ── DESKTOP TABLE (xl+) ── compact so it fits the screen without sideways scrolling */}
      <div className="hidden xl:block">
        <Table className="text-[13px]">
          <TableHeader className="bg-slate-50/80 [&_tr]:border-slate-200">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4 w-8">
                <Checkbox
                  checked={allPageSelected}
                  ref={(el) => { if (el) (el as any).indeterminate = somePageSelected && !allPageSelected; }}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead className="w-14" />
              {headCell("Product", "name")}
              {headCell("Category", "category")}
              {headCell("Supplier", "supplier")}
              {headCell("Stock", "stock", "right")}
              {showCost && <TableHead className={`${HEAD_TXT} text-right`}>Cost</TableHead>}
              {headCell("Selling", "sellingPrice", "right")}
              {headCell("Retail", "retailPrice", "right")}
              {headCell("MRP", "mrp", "right")}
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {/* ── Select-all banner ── */}
            {allPageSelected && allFilteredCount > products.length && showPagination && (
              <TableRow className="bg-purple-50 hover:bg-purple-50">
                <TableCell colSpan={colCount} className="py-2 text-center text-sm text-purple-800">
                  All <strong>{products.length}</strong> products on this page are selected.{" "}
                  <button
                    className="font-semibold underline hover:text-purple-900"
                    onClick={onSelectAll}
                  >
                    Select all {allFilteredCount} products
                  </button>
                </TableCell>
              </TableRow>
            )}
            {selectedIds.size === allFilteredCount && allFilteredCount > 0 && !showPagination && (
              <TableRow className="bg-purple-100 hover:bg-purple-100">
                <TableCell colSpan={colCount} className="py-2 text-center text-sm text-purple-800 font-medium">
                  All <strong>{allFilteredCount}</strong> products are selected.
                </TableCell>
              </TableRow>
            )}

            {products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-16 text-center">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
                      <PackageSearch className="w-6 h-6 text-slate-400" />
                    </div>
                    <p className="font-medium text-slate-600">No products found</p>
                    <p className="text-xs">Try a different search or clear the filters.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => {
                const packQty = getPackQuantity(product.unitOfMeasure);
                const isMultiPack = packQty > 1;
                const isSelected = selectedIds.has(product.id);
                const perPcs = (v?: number | null) =>
                  isMultiPack && v && v > 0 ? (
                    <div className="text-[10px] text-slate-400 tabular-nums">Pcs: {(v / packQty).toFixed(2)}</div>
                  ) : null;
                const money = (v?: number | null) =>
                  v && v > 0 ? `LKR ${v.toLocaleString()}` : <span className="text-slate-300">-</span>;
                const stockState =
                  product.stock === 0
                    ? { pill: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500", label: "Out" }
                    : product.stock < product.minStock
                    ? { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500", label: "Low" }
                    : { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "" };
                return (
                  <TableRow
                    key={product.id}
                    onClick={(e) => openProduct(e, product.id)}
                    title="Open product"
                    className={`group cursor-pointer border-slate-100 transition-colors hover:bg-blue-50/40 ${
                      !product.isActive ? "opacity-60 bg-slate-50/60" : ""
                    } ${isSelected ? "bg-purple-50/60 hover:bg-purple-50 shadow-[inset_3px_0_0_0_var(--color-purple-500)]" : ""}`}
                  >
                    <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleOne(product.id)}
                      />
                    </TableCell>
                    <TableCell className="w-14 px-2 py-2.5 align-middle">
                      {product.images?.[0] ? (
                        <button onClick={() => setLightboxImage(product.images[0])} className="block focus:outline-none">
                          <img
                            src={product.images[0]}
                            alt={product.name}
                            className="w-11 h-11 rounded-lg object-cover ring-1 ring-slate-200 bg-white group-hover:ring-blue-200 hover:scale-105 cursor-zoom-in transition"
                          />
                        </button>
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-linear-to-br from-slate-50 to-slate-100 ring-1 ring-slate-200 flex items-center justify-center">
                          <ImageIcon className="w-4 h-4 text-slate-300" />
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="align-middle whitespace-normal min-w-[200px]">
                      <div className="flex flex-col gap-1">
                        <div className="leading-snug font-semibold text-slate-800 group-hover:text-blue-700 transition-colors">
                          {product.name}
                          {!product.isActive && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-200 text-slate-600 align-middle">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                          <span className="px-1.5 py-px rounded bg-slate-100 text-slate-500">{product.sku}</span>
                          {product.companyCode && (
                            <span className="px-1.5 py-px rounded bg-slate-100 text-slate-500">CC {product.companyCode}</span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap gap-1 items-start max-w-[220px]">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-primary/10 text-primary">
                          <Tag className="w-3 h-3 mr-1 shrink-0" /> {product.category}
                        </span>
                        {product.subCategory && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-white text-slate-600 ring-1 ring-slate-200">
                            {product.subCategory}
                          </span>
                        )}
                        {product.productFamily && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 text-amber-800 ring-1 ring-amber-200">
                            {product.productFamily}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          title={product.supplier}
                          className="inline-flex items-center max-w-[160px] 2xl:max-w-[220px] text-xs font-medium text-slate-700"
                        >
                          <Building2 className="w-3.5 h-3.5 mr-1.5 shrink-0 text-blue-500" />
                          <span className="truncate">{product.supplier}</span>
                        </span>
                        <span
                          className={`inline-flex items-center px-1.5 py-px rounded text-[10px] font-medium ${
                            (product.commissionValue ?? 0) > 0 ? "bg-orange-50 text-orange-700" : "text-slate-400"
                          }`}
                        >
                          <Percent className="w-2.5 h-2.5 mr-0.5" />{product.commissionValue ?? 0}% commission
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ring-1 ring-inset text-xs font-semibold tabular-nums ${stockState.pill}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${stockState.dot}`} />
                        {fmtQty(product.stock)}
                        <span className="font-normal opacity-75">{product.unitOfMeasure}</span>
                      </span>
                      {stockState.label && (
                        <div className={`mt-0.5 text-[10px] font-medium ${product.stock === 0 ? "text-red-500" : "text-amber-600"}`}>
                          {stockState.label === "Out" ? "Out of stock" : `Low · min ${fmtQty(product.minStock)}`}
                        </div>
                      )}
                    </TableCell>
                    {showCost && (
                      <TableCell className="text-right tabular-nums">
                        <div className={Number(product.costPrice) <= 1 ? "text-red-600 font-bold flex items-center justify-end gap-1" : "text-blue-600"}>
                          {Number(product.costPrice) <= 1 && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                              Fix
                            </span>
                          )}
                          {money(product.costPrice)}
                        </div>
                        {perPcs(product.costPrice)}
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">
                      <div className="text-emerald-600 font-bold text-sm">{money(product.sellingPrice)}</div>
                      {perPcs(product.sellingPrice)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div className="text-purple-600 font-medium">{money(product.retailPrice)}</div>
                      {perPcs(product.retailPrice)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div className="text-slate-700">{money(product.mrp)}</div>
                      {perPcs(product.mrp)}
                    </TableCell>
                    <TableCell className="text-right pr-4">
                      <div className="flex items-center justify-end gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="View"
                          className="rounded-lg hover:bg-blue-100 hover:text-blue-700"
                          onClick={() => router.push(`/dashboard/office/distribution/products/${product.id}`)}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Edit"
                          className="rounded-lg hover:bg-amber-100 hover:text-amber-700"
                          onClick={() => onEdit(product)}
                        >
                          <Edit className="w-4 h-4" />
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

      {/* ── MOBILE / TABLET / SMALL LAPTOP CARDS (< xl) ── */}
      <div className="xl:hidden min-w-0 w-full">
        {products.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">No products found</div>
        ) : (
          <ProductCardGrid>
            {products.map((product) => (
              <ProductMobileCard
                key={product.id}
                name={product.name}
                image={product.images?.[0]}
                onImageClick={setLightboxImage}
                sku={product.sku}
                companyCode={product.companyCode}
                isActive={product.isActive}
                chips={[
                  { label: product.category, tone: "primary", icon: "tag" },
                  product.subCategory && { label: product.subCategory, tone: "slate" },
                  product.productFamily && { label: product.productFamily, tone: "amber" },
                  product.supplier && { label: product.supplier, tone: "blue", icon: "supplier", truncate: true },
                  (product.commissionValue ?? 0) > 0 && { label: `Comm ${product.commissionValue}%`, tone: "orange" },
                ]}
                prices={[
                  ...(showCost
                    ? [
                        {
                          label: Number(product.costPrice) <= 1 ? "Cost (Fix)" : "Cost",
                          value: product.costPrice,
                          color: Number(product.costPrice) <= 1 ? "text-red-600 font-bold" : "text-blue-600",
                        },
                      ]
                    : []),
                  { label: "Selling", value: product.sellingPrice, color: "text-green-600" },
                  { label: "Retail", value: product.retailPrice, color: "text-purple-600" },
                  { label: "MRP", value: product.mrp },
                ]}
                packQty={getPackQuantity(product.unitOfMeasure)}
                stock={product.stock}
                minStock={product.minStock}
                unit={product.unitOfMeasure}
                selected={selectedIds.has(product.id)}
                onToggleSelect={() => toggleOne(product.id)}
                onOpen={(e) => openProduct(e, product.id)}
                onView={() => router.push(`/dashboard/office/distribution/products/${product.id}`)}
                onEdit={() => onEdit(product)}
              />
            ))}
          </ProductCardGrid>
        )}
      </div>

      {/* ── PAGINATION ── */}
      {!loading && products.length > 0 && showPagination && (
        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={onPageChange}
        />
      )}

      {/* ── IMAGE LIGHTBOX ── */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
          onClick={() => setLightboxImage(null)}
        >
          <button
            className="absolute top-4 right-4 text-white hover:text-gray-300"
            onClick={() => setLightboxImage(null)}
          >
            <X className="w-7 h-7" />
          </button>
          <img
            src={lightboxImage}
            alt="Product"
            className="max-h-[90vh] max-w-[90vw] rounded-lg shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

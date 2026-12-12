"use client";

import { clickableRowClass, handleRowOpen, stopRowClick } from "@/components/ui/row-link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Eye,
  Edit,
  Trash2,
  Tag,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  AlertTriangle,
  XCircle,
  X,
} from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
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
  onDelete: (product: Product) => void;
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
  onDelete,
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

  const getSortIcon = (field: SortField) => {
    if (sortField !== field)
      return <ArrowUpDown className="w-4 h-4 ml-1 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="w-4 h-4 ml-1" />
    ) : (
      <ArrowDown className="w-4 h-4 ml-1" />
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      {/* ── MOBILE / TABLET CARDS (< lg) ── */}
      <div className="lg:hidden min-w-0 w-full">
        {products.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">No Sierra products found</div>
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
                  product.productFamily && { label: product.productFamily, tone: "amber" },
                  (product.commissionValue ?? 0) > 0 && { label: `Comm ${product.commissionValue}%`, tone: "orange" },
                ]}
                prices={[
                  ...(showCost ? [{ label: "Cost", value: product.costPrice, color: "text-blue-600" }] : []),
                  { label: "MRP", value: product.mrp },
                  { label: "Disc", value: product.discountPercent, color: "text-orange-600", percent: true },
                  { label: "Price", value: product.sellingPrice, color: "text-green-600" },
                ]}
                stock={product.stock}
                minStock={product.minStock}
                unit={product.unitOfMeasure}
                selected={selectedIds.has(product.id)}
                onToggleSelect={() => toggleOne(product.id)}
                onOpen={(e) => handleRowOpen(e, `/dashboard/office/sierra/products/${product.id}`, (h) => router.push(h))}
                onView={() => router.push(`/dashboard/office/sierra/products/${product.id}`)}
                onEdit={() => onEdit(product)}
                onDelete={() => onDelete(product)}
              />
            ))}
          </ProductCardGrid>
        )}
      </div>

      {/* ── DESKTOP TABLE (lg+) ── */}
      <div className="hidden lg:block overflow-x-auto">
        <Table>
          <TableHeader className="bg-red-50/50">
            <TableRow>
              <TableHead className="pl-4 w-10">
                <Checkbox
                  checked={allPageSelected}
                  ref={(el) => { if (el) (el as any).indeterminate = somePageSelected && !allPageSelected; }}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-red-100/50 w-[420px]"
                onClick={() => onSort("name")}
              >
                <div className="flex items-center text-red-900">
                  Product Details {getSortIcon("name")}
                </div>
              </TableHead>

              {/* Company Code Column */}
              <TableHead className="text-red-900 ">
                Company Code
              </TableHead>

              <TableHead
                className="cursor-pointer hover:bg-red-100/50 "
                onClick={() => onSort("category")}
              >
                <div className="flex items-center text-red-900">
                  Category {getSortIcon("category")}
                </div>
              </TableHead>

              <TableHead
                className="cursor-pointer hover:bg-red-100/50"
                onClick={() => onSort("productFamily")}
              >
                <div className="flex items-center text-red-900 whitespace-nowrap">
                  Product Family {getSortIcon("productFamily")}
                </div>
              </TableHead>

              <TableHead className="text-right text-red-900">
                Commission
              </TableHead>

              <TableHead
                className="text-right cursor-pointer hover:bg-red-100/50"
                onClick={() => onSort("stock")}
              >
                <div className="flex items-center justify-end text-red-900">
                  Stock {getSortIcon("stock")}
                </div>
              </TableHead>

              {showCost && (
                <TableHead className="text-right text-red-900">Cost Price</TableHead>
              )}

              <TableHead
                className="text-right cursor-pointer hover:bg-red-100/50"
                onClick={() => onSort("mrp")}
              >
                <div className="flex items-center justify-end text-red-900">
                  MRP {getSortIcon("mrp")}
                </div>
              </TableHead>

              <TableHead className="text-right text-red-900">
                Discount %
              </TableHead>

              <TableHead
                className="text-right cursor-pointer hover:bg-red-100/50"
                onClick={() => onSort("sellingPrice")}
              >
                <div className="flex items-center justify-end text-red-900">
                  Price {getSortIcon("sellingPrice")}
                </div>
              </TableHead>
              <TableHead className="text-right text-red-900 pr-4">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {/* ── Select-all banner ── */}
            {allPageSelected && allFilteredCount > products.length && !showPagination === false && (
              <TableRow className="bg-purple-50 hover:bg-purple-50">
                <TableCell colSpan={showCost ? 12 : 11} className="py-2 text-center text-sm text-purple-800">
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
                <TableCell colSpan={showCost ? 12 : 11} className="py-2 text-center text-sm text-purple-800 font-medium">
                  All <strong>{allFilteredCount}</strong> products are selected.
                </TableCell>
              </TableRow>
            )}

            {products.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={showCost ? 12 : 11}
                  className="text-center py-8 text-muted-foreground"
                >
                  No Sierra products found matching your criteria.
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => (
                <TableRow
                  key={product.id}
                  onClick={(e) => handleRowOpen(e, `/dashboard/office/sierra/products/${product.id}`, (h) => router.push(h))}
                  title="Open product"
                  className={`${clickableRowClass} hover:bg-red-50/10 transition-colors ${selectedIds.has(product.id) ? "bg-purple-50/40" : ""} ${!product.isActive ? "opacity-50 bg-muted/20" : ""}`}
                >
                  {/* Checkbox Column */}
                  <TableCell className="pl-4" onClick={stopRowClick}>
                    <Checkbox
                      checked={selectedIds.has(product.id)}
                      onCheckedChange={() => toggleOne(product.id)}
                    />
                  </TableCell>

                  {/* Product Details Column */}
                  <TableCell className="font-medium">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm text-foreground">
                          {product.name}
                        </span>
                        {!product.isActive && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-200 text-gray-600 whitespace-nowrap">
                            Inactive
                          </span>
                        )}
                        {product.stock === 0 ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 whitespace-nowrap">
                            <XCircle className="w-3 h-3 mr-1" />
                            Out of Stock
                          </span>
                        ) : product.stock < product.minStock ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 whitespace-nowrap">
                            <AlertTriangle className="w-3 h-3 mr-1" />
                            Low Stock
                          </span>
                        ) : null}
                      </div>

                      {/* SKU (Below Name) */}
                      <span className="text-[10px] text-muted-foreground font-mono pl-0.5">
                        SKU: {product.sku}
                      </span>
                    </div>
                  </TableCell>

                  {/* Company Code Column */}
                  <TableCell>
                    {product.companyCode ? (
                      <span className="font-mono text-xs text-slate-700 bg-slate-50 px-2 py-1 rounded border">
                        {product.companyCode}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">-</span>
                    )}
                  </TableCell>

                  {/* Category Column */}
                  <TableCell>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border">
                      <Tag className="w-3 h-3 mr-1" /> {product.category}
                    </span>
                  </TableCell>

                  {/* Product Family Column */}
                  <TableCell>
                    {product.productFamily ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                        {product.productFamily}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </TableCell>

                  {/* Commission Column */}
                  <TableCell className="text-right">
                    <span className="font-mono text-sm text-muted-foreground">
                      {product.commissionValue ?? 0}%
                    </span>
                  </TableCell>

                  {/* Stock Column */}
                  <TableCell className="text-right">
                    <span
                      className={`font-medium text-sm ${
                        product.stock === 0
                          ? "text-red-600"
                          : product.stock < product.minStock
                            ? "text-amber-600"
                            : "text-foreground"
                      }`}
                    >
                      {fmtQty(product.stock)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        {product.unitOfMeasure}
                      </span>
                    </span>
                  </TableCell>

                  {/* Cost Price Column */}
                  {showCost && (
                    <TableCell className="text-right font-medium text-sm text-blue-600">
                      {product.costPrice > 0 ? `LKR ${product.costPrice.toLocaleString()}` : "-"}
                    </TableCell>
                  )}

                  {/* MRP Column */}
                  <TableCell className="text-right font-medium text-sm text-muted-foreground">
                    {product.mrp && product.mrp > 0 ? `LKR ${product.mrp.toLocaleString()}` : "-"}
                  </TableCell>

                  {/* Discount Percentage Column */}
                  <TableCell className="text-right font-medium text-sm text-orange-600">
                    {product.discountPercent ? product.discountPercent.toFixed(2) : "0.00"}%
                  </TableCell>

                  {/* Price Column */}
                  <TableCell className="text-right font-medium text-sm">
                    LKR {product.sellingPrice.toLocaleString()}
                  </TableCell>

                  {/* Actions Column */}
                  <TableCell className="text-right pr-4">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50"
                        onClick={() =>
                          router.push(
                            `/dashboard/office/sierra/products/${product.id}`,
                          )
                        }
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                        onClick={() => onEdit(product)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50"
                        onClick={() => onDelete(product)}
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

"use client";

import { clickableRowClass, handleRowOpen, stopRowClick } from "@/components/ui/row-link";
import { useState, useEffect } from "react";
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
  Trash2,
  AlertTriangle,
  Building2,
  Tag,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  Percent,
  PackageX,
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

  const [packSizes, setPackSizes] = useState<
    { id: string; name: string; description?: string }[]
  >([]);

  useEffect(() => {
    fetch("/api/settings/categories?type=pack_size")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setPackSizes(data);
      })
      .catch((err) => console.error(err));
  }, []);

  const getPackQuantity = (unit: string) => {
    const pack = packSizes.find((p) => p.name === unit);
    return pack && pack.description ? parseFloat(pack.description) : 1;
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

  const pagination = showPagination ? (
    <TablePagination
      currentPage={currentPage}
      totalPages={totalPages}
      onPageChange={onPageChange}
    />
  ) : null;

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
        <PackageX className="w-10 h-10 opacity-30" />
        <p className="text-sm">No products found</p>
      </div>
    );
  }

  return (
    <>
      {/* ─── MOBILE & TABLET: Card Grid (hidden on lg+) ─── */}
      <div className="lg:hidden min-w-0 w-full">
        <ProductCardGrid>
          {products.map((product) => (
            <ProductMobileCard
              key={product.id}
              name={product.name}
              image={product.images?.[0]}
              sku={product.sku}
              companyCode={product.companyCode}
              isActive={product.isActive}
              chips={[
                { label: product.category, tone: "primary", icon: "tag" },
                product.supplier && { label: product.supplier, tone: "blue", icon: "supplier", truncate: true },
                (product.commissionValue ?? 0) > 0 && { label: `Comm ${product.commissionValue}%`, tone: "orange" },
              ]}
              prices={[
                ...(showCost ? [{ label: "Cost", value: product.costPrice, color: "text-blue-600" }] : []),
                { label: "Price", value: product.sellingPrice, color: "text-green-600" },
                { label: "MRP", value: product.mrp },
              ]}
              packQty={getPackQuantity(product.unitOfMeasure)}
              stock={product.stock}
              minStock={product.minStock}
              unit={product.unitOfMeasure}
              selected={selectedIds.has(product.id)}
              onToggleSelect={() => toggleOne(product.id)}
              onOpen={(e) => handleRowOpen(e, `/dashboard/office/orange/products/${product.id}`, (h) => router.push(h))}
              onView={() => router.push(`/dashboard/office/orange/products/${product.id}`)}
              onEdit={() => onEdit(product)}
              onDelete={() => onDelete(product)}
            />
          ))}
        </ProductCardGrid>
        {pagination}
      </div>

      {/* ─── DESKTOP: Full Table (hidden below lg) ─── */}
      <div className="hidden lg:block">
        <div className="overflow-x-auto px-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4 w-10">
                  <Checkbox
                    checked={allPageSelected}
                    ref={(el) => { if (el) (el as any).indeterminate = somePageSelected && !allPageSelected; }}
                    onCheckedChange={toggleAll}
                  />
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => onSort("name")}
                >
                  <div className="flex items-center">
                    Product Name {getSortIcon("name")}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => onSort("category")}
                >
                  <div className="flex items-center">
                    Category {getSortIcon("category")}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => onSort("supplier")}
                >
                  <div className="flex items-center">
                    Supplier {getSortIcon("supplier")}
                  </div>
                </TableHead>
                <TableHead className="text-right">Commission</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead
                  className="text-right cursor-pointer hover:bg-muted/50"
                  onClick={() => onSort("stock")}
                >
                  <div className="flex items-center justify-end">
                    Stock {getSortIcon("stock")}
                  </div>
                </TableHead>
                {showCost && <TableHead className="text-right">Cost Price</TableHead>}
                <TableHead
                  className="text-right cursor-pointer hover:bg-muted/50"
                  onClick={() => onSort("sellingPrice")}
                >
                  <div className="flex items-center justify-end">
                    Selling Price {getSortIcon("sellingPrice")}
                  </div>
                </TableHead>
                <TableHead
                  className="text-right cursor-pointer hover:bg-muted/50"
                  onClick={() => onSort("mrp")}
                >
                  <div className="flex items-center justify-end">
                    MRP {getSortIcon("mrp")}
                  </div>
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* ── Select-all banner ── */}
              {allPageSelected && allFilteredCount > products.length && showPagination && (
                <TableRow className="bg-purple-50 hover:bg-purple-50">
                  <TableCell colSpan={showCost ? 11 : 10} className="py-2 text-center text-sm text-purple-800">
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
                  <TableCell colSpan={showCost ? 11 : 10} className="py-2 text-center text-sm text-purple-800 font-medium">
                    All <strong>{allFilteredCount}</strong> products are selected.
                  </TableCell>
                </TableRow>
              )}

              {products.map((product) => {
                const packQty = getPackQuantity(product.unitOfMeasure);
                const isMultiPack = packQty > 1;

                return (
                  <TableRow
                    key={product.id}
                    onClick={(e) => handleRowOpen(e, `/dashboard/office/orange/products/${product.id}`, (h) => router.push(h))}
                    title="Open product"
                    className={`${clickableRowClass} ${!product.isActive ? "opacity-60 bg-muted/20" : ""} ${selectedIds.has(product.id) ? "bg-purple-50/40" : ""}`}
                  >
                    <TableCell className="pl-4" onClick={stopRowClick}>
                      <Checkbox
                        checked={selectedIds.has(product.id)}
                        onCheckedChange={() => toggleOne(product.id)}
                      />
                    </TableCell>
                    <TableCell className="font-medium align-top">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          {product.name}
                          {product.stock === 0 ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-700">
                              <AlertTriangle className="w-3 h-3 mr-1" /> Out
                            </span>
                          ) : product.stock < product.minStock ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-destructive/10 text-destructive">
                              <AlertTriangle className="w-3 h-3 mr-1" /> Low
                            </span>
                          ) : null}
                        </div>
                        <div className="flex gap-2 text-[10px] text-muted-foreground font-mono">
                          <span>SKU: {product.sku}</span>
                          {product.companyCode && (
                            <span>CC: {product.companyCode}</span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                        <Tag className="w-3 h-3 mr-1" /> {product.category}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                        <Building2 className="w-3 h-3 mr-1" /> {product.supplier}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700">
                        <Percent className="w-3 h-3 mr-1" />
                        {product.commissionValue ?? 0}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      {product.isActive ? (
                        <Badge
                          variant="outline"
                          className="border-green-500 text-green-600 bg-green-50"
                        >
                          Active
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-gray-400 text-gray-500 bg-gray-100"
                        >
                          Inactive
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <span
                        className={
                          product.stock === 0
                            ? "text-red-600 font-bold"
                            : product.stock < product.minStock
                            ? "text-destructive font-medium"
                            : ""
                        }
                      >
                        {fmtQty(product.stock)} {product.unitOfMeasure}
                      </span>
                    </TableCell>
                    {showCost && (
                      <TableCell className="text-right">
                        <div className="text-blue-600">
                          LKR {product.costPrice.toLocaleString()}
                        </div>
                        {isMultiPack && product.costPrice > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            Pcs: {(product.costPrice / packQty).toFixed(2)}
                          </div>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <div className="text-green-600 font-medium">
                        LKR {product.sellingPrice.toLocaleString()}
                      </div>
                      {isMultiPack && product.sellingPrice > 0 && (
                        <div className="text-[10px] text-muted-foreground">
                          Pcs: {(product.sellingPrice / packQty).toFixed(2)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div>
                        {product.mrp && product.mrp > 0
                          ? `LKR ${product.mrp.toLocaleString()}`
                          : "-"}
                      </div>
                      {isMultiPack && product.mrp > 0 && (
                        <div className="text-[10px] text-muted-foreground">
                          Pcs: {(product.mrp / packQty).toFixed(2)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-slate-500 hover:text-orange-600 hover:bg-orange-50"
                          onClick={() =>
                            router.push(
                              `/dashboard/office/orange/products/${product.id}`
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
                );
              })}
            </TableBody>
          </Table>
        </div>
        {pagination}
      </div>
    </>
  );
}

// app/dashboard/admin/products/_components/ProductTable.tsx
"use client";

import { clickableRowClass, handleRowOpen, stopRowClick } from "@/components/ui/row-link";
import React, { useState } from "react";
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
  AlertTriangle,
  Building2,
  Tag,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  Percent,
  X,
  ShoppingBag,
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
}: ProductTableProps) {
  const router = useRouter();
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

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
      {/* ── DESKTOP TABLE (lg+) ── */}
      <div className="hidden lg:block overflow-x-auto px-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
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
            {products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={showCost ? 11 : 10} className="text-center py-8 text-muted-foreground">
                  No products found
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => (
                <TableRow key={product.id} onClick={(e) => handleRowOpen(e, `/dashboard/admin/products/${product.id}`, (h) => router.push(h))} title="Open product" className={clickableRowClass}>
                  <TableCell className="w-14 px-3 py-2">
                    {product.images?.[0] ? (
                      <button onClick={() => setLightboxImage(product.images[0])} className="focus:outline-none">
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="w-10 h-10 rounded object-cover border border-border hover:opacity-80 cursor-zoom-in transition-opacity"
                        />
                      </button>
                    ) : (
                      <div className="w-10 h-10 rounded border border-border bg-muted flex items-center justify-center">
                        <span className="text-muted-foreground text-[10px]">No img</span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">
                    <div className="flex flex-wrap items-center gap-2">
                      {product.name}
                      {product.retailOnly && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700">
                          <ShoppingBag className="w-3 h-3 mr-1" /> Retail Only
                        </span>
                      )}
                      {product.stock === 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                          <AlertTriangle className="w-3 h-3 mr-1" /> Out of Stock
                        </span>
                      ) : product.stock < product.minStock ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-destructive/10 text-destructive">
                          <AlertTriangle className="w-3 h-3 mr-1" /> Low Stock
                        </span>
                      ) : null}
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
                  <TableCell className="text-right">
                    <span className={
                      product.stock === 0 ? "text-red-600 font-bold"
                      : product.stock < product.minStock ? "text-destructive font-medium"
                      : ""
                    }>
                      {fmtQty(product.stock)} {product.unitOfMeasure}
                    </span>
                  </TableCell>
                  {showCost && (
                    <TableCell className="text-right text-blue-600">
                      LKR {product.costPrice.toLocaleString()}
                    </TableCell>
                  )}
                  <TableCell className="text-right text-green-600 font-medium">
                    LKR {product.sellingPrice.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    {product.mrp && product.mrp > 0 ? `LKR ${product.mrp.toLocaleString()}` : "-"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button variant="ghost" size="icon-sm" onClick={() => router.push(`/dashboard/admin/products/${product.id}`)}>
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => onEdit(product)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => onDelete(product)}>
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

      {/* ── MOBILE / TABLET CARDS (< lg) ── */}
      <div className="lg:hidden min-w-0 w-full">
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
                isActive={product.isActive ?? true}
                extraBadges={
                  product.retailOnly ? (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-purple-100 px-1.5 py-0.5 font-sans text-[10px] font-medium text-purple-700">
                      <ShoppingBag className="w-3 h-3" /> Retail Only
                    </span>
                  ) : null
                }
                chips={[
                  { label: product.category, tone: "primary", icon: "tag" },
                  product.supplier && { label: product.supplier, tone: "blue", icon: "supplier", truncate: true },
                  (product.commissionValue ?? 0) > 0 && { label: `Comm ${product.commissionValue}%`, tone: "orange" },
                ]}
                prices={[
                  ...(showCost ? [{ label: "Cost", value: product.costPrice, color: "text-blue-600" }] : []),
                  { label: "Selling", value: product.sellingPrice, color: "text-green-600" },
                  { label: "MRP", value: product.mrp },
                ]}
                stock={product.stock}
                minStock={product.minStock}
                unit={product.unitOfMeasure}
                onOpen={(e) => handleRowOpen(e, `/dashboard/admin/products/${product.id}`, (h) => router.push(h))}
                onView={() => router.push(`/dashboard/admin/products/${product.id}`)}
                onEdit={() => onEdit(product)}
                onDelete={() => onDelete(product)}
              />
            ))}
          </ProductCardGrid>
        )}
      </div>

      {/* ── PAGINATION ── */}
      {!loading && products.length > 0 && (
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

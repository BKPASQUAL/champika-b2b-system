"use client";

import { smartScore } from "@/lib/smart-search";
import React, { useState, useEffect } from "react";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Layers,
  AlertTriangle,
  DollarSign,
  MapPin,
  Search,
  RefreshCw,
  Store,
  Building2,
  Trash2,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Package,
  ArrowRightLeft,
} from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import { TablePagination } from "@/components/ui/TablePagination";

const ITEMS_PER_PAGE = 10;

export default function RetailInventoryPage() {
  const router = useRouter();
  const {
    data = null,
    loading,
    refetch: fetchData,
  } = useCachedFetch<any>(
    `/api/inventory?businessId=${BUSINESS_IDS.CHAMPIKA_RETAIL}`,
    null,
    () => toast.error("Error fetching stock data")
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const filteredProducts =
    data?.products?.filter(
      (p: any) =>
        smartScore(searchQuery.toLowerCase(), `${p?.name ?? ""} ${p?.sku ?? ""}`) > 0 ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase())
    ) || [];

  const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedProducts = filteredProducts.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

  const handleExportPDF = () => {
    if (!data || filteredProducts.length === 0)
      return toast.error("No data to export");
    const doc = new jsPDF();
    const date = new Date().toLocaleDateString();
    doc.setFontSize(16);
    doc.text("Champika Retail - Stock Control Report", 14, 15);
    doc.setFontSize(10);
    doc.text(`Generated: ${date}`, 14, 22);

    const tableRows = filteredProducts.map((p: any) => [
      p.sku,
      p.name,
      p.category || "-",
      Number(p.stock_quantity) || 0,
      Number(p.damaged_quantity) || 0,
      (Number(p.stock_quantity) || 0) + (Number(p.damaged_quantity) || 0),
      (Number(p.stock_quantity) || 0) <= (p.min_stock_level || 0)
        ? "Low/Out"
        : "OK",
    ]);

    autoTable(doc, {
      head: [["SKU", "Name", "Category", "Good", "Damaged", "Total", "Status"]],
      body: tableRows,
      startY: 30,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [22, 163, 74] },
    });
    doc.save(`Retail_Stock_Control_${new Date().toISOString().split("T")[0]}.pdf`);
    toast.success("PDF exported successfully");
  };

  const handleExportExcel = () => {
    if (!data || filteredProducts.length === 0)
      return toast.error("No data to export");
    const excelData = filteredProducts.map((p: any) => ({
      SKU: p.sku,
      Name: p.name,
      Category: p.category || "-",
      "Good Stock": Number(p.stock_quantity) || 0,
      "Damaged Stock": Number(p.damaged_quantity) || 0,
      "Total Units":
        (Number(p.stock_quantity) || 0) + (Number(p.damaged_quantity) || 0),
      "Unit Price (LKR)": Number(p.selling_price) || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Stock Control");
    XLSX.writeFile(
      wb,
      `Retail_Stock_Control_${new Date().toISOString().split("T")[0]}.xlsx`
    );
    toast.success("Excel exported successfully");
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-green-600" />
      </div>
    );
  }

  const totalDamaged = filteredProducts.reduce(
    (sum: number, p: any) => sum + (Number(p.damaged_quantity) || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-green-950">
            Stock Control
          </h1>
          <p className="text-muted-foreground mt-1">
            Monitor inventory levels and damages for Champika Retail.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={handleExportPDF} size="sm">
            <FileDown className="w-4 h-4 mr-2" /> PDF
          </Button>
          <Button variant="outline" onClick={handleExportExcel} size="sm">
            <FileSpreadsheet className="w-4 h-4 mr-2" /> Excel
          </Button>
          <Button variant="outline" onClick={fetchData} size="sm">
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button
            className="bg-green-600 hover:bg-green-700"
            onClick={() => router.push("/dashboard/office/retail/inventory/transfer")}
          >
            <ArrowRightLeft className="w-4 h-4 mr-2" /> Stock Transfer
          </Button>
          <Button
            variant="destructive"
            onClick={() =>
              router.push("/dashboard/office/retail/inventory/damage")
            }
          >
            <Trash2 className="w-4 h-4 mr-2" /> Report Damage
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="border-l-4 border-l-green-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Inventory Value
            </CardTitle>
            <DollarSign className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">
              LKR{" "}
              {data
                ? (data.stats.totalValue / 1000000).toFixed(2)
                : "0.00"}
              M
            </div>
            <p className="text-xs text-muted-foreground">Retail Stock Value</p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-red-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Out of Stock
            </CardTitle>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {data?.stats.outOfStock ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">Items unavailable</p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-orange-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Damaged Stock
            </CardTitle>
            <Trash2 className="w-4 h-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {totalDamaged}
            </div>
            <p className="text-xs text-muted-foreground">Marked as damaged</p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Low Stock
            </CardTitle>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              {data?.stats.lowStock ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">Below minimum level</p>
          </CardContent>
        </Card>
      </div>

      {/* Locations Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Store className="w-5 h-5 text-green-600" /> Location Overview
          </CardTitle>
          <CardDescription>
            Stock levels per warehouse location.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="border rounded-md">
            <Table>
              <TableHeader>
                <TableRow className="bg-green-50/50">
                  <TableHead>Location Name</TableHead>
                  <TableHead>Business Entity</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Good Stock</TableHead>
                  <TableHead className="text-right text-red-600">Damaged Items</TableHead>
                  <TableHead className="text-right">Stock Value</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!data || data.locations.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center py-4 text-muted-foreground"
                    >
                      No locations found.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.locations.map((loc: any) => (
                    <TableRow
                      key={loc.id}
                      className={`cursor-pointer transition-colors ${
                        loc.isDamageLocation
                          ? "bg-red-50/40 hover:bg-red-50/70"
                          : "hover:bg-muted/50"
                      }`}
                      onClick={() => {
                        if (loc.isDamageLocation || loc.id === "damage-location") {
                          router.push("/dashboard/office/retail/inventory/damage");
                        } else {
                          router.push(`/dashboard/office/retail/inventory/${loc.id}`);
                        }
                      }}
                    >
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {loc.isDamageLocation ? (
                            <Trash2 className="w-4 h-4 text-red-600" />
                          ) : (
                            <MapPin className="w-4 h-4 text-muted-foreground" />
                          )}
                          <span
                            className={
                              loc.isDamageLocation
                                ? "font-semibold text-red-700"
                                : ""
                            }
                          >
                            {loc.name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Building2 className="w-3 h-3" />
                          {loc.business}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={
                            loc.isDamageLocation
                              ? "bg-red-100 text-red-700 border-red-200"
                              : loc.status === "Active"
                              ? "bg-green-50 text-green-700"
                              : ""
                          }
                        >
                          {loc.isDamageLocation ? "Damaged" : loc.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-green-700">
                        {loc.isDamageLocation
                          ? "-"
                          : Number(loc.totalItems || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-red-600">
                        {Number(loc.totalDamaged || 0) > 0
                          ? Number(loc.totalDamaged).toLocaleString()
                          : loc.isDamageLocation
                          ? "0"
                          : "-"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        LKR {Number(loc.totalValue || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        {loc.isDamageLocation ? (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                              onClick={() =>
                                router.push("/dashboard/office/retail/inventory/damage/adjust")
                              }
                            >
                              Adjust Damaged
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs text-red-700 hover:bg-red-100"
                              onClick={() =>
                                router.push("/dashboard/office/retail/inventory/damage")
                              }
                            >
                              Reports
                            </Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() =>
                                router.push(`/dashboard/office/retail/inventory/${loc.id}/adjust`)
                              }
                            >
                              Adjust
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs text-emerald-600"
                              onClick={() =>
                                router.push(`/dashboard/office/retail/inventory/${loc.id}`)
                              }
                            >
                              View
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Master Inventory Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row justify-between gap-4 items-center">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-green-600" /> Master Inventory
              </CardTitle>
              <CardDescription>
                Full product stock levels for Champika Retail.
              </CardDescription>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name or SKU..."
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-green-50/50">
                  <TableHead>SKU</TableHead>
                  <TableHead>Product Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Good Stock</TableHead>
                  <TableHead className="text-right text-red-600">
                    Damaged
                  </TableHead>
                  <TableHead className="text-right">Total Units</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProducts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center py-8 text-muted-foreground"
                    >
                      <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      No products found
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedProducts.map((product: any) => {
                    const damaged = Number(product.damaged_quantity) || 0;
                    const good = Number(product.stock_quantity) || 0;
                    const minLevel = product.min_stock_level || 0;
                    return (
                      <TableRow key={product.id}>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {product.sku}
                        </TableCell>
                        <TableCell className="font-medium">
                          {product.name}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-normal">
                            {product.category || "-"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-bold text-green-700">
                          {good}
                        </TableCell>
                        <TableCell className="text-right font-bold text-red-600">
                          {damaged > 0 ? damaged : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {good + damaged}
                        </TableCell>
                        <TableCell className="text-center">
                          {good === 0 ? (
                            <Badge variant="destructive">Out of Stock</Badge>
                          ) : good <= minLevel ? (
                            <Badge className="bg-amber-500 hover:bg-amber-600">
                              Low Stock
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-green-600 bg-green-50"
                            >
                              In Stock
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredProducts.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
          />
        </CardContent>
      </Card>
    </div>
  );
}

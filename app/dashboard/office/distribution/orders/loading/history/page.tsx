// app/dashboard/office/distribution/orders/loading/history/page.tsx
"use client";

import { useScrollListOnPageChange } from "@/hooks/useScrollListOnPageChange";
import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Truck,
  Search,
  Filter,
  Loader2,
  Package,
  Calendar,
  RefreshCw,
  Printer,
  Download,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  FileText,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import {
  downloadLoadingSheet,
  printLoadingSheet,
  printLoadingOutstandingReport,
  downloadLoadingOutstandingReport,
  shareLoadingOutstandingReport,
} from "@/app/dashboard/admin/orders/loading/history/print-loading-sheet";
import { useOrderPortal } from "@/app/dashboard/office/distribution/orders/_components/useOrderPortal";

interface OrderRow {
  id: string;
  orderId: string;
  invoiceId?: string | null;
  invoiceNo: string | null;
  totalAmount: number;
}

interface LoadingHistory {
  id: string;
  loadId: string;
  loadingDate: string;
  lorryNumber: string;
  driverName: string;
  helperName: string;
  status: string;
  totalOrders: number;
  totalAmount: number;
  orders: OrderRow[];
  createdAt: string;
}

export default function DistributionDeliveryHistoryPage() {
  const router = useRouter();
  const { basePath, businessId } = useOrderPortal();

  const [history, setHistory] = useState<LoadingHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  useScrollListOnPageChange(currentPage);
  const PAGE_SIZE = 10;

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/orders/loading/history?businessId=${businessId}`);
      if (!res.ok) throw new Error("Failed to fetch delivery history");
      setHistory(await res.json());
    } catch {
      toast.error("Failed to load delivery history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  const handlePrint = async (e: React.MouseEvent, loadId: string) => {
    e.stopPropagation();
    if (printingId || downloadingId) return;
    setPrintingId(loadId);
    await printLoadingSheet(loadId);
    setPrintingId(null);
  };

  const handleDownload = async (e: React.MouseEvent, loadId: string) => {
    e.stopPropagation();
    if (printingId || downloadingId) return;
    setDownloadingId(loadId);
    await downloadLoadingSheet(loadId);
    setDownloadingId(null);
  };

  const toggleExpand = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const filteredHistory = history.filter((load) => {
    const matchesSearch =
      (load.loadId ?? "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (load.lorryNumber ?? "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (load.driverName ?? "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || load.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedHistory = filteredHistory.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const totalLoads = history.length;
  const inTransitCount = history.filter((l) => l.status === "In Transit").length;
  const completedCount = history.filter((l) => l.status === "Completed").length;
  const totalOrdersDelivered = history.reduce((sum, load) => sum + load.totalOrders, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight">Loading Deliveries</h1>
          <p className="text-muted-foreground mt-1">History of dispatched delivery loads.</p>
        </div>
        <Button variant="outline" size="icon" onClick={fetchHistory} title="Refresh">
          <RefreshCw className={loading ? "animate-spin" : ""} />
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Loads</CardTitle>
            <Truck className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalLoads}</div>
            <p className="text-xs text-muted-foreground mt-1">All time deliveries</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">In Transit</CardTitle>
            <Truck className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{inTransitCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Currently delivering</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Completed</CardTitle>
            <Package className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{completedCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Successfully delivered</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <Package className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalOrdersDelivered}</div>
            <p className="text-xs text-muted-foreground mt-1">Orders delivered</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <CardTitle>Recent Deliveries</CardTitle>
            <div className="flex gap-2">
              <div className="relative flex-1 md:w-[300px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search Load ID, Vehicle, or Driver..."
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  className="pl-9"
                />
              </div>
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setCurrentPage(1); }}>
                <SelectTrigger className="w-[180px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Filter Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="In Transit">In Transit</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Load ID</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Responsible Person</TableHead>
                  <TableHead className="text-center">Orders</TableHead>
                  <TableHead className="text-right">Total Value</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-16">
                      <div className="flex justify-center items-center">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredHistory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <Truck className="h-12 w-12 text-muted-foreground/30" />
                        <p className="font-medium">No delivery history found</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedHistory.map((load) => {
                    const isExpanded = expandedIds.has(load.id);
                    return (
                      <React.Fragment key={load.id}>
                        <TableRow
                          className="hover:bg-muted/50 cursor-pointer group"
                          onClick={() => router.push(`${basePath}/orders/loading/history/${load.id}`)}
                        >
                          <TableCell onClick={(e) => toggleExpand(e, load.id)} className="pl-3">
                            {isExpanded
                              ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                              : <ChevronDown className="w-4 h-4 text-muted-foreground" />
                            }
                          </TableCell>
                          <TableCell className="font-medium font-mono">{load.loadId}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              {new Date(load.loadingDate).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Truck className="w-4 h-4 text-muted-foreground" />
                              <span className="font-medium">{load.lorryNumber}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary">
                                {(load.driverName ?? "?").charAt(0).toUpperCase()}
                              </div>
                              <div className="flex flex-col">
                                <span className="text-sm font-medium">{load.driverName}</span>
                                {load.helperName && <span className="text-xs text-muted-foreground">+ {load.helperName}</span>}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline" className="font-semibold">{load.totalOrders}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            Rs. {load.totalAmount.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge className={load.status === "Completed" ? "bg-green-600 hover:bg-green-700" : "bg-blue-600 hover:bg-blue-700 text-white"}>
                              {load.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end items-center gap-1">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50" title="Customer Outstanding PDF Options" onClick={(e) => e.stopPropagation()}>
                                    <FileText className="w-4 h-4 text-red-600" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); printLoadingOutstandingReport(load.id); }} className="cursor-pointer gap-2 text-red-700 focus:text-red-800 focus:bg-red-50">
                                    <Printer className="w-4 h-4 text-red-600" /> Print Outstanding PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); downloadLoadingOutstandingReport(load.id); }} className="cursor-pointer gap-2 text-red-700 focus:text-red-800 focus:bg-red-50">
                                    <Download className="w-4 h-4 text-red-600" /> Download Outstanding PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); shareLoadingOutstandingReport(load.id); }} className="cursor-pointer gap-2 text-red-700 focus:text-red-800 focus:bg-red-50">
                                    <Share2 className="w-4 h-4 text-red-600" /> Share Outstanding PDF
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                onClick={(e) => handlePrint(e, load.id)} disabled={printingId === load.id || downloadingId === load.id} title="Print Loading Sheet">
                                {printingId === load.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                                onClick={(e) => handleDownload(e, load.id)} disabled={printingId === load.id || downloadingId === load.id} title="Download Loading Sheet PDF">
                                {downloadingId === load.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                              </Button>
                              <ChevronRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors ml-1" />
                            </div>
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow className="bg-slate-50 hover:bg-slate-50">
                            <TableCell colSpan={9} className="py-3 px-6">
                              <div className="flex flex-wrap gap-1.5">
                                {load.orders.length === 0 ? (
                                  <span className="text-xs text-muted-foreground">No orders</span>
                                ) : (
                                  load.orders.map((o) => {
                                    const hasInvoice = !!o.invoiceId;
                                    return (
                                      <button
                                        key={o.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (hasInvoice) {
                                            window.open(`${basePath}/invoices/${o.invoiceId}`, "_blank");
                                          } else {
                                            toast.error("Invoice details not available");
                                          }
                                        }}
                                        className={`flex items-center gap-1 text-xs font-mono bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded transition-all ${
                                          hasInvoice
                                            ? "hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 cursor-pointer"
                                            : "opacity-60 cursor-not-allowed"
                                        }`}
                                        title={hasInvoice ? "Click to view invoice" : "Invoice not available"}
                                      >
                                        <FileText className="h-3 w-3 text-indigo-400" />
                                        {o.invoiceNo || o.orderId}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-2 pt-4">
              <p className="text-sm text-muted-foreground">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredHistory.length)} of {filteredHistory.length} loads
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                  .reduce<(number | "…")[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === "…" ? (
                      <span key={`ellipsis-${i}`} className="px-1 text-muted-foreground text-sm">…</span>
                    ) : (
                      <Button
                        key={p}
                        variant={safePage === p ? "default" : "outline"}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setCurrentPage(p as number)}
                      >
                        {p}
                      </Button>
                    )
                  )}
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

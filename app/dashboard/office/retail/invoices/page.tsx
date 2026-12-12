"use client";

import { useScrollListOnPageChange } from "@/hooks/useScrollListOnPageChange";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { printInvoice, downloadInvoice } from "./print-utils";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Search,
  FileText,
  Loader2,
  Eye,
  Printer,
  Download,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CustomerLink, clickableRowClass, handleRowOpen } from "@/components/ui/row-link";
import { useSessionScroll } from "@/hooks/useSessionState";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { BUSINESS_IDS, BUSINESS_NAMES } from "@/app/config/business-constants";

type PaymentStatus = "Paid" | "Unpaid" | "Partial" | "Overdue";
type OrderStatus = "Pending" | "Processing" | "Delivered" | "Cancelled";

interface Invoice {
  id: string;
  invoiceNo: string;
  invoiceDate: string; // From API
  createdAt: string; // Fallback
  customerName: string;
  customerId?: string | null;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: PaymentStatus;
  orderStatus: OrderStatus;
  businessId?: string;
  manualInvoiceNo?: string;
}

const STORAGE_KEYS = {
  search: "retail_invoices_search",
  status: "retail_invoices_status",
  page: "retail_invoices_page",
};

const getStoredValue = (key: string, defaultValue: string) => {
  if (typeof window !== "undefined") {
    const [navigation] = performance.getEntriesByType("navigation");
    if (navigation && (navigation as PerformanceNavigationTiming).type === "reload") {
      sessionStorage.removeItem(key);
      return defaultValue;
    }
    return sessionStorage.getItem(key) || defaultValue;
  }
  return defaultValue;
};

export default function RetailInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const router = useRouter();
  const pageRootRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(() => getStoredValue(STORAGE_KEYS.search, ""));
  const [statusFilter, setStatusFilter] = useState<string>(() => getStoredValue(STORAGE_KEYS.status, "all"));

  const [currentPage, setCurrentPage] = useState(() => {
  useScrollListOnPageChange(currentPage);
    const val = getStoredValue(STORAGE_KEYS.page, "1");
    return parseInt(val, 10) || 1;
  });
  const itemsPerPage = 10;

  const [businessName, setBusinessName] = useState("");
  const [currentBusinessId, setCurrentBusinessId] = useState<string | null>(
    null,
  );

  const fetchInvoices = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await fetch(`/api/invoices?businessId=${BUSINESS_IDS.CHAMPIKA_RETAIL}`);
      if (!response.ok) throw new Error("Failed to fetch invoices");

      const data = await response.json();
      setInvoices(data);
    } catch (error: any) {
      toast.error(error.message || "Failed to load invoices");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const user = getUserBusinessContext();
    if (user) {
      setBusinessName(user.businessName ?? BUSINESS_NAMES[BUSINESS_IDS.CHAMPIKA_RETAIL]);
      setCurrentBusinessId(BUSINESS_IDS.CHAMPIKA_RETAIL);
    }
    fetchInvoices();
  }, [fetchInvoices]);

  // Synchronize filters to sessionStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(STORAGE_KEYS.search, searchQuery);
    }
  }, [searchQuery]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(STORAGE_KEYS.status, statusFilter);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(STORAGE_KEYS.page, currentPage.toString());
    }
  }, [currentPage]);

  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const handleRefreshAll = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCurrentPage(1);
    Object.values(STORAGE_KEYS).forEach((k) => sessionStorage.removeItem(k));
    fetchInvoices();
  };

  const filteredInvoices = useMemo(() => {
    let filtered = invoices;

    if (currentBusinessId) {
      filtered = filtered.filter((inv) => inv.businessId === currentBusinessId);
    }

    if (searchQuery) {
      filtered = filtered.filter(
        (inv) =>
          inv.invoiceNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
          inv.customerName.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((inv) => inv.status === statusFilter);
    }

    return [...filtered].sort((a, b) =>
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [searchQuery, statusFilter, invoices, currentBusinessId]);

  const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedInvoices = filteredInvoices.slice(startIndex, endIndex);

  const getStatusBadge = (status: PaymentStatus) => {
    const variants: Record<PaymentStatus, { variant: any; className: string }> =
      {
        Paid: {
          variant: "default",
          className: "bg-green-500 hover:bg-green-600",
        },
        Unpaid: {
          variant: "secondary",
          className: "bg-red-500 hover:bg-red-600 text-white",
        },
        Partial: {
          variant: "secondary",
          className: "bg-orange-500 hover:bg-orange-600 text-white",
        },
        Overdue: { variant: "destructive", className: "" },
      };

    const config = variants[status] || variants.Unpaid;
    return (
      <Badge variant={config.variant} className={config.className}>
        {status}
      </Badge>
    );
  };

  const getOrderStatusBadge = (status: OrderStatus) => {
    const variants: Record<OrderStatus, { variant: any; className: string }> = {
      Pending: {
        variant: "secondary",
        className: "bg-yellow-100 text-yellow-800",
      },
      Processing: {
        variant: "secondary",
        className: "bg-blue-100 text-blue-800",
      },
      Delivered: {
        variant: "default",
        className: "bg-green-100 text-green-800",
      },
      Cancelled: {
        variant: "secondary",
        className: "bg-gray-100 text-gray-800",
      },
    };

    const config = variants[status] || variants.Pending;
    return (
      <Badge variant={config.variant} className={config.className}>
        {status}
      </Badge>
    );
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-LK", {
      style: "currency",
      currency: "LKR",
      minimumFractionDigits: 2,
    }).format(amount);
  };

  // ✅ ROBUST DATE FORMATTER
  const formatDate = (
    dateString: string | null | undefined,
    fallbackString?: string,
  ) => {
    const validDate = dateString || fallbackString;
    if (!validDate) return "N/A";

    try {
      return new Date(validDate).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch (e) {
      return "Invalid Date";
    }
  };

  const stats = {
    total: filteredInvoices.length,
    paid: filteredInvoices.filter((i) => i.status === "Paid").length,
    unpaid: filteredInvoices.filter((i) => i.status === "Unpaid").length,
    totalValue: filteredInvoices.reduce((sum, i) => sum + i.totalAmount, 0),
  };

  // Back from a bill / customer profile lands on the same scroll position
  useSessionScroll("retail-invoices-list", !isLoading && invoices.length > 0, pageRootRef);

  return (
    <div ref={pageRootRef} className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold text-gray-900">Retail Invoices</h1>
          <p className="text-gray-500 text-sm mt-0.5">{businessName}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="icon"
            onClick={handleRefreshAll}
            disabled={isLoading}
            title="Refresh Data"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
          <Link href="/dashboard/office/retail/invoices/search-invoice">
            <Button variant="outline">
              <Search className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Search Invoice</span>
            </Button>
          </Link>
          <Link href="/dashboard/office/retail/invoices/create">
            <Button className="bg-green-600 hover:bg-green-700">
              <Plus className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Create Invoice</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Stats cards — 2×2 on mobile, 4 across on md+ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-1 pt-3 px-4">
            <CardTitle className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Total
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1 pt-3 px-4">
            <CardTitle className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Paid
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold text-green-600">{stats.paid}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1 pt-3 px-4">
            <CardTitle className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Unpaid
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold text-red-600">{stats.unpaid}</div>
          </CardContent>
        </Card>
        <Card className="col-span-2 md:col-span-1">
          <CardHeader className="pb-1 pt-3 px-4">
            <CardTitle className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Total Value
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-sm sm:text-base xl:text-2xl font-bold text-primary truncate">
              {formatCurrency(stats.totalValue)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <CardTitle>Invoice List</CardTitle>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Search invoices..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-40">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                  <SelectItem value="Unpaid">Unpaid</SelectItem>
                  <SelectItem value="Partial">Partial</SelectItem>
                  <SelectItem value="Overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
              <h3 className="text-lg font-medium text-gray-900 mb-1">
                No invoices found
              </h3>
              <p className="text-gray-500">
                {searchQuery || statusFilter !== "all"
                  ? "Try adjusting your filters"
                  : "Get started by creating your first invoice"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Mobile card list */}
              <div className="xl:hidden space-y-4">
                {paginatedInvoices.map((invoice) => (
                  <Link key={invoice.id} href={`/dashboard/office/retail/invoices/${invoice.id}`}>
                    <div className="border rounded-lg p-4 bg-white hover:bg-gray-50 space-y-3">
                      {/* Top row: invoice no + badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm">{invoice.invoiceNo}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{invoice.customerName}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {getStatusBadge(invoice.status)}
                          {getOrderStatusBadge(invoice.orderStatus)}
                        </div>
                      </div>
                      {/* Amount row */}
                      <div className="grid grid-cols-3 gap-2 border-t pt-3">
                        <div>
                          <p className="text-[10px] uppercase text-gray-400 tracking-wide">Total</p>
                          <p className="font-bold text-sm">{formatCurrency(invoice.totalAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-gray-400 tracking-wide">Paid</p>
                          <p className="font-semibold text-sm text-green-600">{formatCurrency(invoice.paidAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-gray-400 tracking-wide">Due</p>
                          <p className="font-semibold text-sm text-red-500">{formatCurrency(invoice.dueAmount)}</p>
                        </div>
                      </div>
                      {/* Date + actions */}
                      <div className="flex items-center justify-between border-t pt-2">
                        <p className="text-xs text-gray-400">{formatDate(invoice.invoiceDate, invoice.createdAt)}</p>
                        <div className="flex items-center gap-1" onClick={(e) => e.preventDefault()}>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => printInvoice(invoice.id)}>
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => downloadInvoice(invoice.id)}>
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden xl:block border rounded-lg overflow-x-auto">
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow className="bg-gray-50">
                      <TableHead className="font-semibold">Invoice No</TableHead>
                      <TableHead className="font-semibold">Date</TableHead>
                      <TableHead className="font-semibold">Customer</TableHead>
                      <TableHead className="text-right font-semibold">Amount</TableHead>
                      <TableHead className="text-right font-semibold">Paid</TableHead>
                      <TableHead className="text-right font-semibold">Due</TableHead>
                      <TableHead className="text-center font-semibold">Payment</TableHead>
                      <TableHead className="text-center font-semibold">Status</TableHead>
                      <TableHead className="text-right font-semibold">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedInvoices.map((invoice) => (
                      <TableRow
                        key={invoice.id}
                        onClick={(e) => handleRowOpen(e, `/dashboard/office/retail/invoices/${invoice.id}`, (h) => router.push(h))}
                        title="Open bill"
                        className={clickableRowClass}
                      >
                        <TableCell className="font-medium">{invoice.invoiceNo}</TableCell>
                        <TableCell>{formatDate(invoice.invoiceDate, invoice.createdAt)}</TableCell>
                        <TableCell>
                          <CustomerLink
                            href={invoice.customerId ? `/dashboard/office/retail/customers/${invoice.customerId}` : null}
                            name={invoice.customerName}
                          />
                        </TableCell>
                        <TableCell className="text-right font-medium">{formatCurrency(invoice.totalAmount)}</TableCell>
                        <TableCell className="text-right text-green-600">{formatCurrency(invoice.paidAmount)}</TableCell>
                        <TableCell className="text-right text-red-600">{formatCurrency(invoice.dueAmount)}</TableCell>
                        <TableCell className="text-center">{getStatusBadge(invoice.status)}</TableCell>
                        <TableCell className="text-center">{getOrderStatusBadge(invoice.orderStatus)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link href={`/dashboard/office/retail/invoices/${invoice.id}`}>
                              <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            </Link>
                            <Button variant="ghost" size="icon" onClick={() => printInvoice(invoice.id)}><Printer className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => downloadInvoice(invoice.id)}><Download className="h-4 w-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between px-1">
                <div className="text-xs sm:text-sm text-muted-foreground">
                  {startIndex + 1}–{Math.min(endIndex, filteredInvoices.length)} of {filteredInvoices.length}
                </div>
                <div className="flex items-center space-x-1">
                  <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage(1)} disabled={currentPage === 1}>
                    <ChevronsLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))} disabled={currentPage === 1}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <div className="text-sm font-medium px-2">
                    {currentPage} / {totalPages || 1}
                  </div>
                  <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))} disabled={currentPage === totalPages || totalPages === 0}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages || totalPages === 0}>
                    <ChevronsRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

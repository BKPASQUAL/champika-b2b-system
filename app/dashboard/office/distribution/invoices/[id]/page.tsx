"use client";

import Link from "next/link";
import React, { useState, useEffect, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  FileText,
  Calendar,
  User,
  History,
  Edit,
  Loader2,
  Phone,
  CheckCircle2,
  Clock,
  Package,
  CreditCard,
  Undo2,
  Banknote,
  Percent,
  Download,
  Share2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// Import the updated print utils
import { downloadInvoice, printInvoice } from "../print-utils";
import { shareInvoice } from "@/app/lib/invoice-print";
import { DocumentAttachments } from "@/components/ui/DocumentAttachments";
import { CancelInvoiceButton } from "@/components/ui/CancelInvoiceButton";
import { InvoicePdfPreviewCard } from "@/components/ui/InvoicePdfPreviewCard";

import { toast } from "sonner";
import { cn } from "@/lib/utils";

// --- Interfaces ---
interface InvoiceHistory {
  id: string;
  changedAt: string;
  changedBy: string;
  reason: string;
  previousTotal: number;
  previousStatus?: string;
  newStatus?: string | null;
  previousItems?: any[];
}

interface ReturnRecord {
  id: string;
  return_number: string;
  created_at: string;
  quantity: number;
  return_type: string;
  reason: string;
  products: {
    name: string;
    sku: string;
    selling_price: number;
  };
  profiles: {
    full_name: string;
  };
}

interface PaymentRecord {
  id: string;
  amount: number;
  payment_date: string;
  method: string;
  receipt_number?: string | null;
  cheque_no?: string;
  cheque_status?: string;
  cheque_date?: string;
}

export default function DistributionViewInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromProduct = searchParams?.get("fromProduct");

  const [loading, setLoading] = useState(true);
  const [invoice, setInvoice] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  // History State
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLogs, setHistoryLogs] = useState<InvoiceHistory[]>([]);

  // Returns State
  const [returnsLoading, setReturnsLoading] = useState(true);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);

  // Share state
  const [sharing, setSharing] = useState(false);

  // History collapse state
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);

  const fetchInvoice = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch(`/api/invoices/${id}`);
      if (!res.ok) throw new Error("Failed to load invoice");
      const data = await res.json();
      setInvoice(data);
    } catch (error) {
      toast.error("Error loading invoice details");
      if (!silent) router.push("/dashboard/office/distribution/invoices");
    } finally {
      if (!silent) setLoading(false);
      else setRefreshing(false);
    }
  };

  const fetchReturns = async () => {
    try {
      const res = await fetch(`/api/invoices/${id}/returns?includeUnlinked=true`);
      if (res.ok) {
        const data = await res.json();
        setReturns(data);
        // Good returns were just taken off this bill — reload the totals
        const applied = Number(res.headers.get("X-Returns-Applied") || 0);
        if (applied > 0) {
          toast.success(`${applied} good return(s) deducted from this bill`);
          fetchInvoice(true);
          fetchHistory();
        }
      }
    } catch (error) {
      console.error("Failed to fetch returns");
    } finally {
      setReturnsLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoice();
    fetchReturns();
    fetchHistory();
  }, [id, router]);

  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/invoices/${id}/history`);
      if (res.ok) {
        const data = await res.json();
        setHistoryLogs(data);
      }
    } catch (error) {
      console.error("Failed to fetch history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSharePdf = () =>
    shareInvoice(id, "distribution", invoice?.invoiceNo || "", setSharing);

  const getInitials = (name: string) => {
    return name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  const renderOrderStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      Pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
      Processing: "bg-blue-50 text-blue-700 border-blue-200",
      Loading: "bg-indigo-50 text-indigo-700 border-indigo-200",
      "In Transit": "bg-purple-50 text-purple-700 border-purple-200",
      Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
      Cancelled: "bg-red-50 text-red-700 border-red-200",
    };

    const icons: Record<string, any> = {
      Pending: Clock,
      Processing: Package,
      Loading: Package,
      "In Transit": Package,
      Delivered: CheckCircle2,
      Cancelled: Package,
    };

    const Icon = icons[status] || FileText;

    return (
      <Badge
        variant="outline"
        className={`px-3 py-1 gap-1.5 ${styles[status] || "bg-gray-50"}`}
      >
        <Icon className="w-3.5 h-3.5" />
        {status}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!invoice) return null;

  // --- Calculations ---
  // Only Good returns are shown against the bill
  const returnsList = (returns || []).filter((r: any) => r.return_type === "Good");
  // Value a return took off this bill (stored as [CREDIT:x] when applied)
  const returnCredit = (r: any) =>
    r.credit != null
      ? Number(r.credit)
      : (Number(r.quantity) || 0) * Number(r.products?.selling_price || 0);
  const adjustedReturns = returnsList.filter((r: any) => r.adjusted);
  const pendingReturns = returnsList.filter(
    (r: any) => !r.adjusted && !r.settled_in_payment && !r.linked
  );
  // Returns already taken off the bill — the line items show the reduced qty
  const returnsDeduction = adjustedReturns.reduce((acc: number, r: any) => acc + returnCredit(r), 0);
  const returnsTotal = returnsDeduction;
  const pendingReturnsValue = pendingReturns.reduce(
    (acc: number, r: any) => acc + (Number(r.quantity) || 0) * Number(r.products?.selling_price || 0),
    0
  );
  const totalRefunded = returnsDeduction;

  const renderReturnAction = (ret: any) => {
    if (ret.adjusted) {
      return (
        <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200">
          Deducted
        </Badge>
      );
    }
    if (ret.settled_in_payment) {
      return (
        <Badge variant="outline" className="text-[10px] text-blue-700 bg-blue-50 border-blue-200">
          Used in payment
        </Badge>
      );
    }
    if (ret.linked) {
      // Older return made against this bill (before deductions were marked)
      return (
        <Badge variant="outline" className="text-[10px] text-slate-600 bg-slate-50 border-slate-200">
          On this bill
        </Badge>
      );
    }
    // Office returns are deducted automatically when the bill loads.
    // Anything still here is a rep return waiting for pickup/payment, or one that failed.
    return (
      <Badge
        variant="outline"
        className="text-[10px] text-amber-700 bg-amber-50 border-amber-200"
        title="Not deducted from this bill yet"
      >
        Not deducted
      </Badge>
    );
  };

  const paymentsList: PaymentRecord[] = invoice.payments || [];
  // Use the DB-stored paidAmount (correctly updated on cheque reversals) as the authoritative value
  const totalPaid = Number(invoice.paidAmount ?? 0);

  const netTotal = invoice.grandTotal;
  const extraDiscountAmount = Number(invoice.extraDiscountAmount || 0);
  const cashDiscountAmount = Number(invoice.cashDiscountAmount || 0);
  const itemsSubtotal = (invoice.items || []).reduce(
    (acc: number, item: any) => acc + (Number(item.total) || 0),
    0
  );
  const subTotalGross = itemsSubtotal > 0 ? itemsSubtotal + returnsDeduction : netTotal + returnsDeduction + extraDiscountAmount + cashDiscountAmount;
  const balanceDue = netTotal - totalPaid;

  const totalItemsQty = invoice.items.reduce(
    (acc: number, item: any) => acc + item.quantity,
    0
  );
  const totalFreeQty = invoice.items.reduce(
    (acc: number, item: any) => acc + item.freeQuantity,
    0
  );

  return (
    <div className="bg-muted/40 p-3 md:p-4 lg:p-0">
      <div className="mx-auto space-y-4">
        {/* --- Top Header Section --- */}
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3 xl:gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-full bg-background shrink-0"
                onClick={() => {
                  if (fromProduct) {
                    router.push(`/dashboard/office/distribution/products/${fromProduct}`);
                  } else {
                    router.back();
                  }
                }}
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Invoice {invoice.invoiceNo}
              </h1>
              {renderOrderStatusBadge(invoice.orderStatus || "Pending")}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground ml-10 sm:ml-11">
              Created on{" "}
              {new Date(invoice.date).toLocaleDateString(undefined, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 xl:flex xl:flex-wrap xl:items-center xl:justify-end [&>button]:w-full xl:[&>button]:w-auto">
            {/* Refresh Button */}
            <Button
              variant="outline"
              size="sm"
              className={`bg-background h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm`}
              onClick={() => { fetchInvoice(true); fetchReturns(); }}
              disabled={refreshing}
            >
              <RefreshCw className={`w-4 h-4 sm:mr-2 text-muted-foreground ${refreshing ? "animate-spin" : ""}`} />
              <span className="truncate max-w-full">{refreshing ? "Refreshing…" : "Refresh"}</span>
            </Button>

            {/* History Sheet */}
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchHistory}
                  className={`bg-background h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm`}
                >
                  <History className="w-4 h-4 sm:mr-2 text-muted-foreground" />
                  History
                </Button>
              </SheetTrigger>
              <SheetContent className="sm:max-w-md">
                <SheetHeader>
                  <SheetTitle>Audit History</SheetTitle>
                </SheetHeader>
                <div className="mt-4 space-y-4">
                  {historyLoading ? (
                    <div className="flex justify-center items-center py-16">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                  ) : historyLogs.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
                      No modifications recorded.
                    </div>
                  ) : (
                    <div className="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:w-0.5 before:bg-slate-200">
                      {historyLogs.map((log) => (
                        <div key={log.id} className="relative flex gap-4">
                          <div
                            className="absolute left-0 mt-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-blue-500 z-10"
                            style={{ marginLeft: "15px" }}
                          ></div>
                          <div className="ml-10 w-full space-y-2">
                            <div className="flex justify-between items-center">
                              <span className="font-semibold text-sm">
                                {log.changedBy}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {new Date(log.changedAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 rounded-md border text-sm">
                              <p className="text-slate-700 font-medium">
                                {log.reason}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            {/* Download Button */}
            <Button
              variant="outline"
              size="sm"
              className={`bg-background h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm`}
              onClick={() => downloadInvoice(id)}
            >
              <Download className="w-4 h-4 sm:mr-2 text-muted-foreground" />
              <span className="truncate max-w-full">Download</span>
            </Button>

            {/* Print Button — choose Normal price or MRP format */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={`bg-background h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm`}
                  disabled={!["Loading", "In Transit", "Delivered"].includes(invoice.orderStatus)}
                  title={
                    !["Loading", "In Transit", "Delivered"].includes(invoice.orderStatus)
                      ? "Printing is only available once the order reaches Loading, In Transit, or Delivered"
                      : undefined
                  }
                >
                  <Printer className="w-4 h-4 sm:mr-2 text-muted-foreground" />
                  <span className="truncate max-w-full">Print</span>
                  <ChevronDown className="hidden sm:block w-3 h-3 ml-1 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => printInvoice(id, "distribution", "STANDARD")}>
                  <Printer className="w-4 h-4 mr-2" /> Print – Normal Price
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => printInvoice(id, "distribution", "MRP")}>
                  <Printer className="w-4 h-4 mr-2" /> Print – With MRP
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Share PDF Button */}
            <Button
              variant="outline"
              size="sm"
              className="h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm bg-green-50 border-green-200 text-green-700 hover:bg-green-100 hover:text-green-800 cursor-pointer"
              onClick={handleSharePdf}
              disabled={sharing}
            >
              {sharing ? (
                <Loader2 className="w-4 h-4 sm:mr-2 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4 sm:mr-2" />
              )}
              <span className="truncate max-w-full">{sharing ? "Sharing…" : "Share"}</span>
            </Button>

            <CancelInvoiceButton
              id={id}
              invoiceNo={invoice?.invoiceNo || ""}
              orderStatus={invoice?.orderStatus || ""}
              onSuccess={() => { fetchInvoice(true); fetchReturns(); }}
              className="w-full xl:w-auto h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm"
              labelClassName="truncate max-w-full"
              label="Cancel"
            />

            <Button
              size="sm"
              className="h-auto min-h-9 flex-col gap-1 px-1 py-2 text-[11px] leading-none sm:flex-row sm:gap-0 sm:px-3 sm:text-sm"
              onClick={() =>
                router.push(
                  `/dashboard/office/distribution/invoices/${id}/edit`
                )
              }
            >
              <Edit className="w-4 h-4 sm:mr-2" />
              <span className="truncate max-w-full"><span className="sm:hidden">Edit</span><span className="hidden sm:inline">Edit Invoice</span></span>
            </Button>
          </div>
        </div>

        {/* --- Main Content Grid --- */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* LEFT COLUMN */}
          <div className="lg:col-span-2 space-y-4">
            {/* Stakeholders Card */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Card className="shadow-sm border-l-4 border-l-blue-500">
                <CardHeader className="pb-1 pt-3">
                  <CardDescription className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                    Bill To
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-start gap-4">
                  <Avatar className="h-10 w-10 border bg-blue-50 text-blue-600">
                    <AvatarFallback>
                      {getInitials(invoice.customer?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-base leading-none">
                      {invoice.customer?.id ? (<Link href={`/dashboard/office/distribution/customers/${invoice.customer.id}`} title="Open customer profile" className="hover:text-blue-600 hover:underline underline-offset-2">{invoice.customer?.shop || invoice.customer?.name}</Link>) : invoice.customer?.shop}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {invoice.customer?.name}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                      <Phone className="w-3 h-3" />{" "}
                      <span>{invoice.customer?.phone || "N/A"}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader className="pb-1 pt-3">
                  <CardDescription className="text-xs font-semibold uppercase tracking-wider">
                    Sales Representative
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-start gap-4">
                  <Avatar className="h-10 w-10 border">
                    <AvatarFallback>
                      <User className="w-5 h-5 text-muted-foreground" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-base leading-none">
                      {invoice.salesRep}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Authorized Agent
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Line Items Table */}
            <Card className="shadow-sm overflow-hidden">
              <CardHeader className="bg-slate-50/50 border-b py-3">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-lg font-semibold">Line Items</CardTitle>
                  <Badge variant="outline" className="font-normal">
                    {invoice.items.length} Items
                  </Badge>
                </div>
              </CardHeader>

              {/* ── Desktop table (lg+) ── */}
              <CardContent className="p-0 hidden lg:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                      <TableHead className="w-[35%] pl-6">Product Details</TableHead>
                      <TableHead className="text-center w-[10%]">Qty</TableHead>
                      <TableHead className="text-center w-[10%]">Free</TableHead>
                      <TableHead className="text-right w-[15%]">Price</TableHead>
                      <TableHead className="text-center w-[10%]">Disc.</TableHead>
                      <TableHead className="text-right w-[20%] pr-6">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoice.items.map((item: any) => (
                      <TableRow key={item.id} className="hover:bg-muted/30">
                        <TableCell className="pl-6 py-3">
                          <div className="flex items-start gap-3">
                            <div className="h-8 w-8 rounded bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="font-medium text-sm text-foreground">{item.productName}</p>
                                {(item.retailOnly || item.retail_only) && (
                                  <span className="text-[10px] bg-amber-100 text-amber-800 border border-amber-300 rounded px-1 py-0.5 font-semibold">
                                    Retail
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-mono text-muted-foreground mt-0.5">{item.sku}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="font-medium">{item.quantity}</span>
                          <span className="text-xs text-muted-foreground ml-1">{item.unit}</span>
                        </TableCell>
                        <TableCell className="text-center">
                          {item.freeQuantity > 0 ? (
                            <Badge variant="secondary" className="px-1.5 h-5 text-[10px]">{item.freeQuantity}</Badge>
                          ) : <span className="text-muted-foreground text-sm">-</span>}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {item.unitPrice.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          {item.discountPercent > 0 ? (
                            <div className="flex flex-col items-center">
                              <span className="font-medium text-red-600 bg-red-50 px-1.5 rounded text-xs">-{item.discountPercent}%</span>
                              {item.discountAmount > 0 && (
                                <span className="text-[10px] text-muted-foreground mt-0.5">
                                  {item.discountAmount.toLocaleString("en-LK", { maximumFractionDigits: 0 })}
                                </span>
                              )}
                            </div>
                          ) : <span className="text-muted-foreground">-</span>}
                        </TableCell>
                        <TableCell className="text-right pr-6 font-mono font-medium text-sm">
                          {item.total.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="bg-slate-50/50">
                    <TableRow>
                      <TableCell className="pl-6 font-semibold">Total</TableCell>
                      <TableCell className="text-center font-semibold">{totalItemsQty}</TableCell>
                      <TableCell className="text-center font-semibold">{totalFreeQty > 0 ? totalFreeQty : "-"}</TableCell>
                      <TableCell colSpan={3} className="text-right pr-6">
                        <span className="text-xs text-muted-foreground uppercase mr-2">Items Subtotal:</span>
                        <span className="font-bold font-mono text-base">
                          LKR {invoice.items.reduce((s: number, i: any) => s + i.total, 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                        </span>
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </CardContent>

              {/* ── Mobile / Tablet card list (< lg) ── */}
              <CardContent className="p-2 lg:hidden space-y-1.5">
                {invoice.items.map((item: any, idx: number) => (
                  <div key={item.id} className="rounded-lg border bg-white p-2.5 space-y-1.5">
                    {/* Product row */}
                    <div className="flex items-start gap-3">
                      <div className="h-8 w-8 rounded bg-slate-100 flex items-center justify-center text-slate-400 shrink-0 mt-0.5">
                        <Package className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-sm text-foreground leading-snug">{item.productName}</p>
                            {(item.retailOnly || item.retail_only) && (
                              <span className="text-[10px] bg-amber-100 text-amber-800 border border-amber-300 rounded px-1 py-0.5 font-semibold">
                                Retail
                              </span>
                            )}
                          </div>
                          <span className="font-bold font-mono text-sm text-foreground whitespace-nowrap">
                            LKR {item.total.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-muted-foreground">{item.sku}</p>
                      </div>
                    </div>
                    {/* Stats row */}
                    <div className="flex items-center gap-3 pl-11 flex-wrap">
                      <span className="text-xs bg-slate-100 rounded px-2 py-0.5 font-medium">
                        Qty: {item.quantity} {item.unit}
                      </span>
                      {item.freeQuantity > 0 && (
                        <Badge variant="secondary" className="text-[10px] h-5 px-1.5">
                          Free: {item.freeQuantity}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        @ {item.unitPrice.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                      {item.discountPercent > 0 && (
                        <span className="text-xs font-medium text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                          -{item.discountPercent}%
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {/* Mobile subtotal footer */}
                <div className="rounded-lg bg-slate-50 border px-4 py-3 flex justify-between items-center">
                  <span className="text-sm font-semibold text-muted-foreground">
                    {invoice.items.length} items · {totalItemsQty} units
                  </span>
                  <span className="font-bold font-mono text-base">
                    LKR {invoice.items.reduce((s: number, i: any) => s + i.total, 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </CardContent>
            </Card>


            {/* Good Returns against this bill */}
            {returnsList.length > 0 && (
              <Card className="shadow-sm border-l-4 border-l-emerald-500 overflow-hidden">
                <CardHeader className="bg-emerald-50/50 border-b py-3">
                  <div className="flex justify-between items-center gap-2 flex-wrap">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Undo2 className="h-5 w-5 text-emerald-600" />
                      Good Returns
                    </CardTitle>
                    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none">
                      {returnsList.length} Record(s)
                    </Badge>
                  </div>
                  {pendingReturns.length > 0 && (
                    <p className="text-xs text-amber-700 mt-1">
                      {pendingReturns.length} good return(s) for items on this bill could not be deducted automatically.
                    </p>
                  )}
                </CardHeader>
                <CardContent className="p-2 lg:p-0 space-y-1.5 lg:space-y-0">
                  <div className="hidden lg:block">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-emerald-50/30 hover:bg-emerald-50/30">
                          <TableHead className="pl-6">Return #</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Product</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead className="text-right">Value</TableHead>
                          <TableHead className="text-right pr-6">Bill</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {returnsList.map((ret: any) => (
                          <TableRow key={ret.id} className="hover:bg-emerald-50/10">
                            <TableCell className="pl-6 font-mono text-xs font-medium">{ret.return_number}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {new Date(ret.return_date || ret.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium text-sm">{ret.products?.name}</div>
                              <div className="text-[10px] text-muted-foreground">{ret.products?.sku}</div>
                            </TableCell>
                            <TableCell className="text-right font-bold text-sm">-{ret.quantity}</TableCell>
                            <TableCell className="text-right font-mono text-sm">
                              {ret.adjusted
                                ? `- LKR ${returnCredit(ret).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                                : "-"}
                            </TableCell>
                            <TableCell className="text-right pr-6">{renderReturnAction(ret)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {returnsList.map((ret: any) => (
                    <div key={ret.id} className="lg:hidden rounded-lg border bg-white p-2.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm">{ret.products?.name}</p>
                          <p className="text-xs font-mono text-muted-foreground">{ret.products?.sku}</p>
                        </div>
                        {renderReturnAction(ret)}
                      </div>
                      <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                        <span className="font-mono font-medium text-foreground">{ret.return_number}</span>
                        <span>{new Date(ret.return_date || ret.created_at).toLocaleDateString()}</span>
                        <span className="font-bold text-foreground">Qty: -{ret.quantity}</span>
                        {ret.adjusted && (
                          <span className="font-mono text-emerald-700">
                            - LKR {returnCredit(ret).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
                <CardFooter className="bg-emerald-50/30 border-t py-2 flex flex-col sm:flex-row justify-between gap-2">
                  <div className="text-xs text-muted-foreground">
                    Free items returned carry no value; paid qty is reduced first.
                  </div>
                  <div className="text-sm font-medium text-emerald-700">
                    Deducted from bill: LKR {totalRefunded.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </div>
                </CardFooter>
              </Card>
            )}

            {/* Payment History Section */}
            <Card className="shadow-sm border-l-4 border-l-emerald-500 overflow-hidden">
              <CardHeader className="bg-emerald-50/50 border-b py-3">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <Banknote className="h-5 w-5 text-emerald-600" />
                    Payment History
                  </CardTitle>
                  <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none">
                    {paymentsList.length} Payment(s)
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {paymentsList.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm">
                    No payments recorded for this invoice yet.
                  </div>
                ) : (
                  <>
                  {/* Desktop table */}
                  <div className="hidden lg:block">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-emerald-50/30 hover:bg-emerald-50/30">
                        <TableHead className="pl-6">Date</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Reference / Cheque</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right pr-6">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentsList.map((pay) => {
                        const isReturned = pay.cheque_status === "Returned";
                        const isCheque = pay.method?.toLowerCase() === "cheque";
                        return (
                          <TableRow key={pay.id} className={isReturned ? "bg-red-50/40 hover:bg-red-50/60" : "hover:bg-emerald-50/10"}>
                            <TableCell className="pl-6 text-sm">{new Date(pay.payment_date).toLocaleDateString()}</TableCell>
                            <TableCell className="text-sm">
                              <Badge variant="secondary" className="font-normal text-xs">{pay.method}</Badge>
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              <div className="flex flex-col gap-1">
                                {pay.receipt_number ? (
                                  <Badge variant="outline" className="font-mono text-[11px] font-bold text-blue-800 bg-blue-50 border-blue-200 w-fit">
                                    Receipt #{pay.receipt_number}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="font-sans text-[10px] font-semibold text-amber-800 bg-amber-50 border-amber-200/80 w-fit">
                                    {pay.method?.toLowerCase() === "bank" ? "Online Bank Transfer" : "Paid on Customer Bill"}
                                  </Badge>
                                )}
                                {isCheque && (
                                  <div className="flex flex-col">
                                    <span className={`font-mono text-xs font-medium ${isReturned ? "line-through text-gray-400" : "text-foreground"}`}>{pay.cheque_no}</span>
                                    {pay.cheque_date && <span className="text-[10px]">Due: {new Date(pay.cheque_date).toLocaleDateString()}</span>}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {isCheque && pay.cheque_status ? (
                                <Badge variant="outline" className={`text-[10px] px-1.5 border ${
                                  pay.cheque_status === "Cleared" ? "bg-green-50 text-green-700 border-green-200" :
                                  pay.cheque_status === "Returned" ? "bg-red-50 text-red-700 border-red-200" :
                                  pay.cheque_status === "Bounced" ? "bg-red-50 text-red-600 border-red-200" :
                                  pay.cheque_status === "Deposited" ? "bg-blue-50 text-blue-700 border-blue-200" :
                                  "bg-amber-50 text-amber-700 border-amber-200"
                                }`}>{pay.cheque_status}</Badge>
                              ) : <span className="text-xs text-muted-foreground">—</span>}
                            </TableCell>
                            <TableCell className="text-right pr-6 font-mono font-medium">
                              <span className={isReturned ? "line-through text-gray-400" : ""}>
                                LKR {Number(pay.amount).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                              </span>
                              {isReturned && <p className="text-[10px] text-red-500 font-medium">Reversed</p>}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                    <TableFooter className="bg-emerald-50/30">
                      <TableRow>
                        <TableCell colSpan={4} className="pl-6 text-emerald-700 font-medium text-right">
                          Total Paid
                        </TableCell>
                        <TableCell className="pr-6 text-right font-bold font-mono text-emerald-700">
                          LKR {totalPaid.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                  </div>

                  {/* Mobile / Tablet payment cards */}
                  <div className="lg:hidden p-2 space-y-1.5">
                    {paymentsList.map((pay) => {
                      const isReturned = pay.cheque_status === "Returned";
                      const isCheque = pay.method?.toLowerCase() === "cheque";
                      return (
                        <div key={pay.id} className={`rounded-lg border p-2.5 ${isReturned ? "bg-red-50/40" : "bg-white"}`}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className="font-normal text-xs">{pay.method}</Badge>
                              <span className="text-xs text-muted-foreground">
                                {new Date(pay.payment_date).toLocaleDateString()}
                              </span>
                              {isCheque && pay.cheque_status && (
                                <Badge variant="outline" className={`text-[10px] px-1.5 border ${
                                  pay.cheque_status === "Cleared" ? "bg-green-50 text-green-700 border-green-200" :
                                  pay.cheque_status === "Returned" ? "bg-red-50 text-red-700 border-red-200" :
                                  "bg-amber-50 text-amber-700 border-amber-200"
                                }`}>{pay.cheque_status}</Badge>
                              )}
                            </div>
                            <div className="text-right">
                              <span className={`font-bold font-mono text-sm ${isReturned ? "line-through text-gray-400" : "text-emerald-700"}`}>
                                LKR {Number(pay.amount).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                              </span>
                              {isReturned && <p className="text-[10px] text-red-500">Reversed</p>}
                            </div>
                          </div>
                          {isCheque && pay.cheque_no && (
                            <div className="mt-1.5 pl-1 text-xs text-muted-foreground flex gap-3">
                              <span className={`font-mono font-medium ${isReturned ? "line-through text-gray-400" : "text-foreground"}`}>{pay.cheque_no}</span>
                              {pay.cheque_date && <span>Due: {new Date(pay.cheque_date).toLocaleDateString()}</span>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-4 py-3 flex justify-between items-center">
                      <span className="text-sm font-semibold text-emerald-700">Total Paid</span>
                      <span className="font-bold font-mono text-base text-emerald-700">
                        LKR {totalPaid.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Image & Document Attachments */}
            <DocumentAttachments
              entityType="invoice"
              entityId={id}
              title="Images & Attachments"
            />
          </div>

          {/* RIGHT COLUMN */}
          <div className="space-y-4">
            <Card className="shadow-sm">
              <CardHeader className="pb-1 pt-3">
                <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                  Invoice Metadata
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">Invoice No</span>
                  <span className="text-sm font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                    {invoice.invoiceNo}
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">Date Issued</span>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Calendar className="w-3.5 h-3.5" />
                    {invoice.date}
                  </div>
                </div>
                {invoice.paymentMethod ? (
                  <>
                    <Separator />
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium">Payment Terms</span>
                      <Badge variant="outline" className="font-semibold bg-blue-50 text-blue-700 border-blue-200">
                        {invoice.paymentMethod}
                      </Badge>
                    </div>
                  </>
                ) : null}
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">Payment Status</span>
                  <Badge
                    variant={
                      balanceDue <= 0
                        ? "default" // Paid
                        : totalPaid > 0
                        ? "secondary" // Partial
                        : "destructive" // Unpaid
                    }
                    className="rounded-full px-3"
                  >
                    {balanceDue <= 0
                      ? "Paid"
                      : totalPaid > 0
                      ? "Partial"
                      : "Unpaid"}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm border-t-4 border-t-primary lg:sticky lg:top-6">
              <CardHeader className="bg-muted/20 pb-3">
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-primary" />
                  Payment Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    Subtotal (Gross)
                  </span>
                  <span className="font-medium font-mono">
                    LKR{" "}
                    {subTotalGross.toLocaleString("en-LK", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>

                {extraDiscountAmount > 0 && (
                  <div className="flex justify-between text-sm text-red-600">
                    <span className="flex items-center gap-1">
                      <Percent className="w-3 h-3" /> Extra Discount (
                      {invoice.extraDiscountPercent}%)
                    </span>
                    <span className="font-medium font-mono">
                      - LKR{" "}
                      {extraDiscountAmount.toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}

                {(invoice.cashDiscountAmount || 0) > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600">
                    <span className="flex items-center gap-1">
                      <Percent className="w-3 h-3" /> Cash Discount (
                      {invoice.cashDiscountPercent}%)
                    </span>
                    <span className="font-medium font-mono">
                      - LKR{" "}
                      {(invoice.cashDiscountAmount || 0).toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}

                {returnsDeduction > 0 && (
                  <div className="flex justify-between text-sm text-orange-600">
                    <span className="flex items-center gap-1">
                      <Undo2 className="w-3 h-3" /> Good Returns ({adjustedReturns.length})
                    </span>
                    <span className="font-medium font-mono">
                      - LKR{" "}
                      {returnsDeduction.toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}

                {pendingReturns.length > 0 && (
                  <div className="flex justify-between text-xs text-amber-700 font-medium pt-0.5">
                    <span>Good returns not deducted yet ({pendingReturns.length})</span>
                    <span className="font-mono">
                      approx. LKR{" "}
                      {pendingReturnsValue.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                <Separator className="my-2 bg-slate-100" />

                <div className="flex justify-between text-sm">
                  <span className="font-medium text-slate-700">
                    Net Invoice Amount
                  </span>
                  <span className="font-bold font-mono text-slate-700">
                    LKR{" "}
                    {netTotal.toLocaleString("en-LK", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>

                {totalPaid > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600 mt-2">
                    <span className="flex items-center gap-1">
                      <Banknote className="w-3 h-3" /> Paid
                    </span>
                    <span className="font-medium font-mono">
                      - LKR{" "}
                      {totalPaid.toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}

                <Separator className="my-2" />

                <div className="flex justify-between items-end pb-2">
                  <span className="font-bold text-lg">Balance Due</span>
                  <div className="text-right">
                    <span
                      className={cn(
                        "block font-bold text-2xl font-mono tracking-tight",
                        balanceDue > 0 ? "text-red-600" : "text-emerald-600"
                      )}
                    >
                      LKR{" "}
                      {Math.max(0, balanceDue).toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>

                {invoice.notes?.replace(/created via rep portal/gi, "").trim() && (
                  <div className="bg-amber-50 border border-amber-100 rounded-md p-3 text-sm text-amber-800">
                    <p className="font-semibold text-xs uppercase tracking-wider mb-1 flex items-center gap-1">
                      <FileText className="w-3 h-3" /> Notes
                    </p>
                    {invoice.notes.replace(/created via rep portal/gi, "").trim()}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* --- Revision & Activity History --- */}
        <Card className="shadow-sm border border-slate-100 overflow-hidden bg-white">
          <CardHeader 
            className="bg-slate-50/50 border-b py-3 px-4 flex flex-row items-center justify-between cursor-pointer select-none hover:bg-slate-50 transition-colors"
            onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
          >
            <div className="space-y-0.5">
              <CardTitle className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Activity Log & Revision History
              </CardTitle>
              <CardDescription className="text-xs">
                Detailed record of all modifications and status transitions
              </CardDescription>
            </div>
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <Badge variant="outline" className="bg-slate-100 text-slate-700">
                {historyLogs.length} record(s)
              </Badge>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full hover:bg-slate-200"
                onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
              >
                {isHistoryExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </Button>
            </div>
          </CardHeader>
          {isHistoryExpanded && (
            <CardContent className="p-4 md:p-6">
              {historyLoading ? (
                <div className="flex justify-center items-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : historyLogs.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground border-2 border-dashed rounded-lg text-sm">
                  No activity records found for this invoice.
                </div>
              ) : (
                <div className="space-y-6 relative before:absolute before:inset-y-1 before:left-5 before:w-0.5 before:bg-slate-200">
                  {historyLogs.map((log) => {
                    const isStatusChange = !!log.newStatus || log.reason.toLowerCase().includes("status");
                    return (
                      <div key={log.id} className="relative flex gap-4 pl-1">
                        {/* Circle Indicator */}
                        <div className={cn(
                          "w-9 h-9 rounded-full flex items-center justify-center border-2 z-10 shrink-0 shadow-sm",
                          isStatusChange 
                            ? "bg-blue-50 border-blue-200 text-blue-600" 
                            : "bg-amber-50 border-amber-200 text-amber-600"
                        )}>
                          {isStatusChange ? (
                            <RefreshCw className="w-4 h-4" />
                          ) : (
                            <Edit className="w-4 h-4" />
                          )}
                        </div>

                        {/* Content */}
                        <div className="space-y-1.5 py-0.5 flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-slate-800">
                                {log.changedBy}
                              </span>
                              {log.newStatus && (
                                <Badge variant="secondary" className="bg-blue-50 text-blue-700 border border-blue-100 text-[10px] px-2 py-0">
                                  {log.previousStatus && `${log.previousStatus} → `}{log.newStatus}
                                </Badge>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                              {new Date(log.changedAt).toLocaleString(undefined, {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit"
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 font-medium bg-slate-50 border rounded px-3 py-2">
                            {log.reason}
                          </p>
                          {log.previousTotal > 0 && (
                            <p className="text-[10px] text-muted-foreground font-mono pl-1">
                              Previous Total: LKR {log.previousTotal.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}

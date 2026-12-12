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
  AlertTriangle,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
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
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// Import print utils relative to Wireman module

import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { downloadInvoice , printInvoice } from "../../../distribution/invoices/print-utils";
import { shareInvoice } from "@/app/lib/invoice-print";
import { DocumentAttachments } from "@/components/ui/DocumentAttachments";
import { RecordPaymentDialog } from "../_components/RecordPaymentDialog";
import { EditPaymentDialog } from "@/components/payments/EditPaymentDialog";
import { CancelInvoiceButton } from "@/components/ui/CancelInvoiceButton";
import { BUSINESS_IDS } from "@/app/config/business-constants";

// --- Interfaces ---
interface InvoiceHistory {
  id: string;
  changedAt: string;
  changedBy: string;
  reason: string;
  previousTotal: number;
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
    cost_price?: number;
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
  is_cancelled?: boolean;
  cancelled_at?: string;
  cancelled_reason?: string;
}

export default function WiremanViewInvoicePage({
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
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);

  // History State
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLogs, setHistoryLogs] = useState<InvoiceHistory[]>([]);

  // Returns State
  const [returnsLoading, setReturnsLoading] = useState(true);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);

  // Share state
  const [sharing, setSharing] = useState(false);

  const [isIncorrect, setIsIncorrect] = useState(false);
  const [togglingIncorrect, setTogglingIncorrect] = useState(false);

  const fetchInvoice = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch(`/api/invoices/${id}`);
      if (!res.ok) throw new Error("Failed to load invoice");
      const data = await res.json();
      setInvoice(data);
      setIsIncorrect(data.isIncorrect || false);
    } catch (error) {
      toast.error("Error loading invoice details");
      if (!silent) router.push("/dashboard/office/sierra/invoices");
    } finally {
      if (!silent) setLoading(false);
      else setRefreshing(false);
    }
  };

  const handleToggleIncorrect = async () => {
    setTogglingIncorrect(true);
    try {
      const res = await fetch(`/api/invoices/${id}/incorrect`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isIncorrect: !isIncorrect }),
      });
      if (!res.ok) throw new Error();
      setIsIncorrect(!isIncorrect);
      toast.success(`Invoice marked as ${!isIncorrect ? "incorrect" : "correct"}`);
    } catch {
      toast.error("Failed to update invoice status");
    } finally {
      setTogglingIncorrect(false);
    }
  };

  const fetchReturns = async () => {
    try {
      const res = await fetch(`/api/invoices/${id}/returns`);
      if (res.ok) {
        const data = await res.json();
        setReturns(data);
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
    shareInvoice(id, "sierra", invoice?.invoiceNo || "", setSharing);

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
  const isInterBranch =
    invoice.orderData?.is_inter_branch ||
    invoice.customer?.name?.includes("Champika Hardware") ||
    /^(OR-RE|OR-DI|RE|DI|SI-RE|SI-DI)-/i.test(invoice.invoiceNo || "");

  const totalRefunded = returns.reduce((acc, r) => {
    const unitPrice = isInterBranch
      ? Number(r.products?.cost_price || r.products?.selling_price || 0)
      : Number(r.products?.selling_price || 0);
    return acc + r.quantity * unitPrice;
  }, 0);

  const paymentsList: PaymentRecord[] = invoice.payments || [];
  // Use the DB-stored paidAmount (correctly updated on cheque reversals) as the authoritative value
  const totalPaid = Number(invoice.paidAmount ?? 0);

  const netTotal = invoice.grandTotal;
  const extraDiscountAmount = invoice.extraDiscountAmount || 0;
  // Gross Total acts as the Invoice Total BEFORE Returns
  const subTotalGross = netTotal + totalRefunded + extraDiscountAmount;
  const balanceDue = netTotal - totalPaid;

  const totalItemsQty = invoice.items.reduce(
    (acc: number, item: any) => acc + item.quantity,
    0,
  );
  const totalFreeQty = invoice.items.reduce(
    (acc: number, item: any) => acc + item.freeQuantity,
    0,
  );

  return (
    <div className="bg-muted/40">
      <div className="mx-auto space-y-8">
        {/* --- Top Header Section --- */}
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3 xl:gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-full bg-background hover:bg-slate-100"
                onClick={() => {
                  if (fromProduct) {
                    router.push(`/dashboard/office/sierra/products/${fromProduct}`);
                  } else {
                    router.back();
                  }
                }}
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <h1 className="text-2xl font-bold tracking-tight text-red-950">
                Invoice {invoice.invoiceNo}
              </h1>
              {renderOrderStatusBadge(invoice.orderStatus || "Pending")}
              {isIncorrect && (
                <Badge variant="outline" className="px-3 py-1 bg-red-50 text-red-700 border-red-200 gap-1.5 font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-600 animate-pulse" />
                  Incorrect Entry
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground ml-10 sm:ml-11">
              Invoice Date:{" "}
              {new Date(invoice.date).toLocaleDateString(undefined, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 xl:flex xl:flex-wrap xl:items-center xl:justify-end [&>button]:w-full [&>button]:h-auto [&>button]:min-h-9 [&>button]:px-2 [&>button]:py-1.5 [&>button]:whitespace-normal [&>button]:text-center [&>button]:leading-tight [&>button]:text-xs sm:[&>button]:text-sm xl:[&>button]:w-auto xl:[&>button]:px-3">
            {/* Refresh Button */}
            <Button
              variant="outline"
              size="sm"
              className="bg-background hover:bg-slate-50"
              onClick={() => { fetchInvoice(true); fetchReturns(); }}
              disabled={refreshing}
            >
              <RefreshCw className={`w-4 h-4 mr-2 text-muted-foreground ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing…" : "Refresh"}
            </Button>

            {/* History Sheet */}
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchHistory}
                  className="bg-background hover:bg-slate-50"
                >
                  <History className="w-4 h-4 mr-2 text-muted-foreground" />{" "}
                  History
                </Button>
              </SheetTrigger>
              <SheetContent className="sm:max-w-md">
                <SheetHeader>
                  <SheetTitle>Audit History</SheetTitle>
                </SheetHeader>
                <div className="mt-6 space-y-6">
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
                            className="absolute left-0 mt-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-red-500 z-10"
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
              className="bg-background hover:bg-slate-50"
              onClick={() => downloadInvoice(id)}
            >
              <Download className="w-4 h-4 mr-2 text-muted-foreground" />
              Download
            </Button>

            {/* Print Button */}
            <Button
              variant="outline"
              size="sm"
              className="bg-background hover:bg-slate-50"
              onClick={() => printInvoice(id)}
            >
              <Printer className="w-4 h-4 mr-2 text-muted-foreground" />
              Print
            </Button>

            {/* Share PDF Button */}
            <Button
              variant="outline"
              size="sm"
              className="bg-green-50 border-green-200 text-green-700 hover:bg-green-100 hover:text-green-800 cursor-pointer"
              onClick={handleSharePdf}
              disabled={sharing}
            >
              {sharing ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4 mr-2" />
              )}
              {sharing ? "Sharing…" : "Share"}
            </Button>

            {/* Record Payment Button */}
            {balanceDue > 0 && (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => setIsPaymentOpen(true)}
              >
                <Banknote className="w-4 h-4 mr-2" /> Record Payment
              </Button>
            )}

            <CancelInvoiceButton
              id={id}
              invoiceNo={invoice?.invoiceNo || ""}
              orderStatus={invoice?.orderStatus || ""}
              onSuccess={() => { fetchInvoice(true); fetchReturns(); }}
            />

            {/* Edit Button - Redirects to Wireman Edit Page */}
            <Button
              size="sm"
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() =>
                router.push(`/dashboard/office/sierra/invoices/${id}/edit`)
              }
            >
              <Edit className="w-4 h-4 mr-2" /> Edit Invoice
            </Button>
          </div>
        </div>

        {isIncorrect && (
          <Alert variant="destructive" className="border-red-200 bg-red-50/50 text-red-950 dark:bg-red-950/20 dark:text-red-300 dark:border-red-900/60 shadow-sm">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 animate-pulse" />
            <AlertTitle className="text-red-900 dark:text-red-300 font-semibold flex items-center gap-1.5">
              Incorrect Entry / Mistake Flagged
            </AlertTitle>
            <AlertDescription className="text-red-700/95 dark:text-red-400/90 text-xs">
              This invoice has been flagged as having data entry errors or billing discrepancies. Please review the items, pricing, or customer details before taking action. This flag will be automatically cleared once the invoice is paid in full.
            </AlertDescription>
          </Alert>
        )}

        {/* --- Main Content Grid --- */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* LEFT COLUMN */}
          <div className="lg:col-span-2 space-y-6">
            {/* Stakeholders Card */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="shadow-sm border-l-4 border-l-blue-500">
                <CardHeader className="pb-2">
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
                      {invoice.customer?.id ? (<Link href={`/dashboard/office/sierra/customers/${invoice.customer.id}`} title="Open customer profile" className="hover:text-blue-600 hover:underline underline-offset-2">{invoice.customer?.shop || invoice.customer?.name}</Link>) : invoice.customer?.shop}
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
                <CardHeader className="pb-2">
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
                      Authorized Agent (Wireman)
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Line Items Table */}
            <Card className="shadow-sm overflow-hidden">
              <CardHeader className="bg-slate-50/50 border-b py-4">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-lg font-semibold">
                    Line Items
                  </CardTitle>
                  <Badge variant="outline" className="font-normal">
                    {invoice.items.length} Items
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                      <TableHead className="w-[35%] pl-6">
                        Product Details
                      </TableHead>
                      <TableHead className="text-center w-[10%]">Qty</TableHead>
                      <TableHead className="text-center w-[10%]">
                        Free
                      </TableHead>
                      <TableHead className="text-right w-[15%]">
                        Price
                      </TableHead>
                      <TableHead className="text-center w-[10%]">
                        Disc.
                      </TableHead>
                      <TableHead className="text-right w-[20%] pr-6">
                        Total
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoice.items.map((item: any) => (
                      <TableRow key={item.id} className="hover:bg-muted/30">
                        <TableCell className="pl-6 py-4">
                          <div className="flex items-start gap-3">
                            <div className="h-8 w-8 rounded bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="font-medium text-sm text-foreground">
                                {item.productName}
                              </p>
                              <p className="text-xs font-mono text-muted-foreground mt-0.5">
                                {item.sku}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="font-medium">{item.quantity}</span>
                          <span className="text-xs text-muted-foreground ml-1">
                            {item.unit}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          {item.freeQuantity > 0 ? (
                            <Badge
                              variant="secondary"
                              className="px-1.5 h-5 text-[10px]"
                            >
                              {item.freeQuantity}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-sm">
                              -
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {item.unitPrice.toLocaleString("en-LK", {
                            minimumFractionDigits: 2,
                          })}
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          {item.discountPercent > 0 ? (
                            <div className="flex flex-col items-center">
                              <span className="font-medium text-red-600 bg-red-50 px-1.5 rounded text-xs">
                                -{item.discountPercent}%
                              </span>
                              {item.discountAmount > 0 && (
                                <span className="text-[10px] text-muted-foreground mt-0.5">
                                  {item.discountAmount.toLocaleString("en-LK", {
                                    maximumFractionDigits: 0,
                                  })}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right pr-6 font-mono font-medium text-sm">
                          {item.total.toLocaleString("en-LK", {
                            minimumFractionDigits: 2,
                          })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="bg-slate-50/50">
                    <TableRow>
                      <TableCell className="pl-6 font-semibold">
                        Total
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {totalItemsQty}
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {totalFreeQty > 0 ? totalFreeQty : "-"}
                      </TableCell>
                      <TableCell colSpan={3} className="text-right pr-6">
                        <span className="text-xs text-muted-foreground uppercase mr-2">
                          Items Subtotal:
                        </span>
                        <span className="font-bold font-mono text-base">
                          LKR{" "}
                          {invoice.items
                            .reduce((sum: number, i: any) => sum + i.total, 0)
                            .toLocaleString("en-LK", {
                              minimumFractionDigits: 2,
                            })}
                        </span>
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </CardContent>
            </Card>

            {/* Returns & Adjustments (Themed Red for Wireman) */}
            {returns.length > 0 && (
              <Card className="shadow-sm border-l-4 border-l-red-500 overflow-hidden">
                <CardHeader className="bg-red-50/50 border-b py-4">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Undo2 className="h-5 w-5 text-red-600" />
                      Returns & Adjustments
                    </CardTitle>
                    <Badge className="bg-red-100 text-red-700 hover:bg-red-200 border-none">
                      {returns.length} Record(s) found
                    </Badge>
                  </div>
                  <CardDescription>
                    Items returned against this invoice. These items have been
                    deducted from the invoice quantity.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-red-50/30 hover:bg-red-50/30">
                        <TableHead className="pl-6">Return #</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-center">Type</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="pr-6">Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {returns.map((ret) => (
                        <TableRow key={ret.id} className="hover:bg-red-50/10">
                          <TableCell className="pl-6 font-mono text-xs font-medium">
                            {ret.return_number}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(ret.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-sm">
                              {ret.products?.name}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {ret.products?.sku}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] h-5 px-1.5",
                                ret.return_type === "Good"
                                  ? "text-green-600 bg-green-50 border-green-200"
                                  : "text-red-600 bg-red-50 border-red-200",
                              )}
                            >
                              {ret.return_type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-bold text-sm">
                            -{ret.quantity}
                          </TableCell>
                          <TableCell
                            className="pr-6 text-xs text-muted-foreground max-w-[150px] truncate"
                            title={ret.reason}
                          >
                            {ret.reason
                              ?.replace(`[${invoice.invoiceNo}]`, "")
                              .trim() || "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
                <CardFooter className="bg-red-50/30 border-t py-3 flex justify-between">
                  <div className="text-xs text-muted-foreground">
                    Processed by: {returns[0]?.profiles?.full_name}
                  </div>
                  <div className="text-sm font-medium text-red-700">
                    Total Value of Returns: LKR{" "}
                    {totalRefunded.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                </CardFooter>
              </Card>
            )}

            {/* Payment History Section */}
            <Card className="shadow-sm border-l-4 border-l-emerald-500 overflow-hidden">
              <CardHeader className="bg-emerald-50/50 border-b py-4">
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
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-emerald-50/30 hover:bg-emerald-50/30">
                        <TableHead className="pl-6">Date</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Reference / Cheque</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right pr-6">
                          Amount
                        </TableHead>
                        <TableHead className="text-center w-20">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentsList.map((pay) => {
                        const isCancelled = pay.is_cancelled === true;
                        const isReturned = !isCancelled && pay.cheque_status === "Returned";
                        const isVoided = isCancelled || isReturned;
                        const isCheque = pay.method?.toLowerCase() === "cheque";
                        return (
                          <TableRow
                            key={pay.id}
                            className={isCancelled ? "bg-red-50/50 hover:bg-red-50/70 opacity-80" : isReturned ? "bg-red-50/40 hover:bg-red-50/60" : "hover:bg-emerald-50/10"}
                          >
                            <TableCell className="pl-6 text-sm">
                              {new Date(pay.payment_date).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="text-sm">
                              <Badge
                                variant="secondary"
                                className="font-normal text-xs"
                              >
                                {pay.method}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              <div className="flex flex-col gap-1">
                                {pay.receipt_number ? (
                                  <Badge variant="outline" className="font-mono text-[11px] font-bold text-purple-800 bg-purple-50 border-purple-200 w-fit">
                                    Receipt #{pay.receipt_number}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="font-sans text-[10px] font-semibold text-amber-800 bg-amber-50 border-amber-200/80 w-fit">
                                    {pay.method?.toLowerCase() === "bank" ? "Online Bank Transfer" : "Paid on Customer Bill"}
                                  </Badge>
                                )}
                                {isCheque ? (
                                  <div className="flex flex-col">
                                    <span className={`font-mono text-xs font-medium ${isVoided ? "line-through text-gray-400" : "text-foreground"}`}>
                                      Cheque #{pay.cheque_no}
                                    </span>
                                    {pay.cheque_date && (
                                      <span className="text-[10px]">
                                        Due:{" "}
                                        {new Date(pay.cheque_date).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>
                                ) : !pay.receipt_number ? (
                                  "-"
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell>
                              {isCancelled ? (
                                <Badge variant="outline" className="text-[10px] px-1.5 border bg-red-50 text-red-700 border-red-200">
                                  Cancelled
                                </Badge>
                              ) : isCheque && pay.cheque_status ? (
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] px-1.5 border ${
                                    pay.cheque_status === "Cleared" ? "bg-green-50 text-green-700 border-green-200" :
                                    pay.cheque_status === "Returned" ? "bg-red-50 text-red-700 border-red-200" :
                                    pay.cheque_status === "Bounced" ? "bg-red-50 text-red-600 border-red-200" :
                                    pay.cheque_status === "Deposited" ? "bg-blue-50 text-blue-700 border-blue-200" :
                                    "bg-amber-50 text-amber-700 border-amber-200"
                                  }`}
                                >
                                  {pay.cheque_status}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right pr-6 font-mono font-medium">
                              <span className={isVoided ? "line-through text-gray-400" : ""}>
                                LKR{" "}
                                {Number(pay.amount).toLocaleString("en-LK", {
                                  minimumFractionDigits: 2,
                                })}
                              </span>
                              {isCancelled && (
                                <p className="text-[10px] text-red-600 font-semibold">Cancelled</p>
                              )}
                              {isReturned && (
                                <p className="text-[10px] text-red-500 font-medium">Reversed</p>
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              {!isCancelled && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  title="Edit Payment & Goods"
                                  className="h-7 w-7 text-purple-600 hover:text-purple-800 hover:bg-purple-50"
                                  onClick={() => setEditingPaymentId(pay.id)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                    <TableFooter className="bg-emerald-50/30">
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="pl-6 text-emerald-700 font-medium text-right"
                        >
                          Total Paid
                        </TableCell>
                        <TableCell className="pr-6 text-right font-bold font-mono text-emerald-700">
                          LKR{" "}
                          {totalPaid.toLocaleString("en-LK", {
                            minimumFractionDigits: 2,
                          })}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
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
          <div className="space-y-6">
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                  Invoice Metadata
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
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
                <Separator />
                <div className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border transition-all duration-200 mt-2",
                  isIncorrect 
                    ? "bg-red-50/50 border-red-200/60 dark:bg-red-950/10 dark:border-red-900/40" 
                    : "bg-slate-50/50 border-slate-100 dark:bg-slate-900/10 dark:border-slate-800/40"
                )}>
                  <Checkbox
                    id="details-incorrect-checkbox"
                    checked={isIncorrect}
                    onCheckedChange={() => handleToggleIncorrect()}
                    disabled={togglingIncorrect}
                    className="data-[state=checked]:bg-red-600 data-[state=checked]:border-red-600 border-slate-300 mt-0.5 cursor-pointer"
                  />
                  <div className="flex-1 flex flex-col gap-0.5">
                    <Label htmlFor="details-incorrect-checkbox" className={cn("text-sm font-semibold cursor-pointer select-none", isIncorrect ? "text-red-950 dark:text-red-300" : "")}>
                      Mark Incorrect (Mistake)
                    </Label>
                    <span className="text-xs text-muted-foreground">
                      Check this if there is a mistake in this invoice's manual entries.
                    </span>
                  </div>
                  {togglingIncorrect && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground shrink-0 self-center" />
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm border-t-4 border-t-red-600 sticky top-6">
              <CardHeader className="bg-muted/20 pb-4">
                <CardTitle className="flex items-center gap-2 text-red-950">
                  <CreditCard className="w-5 h-5 text-red-600" />
                  Payment Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-6">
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
                      <Percent className="w-3 h-3" /> Discount (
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

                {totalRefunded > 0 && (
                  <div className="flex justify-between text-sm text-orange-600">
                    <span className="flex items-center gap-1">
                      <Undo2 className="w-3 h-3" /> Returns
                    </span>
                    <span className="font-medium font-mono">
                      - LKR{" "}
                      {totalRefunded.toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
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
                        balanceDue > 0 ? "text-red-600" : "text-emerald-600",
                      )}
                    >
                      LKR{" "}
                      {Math.max(0, balanceDue).toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>

                {invoice.notes && (
                  <div className="bg-amber-50 border border-amber-100 rounded-md p-3 text-sm text-amber-800">
                    <p className="font-semibold text-xs uppercase tracking-wider mb-1 flex items-center gap-1">
                      <FileText className="w-3 h-3" /> Notes
                    </p>
                    {invoice.notes}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <RecordPaymentDialog
        isOpen={isPaymentOpen}
        setIsOpen={setIsPaymentOpen}
        invoice={{
          orderId: invoice.orderId,
          invoiceNo: invoice.invoiceNo,
          customerName: invoice.customer?.shop || invoice.customer?.name || "",
          customerId: invoice.customer?.id,
          dueAmount: Math.max(0, balanceDue),
        }}
        agencyName="Sierra"
        businessId={BUSINESS_IDS.SIERRA_AGENCY}
        onPaymentSuccess={() => {
          fetchInvoice(true);
          fetchReturns();
        }}
      />

      <EditPaymentDialog
        isOpen={!!editingPaymentId}
        setIsOpen={(open) => !open && setEditingPaymentId(null)}
        paymentId={editingPaymentId}
        agencyName="Sierra"
        businessId={BUSINESS_IDS.SIERRA_AGENCY}
        onSuccess={() => {
          fetchInvoice(true);
          fetchReturns();
        }}
      />
    </div>
  );
}

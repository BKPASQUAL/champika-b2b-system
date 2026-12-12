"use client";

import Link from "next/link";
import React, { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  FileText,
  Calendar,
  User,
  Phone,
  MapPin,
  CheckCircle2,
  Clock,
  Package,
  CreditCard,
  Banknote,
  Percent,
  Loader2,
  Truck,
  Share2,
  Undo2,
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
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { printInvoice, downloadInvoice, shareInvoice } from "@/app/lib/invoice-print";
import { CancelInvoiceButton } from "@/components/ui/CancelInvoiceButton";
import { InvoicePdfPreviewCard } from "@/components/ui/InvoicePdfPreviewCard";

interface PaymentRecord {
  id: string;
  amount: number;
  payment_date: string;
  method: string;
  cheque_no?: string;
  cheque_status?: string;
  cheque_date?: string;
}

export default function RepInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [invoice, setInvoice] = useState<any>(null);

  // Share state
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!id) return;
    const fetchInvoice = async () => {
      try {
        const res = await fetch(`/api/invoices/${id}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }
        const data = await res.json();
        setInvoice(data);
      } catch (err: any) {
        console.error("Invoice load error:", err);
        toast.error(`Failed to load invoice: ${err.message}`);
        router.push("/dashboard/rep/invoices");
      } finally {
        setLoading(false);
      }
    };
    fetchInvoice();
  }, [id, router]);

  const handleSharePdf = () =>
    shareInvoice(id, "distribution", invoice?.invoiceNo || "", setSharing);

  const getInitials = (name: string) =>
    (name || "?")
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();

  const renderDeliveryBadge = (status: string) => {
    const styles: Record<string, string> = {
      Pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
      Processing: "bg-blue-50 text-blue-700 border-blue-200",
      Checking: "bg-purple-50 text-purple-700 border-purple-200",
      Loading: "bg-indigo-50 text-indigo-700 border-indigo-200",
      "In Transit": "bg-purple-50 text-purple-700 border-purple-200",
      Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
      Completed: "bg-teal-50 text-teal-700 border-teal-200",
      Cancelled: "bg-red-50 text-red-700 border-red-200",
    };
    const icons: Record<string, any> = {
      Pending: Clock,
      Processing: Package,
      Checking: Package,
      Loading: Package,
      "In Transit": Truck,
      Delivered: CheckCircle2,
      Completed: CheckCircle2,
      Cancelled: FileText,
    };
    const Icon = icons[status] || Truck;
    return (
      <Badge variant="outline" className={`px-3 py-1 gap-1.5 ${styles[status] || "bg-gray-50"}`}>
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
  const paymentsList: PaymentRecord[] = invoice.payments || [];
  const totalPaid = paymentsList.reduce((acc, p) => acc + Number(p.amount), 0);
  const netTotal = invoice.grandTotal || 0;
  const extraDiscountAmount = Number(invoice.extraDiscountAmount || 0);
  const cashDiscountAmount = Number(invoice.cashDiscountAmount || 0);

  const returnsList = invoice.returns || [];
  const returnsDeduction = returnsList.reduce((acc: number, r: any) => {
    const rType = r.return_type || r.returnType || "Exchange";
    if (rType === "Exchange") return acc;
    return acc + (Number(r.quantity) || 0) * (Number(r.price || r.products?.selling_price || r.totalValue || 0));
  }, 0);
  const returnsTotal = returnsList.reduce((acc: number, r: any) => {
    return acc + (Number(r.quantity) || 0) * (Number(r.price || r.products?.selling_price || r.totalValue || 0));
  }, 0);

  const itemsSubtotal = (invoice.items || []).reduce((sum: number, i: any) => sum + (Number(i.total) || 0), 0);
  const subTotalGross = itemsSubtotal > 0 ? itemsSubtotal : netTotal + returnsDeduction + extraDiscountAmount + cashDiscountAmount;
  const balanceDue = netTotal - totalPaid;

  const totalItemsQty = invoice.items.reduce((acc: number, item: any) => acc + item.quantity, 0);
  const totalFreeQty = invoice.items.reduce((acc: number, item: any) => acc + (item.freeQuantity || 0), 0);

  const dueDate = invoice.dueDate;

  // Days since the invoice was billed
  const billedDaysAgo = (() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const billed = new Date(invoice.date); billed.setHours(0, 0, 0, 0);
    const diff = Math.round((today.getTime() - billed.getTime()) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return `${diff} days ago`;
  })();

  const paymentStatusLabel = balanceDue <= 0 ? "Paid" : totalPaid > 0 ? "Partial" : "Unpaid";

  return (
    <div className="bg-muted/40 min-h-full overflow-x-hidden">
      <div className="space-y-6 sm:space-y-8 min-w-0">

        {/* ── Top Header ── */}
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3 xl:gap-6">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-full bg-background shrink-0"
                onClick={() => router.push("/dashboard/rep/invoices")}
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Invoice {invoice.invoiceNo}
              </h1>
              {renderDeliveryBadge(invoice.orderStatus || "Pending")}
              {invoice.printFormat === "MRP" && (
                <Badge variant="outline" className="border-purple-300 bg-purple-50 text-purple-700">
                  MRP Bill
                </Badge>
              )}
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

          <div className="flex items-center gap-2 flex-wrap sm:ml-11 xl:ml-0">
            {invoice?.orderStatus === "Pending" && (
              <Button
                variant="default"
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white border-none shrink-0"
                onClick={() => router.push(`/dashboard/rep/invoices/${id}/edit`)}
              >
                Edit Invoice
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="bg-background"
              onClick={() => downloadInvoice(id)}
            >
              <Printer className="w-4 h-4 mr-2 text-muted-foreground" />
              Download
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="bg-background"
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

            <CancelInvoiceButton
              id={id}
              invoiceNo={invoice?.invoiceNo || ""}
              orderStatus={invoice?.orderStatus || ""}
              onSuccess={async () => {
                const res = await fetch(`/api/invoices/${id}`);
                if (res.ok) setInvoice(await res.json());
              }}
            />
          </div>
        </div>

        {/* ── Main 3-col grid ── */}
        <div className="grid gap-6 lg:grid-cols-3 min-w-0 *:min-w-0">

          {/* ── LEFT COLUMN (spans 2) ── */}
          <div className="lg:col-span-2 space-y-6 min-w-0">

            {/* Stakeholders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 *:min-w-0">
              <Card className="shadow-sm border-l-4 border-l-blue-500">
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                    Bill To
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-start gap-4">
                  <Avatar className="h-10 w-10 border bg-blue-50 text-blue-600 shrink-0">
                    <AvatarFallback>{getInitials(invoice.customer?.name || invoice.customer?.shop)}</AvatarFallback>
                  </Avatar>
                  <div className="space-y-1 min-w-0">
                    <h3 className="font-semibold text-base leading-none">{invoice.customer?.id ? (<Link href={`/dashboard/rep/customers/${invoice.customer.id}`} title="Open customer profile" className="hover:text-blue-600 hover:underline underline-offset-2">{invoice.customer?.shop || invoice.customer?.name}</Link>) : invoice.customer?.shop}</h3>
                    {invoice.customer?.name && invoice.customer.name !== invoice.customer.shop && (
                      <p className="text-sm text-muted-foreground">{invoice.customer.name}</p>
                    )}
                    {invoice.customer?.phone && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1">
                        <Phone className="w-3 h-3 shrink-0" />
                        <span>{invoice.customer.phone}</span>
                      </div>
                    )}
                    {invoice.customer?.address && (
                      <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                        <span className="wrap-break-word">{invoice.customer.address}</span>
                      </div>
                    )}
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
                  <Avatar className="h-10 w-10 border shrink-0">
                    <AvatarFallback>
                      <User className="w-5 h-5 text-muted-foreground" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-base leading-none">{invoice.salesRep}</h3>
                    <p className="text-xs text-muted-foreground">Authorized Agent</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Line Items Table */}
            <Card className="shadow-sm overflow-hidden">
              <CardHeader className="bg-slate-50/50 border-b py-4">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-lg font-semibold">Line Items</CardTitle>
                  <Badge variant="outline" className="font-normal">
                    {invoice.items.length} Items
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {/* Phones & tablets: one card per item (table needs a wide screen) */}
                <div className="xl:hidden divide-y">
                  {invoice.items.map((item: any, idx: number) => (
                    <div key={item.id} className="px-4 sm:px-6 py-3 space-y-2">
                      <div className="flex items-start gap-3">
                        <div className="h-7 w-7 rounded bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-500 shrink-0">
                          {idx + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm text-foreground wrap-break-word">{item.productName}</p>
                          <p className="text-xs font-mono text-muted-foreground mt-0.5">{item.sku}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-x-2 gap-y-2 rounded-md bg-slate-50 px-3 py-2 text-xs">
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground">Qty</p>
                          <p className="font-semibold">
                            {item.quantity} <span className="font-normal text-muted-foreground">{item.unit}</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground">Free</p>
                          <p className="font-semibold">{item.freeQuantity > 0 ? item.freeQuantity : "-"}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase text-muted-foreground">Price</p>
                          <p className="font-mono">
                            {(item.unitPrice || 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </p>
                        </div>
                        <div className="sm:text-center">
                          <p className="text-[10px] uppercase text-muted-foreground">Disc</p>
                          <p className={item.discountPercent > 0 ? "font-medium text-red-600" : "text-muted-foreground"}>
                            {item.discountPercent > 0 ? `-${item.discountPercent}%` : "-"}
                          </p>
                        </div>
                        <div className="col-span-2 sm:col-span-1 text-right">
                          <p className="text-[10px] uppercase text-muted-foreground">Total</p>
                          <p className="font-mono font-semibold">
                            {(item.total || 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                  <div className="px-4 sm:px-6 py-3 bg-slate-50/50 flex items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">
                      Qty <span className="font-semibold text-foreground">{totalItemsQty}</span>
                      {totalFreeQty > 0 && (
                        <> · Free <span className="font-semibold text-foreground">{totalFreeQty}</span></>
                      )}
                    </span>
                    <span className="font-bold font-mono text-sm whitespace-nowrap">
                      LKR {subTotalGross.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Wide screens: table */}
                <div className="hidden xl:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                        <TableHead className="pl-6">Product Details</TableHead>
                        <TableHead className="text-center whitespace-nowrap">Qty</TableHead>
                        <TableHead className="text-center">Free</TableHead>
                        <TableHead className="text-right">Price</TableHead>
                        <TableHead className="text-center">Disc.</TableHead>
                        <TableHead className="text-right pr-6">Total</TableHead>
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
                                <p className="font-medium text-sm text-foreground">{item.productName}</p>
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
                              <Badge variant="secondary" className="px-1.5 h-5 text-[10px]">
                                {item.freeQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-sm">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {(item.unitPrice || 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-center text-sm">
                            {item.discountPercent > 0 ? (
                              <div className="flex flex-col items-center">
                                <span className="font-medium text-red-600 bg-red-50 px-1.5 rounded text-xs">
                                  -{item.discountPercent}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right pr-6 font-mono font-medium text-sm">
                            {(item.total || 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter className="bg-slate-50/50">
                      <TableRow>
                        <TableCell className="pl-6 font-semibold">Total</TableCell>
                        <TableCell className="text-center font-semibold">{totalItemsQty}</TableCell>
                        <TableCell className="text-center font-semibold">
                          {totalFreeQty > 0 ? totalFreeQty : "-"}
                        </TableCell>
                        <TableCell colSpan={3} className="text-right pr-6">
                          <span className="text-xs text-muted-foreground uppercase mr-2">Items Subtotal:</span>
                          <span className="font-bold font-mono text-base">
                            LKR {subTotalGross.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </span>
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Payment History */}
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
                  <>
                  {/* Phones: one card per payment */}
                  <div className="sm:hidden divide-y">
                    {paymentsList.map((pay) => (
                      <div key={pay.id} className="px-4 py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="font-normal text-xs">{pay.method}</Badge>
                            <span className="text-xs text-muted-foreground">
                              {new Date(pay.payment_date).toLocaleDateString()}
                            </span>
                          </div>
                          {pay.method === "Cheque" && (
                            <p className="text-[11px] text-muted-foreground">
                              <span className="font-mono text-foreground">{pay.cheque_no}</span>
                              {pay.cheque_date && <> · Due {new Date(pay.cheque_date).toLocaleDateString()}</>}
                              {pay.cheque_status && <> · {pay.cheque_status}</>}
                            </p>
                          )}
                        </div>
                        <span className="font-mono font-medium text-sm whitespace-nowrap">
                          LKR {Number(pay.amount).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                    <div className="px-4 py-3 bg-emerald-50/30 flex justify-between text-sm">
                      <span className="text-emerald-700 font-medium">Total Paid</span>
                      <span className="font-bold font-mono text-emerald-700">
                        LKR {totalPaid.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  <div className="hidden sm:block overflow-x-auto">
                  <Table className="min-w-[480px]">
                    <TableHeader>
                      <TableRow className="bg-emerald-50/30 hover:bg-emerald-50/30">
                        <TableHead className="pl-6">Date</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Reference / Cheque</TableHead>
                        <TableHead className="text-right pr-6">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentsList.map((pay) => (
                        <TableRow key={pay.id} className="hover:bg-emerald-50/10">
                          <TableCell className="pl-6 text-sm">
                            {new Date(pay.payment_date).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="font-normal text-xs">
                              {pay.method}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {pay.method === "Cheque" ? (
                              <div className="flex flex-col">
                                <span className="font-mono text-xs font-medium text-foreground">
                                  {pay.cheque_no}
                                </span>
                                {pay.cheque_date && (
                                  <span className="text-[10px]">
                                    Due: {new Date(pay.cheque_date).toLocaleDateString()}
                                  </span>
                                )}
                                {pay.cheque_status && (
                                  <span className="text-[10px] italic">({pay.cheque_status})</span>
                                )}
                              </div>
                            ) : "-"}
                          </TableCell>
                          <TableCell className="text-right pr-6 font-mono font-medium">
                            LKR {Number(pay.amount).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter className="bg-emerald-50/30">
                      <TableRow>
                        <TableCell colSpan={3} className="pl-6 text-emerald-700 font-medium text-right">
                          Total Paid
                        </TableCell>
                        <TableCell className="pr-6 text-right font-bold font-mono text-emerald-700">
                          LKR {totalPaid.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                  </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Returns Card */}
            {(invoice.returns && invoice.returns.length > 0) ? (
              <Card className="shadow-sm border-l-4 border-l-orange-500 overflow-hidden">
                <CardHeader className="bg-orange-50/50 border-b py-4">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                      <Undo2 className="h-5 w-5 text-orange-600" />
                      Customer Returns
                    </CardTitle>
                    <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-200 border-none">
                      {invoice.returns.length} Return(s)
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {/* Mobile: return cards */}
                  <div className="divide-y divide-orange-100 sm:hidden">
                    {invoice.returns.map((ret: any, idx: number) => (
                      <div key={ret.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="text-xs text-muted-foreground">{idx + 1}.</span>
                        <div className="min-w-0 flex-1">
                          <div className="break-words text-sm font-medium leading-snug">{ret.productName}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] text-muted-foreground">{ret.sku}</span>
                            <span
                                className={cn(
                                  "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                                  ret.returnType === "Good"
                                    ? "bg-green-50 text-green-700 border-green-200"
                                    : ret.returnType === "Exchange"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                )}
                              >
                                {ret.returnType}
                              </span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-lg font-bold leading-none">{ret.quantity}</div>
                          <div className="text-[10px] text-muted-foreground">{ret.unit}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto sm:block">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-orange-50/30 hover:bg-orange-50/30">
                          <TableHead className="pl-6">#</TableHead>
                          <TableHead>Product</TableHead>
                          <TableHead className="text-center">Type</TableHead>
                          <TableHead className="text-center pr-6">Qty</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invoice.returns.map((ret: any, idx: number) => (
                          <TableRow key={ret.id} className="hover:bg-orange-50/10">
                            <TableCell className="pl-6 text-muted-foreground">{idx + 1}</TableCell>
                            <TableCell>
                              <div className="font-medium text-sm">{ret.productName}</div>
                              <div className="text-xs font-mono text-muted-foreground">{ret.sku}</div>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider",
                                ret.returnType === "Good"
                                  ? "bg-green-50 text-green-700 border-green-200"
                                  : ret.returnType === "Exchange"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-red-50 text-red-700 border-red-200"
                              )}>
                                {ret.returnType}
                              </span>
                            </TableCell>
                            <TableCell className="text-center font-medium pr-6">
                              {ret.quantity} {ret.unit}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>

          {/* ── RIGHT COLUMN ── */}
          <div className="space-y-6">

            {/* Invoice Metadata */}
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
                  <span className="text-sm font-medium">Invoice Date</span>
                  <div className="flex flex-col items-end gap-0.5">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(invoice.date).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </div>
                    <span className="text-[10px] font-medium text-blue-600">{billedDaysAgo}</span>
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
                    variant={balanceDue <= 0 ? "default" : totalPaid > 0 ? "secondary" : "destructive"}
                    className="rounded-full px-3"
                  >
                    {paymentStatusLabel}
                  </Badge>
                </div>
                <Separator />
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">Delivery Status</span>
                  {renderDeliveryBadge(invoice.orderStatus || "Pending")}
                </div>
              </CardContent>
            </Card>

            {/* Payment Summary — sticky */}
            <Card className="shadow-sm border-t-4 border-t-primary lg:sticky lg:top-6">
              <CardHeader className="bg-muted/20 pb-4">
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-primary" />
                  Payment Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-6">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal (Gross)</span>
                  <span className="font-medium font-mono">
                    LKR {subTotalGross.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {extraDiscountAmount > 0 && (
                  <div className="flex justify-between text-sm text-red-600">
                    <span className="flex items-center gap-1">
                      <Percent className="w-3 h-3" /> Extra Discount ({invoice.extraDiscountPercent}%)
                    </span>
                    <span className="font-medium font-mono">
                      - LKR {extraDiscountAmount.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {cashDiscountAmount > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600">
                    <span className="flex items-center gap-1">
                      <Percent className="w-3 h-3" /> Cash Discount ({invoice.cashDiscountPercent}%)
                    </span>
                    <span className="font-medium font-mono">
                      - LKR {cashDiscountAmount.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {returnsDeduction > 0 && (
                  <div className="flex justify-between text-sm text-orange-600">
                    <span className="flex items-center gap-1">
                      <Undo2 className="w-3 h-3" /> Returns
                    </span>
                    <span className="font-medium font-mono">
                      - LKR {returnsDeduction.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {returnsTotal > returnsDeduction && (
                  <div className="flex justify-between text-xs text-blue-600 font-medium pt-0.5">
                    <span>Exchange Items ({returnsList.filter((r: any) => (r.return_type || r.returnType || "Exchange") === "Exchange").length})</span>
                    <span>(No bill reduction)</span>
                  </div>
                )}





                <Separator className="my-2 bg-slate-100" />

                <div className="flex justify-between text-sm">
                  <span className="font-medium text-slate-700">Net Invoice Amount</span>
                  <span className="font-bold font-mono text-slate-700">
                    LKR {netTotal.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {totalPaid > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600 mt-2">
                    <span className="flex items-center gap-1">
                      <Banknote className="w-3 h-3" /> Paid
                    </span>
                    <span className="font-medium font-mono">
                      - LKR {totalPaid.toLocaleString("en-LK", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                <Separator className="my-2" />

                <div className="flex flex-wrap justify-between items-end gap-x-3 pb-2">
                  <span className="font-bold text-base sm:text-lg">Balance Due</span>
                  <div className="text-right">
                    <span
                      className={cn(
                        "block font-bold text-xl sm:text-2xl font-mono tracking-tight",
                        balanceDue > 0 ? "text-red-600" : "text-emerald-600"
                      )}
                    >
                      LKR {Math.max(0, balanceDue).toLocaleString("en-LK", { minimumFractionDigits: 2 })}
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
    </div>
  );
}

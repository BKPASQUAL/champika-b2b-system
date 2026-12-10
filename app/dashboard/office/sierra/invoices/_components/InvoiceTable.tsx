"use client";

import { CustomerLink, clickableRowClass, handleRowOpen } from "@/components/ui/row-link";
import { useEffect, useState } from "react";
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
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit,
  Loader2,
  Printer,
  User,
  Truck,
  Eye,
  FileText,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Invoice,
  SortField,
  SortOrder,
  PaymentStatus,
  OrderStatus,
} from "../types";
import { printInvoice } from "../print-utils";
import { TablePagination } from "@/components/ui/TablePagination";

interface InvoiceTableProps {
  invoices: Invoice[];
  loading: boolean;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
  onEdit: (id: string) => void;
  onView: (id: string) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function InvoiceTable({
  invoices,
  loading,
  sortField,
  sortOrder,
  onSort,
  onEdit,
  onView,
  currentPage,
  totalPages,
  onPageChange,
}: InvoiceTableProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // --- DEBUGGING: LOG DATA TO CONSOLE ---
  useEffect(() => {
    if (invoices.length > 0) {
      console.log("📊 INVOICE TABLE DATA RECEIVED:", invoices);
      console.log("🔍 First Invoice Manual No:", invoices[0]?.manualInvoiceNo);
    } else {
      console.log("⚠️ No invoices data in table yet.");
    }
  }, [invoices]);
  // --------------------------------------

  const handleDownload = async (id: string) => {
    setDownloadingId(id);
    await printInvoice(id);
    setDownloadingId(null);
  };

  const handleShareInvoice = async (inv: Invoice) => {
    const fmtNum = (num: number) => num.toLocaleString("en-LK", { minimumFractionDigits: 2 });
    let msg = `*SIERRA AGENCY - INVOICE*\n`;
    msg += `*Invoice No:* ${inv.invoiceNo}\n`;
    if (inv.manualInvoiceNo) {
      msg += `*Manual Ref:* ${inv.manualInvoiceNo}\n`;
    }
    msg += `*Customer:* ${inv.customerName}\n`;
    msg += `*Date:* ${inv.date}\n`;
    msg += `*Status:* ${inv.status} (${inv.orderStatus})\n`;
    msg += `*Total Amount:* LKR ${fmtNum(inv.totalAmount)}\n`;
    msg += `*Balance Due:* LKR ${fmtNum(inv.dueAmount)}\n\n`;
    msg += `Thank you for your business!`;

    if (navigator.canShare && navigator.canShare({ text: msg })) {
      try {
        await navigator.share({
          title: `Invoice ${inv.manualInvoiceNo || inv.invoiceNo}`,
          text: msg,
        });
        toast.success("Invoice details shared");
        return;
      } catch (e: any) {
        if (e.name !== "AbortError") console.warn("Share failed:", e);
        else return;
      }
    }

    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, "_blank");
    toast.success("Opened WhatsApp with invoice details");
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

  const renderPaymentBadge = (status: PaymentStatus) => {
    const styles = {
      Paid: "bg-green-100 text-green-700 border-green-200",
      Unpaid: "bg-red-100 text-red-700 border-red-200",
      Partial: "bg-orange-100 text-orange-700 border-orange-200",
      Overdue: "bg-red-600 text-white border-red-700",
    };
    return (
      <Badge
        variant="outline"
        className={`${styles[status]} border whitespace-nowrap`}
      >
        {status}
      </Badge>
    );
  };

  const renderOrderStatusBadge = (status: OrderStatus) => {
    const styles: Record<string, string> = {
      Pending: "bg-yellow-50 text-yellow-800 border-yellow-200",
      Processing: "bg-blue-50 text-blue-800 border-blue-200",
      Checking: "bg-purple-50 text-purple-800 border-purple-200",
      Loading: "bg-indigo-50 text-indigo-800 border-indigo-200",
      "In Transit": "bg-indigo-100 text-indigo-800 border-indigo-200",
      Delivered: "bg-green-50 text-green-800 border-green-200",
      Completed: "bg-gray-100 text-gray-800 border-gray-200",
      Cancelled: "bg-red-50 text-red-800 border-red-200",
    };
    return (
      <Badge
        variant="outline"
        className={`${
          styles[status] || "bg-gray-100"
        } border whitespace-nowrap`}
      >
        {status}
      </Badge>
    );
  };

  const isLocked = (status: string) => {
    return [
      "Loading",
      "In Transit",
      "Delivered",
      "Completed",
      "Cancelled",
    ].includes(status);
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
      {/* --- DESKTOP TABLE VIEW --- */}
      <div className="hidden lg:block overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {/* 1. DATE */}
              <TableHead
                onClick={() => onSort("date")}
                className="cursor-pointer hover:bg-muted/50 w-[110px] hidden sm:table-cell"
              >
                <div className="flex items-center">
                  Date {getSortIcon("date")}
                </div>
              </TableHead>

              {/* 2. AUTO INVOICE # */}
              <TableHead
                onClick={() => onSort("invoiceNo")}
                className="cursor-pointer hover:bg-muted/50 w-[130px]"
              >
                <div className="flex items-center">
                  Invoice # {getSortIcon("invoiceNo")}
                </div>
              </TableHead>

              {/* 3. MANUAL REF (SEPARATE COLUMN) */}
              <TableHead className="w-[120px] hidden md:table-cell">
                <div className="flex items-center  font-semibold">
                  Manual Ref
                </div>
              </TableHead>

              {/* 4. CUSTOMER */}
              <TableHead
                onClick={() => onSort("customerName")}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Customer {getSortIcon("customerName")}
                </div>
              </TableHead>

              {/* 5. ORDER STATUS */}
              <TableHead
                onClick={() => onSort("orderStatus")}
                className="text-center cursor-pointer hover:bg-muted/50 hidden md:table-cell"
              >
                <div className="flex items-center justify-center">
                  <Truck className="w-3 h-3 mr-1" /> Status{" "}
                  {getSortIcon("orderStatus")}
                </div>
              </TableHead>

              {/* 6. PAYMENT */}
              <TableHead
                onClick={() => onSort("status")}
                className="text-center cursor-pointer hover:bg-muted/50 hidden md:table-cell"
              >
                <div className="flex items-center justify-center">
                  Payment {getSortIcon("status")}
                </div>
              </TableHead>

              {/* 7. TOTAL */}
              <TableHead
                onClick={() => onSort("totalAmount")}
                className="text-right cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center justify-end">
                  Total {getSortIcon("totalAmount")}
                </div>
              </TableHead>

              {/* 8. DUE */}
              <TableHead
                onClick={() => onSort("dueAmount")}
                className="text-right cursor-pointer hover:bg-muted/50 hidden md:table-cell"
              >
                <div className="flex items-center justify-end">
                  Due {getSortIcon("dueAmount")}
                </div>
              </TableHead>

              {/* 9. ACTION */}
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="text-center py-12 text-muted-foreground"
                >
                  No invoices found
                </TableCell>
              </TableRow>
            ) : (
              invoices.map((invoice) => {
                // Debug Log per row (Optional, useful if useEffect doesn't catch update)
                // console.log(`Row ${invoice.invoiceNo} Manual:`, invoice.manualInvoiceNo);

                return (
                  <TableRow key={invoice.id} onClick={(e) => handleRowOpen(e, `/dashboard/office/sierra/invoices/${invoice.id}`, () => onView(invoice.id))} className={clickableRowClass} title="Open bill">
                    {/* 1. Date */}
                    <TableCell className="whitespace-nowrap font-medium text-muted-foreground hidden sm:table-cell">
                      {new Date(invoice.date).toLocaleDateString()}
                    </TableCell>

                    {/* 2. Auto Invoice Number */}
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-[10px] md:text-xs font-bold text-foreground bg-slate-100 dark:bg-slate-800 px-1 md:px-2 py-1 rounded w-fit">
                          {invoice.invoiceNo}
                        </span>
                        {invoice.receiptNumber && (
                          <span className="font-mono text-[10px] font-bold text-purple-800 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded w-fit">
                            Receipt #{invoice.receiptNumber}
                          </span>
                        )}
                        {invoice.isIncorrect && (
                          <span className="text-[10px] leading-none text-red-600 font-semibold bg-red-50 border border-red-100 px-1.5 py-0.5 rounded w-fit">
                            Incorrect Entry
                          </span>
                        )}
                      </div>
                    </TableCell>

                    {/* 3. Manual Ref (The Separate Column) */}
                    <TableCell className="hidden md:table-cell">
                      {invoice.manualInvoiceNo &&
                      invoice.manualInvoiceNo.trim() !== "" ? (
                        <div className="flex items-center text-blue-700 bg-blue-50 px-2 py-1 rounded w-fit">
                          <FileText className="w-3 h-3 mr-1" />
                          <span className="text-xs font-bold font-mono">
                            {invoice.manualInvoiceNo}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs italic opacity-50">
                          -
                        </span>
                      )}
                    </TableCell>

                    {/* 4. Customer */}
                    <TableCell>
                      <CustomerLink href={invoice.customerId ? `/dashboard/office/sierra/customers/${invoice.customerId}` : null} name={invoice.customerName} className="font-medium text-xs md:text-sm truncate max-w-[100px] md:max-w-[200px]" />
                      <div className="text-[10px] md:text-xs text-muted-foreground hidden sm:flex items-center gap-1">
                        <User className="w-3 h-3" /> {invoice.salesRepName}
                      </div>
                    </TableCell>

                    {/* 5. Order Status */}
                    <TableCell className="text-center hidden md:table-cell">
                      {renderOrderStatusBadge(invoice.orderStatus)}
                    </TableCell>

                    {/* 6. Payment */}
                    <TableCell className="text-center hidden md:table-cell">
                      {renderPaymentBadge(invoice.status)}
                    </TableCell>

                    {/* 7. Total */}
                    <TableCell className="text-right font-medium text-xs md:text-sm">
                      LKR {invoice.totalAmount.toLocaleString()}
                    </TableCell>

                    {/* 8. Due */}
                    <TableCell className="text-right hidden md:table-cell">
                      <span
                        className={
                          invoice.dueAmount > 0
                            ? "text-red-600 font-semibold"
                            : "text-muted-foreground"
                        }
                      >
                        LKR {invoice.dueAmount.toLocaleString()}
                      </span>
                    </TableCell>

                    {/* 9. Action */}
                    <TableCell className="text-right p-1 md:p-4">
                      <div className="flex items-center justify-end gap-0 md:gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="h-7 w-7 md:h-8 md:w-8"
                          onClick={() => onView(invoice.id)}
                          title="View Details"
                        >
                          <Eye className="w-4 h-4 text-blue-600" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="h-7 w-7 md:h-8 md:w-8 hidden sm:inline-flex"
                          onClick={() => onEdit(invoice.id)}
                          disabled={isLocked(invoice.orderStatus)}
                        >
                          <Edit
                            className={`w-3 h-3 md:w-4 md:h-4 ${
                              isLocked(invoice.orderStatus)
                                ? "opacity-30"
                                : "text-muted-foreground"
                            }`}
                          />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="h-7 w-7 md:h-8 md:w-8"
                          onClick={() => handleDownload(invoice.id)}
                          disabled={downloadingId === invoice.id}
                        >
                          {downloadingId === invoice.id ? (
                            <Loader2 className="w-3 h-3 md:w-4 md:h-4 animate-spin" />
                          ) : (
                            <Printer className="w-3 h-3 md:w-4 md:h-4 text-muted-foreground" />
                          )}
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="h-7 w-7 md:h-8 md:w-8"
                          onClick={() => handleShareInvoice(invoice)}
                          title="Share Invoice Details via WhatsApp / Link"
                        >
                          <Share2 className="w-3 h-3 md:w-4 md:h-4 text-green-600" />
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

      {/* --- MOBILE / TABLET CARD VIEW --- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden">
        {invoices.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground col-span-full border rounded-md">
            No invoices found
          </div>
        ) : (
          invoices.map((invoice) => (
            <div
              key={invoice.id}
              onClick={(e) => handleRowOpen(e, `/dashboard/office/sierra/invoices/${invoice.id}`, () => onView(invoice.id))}
              className="bg-card border rounded-lg shadow-sm p-4 flex flex-col gap-3 relative cursor-pointer hover:border-blue-300 transition-colors"
            >
              {/* Top Row: Invoice # and Date */}
              <div className="flex justify-between items-start">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="font-mono text-sm font-bold text-foreground bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded w-fit">
                      {invoice.invoiceNo}
                    </span>
                    {invoice.isIncorrect && (
                      <span className="text-[10px] leading-none text-red-600 font-semibold bg-red-50 border border-red-100 px-1.5 py-0.5 rounded">
                        Incorrect Entry
                      </span>
                    )}
                  </div>
                  {invoice.manualInvoiceNo && invoice.manualInvoiceNo.trim() !== "" && (
                    <div className="flex items-center text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded w-fit mt-0.5">
                      <FileText className="w-3 h-3 mr-1" />
                      <span className="text-xs font-bold font-mono">
                        {invoice.manualInvoiceNo}
                      </span>
                    </div>
                  )}
                </div>
                <div className="text-xs text-muted-foreground whitespace-nowrap">
                  {new Date(invoice.date).toLocaleDateString()}
                </div>
              </div>

              {/* Customer Info */}
              <div>
                <CustomerLink href={invoice.customerId ? `/dashboard/office/sierra/customers/${invoice.customerId}` : null} name={invoice.customerName} className="font-medium text-sm leading-tight" />
                <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                  <User className="w-3 h-3" /> {invoice.salesRepName}
                </div>
              </div>

              {/* Status Badges */}
              <div className="flex flex-wrap items-center gap-2">
                {renderOrderStatusBadge(invoice.orderStatus)}
                {renderPaymentBadge(invoice.status)}
              </div>

              <div className="border-t pt-3 mt-1 flex justify-between items-end">
                {/* Financials */}
                <div className="flex flex-col gap-0.5">
                  <div className="text-xs text-muted-foreground">Total: <span className="font-medium text-foreground">LKR {invoice.totalAmount.toLocaleString()}</span></div>
                  {invoice.dueAmount > 0 ? (
                    <div className="text-xs text-red-600 font-semibold">Due: LKR {invoice.dueAmount.toLocaleString()}</div>
                  ) : (
                    <div className="text-xs text-muted-foreground">Due: LKR 0</div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 bg-muted/30 rounded-full p-1 border">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="h-8 w-8 rounded-full"
                    onClick={() => onView(invoice.id)}
                    title="View Details"
                  >
                    <Eye className="w-4 h-4 text-blue-600" />
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="h-8 w-8 rounded-full"
                    onClick={() => onEdit(invoice.id)}
                    disabled={isLocked(invoice.orderStatus)}
                  >
                    <Edit
                      className={`w-4 h-4 ${
                        isLocked(invoice.orderStatus)
                          ? "opacity-30"
                          : "text-muted-foreground"
                      }`}
                    />
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="h-8 w-8 rounded-full relative"
                    onClick={() => handleDownload(invoice.id)}
                    disabled={downloadingId === invoice.id}
                  >
                    {downloadingId === invoice.id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    ) : (
                      <Printer className="w-4 h-4 text-muted-foreground" />
                    )}
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="h-8 w-8 rounded-full"
                    onClick={() => handleShareInvoice(invoice)}
                    title="Share Invoice Details via WhatsApp / Link"
                  >
                    <Share2 className="w-4 h-4 text-green-600" />
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      {/* Pagination */}
      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </>
  );
}

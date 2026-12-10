// app/dashboard/office/distribution/invoices/_components/InvoiceTable.tsx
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
  Share2,
  X,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { shareBulkInvoices } from "@/app/lib/invoice-print";
import { toast } from "sonner";
import Link from "next/link";

/** Customer name that opens the customer profile (Back returns to this list). */
function CustomerLink({ id, name, className }: { id?: string; name: string; className?: string }) {
  if (!id) return <div className={className}>{name}</div>;
  return (
    <Link
      href={`/dashboard/office/distribution/customers/${id}`}
      className={`${className ?? ""} block w-fit hover:text-blue-700 hover:underline underline-offset-2`}
      title="Open customer profile"
    >
      {name}
    </Link>
  );
}
import {
  Invoice,
  SortField,
  SortOrder,
  PaymentStatus,
  OrderStatus,
} from "../types";
// Import print utility from admin folder to reuse code
import { printInvoice } from "@/app/dashboard/admin/invoices/print-utils";
import { useState } from "react";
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
  totalItems?: number;
  itemsPerPage?: number;
  onItemsPerPageChange?: (itemsPerPage: number) => void;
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
  totalItems,
  itemsPerPage,
  onItemsPerPageChange,
}: InvoiceTableProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  // Selected invoices (kept across pages) for bulk PDF share
  const [selected, setSelected] = useState<Map<string, Invoice>>(new Map());
  const [sharingBulk, setSharingBulk] = useState(false);

  const toggleSelect = (inv: Invoice) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(inv.id)) next.delete(inv.id);
      else next.set(inv.id, inv);
      return next;
    });
  };

  const allOnPageSelected =
    invoices.length > 0 && invoices.every((inv) => selected.has(inv.id));
  const someOnPageSelected = invoices.some((inv) => selected.has(inv.id));

  const toggleSelectPage = () => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allOnPageSelected) invoices.forEach((inv) => next.delete(inv.id));
      else invoices.forEach((inv) => next.set(inv.id, inv));
      return next;
    });
  };

  const handleBulkShare = () => {
    // Same division layout as the row Print button (admin print-utils → "admin"),
    // so the shared PDFs look exactly like the printed invoices.
    shareBulkInvoices(Array.from(selected.keys()), "admin", setSharingBulk);
  };

  const selectedTotalDue = Array.from(selected.values()).reduce(
    (s, inv) => s + (inv.dueAmount || 0),
    0
  );

  // Click anywhere on a row / card opens the bill — except on its own controls
  // (checkbox, action buttons, customer link) or when the user is selecting text.
  const handleRowClick = (e: React.MouseEvent, id: string) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, label, [role='checkbox'], [role='menuitem']")) return;
    if (window.getSelection()?.toString()) return;
    if (e.ctrlKey || e.metaKey) {
      window.open(`/dashboard/office/distribution/invoices/${id}`, "_blank");
      return;
    }
    onView(id);
  };

  const handleDownload = async (id: string) => {
    setDownloadingId(id);
    await printInvoice(id);
    setDownloadingId(null);
  };

  const handleShareInvoice = async (inv: Invoice) => {
    const fmtNum = (num: number) => num.toLocaleString("en-LK", { minimumFractionDigits: 2 });
    let msg = `*CHAMPIKA DISTRIBUTION - INVOICE*\n`;
    msg += `*Invoice No:* ${inv.invoiceNo}\n`;
    msg += `*Customer:* ${inv.customerName}\n`;
    msg += `*Date:* ${inv.date}\n`;
    msg += `*Status:* ${inv.status} (${inv.orderStatus})\n`;
    msg += `*Total Amount:* LKR ${fmtNum(inv.totalAmount)}\n`;
    msg += `*Balance Due:* LKR ${fmtNum(inv.dueAmount)}\n\n`;
    msg += `Thank you for your business!`;

    if (navigator.canShare && navigator.canShare({ text: msg })) {
      try {
        await navigator.share({
          title: `Invoice ${inv.invoiceNo}`,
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

  const canPrint = (status: string) =>
    ["Loading", "In Transit", "Delivered"].includes(status);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      {/* ── Bulk selection bar ── */}
      {selected.size > 0 && (
        <div className="sticky top-0 z-20 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 shadow-sm dark:border-green-900 dark:bg-green-950/40">
          <div className="text-sm">
            <span className="font-semibold">{selected.size} invoice(s) selected</span>
            <span className="ml-2 text-muted-foreground">
              Due: LKR {selectedTotalDue.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="bg-green-600 text-white hover:bg-green-700"
              onClick={handleBulkShare}
              disabled={sharingBulk}
            >
              {sharingBulk ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="mr-1 h-4 w-4" />
              )}
              Share PDFs
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Map())}
              disabled={sharingBulk}
            >
              <X className="mr-1 h-4 w-4" /> Clear
            </Button>
          </div>
        </div>
      )}

      {/* ── Mobile / Tablet Card View (hidden on lg+) ── */}
      <div className="block lg:hidden space-y-3">
        {invoices.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            No invoices found
          </div>
        ) : (
          invoices.map((invoice) => (
            <div
              key={invoice.id}
              onClick={(e) => handleRowClick(e, invoice.id)}
              className="rounded-lg border bg-card shadow-sm p-4 space-y-3 cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
            >
              {/* Top row: Invoice # + Date */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                <Checkbox
                  checked={selected.has(invoice.id)}
                  onCheckedChange={() => toggleSelect(invoice)}
                  aria-label={`Select invoice ${invoice.manualInvoiceNo || invoice.invoiceNo}`}
                />
                <span className="font-mono text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                  {invoice.manualInvoiceNo || invoice.invoiceNo}
                </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(invoice.date).toLocaleDateString()}
                </span>
              </div>

              {/* Customer + Rep */}
              <div>
                <CustomerLink id={invoice.customerId} name={invoice.customerName} className="font-semibold text-sm" />
                <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <User className="w-3 h-3" /> {invoice.salesRepName}
                </div>
              </div>

              {/* Badges */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Truck className="w-3 h-3" />
                </div>
                {renderOrderStatusBadge(invoice.orderStatus)}
                {renderPaymentBadge(invoice.status)}
              </div>

              {/* Amounts */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t">
                <div>
                  <p className="text-xs text-muted-foreground">Total</p>
                  <p className="font-semibold text-sm">
                    LKR {invoice.totalAmount.toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Due</p>
                  <p
                    className={`font-semibold text-sm ${
                      invoice.dueAmount > 0 ? "text-red-600" : "text-muted-foreground"
                    }`}
                  >
                    LKR {invoice.dueAmount.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-1 pt-1 border-t">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onView(invoice.id)}
                  title="View Details"
                >
                  <Eye className="w-4 h-4 text-blue-600" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onEdit(invoice.id)}
                  disabled={isLocked(invoice.orderStatus)}
                  title={isLocked(invoice.orderStatus) ? "Locked" : "Edit Invoice"}
                >
                  <Edit
                    className={`w-4 h-4 ${
                      isLocked(invoice.orderStatus) ? "opacity-30" : "text-muted-foreground"
                    }`}
                  />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleDownload(invoice.id)}
                  disabled={downloadingId === invoice.id || !canPrint(invoice.orderStatus)}
                  title={
                    canPrint(invoice.orderStatus)
                      ? "Print Invoice"
                      : "Printing is only available once the order reaches Loading, In Transit, or Delivered"
                  }
                >
                  {downloadingId === invoice.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Printer
                      className={`w-4 h-4 ${
                        canPrint(invoice.orderStatus) ? "text-muted-foreground" : "opacity-30"
                      }`}
                    />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleShareInvoice(invoice)}
                  title="Share Invoice Details via WhatsApp / Link"
                >
                  <Share2 className="w-4 h-4 text-green-600" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Desktop Table View (hidden below lg) ── */}
      <div className="hidden lg:block overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allOnPageSelected ? true : someOnPageSelected ? "indeterminate" : false}
                  onCheckedChange={toggleSelectPage}
                  aria-label="Select all invoices on this page"
                />
              </TableHead>
              <TableHead
                onClick={() => onSort("date")}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Date {getSortIcon("date")}
                </div>
              </TableHead>
              <TableHead
                onClick={() => onSort("invoiceNo")}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Invoice # {getSortIcon("invoiceNo")}
                </div>
              </TableHead>
              <TableHead
                onClick={() => onSort("customerName")}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Customer {getSortIcon("customerName")}
                </div>
              </TableHead>
              <TableHead
                onClick={() => onSort("orderStatus")}
                className="text-center cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center justify-center">
                  <Truck className="w-3 h-3 mr-1" /> Order Status{" "}
                  {getSortIcon("orderStatus")}
                </div>
              </TableHead>
              <TableHead
                onClick={() => onSort("status")}
                className="text-center cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center justify-center">
                  Payment {getSortIcon("status")}
                </div>
              </TableHead>
              <TableHead
                onClick={() => onSort("totalAmount")}
                className="text-right cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center justify-end">
                  Total {getSortIcon("totalAmount")}
                </div>
              </TableHead>
              <TableHead
                onClick={() => onSort("dueAmount")}
                className="text-right cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center justify-end">
                  Due {getSortIcon("dueAmount")}
                </div>
              </TableHead>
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
              invoices.map((invoice) => (
                <TableRow
                  key={invoice.id}
                  data-state={selected.has(invoice.id) ? "selected" : undefined}
                  onClick={(e) => handleRowClick(e, invoice.id)}
                  className="cursor-pointer hover:bg-blue-50/50"
                  title="Open bill"
                >
                  <TableCell className="w-10" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.has(invoice.id)}
                      onCheckedChange={() => toggleSelect(invoice)}
                      aria-label={`Select invoice ${invoice.manualInvoiceNo || invoice.invoiceNo}`}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-medium text-muted-foreground">
                    {new Date(invoice.date).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {invoice.manualInvoiceNo || invoice.invoiceNo}
                  </TableCell>
                  <TableCell>
                    <CustomerLink id={invoice.customerId} name={invoice.customerName} className="font-medium text-sm" />
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <User className="w-3 h-3" /> {invoice.salesRepName}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    {renderOrderStatusBadge(invoice.orderStatus)}
                  </TableCell>
                  <TableCell className="text-center">
                    {renderPaymentBadge(invoice.status)}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    LKR {invoice.totalAmount.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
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
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onView(invoice.id)}
                        title="View Details"
                      >
                        <Eye className="w-4 h-4 text-blue-600" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(invoice.id)}
                        disabled={isLocked(invoice.orderStatus)}
                        title={
                          isLocked(invoice.orderStatus)
                            ? "Locked"
                            : "Edit Invoice"
                        }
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
                        onClick={() => handleDownload(invoice.id)}
                        disabled={downloadingId === invoice.id || !canPrint(invoice.orderStatus)}
                        title={
                          canPrint(invoice.orderStatus)
                            ? "Print Invoice"
                            : "Printing is only available once the order reaches Loading, In Transit, or Delivered"
                        }
                      >
                        {downloadingId === invoice.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Printer
                            className={`w-4 h-4 ${
                              canPrint(invoice.orderStatus) ? "text-muted-foreground" : "opacity-30"
                            }`}
                          />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleShareInvoice(invoice)}
                        title="Share Invoice Details via WhatsApp / Link"
                      >
                        <Share2 className="w-4 h-4 text-green-600" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {/* Pagination */}
      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
        totalItems={totalItems}
        itemsPerPage={itemsPerPage}
        onItemsPerPageChange={onItemsPerPageChange}
      />
    </>
  );
}

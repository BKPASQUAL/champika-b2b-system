// app/dashboard/office/orange/customers/_components/CustomerTable.tsx
"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Eye,
  Edit,
  Trash2,
  Phone,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Loader2,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertOctagon,
  Pin,
  FileDown,
  Printer,
  Share2,
} from "lucide-react";
import { Customer, SortField, SortOrder, CustomerStatus } from "../types";
import { INTERNAL_CUSTOMERS } from "@/app/config/business-constants";
import { TablePagination } from "@/components/ui/TablePagination";
import {
  quickDownloadCustomerStatement,
  quickPrintCustomerStatement,
  quickShareCustomerStatement,
} from "@/app/lib/customer-list-report";

interface CustomerTableProps {
  customers: Customer[];
  loading: boolean;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  agencyTitle?: string;
}

export function CustomerTable({
  customers,
  loading,
  sortField,
  sortOrder,
  onSort,
  onEdit,
  onDelete,
  currentPage,
  totalPages,
  onPageChange,
  agencyTitle = "Orange Agency",
}: CustomerTableProps) {
  const router = useRouter();
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // --- PINNING LOGIC ---
  const pinnedCustomers = customers.filter((c) =>
    INTERNAL_CUSTOMERS.includes(c.shopName),
  );
  const otherCustomers = customers.filter(
    (c) => !INTERNAL_CUSTOMERS.includes(c.shopName),
  );

  const displayCustomers = [...pinnedCustomers, ...otherCustomers];

  const getSortIcon = (field: SortField) => {
    if (sortField !== field)
      return <ArrowUpDown className="w-4 h-4 ml-1 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="w-4 h-4 ml-1" />
    ) : (
      <ArrowDown className="w-4 h-4 ml-1" />
    );
  };

  const renderStatusBadge = (status: CustomerStatus) => {
    switch (status) {
      case "Active":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
            <CheckCircle2 className="w-3 h-3 mr-1" /> Active
          </span>
        );
      case "Inactive":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
            <XCircle className="w-3 h-3 mr-1" /> Inactive
          </span>
        );
      case "Blocked":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-600 border border-red-200">
            <AlertOctagon className="w-3 h-3 mr-1" /> Blocked
          </span>
        );
      default:
        return status;
    }
  };

  const handleDownloadStatement = async (c: Customer) => {
    setBusyActionId(`pdf-${c.id}`);
    try {
      await quickDownloadCustomerStatement(c.id, c.shopName);
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePrintStatement = async (c: Customer) => {
    setBusyActionId(`print-${c.id}`);
    try {
      await quickPrintCustomerStatement(c.id, c.shopName);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleShareStatement = async (c: Customer) => {
    setBusyActionId(`share-${c.id}`);
    try {
      await quickShareCustomerStatement(c.id, c.shopName, agencyTitle);
    } finally {
      setBusyActionId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    );
  }

  return (
    <>
      {/* Phones & tablets: cards */}
      <div className="lg:hidden space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          <span className="text-xs text-muted-foreground shrink-0">Sort:</span>
          {([
            ["shopName", "Name"],
            ["route", "Route"],
            ["status", "Status"],
            ["outstandingBalance", "Balance"],
          ] as [SortField, string][]).map(([field, label]) => (
            <button
              key={field}
              type="button"
              onClick={() => onSort(field)}
              className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                sortField === field
                  ? "border-orange-300 bg-orange-50 text-orange-700"
                  : "border-border text-muted-foreground hover:bg-muted/50"
              }`}
            >
              {label}
              {sortField === field &&
                (sortOrder === "asc" ? <ArrowUp className="w-3 h-3 ml-0.5" /> : <ArrowDown className="w-3 h-3 ml-0.5" />)}
            </button>
          ))}
        </div>

        {displayCustomers.length === 0 ? (
          <p className="text-center py-8 text-sm text-muted-foreground">No customers found</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {displayCustomers.map((customer) => {
              const isPinned = INTERNAL_CUSTOMERS.includes(customer.shopName);
              const isBusy = busyActionId?.includes(customer.id);
              const openProfile = () => router.push(`/dashboard/office/orange/customers/${customer.id}`);
              return (
                <div
                  key={customer.id}
                  className={`rounded-xl border p-3 flex flex-col gap-2.5 min-w-0 ${isPinned ? "bg-orange-50/50" : "bg-card"}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar
                      className="h-10 w-10 shrink-0 bg-orange-100 text-orange-700 cursor-pointer"
                      onClick={openProfile}
                    >
                      <AvatarFallback>{customer.shopName.substring(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={openProfile}
                        className="block w-full text-left font-semibold text-sm hover:text-orange-700 hover:underline break-words"
                      >
                        {customer.shopName}
                      </button>
                      {isPinned && (
                        <span className="inline-flex items-center gap-1 text-[10px] bg-orange-100 text-orange-700 font-semibold px-1.5 py-0.5 rounded mt-0.5">
                          <Pin className="w-2.5 h-2.5 fill-orange-600 text-orange-600 rotate-45" /> Internal
                        </span>
                      )}
                      {customer.ownerName && (
                        <p className="text-xs text-muted-foreground truncate">{customer.ownerName}</p>
                      )}
                      {customer.phone ? (
                        <a
                          href={`tel:${customer.phone}`}
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-orange-700"
                        >
                          <Phone className="w-3 h-3" /> {customer.phone}
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="w-3 h-3" /> No phone
                        </span>
                      )}
                    </div>
                    <div className="shrink-0">{renderStatusBadge(customer.status)}</div>
                  </div>

                  <div className="flex items-end justify-between gap-2 text-sm">
                    <div className="flex items-center text-muted-foreground min-w-0">
                      <MapPin className="w-3 h-3 mr-1 shrink-0" />
                      <span className="truncate">{customer.route || "General"}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={
                          customer.outstandingBalance > 0
                            ? "text-orange-600 font-bold"
                            : "text-muted-foreground font-medium"
                        }
                      >
                        LKR {(customer.outstandingBalance || 0).toLocaleString("en-LK", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        Limit: {(customer.creditLimit || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-0.5 border-t pt-2 -mb-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={openProfile}
                      className="text-orange-600 hover:text-orange-700 hover:bg-orange-50 mr-auto px-2"
                    >
                      <Eye className="w-4 h-4 mr-1" /> View
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDownloadStatement(customer)}
                      disabled={isBusy}
                      title="Download PDF Statement"
                      className="h-9 w-9 text-emerald-600 hover:bg-emerald-50"
                    >
                      {busyActionId === `pdf-${customer.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handlePrintStatement(customer)}
                      disabled={isBusy}
                      title="Print Customer Statement"
                      className="h-9 w-9 text-blue-600 hover:bg-blue-50"
                    >
                      {busyActionId === `print-${customer.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleShareStatement(customer)}
                      disabled={isBusy}
                      title="Share Statement"
                      className="h-9 w-9 text-green-600 hover:bg-green-50"
                    >
                      {busyActionId === `share-${customer.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => onEdit(customer)} title="Edit Customer" className="h-9 w-9">
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onDelete(customer)}
                      title="Delete Customer"
                      className="h-9 w-9 text-destructive hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop: table */}
      <div className="hidden lg:block rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead
                className="cursor-pointer hover:bg-muted/50 min-w-[200px]"
                onClick={() => onSort("shopName")}
              >
                <div className="flex items-center">
                  Customer {getSortIcon("shopName")}
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => onSort("route")}
              >
                <div className="flex items-center">
                  Route / Area {getSortIcon("route")}
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => onSort("status")}
              >
                <div className="flex items-center">
                  Status {getSortIcon("status")}
                </div>
              </TableHead>
              <TableHead
                className="text-right cursor-pointer hover:bg-muted/50 min-w-[140px]"
                onClick={() => onSort("outstandingBalance")}
              >
                <div className="flex items-center justify-end">
                  Balance (LKR) {getSortIcon("outstandingBalance")}
                </div>
              </TableHead>
              <TableHead className="text-right min-w-[180px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayCustomers.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center py-8 text-muted-foreground"
                >
                  No customers found
                </TableCell>
              </TableRow>
            ) : (
              displayCustomers.map((customer) => {
                const isPinned = INTERNAL_CUSTOMERS.includes(customer.shopName);
                const isBusy = busyActionId?.includes(customer.id);
                return (
                  <TableRow
                    key={customer.id}
                    className={isPinned ? "bg-orange-50/50" : ""}
                  >
                    {/* Customer Name & Phone */}
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        <Avatar
                          className="h-9 w-9 bg-orange-100 text-orange-700 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={() => router.push(`/dashboard/office/orange/customers/${customer.id}`)}
                          title="View Customer Profile & History"
                        >
                          <AvatarFallback>
                            {customer.shopName.substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span
                            className="font-medium text-sm flex items-center gap-2 cursor-pointer hover:text-orange-700 hover:underline"
                            onClick={() => router.push(`/dashboard/office/orange/customers/${customer.id}`)}
                            title="View Customer Profile & History"
                          >
                            {customer.shopName}
                            {isPinned && (
                              <span className="inline-flex items-center gap-1 text-[10px] bg-orange-100 text-orange-700 font-semibold px-1.5 py-0.5 rounded">
                                <Pin className="w-2.5 h-2.5 fill-orange-600 text-orange-600 rotate-45" /> Internal
                              </span>
                            )}
                          </span>
                          <div className="text-xs text-muted-foreground flex flex-col">
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {customer.phone || "No phone"}
                            </span>
                            {customer.ownerName && (
                              <span>{customer.ownerName}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    {/* Route */}
                    <TableCell>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <MapPin className="w-3 h-3 mr-1" /> {customer.route || "General"}
                      </div>
                    </TableCell>

                    {/* Status */}
                    <TableCell>{renderStatusBadge(customer.status)}</TableCell>

                    {/* Balance */}
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end">
                        <span
                          className={
                            customer.outstandingBalance > 0
                              ? "text-orange-600 font-bold text-sm"
                              : "text-muted-foreground font-medium text-sm"
                          }
                        >
                          {(customer.outstandingBalance || 0).toLocaleString("en-LK", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Limit: {(customer.creditLimit || 0).toLocaleString()}
                        </span>
                      </div>
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* View Customer Profile & History */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => router.push(`/dashboard/office/orange/customers/${customer.id}`)}
                          title="View Customer Details & History"
                          className="hover:bg-orange-50 hover:text-orange-700 text-orange-600"
                        >
                          <Eye className="w-4 h-4" />
                        </Button>

                        {/* Quick Statement PDF */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleDownloadStatement(customer)}
                          disabled={isBusy}
                          title="Download PDF Statement"
                          className="hover:bg-emerald-50 hover:text-emerald-700 text-emerald-600"
                        >
                          {busyActionId === `pdf-${customer.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileDown className="w-3.5 h-3.5" />
                          )}
                        </Button>

                        {/* Quick Print Statement */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handlePrintStatement(customer)}
                          disabled={isBusy}
                          title="Print Customer Statement"
                          className="hover:bg-blue-50 hover:text-blue-700 text-blue-600"
                        >
                          {busyActionId === `print-${customer.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Printer className="w-3.5 h-3.5" />
                          )}
                        </Button>

                        {/* Quick Share on WhatsApp */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleShareStatement(customer)}
                          disabled={isBusy}
                          title="Share Statement via WhatsApp / Web Share"
                          className="hover:bg-green-50 hover:text-green-700 text-green-600"
                        >
                          {busyActionId === `share-${customer.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                        </Button>

                        {/* Edit */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onEdit(customer)}
                          title="Edit Customer"
                          className="hover:bg-muted"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </Button>

                        {/* Delete */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onDelete(customer)}
                          title="Delete Customer"
                          className="hover:bg-red-50 text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Pagination */}
      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </>
  );
}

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
  Map,
  Navigation,
  Eye,
} from "lucide-react";
import { Customer, SortField, SortOrder, CustomerStatus } from "../types";
import { TablePagination } from "@/components/ui/TablePagination";

interface CustomerTableProps {
  customers: Customer[];
  loading: boolean;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  onShowMap: (customer: Customer) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function CustomerTable({
  customers,
  loading,
  sortField,
  sortOrder,
  onSort,
  onEdit,
  onDelete,
  onShowMap,
  currentPage,
  totalPages,
  onPageChange,
}: CustomerTableProps) {
  const router = useRouter();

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

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const openProfile = (c: Customer) =>
    router.push(`/dashboard/office/distribution/customers/${c.id}`);

  const SORTS: { field: SortField; label: string }[] = [
    { field: "shopName", label: "Name" },
    { field: "route", label: "Route" },
    { field: "status", label: "Status" },
    { field: "outstandingBalance", label: "Balance" },
  ];

  return (
    <>
      {/* Phones & tablets: cards */}
      <div className="lg:hidden space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          <span className="text-xs text-muted-foreground shrink-0">Sort:</span>
          {SORTS.map((s) => (
            <button
              key={s.field}
              type="button"
              onClick={() => onSort(s.field)}
              className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                sortField === s.field
                  ? "border-blue-300 bg-blue-50 text-blue-700"
                  : "border-border text-muted-foreground hover:bg-muted/50"
              }`}
            >
              {s.label}
              {sortField === s.field &&
                (sortOrder === "asc" ? (
                  <ArrowUp className="w-3 h-3 ml-0.5" />
                ) : (
                  <ArrowDown className="w-3 h-3 ml-0.5" />
                ))}
            </button>
          ))}
        </div>

        {customers.length === 0 ? (
          <p className="text-center py-8 text-sm text-muted-foreground">No customers found</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {customers.map((customer) => (
              <div
                key={customer.id}
                className="rounded-xl border bg-card p-3 flex flex-col gap-2.5 min-w-0"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Avatar
                    className="h-10 w-10 shrink-0 bg-blue-100 text-blue-700 cursor-pointer"
                    onClick={() => openProfile(customer)}
                  >
                    <AvatarFallback>
                      {customer.shopName.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openProfile(customer)}
                      className="block w-full text-left font-semibold text-sm text-blue-900 hover:underline break-words"
                    >
                      {customer.shopName}
                    </button>
                    {customer.ownerName && (
                      <p className="text-xs text-muted-foreground truncate">{customer.ownerName}</p>
                    )}
                    {customer.phone && (
                      <a
                        href={`tel:${customer.phone}`}
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-blue-700"
                      >
                        <Phone className="w-3 h-3" /> {customer.phone}
                      </a>
                    )}
                  </div>
                  <div className="shrink-0">{renderStatusBadge(customer.status)}</div>
                </div>

                <div className="flex items-end justify-between gap-2 text-sm">
                  <div className="flex items-center text-muted-foreground min-w-0">
                    <MapPin className="w-3 h-3 mr-1 shrink-0" />
                    <span className="truncate">{customer.route || "-"}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={
                        customer.outstandingBalance > 0
                          ? "text-red-600 font-semibold"
                          : "text-muted-foreground"
                      }
                    >
                      LKR {customer.outstandingBalance.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Limit: {customer.creditLimit.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1 border-t pt-2 -mb-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openProfile(customer)}
                    className="text-blue-600 hover:text-blue-700 hover:bg-blue-50/50 mr-auto px-2"
                  >
                    <Eye className="w-4 h-4 mr-1" /> View
                  </Button>
                  {customer.latitude && customer.longitude && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Show on Map"
                        onClick={() => onShowMap(customer)}
                        className="text-emerald-600 h-9 w-9 hover:text-emerald-700 hover:bg-emerald-50/50"
                      >
                        <Map className="w-4 h-4" />
                      </Button>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${customer.latitude},${customer.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center h-9 w-9 rounded-md hover:bg-indigo-50/50 text-indigo-600"
                        title="Get Directions"
                      >
                        <Navigation className="w-4 h-4" />
                      </a>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Edit"
                    className="h-9 w-9"
                    onClick={() => onEdit(customer)}
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Delete"
                    className="h-9 w-9"
                    onClick={() => onDelete(customer)}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop: table */}
      <div className="hidden lg:block overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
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
                className="text-right cursor-pointer hover:bg-muted/50"
                onClick={() => onSort("outstandingBalance")}
              >
                <div className="flex items-center justify-end">
                  Balance (LKR) {getSortIcon("outstandingBalance")}
                </div>
              </TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center py-8 text-muted-foreground"
                >
                  No customers found
                </TableCell>
              </TableRow>
            ) : (
              customers.map((customer) => (
                <TableRow key={customer.id}>
                  {/* Customer Name & Phone */}
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-3">
                      <Avatar
                        className="h-9 w-9 bg-blue-100 text-blue-700 cursor-pointer"
                        onClick={() => router.push(`/dashboard/office/distribution/customers/${customer.id}`)}
                      >
                        <AvatarFallback>
                          {customer.shopName.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col">
                        <span
                          className="font-semibold text-sm text-blue-900 hover:underline cursor-pointer"
                          onClick={() => router.push(`/dashboard/office/distribution/customers/${customer.id}`)}
                        >
                          {customer.shopName}
                        </span>
                        <div className="text-xs text-muted-foreground flex flex-col">
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {customer.phone}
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
                      <MapPin className="w-3 h-3 mr-1" /> {customer.route}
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
                            ? "text-red-600 font-semibold"
                            : "text-muted-foreground"
                        }
                      >
                        {customer.outstandingBalance.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Limit: {customer.creditLimit.toLocaleString()}
                      </span>
                    </div>
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="View Full Profile & History"
                        onClick={() => router.push(`/dashboard/office/distribution/customers/${customer.id}`)}
                        className="text-blue-600 h-8 w-8 hover:text-blue-700 hover:bg-blue-50/50"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      {customer.latitude && customer.longitude && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Show on Map"
                            onClick={() => onShowMap(customer)}
                            className="text-emerald-600 h-8 w-8 hover:text-emerald-700 hover:bg-emerald-50/50"
                          >
                            <Map className="w-4 h-4" />
                          </Button>
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${customer.latitude},${customer.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-indigo-50/50 text-indigo-600"
                            title="Get Directions"
                          >
                            <Navigation className="w-4 h-4" />
                          </a>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(customer)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDelete(customer)}
                      >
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

      {/* Pagination */}
      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </>
  );
}


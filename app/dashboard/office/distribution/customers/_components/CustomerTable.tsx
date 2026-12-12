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
import { CustomerMobileCard, CustomerCardGrid, CustomerCardsEmpty, CustomerSortBar } from "@/components/customers/CustomerMobileCard";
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
      <div className="lg:hidden space-y-3 min-w-0">
        <CustomerSortBar
          options={SORTS.map((s) => [s.field, s.label] as [SortField, string])}
          sortField={sortField}
          sortOrder={sortOrder}
          onSort={onSort}
          numericFields={["outstandingBalance"]}
        />
        {customers.length === 0 ? (
          <CustomerCardsEmpty />
        ) : (
          <CustomerCardGrid>
            {customers.map((customer) => (
              <CustomerMobileCard
                key={customer.id}
                shopName={customer.shopName}
                ownerName={customer.ownerName}
                route={customer.route}
                phone={customer.phone}
                status={customer.status}
                outstanding={customer.outstandingBalance}
                creditLimit={customer.creditLimit}
                avatarClass="bg-blue-100 text-blue-700"
                onOpen={() => openProfile(customer)}
                onEdit={() => onEdit(customer)}
                onDelete={() => onDelete(customer)}
                actions={
                  customer.latitude && customer.longitude
                    ? [
                        {
                          label: "Show on map",
                          icon: Map,
                          className: "text-emerald-700 border-emerald-200 hover:bg-emerald-50",
                          onClick: () => onShowMap(customer),
                        },
                        {
                          label: "Get directions",
                          icon: Navigation,
                          className: "text-indigo-600 border-indigo-200 hover:bg-indigo-50",
                          href: `https://www.google.com/maps/dir/?api=1&destination=${customer.latitude},${customer.longitude}`,
                        },
                      ]
                    : []
                }
              />
            ))}
          </CustomerCardGrid>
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


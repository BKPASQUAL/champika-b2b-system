// app/dashboard/office/retail/customers/_components/CustomerTable.tsx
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
import { useRouter } from "next/navigation";
import {
  Edit,
  Trash2,
  Phone,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Loader2,
  MapPin,
  Mail,
  Eye,
} from "lucide-react";
import { Customer, SortField, SortOrder } from "../types";
import { TablePagination } from "@/components/ui/TablePagination";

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

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const openProfile = (id: string) => router.push(`/dashboard/office/retail/customers/${id}`);

  return (
    <>
      {/* Phones & tablets: cards */}
      <div className="md:hidden space-y-3">
        {customers.length === 0 ? (
          <p className="text-center py-8 text-sm text-muted-foreground">No customers found</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {customers.map((customer) => (
              <div key={customer.id} className="rounded-xl border bg-card p-3 flex flex-col gap-2 min-w-0">
                <div className="flex items-start gap-3 min-w-0">
                  <Avatar
                    className="h-10 w-10 shrink-0 bg-green-100 text-green-700 cursor-pointer"
                    onClick={() => openProfile(customer.id)}
                  >
                    <AvatarFallback>{customer.shopName.substring(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1 text-xs text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => openProfile(customer.id)}
                      className="block w-full text-left font-semibold text-sm text-foreground hover:text-green-700 hover:underline break-words"
                    >
                      {customer.shopName}
                    </button>
                    {customer.phone && (
                      <a href={`tel:${customer.phone}`} className="flex items-center gap-1 hover:text-green-700">
                        <Phone className="w-3 h-3" /> {customer.phone}
                      </a>
                    )}
                    {customer.email && (
                      <span className="flex items-center gap-1 min-w-0">
                        <Mail className="w-3 h-3 shrink-0" /> <span className="truncate">{customer.email}</span>
                      </span>
                    )}
                    {customer.address && (
                      <span className="flex items-start gap-1">
                        <MapPin className="w-3 h-3 mt-0.5 shrink-0" /> {customer.address}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-0.5 border-t pt-2 -mb-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openProfile(customer.id)}
                    className="text-green-600 hover:text-green-700 hover:bg-green-50 mr-auto px-2"
                  >
                    <Eye className="w-4 h-4 mr-1" /> View
                  </Button>
                  <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onEdit(customer)} title="Edit Customer">
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onDelete(customer)} title="Delete Customer">
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tablet landscape & desktop: table */}
      <div className="hidden md:block overflow-x-auto border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead
                className="cursor-pointer hover:bg-muted/50 w-[40%]"
                onClick={() => onSort("shopName")}
              >
                <div className="flex items-center">
                  Customer {getSortIcon("shopName")}
                </div>
              </TableHead>
              <TableHead className="w-[40%]">
                <div className="flex items-center">Address</div>
              </TableHead>
              <TableHead className="text-right w-[20%]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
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
                        className="h-9 w-9 bg-green-100 text-green-700 cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => router.push(`/dashboard/office/retail/customers/${customer.id}`)}
                        title="View Customer Profile & History"
                      >
                        <AvatarFallback>
                          {customer.shopName.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col">
                        <span
                          className="font-medium text-sm cursor-pointer hover:text-green-700 hover:underline"
                          onClick={() => router.push(`/dashboard/office/retail/customers/${customer.id}`)}
                          title="View Customer Profile & History"
                        >
                          {customer.shopName}
                        </span>
                        <div className="text-xs text-muted-foreground flex flex-col gap-1 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {customer.phone}
                          </span>
                          {customer.email && (
                            <span className="flex items-center gap-1">
                              <Mail className="w-3 h-3" /> {customer.email}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  {/* Address */}
                  <TableCell>
                    <div className="flex items-center text-sm text-muted-foreground">
                      {customer.address ? (
                        <>
                          <MapPin className="w-3 h-3 mr-1 shrink-0" />{" "}
                          {customer.address}
                        </>
                      ) : (
                        "-"
                      )}
                    </div>
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 hover:bg-green-50 hover:text-green-700 text-green-600"
                        onClick={() => router.push(`/dashboard/office/retail/customers/${customer.id}`)}
                        title="View Customer Details & History"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => onEdit(customer)}
                        title="Edit Customer"
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => onDelete(customer)}
                        title="Delete Customer"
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

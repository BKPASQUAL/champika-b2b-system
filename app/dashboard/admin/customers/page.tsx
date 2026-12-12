// app/dashboard/admin/customers/page.tsx
"use client";

import { StatTile } from "@/components/ui/StatTile";
import React, { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCachedFetch } from "@/hooks/useCachedFetch";
// ... imports
import {
  Download,
  Plus,
  FileSpreadsheet,
  FileText,
  Search,
  Users,
  TrendingUp,
  Wallet,
  Loader2,
  RefreshCw,
  Map,
  Building2,
} from "lucide-react";
import { BUSINESS_THEMES } from "@/app/config/business-constants";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { Customer, SortField, SortOrder, CustomerFormData } from "./types";
import { CustomerTable } from "./_components/CustomerTable";
import { CustomerDialogs } from "./_components/CustomerDialogs";

export default function CustomersPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filters & State
  const [searchQuery, setSearchQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [businessFilter, setBusinessFilter] = useState("all");
  const [sortField, setSortField] = useState<SortField>("shopName");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const [formData, setFormData] = useState<CustomerFormData>({
    shopName: "",
    ownerName: "",
    phone: "",
    email: "",
    address: "",
    route: "General",
    status: "Active",
    creditLimit: 0,
    businessId: "", // Initialize
  });

  const {
    data: customers = [],
    loading,
    refetch: fetchCustomers,
  } = useCachedFetch<Customer[]>("/api/customers", [], () =>
    toast.error("Error loading customer data")
  );

  // Derived Data
  const routes = ["all", ...Array.from(new Set(customers.map((c) => c.route)))];
  const totalOutstanding = customers.reduce(
    (sum, c) => sum + (c.outstandingBalance || 0),
    0
  );
  const activeCount = customers.filter((c) => c.status === "Active").length;
  const owingCount = customers.filter((c) => (c.outstandingBalance || 0) >= 1).length;

  // Customer count per business, biggest first
  const businessCounts = Object.entries(
    customers.reduce<Record<string, number>>((acc, c) => {
      const name = c.businessName || "No business";
      acc[name] = (acc[name] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  // Filter & Sort
  const filteredCustomers = customers.filter((customer) => {
    if (businessFilter !== "all" && (customer.businessName || "No business") !== businessFilter)
      return false;
    const matchesSearch =
      customer.shopName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      customer.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      customer.phone.includes(searchQuery);
    const matchesRoute =
      routeFilter === "all" || customer.route === routeFilter;
    const matchesStatus =
      statusFilter === "all" || customer.status === statusFilter;
    return matchesSearch && matchesRoute && matchesStatus;
  });

  const sortedCustomers = [...filteredCustomers].sort((a, b) => {
    let aValue: any = a[sortField];
    let bValue: any = b[sortField];
    if (typeof aValue === "string") {
      aValue = aValue.toLowerCase();
      bValue = bValue.toLowerCase();
    }
    if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
    if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(sortedCustomers.length / itemsPerPage);
  const paginatedCustomers = sortedCustomers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Handlers
  // Business name -> theme colour (for the dots in the business dropdown)
  const businessTextClass: Record<string, string> = {};
  for (const c of customers) {
    if (c.businessName && !businessTextClass[c.businessName]) {
      const t = BUSINESS_THEMES[c.businessId as keyof typeof BUSINESS_THEMES];
      if (t?.textClass) businessTextClass[c.businessName] = t.textClass;
    }
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const handleSaveCustomer = async () => {
    if (!formData.shopName || !formData.phone || !formData.route || !formData.businessId) {
      toast.error("Please fill required fields (Business, Shop, Phone, Route)");
      return;
    }

    setIsSubmitting(true);
    try {
      if (selectedCustomer) {
        // UPDATE (PATCH)
        const res = await fetch(`/api/customers/${selectedCustomer.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update");
        toast.success("Customer updated successfully");
      } else {
        // CREATE (POST)
        const res = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to create");
        toast.success("Customer created successfully");
      }
      setIsAddDialogOpen(false);
      resetForm();
      fetchCustomers();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!selectedCustomer) return;
    try {
      const res = await fetch(`/api/customers/${selectedCustomer.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete");
      toast.success("Customer deleted");
      setIsDeleteDialogOpen(false);
      setSelectedCustomer(null);
      fetchCustomers();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const resetForm = () => {
    setFormData({
      shopName: "",
      ownerName: "",
      phone: "",
      email: "",
      address: "",
      route: "General",
      status: "Active",
      creditLimit: 0,
      businessId: "",
    });
    setSelectedCustomer(null);
  };

  const generateExcel = () => {
    // ... same as before
    if (sortedCustomers.length === 0) return;
    const data = sortedCustomers.map((c) => ({
      ID: c.customerId,
      Shop: c.shopName,
      Business: c.businessName, // Added to export
      Phone: c.phone,
      Route: c.route,
      Status: c.status,
      "Outstanding (LKR)": c.outstandingBalance,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Customers");
    XLSX.writeFile(wb, "customers.xlsx");
  };

  // ... generatePDF can also be updated similarly

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Header & Stats */}
      <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Customers</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Manage customer database</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="icon" onClick={fetchCustomers} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="outline" title="View Map" onClick={() => router.push("/dashboard/admin/customers/map")}>
            <Map className="w-4 h-4 sm:mr-2" /><span className="hidden sm:inline">View Map</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" title="Reports"><Download className="w-4 h-4 sm:mr-2" /><span className="hidden sm:inline">Reports</span></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={generateExcel}>
                 <FileSpreadsheet className="w-4 h-4 mr-2 text-green-600" /> Export Excel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button className="ml-auto lg:ml-0" onClick={() => { resetForm(); setIsAddDialogOpen(true); }}>
            <Plus className="w-4 h-4 mr-2" /> Add Customer
          </Button>
        </div>
      </div>

      {/* Customer counts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          icon={Users}
          tile="bg-blue-50 text-blue-600"
          label="Total Customers"
          value={customers.length.toLocaleString()}
          hint="All businesses"
        />
        <StatTile
          icon={TrendingUp}
          tile="bg-emerald-50 text-emerald-600"
          label="Active"
          value={activeCount.toLocaleString()}
          valueClass="text-emerald-600"
          hint={`${(customers.length - activeCount).toLocaleString()} inactive`}
        />
        <StatTile
          icon={Users}
          tile="bg-amber-50 text-amber-600"
          label="With Balance"
          value={owingCount.toLocaleString()}
          valueClass="text-amber-600"
          hint="Customers owing money"
        />
        <StatTile
          icon={Wallet}
          tile="bg-red-50 text-red-600"
          label="Total Outstanding (LKR)"
          value={Math.round(totalOutstanding).toLocaleString()}
          valueClass="text-red-600"
          hint="All customer balances"
          fullValue
        />
      </div>

      {/* Count per business — tap to filter */}
      {businessCounts.length > 0 && (
        <div className="hidden sm:flex sm:flex-wrap gap-2">
          {[["all", customers.length] as [string, number], ...businessCounts].map(([name, count]) => {
            const active = businessFilter === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => { setBusinessFilter(name); setCurrentPage(1); }}
                className={`snap-start shrink-0 inline-flex max-w-[16rem] items-center gap-2 rounded-full border px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-border bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title={name === "all" ? "All businesses" : name}
              >
                <span className="truncate">{name === "all" ? "All" : name}</span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {Number(count).toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter & Table */}
      <Card>
        <CardHeader className="px-3 sm:px-6">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                className="pl-9 w-full"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 w-full md:flex md:w-auto">
              {businessCounts.length > 0 && (
                <div className="sm:hidden min-w-0">
                  <Select value={businessFilter} onValueChange={(v) => { setBusinessFilter(v); setCurrentPage(1); }}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Business">
                        <span className="flex items-center gap-2 min-w-0">
                          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate">{businessFilter === "all" ? "All businesses" : businessFilter}</span>
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent position="popper" align="start" className="w-[min(20rem,calc(100vw-2rem))] p-1">
                      {[["all", customers.length] as [string, number], ...businessCounts].map(([name, count]) => {
                        const themeText =
                          name === "all" ? "text-slate-500" : businessTextClass[name] || "text-slate-400";
                        return (
                          <SelectItem key={name} value={name} className="py-2.5 pr-8 [&>span:last-child]:flex-1 [&>span:last-child]:min-w-0">
                            <span className="flex w-full items-center gap-2.5 min-w-0">
                              <span className={`h-2.5 w-2.5 shrink-0 rounded-full bg-current ${themeText}`} />
                              <span className="flex-1 truncate text-sm">{name === "all" ? "All businesses" : name}</span>
                              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                                {Number(count).toLocaleString()}
                              </span>
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className={businessCounts.length > 0 ? "min-w-0 col-span-1 sm:col-span-2 md:col-span-1" : "min-w-0 col-span-2"}>
              <Select value={routeFilter} onValueChange={(v) => { setRouteFilter(v); setCurrentPage(1); }}>
                <SelectTrigger className="w-full md:w-[180px]"><SelectValue placeholder="Route" /></SelectTrigger>
                <SelectContent>
                  {routes.map((r) => <SelectItem key={r} value={r}>{r === "all" ? "All Routes" : r}</SelectItem>)}
                </SelectContent>
              </Select>
              </div>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Showing <span className="font-semibold text-foreground">{filteredCustomers.length.toLocaleString()}</span> of{" "}
            {customers.length.toLocaleString()} customers
          </p>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <CustomerTable
            customers={paginatedCustomers}
            loading={loading}
            sortField={sortField}
            sortOrder={sortOrder}
            onSort={handleSort}
            onEdit={(c) => {
              setFormData({
                shopName: c.shopName,
                ownerName: c.ownerName,
                phone: c.phone,
                email: c.email,
                address: c.address,
                route: c.route,
                status: c.status,
                creditLimit: c.creditLimit,
                businessId: c.businessId || "",
              });
              setSelectedCustomer(c);
              setIsAddDialogOpen(true);
            }}
            onDelete={(c) => { setSelectedCustomer(c); setIsDeleteDialogOpen(true); }}
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </CardContent>
      </Card>

      <CustomerDialogs
        isAddDialogOpen={isAddDialogOpen}
        setIsAddDialogOpen={setIsAddDialogOpen}
        formData={formData}
        setFormData={setFormData}
        onSave={handleSaveCustomer}
        selectedCustomer={selectedCustomer}
        isDeleteDialogOpen={isDeleteDialogOpen}
        setIsDeleteDialogOpen={setIsDeleteDialogOpen}
        onDeleteConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
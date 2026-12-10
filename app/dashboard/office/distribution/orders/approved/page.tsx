"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Truck,
  Search,
  X,
  Loader2,
  ChevronDown,
  ChevronUp,
  PackageCheck,
  FileText,
  CheckCircle2,
  AlertCircle,
  Boxes,
  FolderPlus,
  Folder,
  MoreHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { useOrderPortal } from "@/app/dashboard/office/distribution/orders/_components/useOrderPortal";

interface LorryOrder {
  id: string;
  orderId: string;
  invoiceNo: string;
  shopName: string;
  totalAmount: number;
  status?: string;
}

interface LorryGroup {
  id: string;
  loadId: string;
  lorryNumber: string;
  orders: LorryOrder[];
  totalAmount: number;
}

interface ApprovedOrder {
  id: string;
  orderId: string;
  invoiceNo: string;
  shopName: string;
  customerName: string;
  salesRep: string;
  totalAmount: number;
  date: string;
  notes?: string;
}

export default function DistributionApprovedOrdersPage() {
  const { businessId } = useOrderPortal();
  const [groups, setGroups] = useState<LorryGroup[]>([]);
  const [orders, setOrders] = useState<ApprovedOrder[]>([]);
  const [lorries, setLorries] = useState<{ id: string; name: string; phone?: string; ownerName?: string; }[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignOrderIds, setAssignOrderIds] = useState<string[]>([]);
  const [pickedLorry, setPickedLorry] = useState<string>("");
  const [assignBusy, setAssignBusy] = useState(false);
  const [folderBusy, setFolderBusy] = useState(false);

  const [assignFolderOpen, setAssignFolderOpen] = useState(false);
  const [assignFolderGroupId, setAssignFolderGroupId] = useState<string>("");
  const [pickedFolderLorry, setPickedFolderLorry] = useState<string>("");
  const [assignFolderBusy, setAssignFolderBusy] = useState(false);

  const [addToFolderOpen, setAddToFolderOpen] = useState(false);
  const [addToFolderOrderIds, setAddToFolderOrderIds] = useState<string[]>([]);
  const [pickedFolderId, setPickedFolderId] = useState<string>("");
  const [addToFolderBusy, setAddToFolderBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersRes, groupsRes, lorryRes] = await Promise.all([
        fetch(`/api/orders?status=Approved&businessId=${businessId}`, { cache: "no-store" }),
        fetch(`/api/loading-groups?businessId=${businessId}`, { cache: "no-store" }),
        fetch("/api/settings/categories?type=lorry", { cache: "no-store" }),
      ]);
      if (ordersRes.ok) {
        const fetchedOrders: ApprovedOrder[] = await ordersRes.json();
        setOrders(fetchedOrders.filter((o) => !o.notes?.includes("[CANCEL_REQUEST:")));
      }
      if (groupsRes.ok) setGroups(await groupsRes.json());
      if (lorryRes.ok) setLorries(await lorryRes.json());
    } catch {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const assignedOrderIds = useMemo(
    () => new Set(groups.flatMap((g) => g.orders.map((o) => o.id))),
    [groups]
  );

  const groupByLorry = useMemo(() => {
    const m: Record<string, LorryGroup> = {};
    for (const g of groups) if (g.lorryNumber) m[g.lorryNumber] = g;
    return m;
  }, [groups]);

  const folderGroups = useMemo(
    () => groups.filter((g) => !g.lorryNumber),
    [groups]
  );

  const unassignedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          !assignedOrderIds.has(o.id) &&
          (search === "" ||
            o.shopName.toLowerCase().includes(search.toLowerCase()) ||
            o.invoiceNo.toLowerCase().includes(search.toLowerCase()) ||
            o.customerName.toLowerCase().includes(search.toLowerCase()))
      ),
    [orders, assignedOrderIds, search]
  );

  const totalAssigned = assignedOrderIds.size;
  const totalUnassigned = unassignedOrders.length;

  const toggleExpand = (lorryName: string) =>
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      next.has(lorryName) ? next.delete(lorryName) : next.add(lorryName);
      return next;
    });

  const toggleSelect = (id: string) =>
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const toggleSelectAll = () =>
    setSelectedOrderIds(
      selectedOrderIds.length === unassignedOrders.length
        ? []
        : unassignedOrders.map((o) => o.id)
    );

  const openAssign = (orderIds: string[]) => {
    setAssignOrderIds(orderIds);
    setPickedLorry("");
    setAssignOpen(true);
  };

  const handleConfirmAssign = async () => {
    if (!pickedLorry) { toast.error("Please select a lorry."); return; }
    setAssignBusy(true);
    try {
      const existingGroup = groupByLorry[pickedLorry];
      if (existingGroup) {
        const res = await fetch(`/api/loading-groups/${existingGroup.id}/orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderIds: assignOrderIds }),
        });
        if (!res.ok) throw new Error("Failed to assign orders");
      } else {
        const res = await fetch("/api/loading-groups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lorryNumber: pickedLorry,
            driverId: "",
            helperName: "",
            orderIds: assignOrderIds,
          }),
        });
        if (!res.ok) throw new Error("Failed to create lorry group");
      }

      const user = getUserBusinessContext();
      await Promise.all(
        assignOrderIds.map((id) =>
          fetch(`/api/orders/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "Processing", userId: user?.id }),
          })
        )
      );

      toast.success(`${assignOrderIds.length} order(s) assigned to ${pickedLorry} and moved to Processing.`);
      setSelectedOrderIds([]);
      setAssignOpen(false);
      await fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAssignBusy(false);
    }
  };

  const handleCreateFolder = async (orderIds: string[]) => {
    setFolderBusy(true);
    try {
      const res = await fetch("/api/loading-groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Failed to create folder");

      const user = getUserBusinessContext();
      await Promise.all(
        orderIds.map((id) =>
          fetch(`/api/orders/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "Processing", userId: user?.id }),
          })
        )
      );

      toast.success(`Folder ${result.loadId} created with ${orderIds.length} order(s).`);
      setSelectedOrderIds([]);
      await fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setFolderBusy(false);
    }
  };

  const openAddToFolder = (orderIds: string[]) => {
    setAddToFolderOrderIds(orderIds);
    setPickedFolderId("");
    setAddToFolderOpen(true);
  };

  const handleConfirmAddToFolder = async () => {
    if (!pickedFolderId) { toast.error("Please select a folder."); return; }
    setAddToFolderBusy(true);
    try {
      const res = await fetch(`/api/loading-groups/${pickedFolderId}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: addToFolderOrderIds }),
      });
      if (!res.ok) throw new Error("Failed to add orders to folder");

      const user = getUserBusinessContext();
      await Promise.all(
        addToFolderOrderIds.map((id) =>
          fetch(`/api/orders/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "Processing", userId: user?.id }),
          })
        )
      );

      toast.success(`${addToFolderOrderIds.length} order(s) added to folder.`);
      setSelectedOrderIds([]);
      setAddToFolderOpen(false);
      await fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAddToFolderBusy(false);
    }
  };

  const openAssignLorryToFolder = (groupId: string) => {
    setAssignFolderGroupId(groupId);
    setPickedFolderLorry("");
    setAssignFolderOpen(true);
  };

  const handleConfirmAssignLorryToFolder = async () => {
    if (!pickedFolderLorry) { toast.error("Please select a lorry."); return; }
    setAssignFolderBusy(true);
    try {
      const res = await fetch(`/api/loading-groups/${assignFolderGroupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lorryNumber: pickedFolderLorry }),
      });
      if (!res.ok) throw new Error("Failed to assign lorry");

      toast.success(`Folder assigned to ${pickedFolderLorry}.`);
      setAssignFolderOpen(false);
      await fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAssignFolderBusy(false);
    }
  };

  const handleRemoveOrder = async (groupId: string, order: LorryOrder) => {
    if (order.status === "Checking" || order.status === "Loading" || order.status === "Dispatched" || order.status === "Delivered") {
      toast.error(`Cannot remove order while it is ${order.status}. This can only be changed in the Loading section.`);
      return;
    }

    try {
      const res = await fetch(`/api/loading-groups/${groupId}/orders/${order.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to remove");

      const user = getUserBusinessContext();
      // Revert order status back to Approved
      const patchRes = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Approved", userId: user?.id }),
      });
      if (!patchRes.ok) throw new Error("Failed to update order status");

      toast.success("Order removed from lorry and reverted to Approved.");
      await fetchAll();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className={`space-y-3 sm:space-y-4 ${selectedOrderIds.length > 0 ? "pb-28 md:pb-0" : ""}`}>
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Approved Orders</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Assign approved orders to lorries, then move them to Processing.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-xl border bg-card p-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-3 min-w-0">
          <div className="hidden sm:block rounded-lg bg-slate-100 p-2">
            <Boxes className="h-5 w-5 text-slate-500" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] sm:text-xs text-muted-foreground">
              <Boxes className="h-3.5 w-3.5 text-slate-500 sm:hidden" />
              <span className="sm:hidden">Approved</span>
              <span className="hidden sm:inline">Total Approved</span>
            </p>
            <p className="text-lg sm:text-xl font-bold leading-tight">{orders.length}</p>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-3 min-w-0">
          <div className="hidden sm:block rounded-lg bg-teal-50 p-2">
            <Truck className="h-5 w-5 text-teal-600" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] sm:text-xs text-muted-foreground">
              <Truck className="h-3.5 w-3.5 text-teal-600 sm:hidden" />
              Assigned
            </p>
            <p className="text-lg sm:text-xl font-bold leading-tight text-teal-700">{totalAssigned}</p>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-3 min-w-0">
          <div className="hidden sm:block rounded-lg bg-amber-50 p-2">
            <AlertCircle className="h-5 w-5 text-amber-500" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] sm:text-xs text-muted-foreground">
              <AlertCircle className="h-3.5 w-3.5 text-amber-500 sm:hidden" />
              Unassigned
            </p>
            <p className="text-lg sm:text-xl font-bold leading-tight text-amber-600">{totalUnassigned}</p>
          </div>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 sm:gap-4 items-start">

        {/* LEFT: Unassigned Orders */}
        <div className="lg:col-span-3 space-y-4 min-w-0">
          <Card className="min-w-0 gap-2 py-0 sm:gap-4 sm:py-4 border-0 sm:border shadow-none sm:shadow-sm bg-transparent sm:bg-card">
            <CardHeader className="grid-cols-1 min-w-0 px-0 sm:px-6 pb-1 sm:pb-2 pt-0 sm:pt-4 space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                  Approved Orders ({unassignedOrders.length})
                </h2>
                {selectedOrderIds.length > 0 && (
                  <div className="hidden md:flex flex-wrap items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1.5 border-slate-300 animate-in fade-in zoom-in duration-200"
                      disabled={folderBusy}
                      onClick={() => handleCreateFolder(selectedOrderIds)}
                    >
                      {folderBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderPlus className="h-3.5 w-3.5" />
                      )}
                      Create Folder ({selectedOrderIds.length})
                    </Button>
                    {folderGroups.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50 animate-in fade-in zoom-in duration-200"
                        disabled={addToFolderBusy}
                        onClick={() => openAddToFolder(selectedOrderIds)}
                      >
                        {addToFolderBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Folder className="h-3.5 w-3.5" />
                        )}
                        Add to Folder ({selectedOrderIds.length})
                      </Button>
                    )}
                    <Button
                      size="sm"
                      className="h-8 text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white animate-in fade-in zoom-in duration-200"
                      onClick={() => openAssign(selectedOrderIds)}
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Assign Selected ({selectedOrderIds.length})
                    </Button>
                  </div>
                )}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search invoice, shop..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 bg-white border-slate-200"
                />
              </div>
            </CardHeader>

            <CardContent className="px-0 sm:px-6 pt-0">
              {unassignedOrders.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-slate-200 py-8 sm:py-12 px-4 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground bg-slate-50">
                  {orders.length === 0 ? (
                    <>
                      <AlertCircle className="h-10 w-10 opacity-20" />
                      <p className="text-sm font-medium">No approved orders yet</p>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-10 w-10 text-teal-400 opacity-40" />
                      <p className="text-sm">All approved orders have been assigned to lorries</p>
                    </>
                  )}
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden md:block rounded-md border bg-white overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="w-10">
                            <Checkbox
                              checked={unassignedOrders.length > 0 && selectedOrderIds.length === unassignedOrders.length}
                              onCheckedChange={toggleSelectAll}
                            />
                          </TableHead>
                          <TableHead className="text-xs font-semibold uppercase tracking-wide">Invoice</TableHead>
                          <TableHead className="text-xs font-semibold uppercase tracking-wide">Shop</TableHead>
                          <TableHead className="text-xs font-semibold uppercase tracking-wide hidden sm:table-cell">Rep</TableHead>
                          <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Amount</TableHead>
                          <TableHead className="w-20" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {unassignedOrders.map((order) => (
                          <TableRow
                            key={order.id}
                            className={`hover:bg-slate-50 transition-colors cursor-pointer ${
                              selectedOrderIds.includes(order.id) ? "bg-indigo-50/40" : ""
                            }`}
                            onClick={() => toggleSelect(order.id)}
                          >
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={selectedOrderIds.includes(order.id)}
                                onCheckedChange={() => toggleSelect(order.id)}
                              />
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="font-mono text-xs font-semibold text-indigo-700 flex items-center gap-1">
                                  <FileText className="h-3 w-3" />
                                  {order.invoiceNo}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div>
                                <p className="text-sm font-medium leading-tight truncate max-w-[140px] text-slate-900">{order.shopName}</p>
                                <p className="text-xs text-muted-foreground truncate max-w-[140px]">{order.customerName}</p>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground hidden sm:table-cell">
                              <div className="flex items-center gap-1.5">
                                <div className="h-5 w-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-600 border border-slate-200">
                                  {order.salesRep?.charAt(0).toUpperCase()}
                                </div>
                                {order.salesRep}
                              </div>
                            </TableCell>
                            <TableCell className="text-right text-sm font-semibold">LKR {order.totalAmount.toLocaleString()}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs px-2 gap-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAssign([order.id]);
                                }}
                              >
                                <Truck className="h-3 w-3" /> Assign
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile cards */}
                  <div className="md:hidden space-y-2">
                    {/* Mobile: select all */}
                    {unassignedOrders.length > 0 && (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleSelectAll()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleSelectAll();
                          }
                        }}
                        className="flex cursor-pointer select-none items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm active:bg-slate-50"
                      >
                        <Checkbox checked={unassignedOrders.length > 0 && selectedOrderIds.length === unassignedOrders.length} tabIndex={-1} className="pointer-events-none" />
                        <span>{unassignedOrders.length > 0 && selectedOrderIds.length === unassignedOrders.length ? "Deselect all" : "Select all"}</span>
                        <span className="ml-auto text-xs text-muted-foreground">
                          {selectedOrderIds.length > 0 ? `${selectedOrderIds.length} of ${unassignedOrders.length} selected` : `${unassignedOrders.length} orders`}
                        </span>
                      </div>
                    )}
                    {unassignedOrders.map((order) => (
                      <div
                        key={order.id}
                        className={`bg-white border rounded-xl p-3 flex items-center gap-3 active:scale-[0.99] transition-transform ${
                          selectedOrderIds.includes(order.id) ? "border-indigo-400 bg-indigo-50/20" : "border-slate-200"
                        }`}
                        onClick={() => toggleSelect(order.id)}
                      >
                        <Checkbox
                          checked={selectedOrderIds.includes(order.id)}
                          onCheckedChange={() => toggleSelect(order.id)}
                          onClick={(e) => e.stopPropagation()}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1 font-mono text-xs font-bold text-indigo-700 bg-indigo-50 w-fit px-1.5 py-0.5 rounded">
                            <FileText className="h-3 w-3" />
                            {order.invoiceNo}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 wrap-break-word mt-1">{order.shopName}</p>
                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className="flex min-w-0 items-center gap-1 text-[11px] text-slate-600">
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 border border-slate-200 text-[9px] font-bold">
                                {order.salesRep?.charAt(0).toUpperCase()}
                              </span>
                              <span className="truncate">{order.salesRep}</span>
                            </span>
                            <span className="shrink-0 text-sm font-bold text-slate-900">LKR {order.totalAmount.toLocaleString()}</span>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 text-xs px-2.5 gap-1 shrink-0 self-center border-indigo-200 text-indigo-700"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAssign([order.id]);
                          }}
                        >
                          <Truck className="h-3.5 w-3.5" /> Assign
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: All Lorries (tablet: lorries + folders cards in 2 columns) */}
        <div className="lg:col-span-2 space-y-3 sm:space-y-4 min-w-0">
          <Card className="min-w-0 gap-2 py-0 sm:gap-4 sm:py-4 border-0 sm:border shadow-none sm:shadow-sm bg-transparent sm:bg-card">
            <CardHeader className="px-0 sm:px-4 pb-1 sm:pb-2 pt-2 sm:pt-4">
              <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                Lorries ({lorries.length})
              </h2>
            </CardHeader>
            <CardContent className="px-0 sm:px-4 pt-0 grid grid-cols-1 gap-2.5 md:grid-cols-2 md:items-start lg:grid-cols-1">
              {lorries.length === 0 ? (
                <div className="md:col-span-2 lg:col-span-1 rounded-xl border-2 border-dashed border-slate-200 py-12 flex flex-col items-center justify-center gap-3 text-muted-foreground bg-slate-50">
                  <Truck className="h-10 w-10 opacity-20" />
                  <p className="text-sm">No lorries configured</p>
                </div>
              ) : (
                lorries.map((lorry) => {
                  const group = groupByLorry[lorry.name];
                  const expanded = expandedGroups.has(lorry.name);
                  const orderCount = group?.orders.length ?? 0;
                  const hasOrders = orderCount > 0;

                  return (
                    <div key={lorry.id} className="rounded-xl border bg-card shadow-sm overflow-hidden">
                      <div className={`px-4 py-3 flex items-center justify-between gap-2 ${hasOrders ? "bg-linear-to-r from-teal-600 to-teal-500 text-white" : "bg-slate-50 text-slate-700"}`}>
                        <div className="flex items-center gap-2 min-w-0">
                          <Truck className={`h-4 w-4 shrink-0 ${hasOrders ? "text-white" : "text-slate-400"}`} />
                          <span className="font-bold text-sm truncate">{lorry.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {group && (
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${hasOrders ? "bg-white/20" : "bg-slate-200 text-slate-500"}`}>
                              {group.loadId}
                            </span>
                          )}
                          <Badge className={`text-xs shrink-0 border ${hasOrders ? "bg-white/20 text-white border-white/30" : "bg-slate-100 text-slate-500 border-slate-200"}`}>
                            {orderCount} orders
                          </Badge>
                        </div>
                      </div>

                      {hasOrders && group && (
                        <div className="px-4 py-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground font-medium">
                              LKR {group.totalAmount.toLocaleString()}
                            </span>
                            <button
                              onClick={() => toggleExpand(lorry.name)}
                              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                            >
                              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              {expanded ? "Hide" : "Show"}
                            </button>
                          </div>

                          {expanded && (
                            <div className="space-y-1.5 pt-1 border-t">
                              {group.orders.map((o) => (
                                <div key={o.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                    <div className="min-w-0">
                                      <p className="font-mono text-xs font-semibold truncate text-teal-700">{o.invoiceNo}</p>
                                      <p className="text-xs text-muted-foreground truncate">{o.shopName}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="text-xs font-medium">{o.totalAmount.toLocaleString()}</span>
                                    <button
                                      onClick={() => handleRemoveOrder(group.id, o)}
                                      className="text-red-400 hover:text-red-600 transition-colors"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {!hasOrders && (
                        <div className="px-4 py-1.5">
                          <p className="text-xs text-muted-foreground">No orders assigned</p>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Folders (groups not yet assigned to a lorry) */}
          <Card className="min-w-0 gap-2 py-0 sm:gap-4 sm:py-4 border-0 sm:border shadow-none sm:shadow-sm bg-transparent sm:bg-card">
            <CardHeader className="px-0 sm:px-4 pb-1 sm:pb-2 pt-2 sm:pt-4">
              <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                Folders ({folderGroups.length})
              </h2>
            </CardHeader>
            <CardContent className="px-0 sm:px-4 pt-0 grid grid-cols-1 gap-2.5 md:grid-cols-2 md:items-start lg:grid-cols-1">
              {folderGroups.length === 0 ? (
                <div className="md:col-span-2 lg:col-span-1 rounded-xl border-2 border-dashed border-slate-200 py-6 sm:py-8 flex flex-col items-center justify-center gap-2 text-muted-foreground bg-slate-50">
                  <Folder className="h-8 w-8 opacity-20" />
                  <p className="text-xs">No folders yet</p>
                </div>
              ) : (
                folderGroups.map((group) => {
                  const expanded = expandedGroups.has(group.id);
                  const orderCount = group.orders.length;

                  return (
                    <div key={group.id} className="rounded-xl border bg-card shadow-sm overflow-hidden">
                      <div className="px-4 py-3 flex items-center justify-between gap-2 bg-linear-to-r from-indigo-600 to-indigo-500 text-white">
                        <div className="flex items-center gap-2 min-w-0">
                          <Folder className="h-4 w-4 shrink-0 text-white" />
                          <span className="font-bold text-sm truncate">{group.loadId}</span>
                        </div>
                        <Badge className="text-xs shrink-0 border bg-white/20 text-white border-white/30">
                          {orderCount} orders
                        </Badge>
                      </div>

                      <div className="px-4 py-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground font-medium">
                            LKR {group.totalAmount.toLocaleString()}
                          </span>
                          <button
                            onClick={() => toggleExpand(group.id)}
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          >
                            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            {expanded ? "Hide" : "Show"}
                          </button>
                        </div>

                        {expanded && (
                          <div className="space-y-1.5 pt-1 border-t">
                            {group.orders.map((o) => (
                              <div key={o.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                  <div className="min-w-0">
                                    <p className="font-mono text-xs font-semibold truncate text-indigo-700">{o.invoiceNo}</p>
                                    <p className="text-xs text-muted-foreground truncate">{o.shopName}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-xs font-medium">{o.totalAmount.toLocaleString()}</span>
                                  <button
                                    onClick={() => handleRemoveOrder(group.id, o)}
                                    className="text-red-400 hover:text-red-600 transition-colors"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full h-8 text-xs gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                          onClick={() => openAssignLorryToFolder(group.id)}
                        >
                          <Truck className="h-3.5 w-3.5" /> Assign Lorry
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Phones: action bar fixed at the bottom while orders are selected */}
      {selectedOrderIds.length > 0 && (
        <div className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur animate-in slide-in-from-bottom duration-200">
          <div className="mb-2 flex items-center gap-2 text-xs">
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-800">
              {selectedOrderIds.length} selected
            </span>
            <span className="font-bold tabular-nums text-slate-900">
              LKR {unassignedOrders
                .filter((o) => selectedOrderIds.includes(o.id))
                .reduce((s, o) => s + (o.totalAmount || 0), 0)
                .toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => setSelectedOrderIds([])}
              className="ml-auto font-medium text-blue-600 active:text-blue-800"
            >
              Clear
            </button>
          </div>
          <div className="flex gap-2">
            <Button
              className="h-11 flex-1 gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm"
              onClick={() => openAssign(selectedOrderIds)}
            >
              <Truck className="h-4 w-4" />
              Assign to Lorry ({selectedOrderIds.length})
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-11 px-3.5 border-slate-300" disabled={folderBusy || addToFolderBusy}>
                  {folderBusy || addToFolderBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MoreHorizontal className="h-4 w-4" />
                  )}
                  <span className="ml-1.5">Folder</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" className="w-56">
                <DropdownMenuItem onClick={() => handleCreateFolder(selectedOrderIds)} className="py-2.5">
                  <FolderPlus className="h-4 w-4 mr-2" /> Create Folder ({selectedOrderIds.length})
                </DropdownMenuItem>
                {folderGroups.length > 0 && (
                  <DropdownMenuItem onClick={() => openAddToFolder(selectedOrderIds)} className="py-2.5">
                    <Folder className="h-4 w-4 mr-2 text-indigo-600" /> Add to Folder ({selectedOrderIds.length})
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      )}

      {/* Assign Lorry Dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-teal-600" />
              Select Lorry
            </DialogTitle>
            <DialogDescription>
              {assignOrderIds.length} order{assignOrderIds.length !== 1 ? "s" : ""} will be assigned to the selected lorry.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {lorries.map((lorry) => {
              const group = groupByLorry[lorry.name];
              const isSelected = pickedLorry === lorry.name;
              return (
                <button
                  key={lorry.id}
                  onClick={() => setPickedLorry(lorry.name)}
                  className={`w-full text-left rounded-xl border p-3 transition-all ${
                    isSelected
                      ? "border-teal-500 bg-teal-50 ring-1 ring-teal-400"
                      : "border-slate-200 hover:border-teal-300 hover:bg-teal-50/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className={`h-4 w-4 shrink-0 ${isSelected ? "text-teal-600" : "text-slate-400"}`} />
                      <span className={`font-semibold text-sm ${isSelected ? "text-teal-700" : "text-slate-700"}`}>
                        {lorry.name}
                      </span>
                    </div>
                    {group && group.orders.length > 0 && (
                      <Badge className="bg-teal-50 text-teal-700 border-teal-200 border text-xs">
                        <PackageCheck className="h-3 w-3 mr-1" />
                        {group.orders.length} assigned
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button
              onClick={handleConfirmAssign}
              disabled={assignBusy || !pickedLorry}
              className="bg-teal-600 hover:bg-teal-700 text-white"
            >
              {assignBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Assign Lorry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Lorry to Folder Dialog */}
      <Dialog open={assignFolderOpen} onOpenChange={setAssignFolderOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-indigo-600" />
              Assign Lorry to Folder
            </DialogTitle>
            <DialogDescription>
              This folder will move to the Lorries panel once a lorry is assigned.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {lorries.map((lorry) => {
              const group = groupByLorry[lorry.name];
              const taken = !!group && group.orders.length > 0;
              const isSelected = pickedFolderLorry === lorry.name;
              return (
                <button
                  key={lorry.id}
                  disabled={taken}
                  onClick={() => setPickedFolderLorry(lorry.name)}
                  className={`w-full text-left rounded-xl border p-3 transition-all ${
                    taken
                      ? "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                      : isSelected
                      ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-400"
                      : "border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className={`h-4 w-4 shrink-0 ${isSelected ? "text-indigo-600" : "text-slate-400"}`} />
                      <span className={`font-semibold text-sm ${isSelected ? "text-indigo-700" : "text-slate-700"}`}>
                        {lorry.name}
                      </span>
                    </div>
                    {taken && (
                      <Badge className="bg-slate-100 text-slate-500 border-slate-200 border text-xs">
                        <PackageCheck className="h-3 w-3 mr-1" />
                        already has a load
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignFolderOpen(false)}>Cancel</Button>
            <Button
              onClick={handleConfirmAssignLorryToFolder}
              disabled={assignFolderBusy || !pickedFolderLorry}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {assignFolderBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Assign Lorry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Orders to Existing Folder Dialog */}
      <Dialog open={addToFolderOpen} onOpenChange={setAddToFolderOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Folder className="h-5 w-5 text-indigo-600" />
              Add to Existing Folder
            </DialogTitle>
            <DialogDescription>
              Add the selected invoice(s) into one of your existing folders.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {folderGroups.map((group) => {
              const isSelected = pickedFolderId === group.id;
              return (
                <button
                  key={group.id}
                  onClick={() => setPickedFolderId(group.id)}
                  className={`w-full text-left rounded-xl border p-3 transition-all ${
                    isSelected
                      ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-400"
                      : "border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Folder className={`h-4 w-4 shrink-0 ${isSelected ? "text-indigo-600" : "text-slate-400"}`} />
                      <span className={`font-semibold text-sm ${isSelected ? "text-indigo-700" : "text-slate-700"}`}>
                        {group.loadId}
                      </span>
                    </div>
                    <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 border text-xs">
                      <PackageCheck className="h-3 w-3 mr-1" />
                      {group.orders.length} orders
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAddToFolderOpen(false)}>Cancel</Button>
            <Button
              onClick={handleConfirmAddToFolder}
              disabled={addToFolderBusy || !pickedFolderId}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {addToFolderBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Add to Folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

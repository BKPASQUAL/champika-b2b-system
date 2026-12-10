// app/dashboard/admin/orders/loading/history/[id]/page.tsx
"use client";

import React, { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Edit,
  Loader2,
  ShoppingBag,
  Printer,
  Download,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Send,
  X,
  Plus,
  Truck,
  ArrowRight,
  FileText,
  Share2,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import {
  downloadLoadingSheet,
  printLoadingSheet,
  downloadReturnsSummarySheet,
  printReturnsSummarySheet,
  downloadLoadingOutstandingReport,
  printLoadingOutstandingReport,
  shareLoadingOutstandingReport,
  printCollectionSlips,
  downloadCollectionSlips,
} from "../print-loading-sheet";
import { printBulkInvoices, generateReturnsSummaryHTML, generateCollectionSummaryHTML } from "@/app/dashboard/office/distribution/invoices/print-utils";
import { buildReturnNotesHtml } from "@/app/lib/return-note-print";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { cn } from "@/lib/utils";
import { Undo2 } from "lucide-react";


interface OrderDetail {
  id: string;
  orderId: string;
  invoiceNo: string;
  invoiceId?: string;
  returnNoteNumber?: string | null;
  totalAmount: number;
  originalAmount?: number;
  status: string;
  customer: {
    shopName: string;
    ownerName: string;
    phone: string;
    address: string;
    route: string;
  };
  salesRep: { name: string };
}

interface AvailableOrder {
  id: string;
  orderId: string;
  invoiceNo?: string;
  shopName: string;
  route: string;
  salesRepName: string;
  totalAmount: number;
}

interface LoadingSheetDetail {
  id: string;
  loadId: string;
  lorryNumber: string;
  driverId: string;
  driverName: string;
  helperName: string;
  loadingDate: string;
  status: string;
  createdAt: string;
  totalOrders: number;
  totalAmount: number;
  totalItems: number;
  orders: OrderDetail[];
}

export default function LoadingSheetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [loadingSheet, setLoadingSheet] = useState<LoadingSheetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [removingOrderId, setRemovingOrderId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; shopName: string; invoiceNo: string } | null>(null);
  const [removeStage, setRemoveStage] = useState("Loading");

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [availableOrders, setAvailableOrders] = useState<AvailableOrder[]>([]);
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);
  const [addingBusy, setAddingBusy] = useState(false);
  const [addSearch, setAddSearch] = useState("");

  const [changeLorryOpen, setChangeLorryOpen] = useState(false);
  const [newLorry, setNewLorry] = useState("");
  const [changeLorryBusy, setChangeLorryBusy] = useState(false);

  const [stageMoveBusy, setStageMoveBusy] = useState(false);

  const [printingInvoices, setPrintingInvoices] = useState(false);
  const [printInvoicesOpen, setPrintInvoicesOpen] = useState(false);
  const [selectedPrintIds, setSelectedPrintIds] = useState<string[]>([]);
  const [includeReturnsSummary, setIncludeReturnsSummary] = useState(true);
  // Invoice & Collection Summary page, printed before the invoices
  const [includeCollectionSummary, setIncludeCollectionSummary] = useState(true);
  const [selectedReturnNotes, setSelectedReturnNotes] = useState<string[]>([]);

  const [editForm, setEditForm] = useState({
    lorryNumber: "",
    driverId: "",
    helperName: "",
    loadingDate: "",
    status: "",
  });
  const [lorries, setLorries] = useState<{ id: string; name: string; phone?: string; ownerName?: string; }[]>([]);
  const [users, setUsers] = useState<{ id: string; fullName: string; role: string }[]>([]);

  const fetchDetails = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/orders/loading/history/${id}`);
      if (!res.ok) throw new Error("Failed to fetch loading sheet");
      const data = await res.json();
      setLoadingSheet(data);
      setEditForm({
        lorryNumber: data.lorryNumber,
        driverId: data.driverId,
        helperName: data.helperName || "",
        loadingDate: data.loadingDate,
        status: data.status,
      });
    } catch (error) {
      toast.error("Failed to load loading sheet details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDetails(); }, [id]);

  const loadEditOptions = async () => {
    try {
      const [lorryRes, userRes] = await Promise.all([
        fetch("/api/settings/categories?type=lorry"),
        fetch("/api/users"),
      ]);
      if (lorryRes.ok) setLorries(await lorryRes.json());
      if (userRes.ok) setUsers(await userRes.json());
    } catch {
      toast.error("Failed to load edit options");
    }
  };

  const handleEditClick = () => {
    loadEditOptions();
    setIsEditDialogOpen(true);
  };

  const handlePrint = async () => {
    if (!loadingSheet) return;
    setPrinting(true);
    await printLoadingSheet(loadingSheet.id);
    setPrinting(false);
  };

  const handleDownload = async () => {
    if (!loadingSheet) return;
    setDownloading(true);
    await downloadLoadingSheet(loadingSheet.id);
    setDownloading(false);
  };

  const handleUpdateLoadingSheet = async () => {
    try {
      setUpdating(true);
      const res = await fetch(`/api/orders/loading/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to update");
      }
      toast.success("Loading sheet updated!");
      setIsEditDialogOpen(false);
      await fetchDetails();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setUpdating(false);
    }
  };

  const confirmRemoveOrder = async () => {
    if (!removeTarget) return;
    setRemovingOrderId(removeTarget.id);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(
        `/api/orders/loading/history/${id}/orders/${removeTarget.id}?status=${encodeURIComponent(removeStage)}&userId=${user?.id || ""}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed to remove order");
      toast.success(`Order moved back to ${removeStage}.`);
      setRemoveTarget(null);
      await fetchDetails();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setRemovingOrderId(null);
    }
  };

  const openAddDialog = async () => {
    setAddDialogOpen(true);
    setSelectedAddIds([]);
    setAddSearch("");
    setLoadingAvailable(true);
    try {
      const res = await fetch("/api/orders/loading");
      if (res.ok) setAvailableOrders(await res.json());
    } catch {
      toast.error("Failed to load available orders");
    } finally {
      setLoadingAvailable(false);
    }
  };

  const handleAddOrders = async () => {
    if (selectedAddIds.length === 0) return;
    setAddingBusy(true);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/loading/history/${id}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: selectedAddIds, userId: user?.id }),
      });
      if (!res.ok) throw new Error("Failed to add orders");
      toast.success(`${selectedAddIds.length} order(s) added to loading sheet.`);
      setAddDialogOpen(false);
      await fetchDetails();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAddingBusy(false);
    }
  };

  const openChangeLorry = async () => {
    if (lorries.length === 0) {
      const res = await fetch("/api/settings/categories?type=lorry");
      if (res.ok) setLorries(await res.json());
    }
    setNewLorry(loadingSheet?.lorryNumber ?? "");
    setChangeLorryOpen(true);
  };

  const handleChangeLorry = async () => {
    if (!newLorry) { toast.error("Select a lorry."); return; }
    setChangeLorryBusy(true);
    try {
      const res = await fetch(`/api/orders/loading/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lorryNumber: newLorry }),
      });
      if (!res.ok) throw new Error("Failed to change lorry");
      toast.success(`Lorry changed to ${newLorry}.`);
      setChangeLorryOpen(false);
      await fetchDetails();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setChangeLorryBusy(false);
    }
  };

  const handleMoveStage = async (newStatus: "In Transit" | "Completed") => {
    setStageMoveBusy(true);
    try {
      const res = await fetch(`/api/orders/loading/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      toast.success(`Marked as ${newStatus}.`);
      await fetchDetails();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setStageMoveBusy(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Delivered":
        return <Badge className="bg-green-600 hover:bg-green-700"><CheckCircle2 className="w-3 h-3 mr-1" /> Delivered</Badge>;
      case "Cancelled":
        return <Badge className="bg-red-600 hover:bg-red-700"><XCircle className="w-3 h-3 mr-1" /> Returned</Badge>;
      case "Loading":
        return <Badge className="bg-orange-500 hover:bg-orange-600"><RefreshCw className="w-3 h-3 mr-1" /> Rescheduled</Badge>;
      case "In Transit":
        return <Badge className="bg-blue-500 hover:bg-blue-600"><Send className="w-3 h-3 mr-1" /> In Transit</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const filteredAvailable = availableOrders.filter((o) => {
    const q = addSearch.toLowerCase();
    return !q || o.shopName.toLowerCase().includes(q) || (o.invoiceNo ?? "").toLowerCase().includes(q) || o.orderId.toLowerCase().includes(q);
  });

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!loadingSheet) return <div>Not found</div>;

  const totalSentValue = loadingSheet.orders.reduce((sum, o) => sum + (o.originalAmount || o.totalAmount || 0), 0);
  const totalFinalValue = loadingSheet.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
  const totalDiff = totalFinalValue - totalSentValue;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
              Loading Sheet
              <Badge className="text-base font-mono px-3">{loadingSheet.loadId}</Badge>
            </h1>
            <p className="text-muted-foreground mt-1">
              Created on {new Date(loadingSheet.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
            </p>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          {loadingSheet.status === "In Transit" && (
            <Button
              onClick={() => handleMoveStage("Completed")}
              disabled={stageMoveBusy}
              className="bg-green-600 hover:bg-green-700 text-white gap-2"
            >
              {stageMoveBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Mark Completed
            </Button>
          )}
          {loadingSheet.status === "Completed" && (
            <Button
              onClick={() => handleMoveStage("In Transit")}
              disabled={stageMoveBusy}
              variant="outline"
              className="gap-2"
            >
              {stageMoveBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              Reopen
            </Button>
          )}
          <Button variant="outline" onClick={openChangeLorry} className="gap-2">
            <Truck className="w-4 h-4" /> Change Lorry
          </Button>
          <Button variant="outline" onClick={handleEditClick}>
            <Edit className="w-4 h-4 mr-2" /> Edit
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              const allIds = loadingSheet.orders.filter((o) => !o.returnNoteNumber).map((o) => o.invoiceId).filter((x): x is string => !!x);
              setSelectedPrintIds(allIds);
              setSelectedReturnNotes(loadingSheet.orders.map((o) => o.returnNoteNumber).filter((x): x is string => !!x));
              const returnsExist = (loadingSheet.orders || []).some((o: any) => (o.returns || []).length > 0);
              setIncludeReturnsSummary(returnsExist);
              setIncludeCollectionSummary(true);
              setPrintInvoicesOpen(true);
            }}
            className="bg-purple-100 text-purple-700 hover:bg-purple-200 border border-purple-200"
          >
            <FileText className="w-4 h-4 mr-2" />
            Print Invoices
          </Button>
          <Button variant="outline" onClick={() => printReturnsSummarySheet(loadingSheet.id)} className="border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 hover:text-orange-800">
            <Printer className="w-4 h-4 mr-2 text-orange-600" />
            Print Returns Summary
          </Button>
          <Button variant="outline" onClick={() => downloadReturnsSummarySheet(loadingSheet.id)} className="border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 hover:text-orange-800">
            <Undo2 className="w-4 h-4 mr-2 text-orange-600" />
            Download Returns Summary
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800 gap-1.5"
              >
                <FileText className="w-4 h-4 text-red-600" />
                <span>Outstanding PDF</span>
                <ChevronDown className="w-3.5 h-3.5 text-red-600 ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                onClick={() => printLoadingOutstandingReport(loadingSheet.id)}
                className="cursor-pointer gap-2 text-red-700 focus:text-red-800 focus:bg-red-50"
              >
                <Printer className="w-4 h-4 text-red-600" />
                <span>Print Outstanding PDF</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => downloadLoadingOutstandingReport(loadingSheet.id)}
                className="cursor-pointer gap-2 text-red-700 focus:text-red-800 focus:bg-red-50"
              >
                <Download className="w-4 h-4 text-red-600" />
                <span>Download Outstanding PDF</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => shareLoadingOutstandingReport(loadingSheet.id)}
                className="cursor-pointer gap-2 text-red-700 focus:text-red-800 focus:bg-red-50"
              >
                <Share2 className="w-4 h-4 text-red-600" />
                <span>Share Outstanding PDF</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 gap-1.5"
              >
                <Printer className="w-4 h-4 text-emerald-600" />
                <span>Collection Slips</span>
                <ChevronDown className="w-3.5 h-3.5 text-emerald-600 ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem
                onClick={() => printCollectionSlips(loadingSheet.id)}
                className="cursor-pointer gap-2 text-emerald-700 focus:text-emerald-800 focus:bg-emerald-50"
              >
                <Printer className="w-4 h-4 text-emerald-600" />
                <span>Print Half-Letter Slips</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => downloadCollectionSlips(loadingSheet.id)}
                className="cursor-pointer gap-2 text-emerald-700 focus:text-emerald-800 focus:bg-emerald-50"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                <span>Download Half-Letter Slips</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" onClick={handleDownload} disabled={downloading}>
            {downloading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Download
          </Button>
          <Button variant="default" onClick={handlePrint} disabled={printing}>
            {printing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4 mr-2" />}
            Print
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sent Value (Original)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Rs. {totalSentValue.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-blue-600">Final Value (Reconciled)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-700">Rs. {totalFinalValue.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card className={totalDiff !== 0 ? totalDiff > 0 ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200" : ""}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Difference</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${totalDiff > 0 ? "text-green-700" : totalDiff < 0 ? "text-red-700" : ""}`}>
              {totalDiff > 0 ? "+" : ""}{totalDiff !== 0 ? "Rs. " + totalDiff.toLocaleString() : "-"}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-red-50/50 border-red-200">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-red-700">Customer Outstanding</CardTitle>
            <AlertCircle className="w-4 h-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">
              Rs. {
                // Calculate unique customer total delivered outstanding
                Object.values(
                  loadingSheet.orders.reduce((acc: Record<string, number>, o: any) => {
                    const cId = o.customer?.id || o.customer?.shopName;
                    if (cId && o.customer?.calculatedOutstanding) {
                      acc[cId] = o.customer.calculatedOutstanding;
                    }
                    return acc;
                  }, {})
                ).reduce((sum, val) => sum + val, 0).toLocaleString("en-LK", { minimumFractionDigits: 2 })
              }
            </div>
            <p className="text-xs text-red-600 mt-1">
              {
                Object.values(
                  loadingSheet.orders.reduce((acc: Record<string, number>, o: any) => {
                    const cId = o.customer?.id || o.customer?.shopName;
                    if (cId && (o.customer?.calculatedOutstanding || 0) > 0) {
                      acc[cId] = 1;
                    }
                    return acc;
                  }, {})
                ).length
              } customer(s) with delivered unpaid invoices
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Info Grids */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Vehicle & Personnel</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between border-b pb-2">
              <span className="text-muted-foreground">Vehicle</span>
              <span className="font-medium">{loadingSheet.lorryNumber}</span>
            </div>
            <div className="flex justify-between border-b pb-2">
              <span className="text-muted-foreground">Driver</span>
              <span className="font-medium">{loadingSheet.driverName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Helper</span>
              <span className="font-medium">{loadingSheet.helperName || "-"}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2 items-center justify-center h-full py-2">
              <Badge className={`text-lg px-4 py-1 ${loadingSheet.status === "Completed" ? "bg-green-600" : "bg-blue-600"}`}>
                {loadingSheet.status}
              </Badge>
              <p className="text-sm text-muted-foreground">
                {loadingSheet.status === "Completed" ? "All items reconciled and closed." : "Currently in transit."}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Orders List Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Order Details ({loadingSheet.orders.length})</CardTitle>
          <Button size="sm" variant="outline" onClick={openAddDialog} className="gap-1.5">
            <Plus className="h-4 w-4" /> Add Orders
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right text-muted-foreground">Sent Amount</TableHead>
                  <TableHead className="text-right">Final Amount</TableHead>
                  <TableHead className="text-right">Difference</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingSheet.orders.map((order) => {
                  const original = order.originalAmount ?? order.totalAmount ?? 0;
                  const final = order.totalAmount ?? 0;
                  const diff = final - original;

                  return (
                    <TableRow key={order.id}>
                      <TableCell className="font-medium font-mono">
                        <span className="text-xs text-muted-foreground block">Order: {order.orderId}</span>
                        {order.invoiceId ? (
                          <button
                            onClick={() => window.open(`/dashboard/admin/invoices/${order.invoiceId}`, "_blank")}
                            className="text-sm font-bold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 mt-0.5"
                            title="Click to view invoice"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {order.invoiceNo}
                          </button>
                        ) : (
                          <span className="text-sm font-semibold text-slate-700 block mt-0.5">
                            {order.invoiceNo}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{order.customer.shopName}</div>
                        <div className="text-xs text-muted-foreground">{order.customer.address}</div>
                      </TableCell>
                      <TableCell>{getStatusBadge(order.status)}</TableCell>
                      <TableCell className="text-right text-muted-foreground font-mono">{original.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-bold font-mono">{final.toLocaleString()}</TableCell>
                      <TableCell className={`text-right font-mono text-sm ${diff !== 0 ? diff > 0 ? "text-green-600" : "text-red-600" : "text-muted-foreground"}`}>
                        {diff > 0 ? "+" : ""}{diff !== 0 ? diff.toLocaleString() : "-"}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-red-400 hover:text-red-600 hover:bg-red-50"
                          onClick={() => { setRemoveTarget({ id: order.id, shopName: order.customer.shopName, invoiceNo: order.invoiceNo }); setRemoveStage("Loading"); }}
                          disabled={removingOrderId === order.id}
                        >
                          {removingOrderId === order.id
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <X className="h-3.5 w-3.5" />
                          }
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Customer Exchange & Return Items Summary Card */}
      {(() => {
        const shopReturnsMap: Record<string, any[]> = {};
        let totalReturnCount = 0;

        (loadingSheet.orders || []).forEach((order: any) => {
          const shopName = order.customer?.shopName || "Unknown Shop";
          const returns = order.returns || [];
          if (returns.length > 0) {
            if (!shopReturnsMap[shopName]) {
              shopReturnsMap[shopName] = [];
            }
            returns.forEach((ret: any) => {
              shopReturnsMap[shopName].push(ret);
              totalReturnCount++;
            });
          }
        });

        const shopNames = Object.keys(shopReturnsMap);
        if (shopNames.length === 0) return null;

        return (
          <Card className="border-l-4 border-l-orange-500 shadow-sm overflow-hidden mt-6">
            <CardHeader className="bg-orange-50/50 pb-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg font-bold text-orange-900 flex items-center gap-2">
                  <Undo2 className="w-5 h-5 text-orange-600" />
                  Customer Exchange & Return Items Summary ({totalReturnCount})
                </CardTitle>
                <p className="text-xs text-orange-700 mt-0.5">
                  Summary of exchange and return items grouped by shop name.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => printReturnsSummarySheet(loadingSheet.id)}
                  className="bg-white border-orange-300 text-orange-700 hover:bg-orange-100"
                >
                  <Printer className="w-4 h-4 mr-2 text-orange-600" />
                  Print Returns Summary
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadReturnsSummarySheet(loadingSheet.id)}
                  className="bg-white border-orange-300 text-orange-700 hover:bg-orange-100"
                >
                  <Download className="w-4 h-4 mr-2 text-orange-600" />
                  Download PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-6">
              {shopNames.map((shopName, sIdx) => {
                const items = shopReturnsMap[shopName];
                return (
                  <div key={shopName} className="border rounded-lg overflow-hidden bg-white shadow-2xs">
                    {/* Shop Name Header Topic */}
                    <div className="bg-orange-100/70 border-b px-4 py-2 flex items-center justify-between">
                      <h4 className="font-bold text-orange-900 text-sm flex items-center gap-2">
                        <span className="bg-orange-600 text-white text-xs w-5 h-5 rounded-full inline-flex items-center justify-center font-semibold">
                          {sIdx + 1}
                        </span>
                        {shopName}
                      </h4>
                      <Badge className="bg-orange-200 text-orange-800 hover:bg-orange-300 border-none text-[10px]">
                        {items.length} Item(s)
                      </Badge>
                    </div>

                    {/* Simple Items Table */}
                    <Table>
                      <TableHeader className="bg-slate-50/50">
                        <TableRow>
                          <TableHead className="w-10 text-center">#</TableHead>
                          <TableHead>Item Name</TableHead>
                          <TableHead className="text-center">SKU / Code</TableHead>
                          <TableHead className="text-center">Return Type</TableHead>
                          <TableHead className="text-center pr-4">Qty</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((ret: any, idx: number) => (
                          <TableRow key={ret.id || idx} className="hover:bg-slate-50/50">
                            <TableCell className="text-center text-xs text-muted-foreground">{idx + 1}</TableCell>
                            <TableCell className="font-semibold text-sm text-slate-900">{ret.productName}</TableCell>
                            <TableCell className="text-center font-mono text-xs text-slate-600">{ret.sku || "-"}</TableCell>
                            <TableCell className="text-center">
                              <span
                                className={cn(
                                  "text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider",
                                  ret.returnType === "Good"
                                    ? "bg-green-50 text-green-700 border-green-200"
                                    : ret.returnType === "Exchange"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                )}
                              >
                                {ret.returnType}
                              </span>
                            </TableCell>
                            <TableCell className="text-center font-bold text-sm text-slate-900 pr-4">
                              {ret.quantity} {ret.unit || ""}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        );
      })()}

      {/* Remove Order — Stage Picker Dialog */}
      <Dialog open={!!removeTarget} onOpenChange={(open) => { if (!open) setRemoveTarget(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <X className="h-5 w-5 text-red-500" />
              Remove from Loading Sheet
            </DialogTitle>
            <DialogDescription>
              Select the stage to send <strong>{removeTarget?.invoiceNo || removeTarget?.shopName}</strong> back to.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Select value={removeStage} onValueChange={setRemoveStage}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
                <SelectItem value="Processing">Processing</SelectItem>
                <SelectItem value="Checking">Checking</SelectItem>
                <SelectItem value="Loading">Loading</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>Cancel</Button>
            <Button
              onClick={confirmRemoveOrder}
              disabled={!!removingOrderId}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {removingOrderId ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Move to {removeStage}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Orders Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-indigo-600" />
              Add Orders to Sheet
            </DialogTitle>
            <DialogDescription>
              Select orders from the loading queue to add to this sheet.
            </DialogDescription>
          </DialogHeader>

          <Input
            placeholder="Search shop, invoice..."
            value={addSearch}
            onChange={(e) => setAddSearch(e.target.value)}
            className="mb-2"
          />

          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {loadingAvailable ? (
              <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : filteredAvailable.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">No orders available in the loading queue.</p>
            ) : (
              filteredAvailable.map((o) => {
                const checked = selectedAddIds.includes(o.id);
                return (
                  <div
                    key={o.id}
                    onClick={() => setSelectedAddIds((prev) => prev.includes(o.id) ? prev.filter((x) => x !== o.id) : [...prev, o.id])}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${checked ? "border-indigo-400 bg-indigo-50/40" : "border-slate-200 hover:border-indigo-200 hover:bg-slate-50"}`}
                  >
                    <Checkbox checked={checked} onCheckedChange={() => {}} onClick={(e) => e.stopPropagation()} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{o.shopName}</p>
                      <p className="text-xs text-muted-foreground font-mono">{o.invoiceNo || o.orderId}</p>
                    </div>
                    <span className="text-xs font-semibold shrink-0">LKR {o.totalAmount.toLocaleString()}</span>
                  </div>
                );
              })
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleAddOrders}
              disabled={addingBusy || selectedAddIds.length === 0}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {addingBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Add {selectedAddIds.length > 0 ? `(${selectedAddIds.length})` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Lorry Dialog */}
      <Dialog open={changeLorryOpen} onOpenChange={setChangeLorryOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-teal-600" />
              Change Lorry
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-64 overflow-y-auto py-2">
            {lorries.map((lorry) => {
              const isSelected = newLorry === lorry.name;
              return (
                <button
                  key={lorry.id}
                  onClick={() => setNewLorry(lorry.name)}
                  className={`w-full text-left rounded-xl border p-3 transition-all flex items-center gap-2 ${isSelected ? "border-teal-500 bg-teal-50 ring-1 ring-teal-400" : "border-slate-200 hover:border-teal-300 hover:bg-teal-50/30"}`}
                >
                  <Truck className={`h-4 w-4 shrink-0 ${isSelected ? "text-teal-600" : "text-slate-400"}`} />
                  <span className={`font-semibold text-sm ${isSelected ? "text-teal-700" : "text-slate-700"}`}>{lorry.name}</span>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangeLorryOpen(false)}>Cancel</Button>
            <Button
              onClick={handleChangeLorry}
              disabled={changeLorryBusy || !newLorry || newLorry === loadingSheet.lorryNumber}
              className="bg-teal-600 hover:bg-teal-700 text-white"
            >
              {changeLorryBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Full Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Loading Sheet</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Lorry</Label>
              <Select value={editForm.lorryNumber} onValueChange={(val) => setEditForm({ ...editForm, lorryNumber: val })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {lorries.map((l) => <SelectItem key={l.id} value={l.name}>{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Driver</Label>
              <Select value={editForm.driverId} onValueChange={(val) => setEditForm({ ...editForm, driverId: val })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {users.filter((u) => u.role === "driver" || u.role === "delivery").map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Helper</Label>
              <Input value={editForm.helperName} onChange={(e) => setEditForm({ ...editForm, helperName: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>Status</Label>
              <Select value={editForm.status} onValueChange={(val) => setEditForm({ ...editForm, status: val })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="In Transit">In Transit</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleUpdateLoadingSheet} disabled={updating}>
              {updating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Print Invoices Selection Dialog */}
      <Dialog open={printInvoicesOpen} onOpenChange={setPrintInvoicesOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-purple-600" />
              Print Invoices & Returns Summary
            </DialogTitle>
            <DialogDescription>
              Select items to print. {selectedPrintIds.length + selectedReturnNotes.length + (includeReturnsSummary ? 1 : 0) + (includeCollectionSummary ? 1 : 0)} item(s) selected.
            </DialogDescription>
          </DialogHeader>

          {/* Select All / Deselect All */}
          <div className="flex items-center justify-between border-b pb-2">
            <span className="text-sm font-medium text-muted-foreground">Select Items to Print</span>
            <button
              className="text-xs text-purple-600 hover:underline font-medium"
              onClick={() => {
                const allIds = loadingSheet.orders.filter((o) => !o.returnNoteNumber).map((o) => o.invoiceId).filter((x): x is string => !!x);
                const allNotes = loadingSheet.orders.map((o) => o.returnNoteNumber).filter((x): x is string => !!x);
                const returnsExist = (loadingSheet.orders || []).some((o: any) => (o.returns || []).length > 0);
                const allInvoicesSelected = selectedPrintIds.length === allIds.length && selectedReturnNotes.length === allNotes.length;
                const allSelected = allInvoicesSelected && (!returnsExist || includeReturnsSummary);

                if (allSelected) {
                  setSelectedPrintIds([]);
                  setSelectedReturnNotes([]);
                  setIncludeReturnsSummary(false);
                  setIncludeCollectionSummary(false);
                } else {
                  setSelectedPrintIds(allIds);
                  setSelectedReturnNotes(allNotes);
                  setIncludeReturnsSummary(returnsExist);
                  setIncludeCollectionSummary(true);
                }
              }}
            >
              {selectedPrintIds.length === loadingSheet.orders.filter((o) => o.invoiceId && !o.returnNoteNumber).length &&
              selectedReturnNotes.length === loadingSheet.orders.filter((o) => o.returnNoteNumber).length &&
              (!((loadingSheet.orders || []).some((o: any) => (o.returns || []).length > 0)) || includeReturnsSummary)
                ? "Deselect All"
                : "Select All"}
            </button>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {/* Invoice & Collection Summary (printed first, before the invoices) */}
            <div
              onClick={() => setIncludeCollectionSummary((prev) => !prev)}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                includeCollectionSummary ? "border-emerald-400 bg-emerald-50/60" : "border-slate-200 hover:border-emerald-200 hover:bg-slate-50"
              }`}
            >
              <Checkbox checked={includeCollectionSummary} onCheckedChange={() => {}} onClick={(e) => e.stopPropagation()} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                  Invoice & Collection Summary
                </p>
                <p className="text-xs text-emerald-700 font-medium">All invoices, old bills due & pay-to-lorry (prints first)</p>
              </div>
              <Badge className="bg-emerald-200 text-emerald-800 hover:bg-emerald-200 border-none text-[10px] shrink-0">
                Summary
              </Badge>
            </div>

            {/* Customer Exchange & Return Items Summary Option (Shown at top) */}
            {(loadingSheet.orders || []).some((o: any) => (o.returns || []).length > 0) && (
              <div
                onClick={() => setIncludeReturnsSummary((prev) => !prev)}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                  includeReturnsSummary ? "border-orange-400 bg-orange-50/60" : "border-slate-200 hover:border-orange-200 hover:bg-slate-50"
                }`}
              >
                <Checkbox checked={includeReturnsSummary} onCheckedChange={() => {}} onClick={(e) => e.stopPropagation()} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-orange-950 flex items-center gap-1.5">
                    <Undo2 className="w-4 h-4 text-orange-600 shrink-0" />
                    Customer Exchange & Return Summary
                  </p>
                  <p className="text-xs text-orange-700 font-medium">Summary sheet of customer returns for this loading sheet</p>
                </div>
                <Badge className="bg-orange-200 text-orange-800 hover:bg-orange-200 border-none text-[10px] shrink-0">
                  Returns Summary
                </Badge>
              </div>
            )}

            {loadingSheet.orders.map((order) => {
              const noteNo = order.returnNoteNumber;
              if (!noteNo) return null;
              const checked = selectedReturnNotes.includes(noteNo);
              return (
                <div
                  key={`note_${order.id}`}
                  onClick={() =>
                    setSelectedReturnNotes((prev) =>
                      prev.includes(noteNo) ? prev.filter((x) => x !== noteNo) : [...prev, noteNo]
                    )
                  }
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    checked ? "border-orange-400 bg-orange-50/60" : "border-slate-200 hover:border-orange-200 hover:bg-slate-50"
                  }`}
                >
                  <Checkbox checked={checked} onCheckedChange={() => {}} onClick={(e) => e.stopPropagation()} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold font-mono flex items-center gap-1.5">
                      <Undo2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      {noteNo}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{order.customer.shopName}</p>
                  </div>
                  <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 border-none text-[10px] shrink-0">
                    Return Note
                  </Badge>
                </div>
              );
            })}

            {loadingSheet.orders.map((order) => {
              if (!order.invoiceId || order.returnNoteNumber) return null;
              const checked = selectedPrintIds.includes(order.invoiceId);
              return (
                <div
                  key={order.id}
                  onClick={() =>
                    setSelectedPrintIds((prev) =>
                      prev.includes(order.invoiceId!)
                        ? prev.filter((x) => x !== order.invoiceId)
                        : [...prev, order.invoiceId!]
                    )
                  }
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                    checked ? "border-purple-400 bg-purple-50/40" : "border-slate-200 hover:border-purple-200 hover:bg-slate-50"
                  }`}
                >
                  <Checkbox checked={checked} onCheckedChange={() => {}} onClick={(e) => e.stopPropagation()} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold font-mono">{order.invoiceNo}</p>
                    <p className="text-xs text-muted-foreground truncate">{order.customer.shopName}</p>
                  </div>
                  <span className="text-xs font-mono font-bold shrink-0">
                    {order.totalAmount.toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPrintInvoicesOpen(false)}>Cancel</Button>
            <Button
              disabled={(selectedPrintIds.length === 0 && selectedReturnNotes.length === 0 && !includeReturnsSummary && !includeCollectionSummary) || printingInvoices}
              onClick={async () => {
                setPrintingInvoices(true);
                let extraHtml = "";
                if (selectedReturnNotes.length > 0) {
                  extraHtml += await buildReturnNotesHtml(selectedReturnNotes, "distribution");
                }
                if (includeReturnsSummary && loadingSheet) {
                  extraHtml += generateReturnsSummaryHTML(loadingSheet);
                }
                const leadingHtml =
                  includeCollectionSummary && loadingSheet ? generateCollectionSummaryHTML(loadingSheet) : "";
                await printBulkInvoices(selectedPrintIds, "distribution", extraHtml, leadingHtml);
                setPrintingInvoices(false);
                setPrintInvoicesOpen(false);
              }}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              {printingInvoices
                ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                : <Printer className="w-4 h-4 mr-2" />}
              Print {selectedPrintIds.length + selectedReturnNotes.length + (includeReturnsSummary ? 1 : 0) + (includeCollectionSummary ? 1 : 0) > 0 ? `(${selectedPrintIds.length + selectedReturnNotes.length + (includeReturnsSummary ? 1 : 0) + (includeCollectionSummary ? 1 : 0)})` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

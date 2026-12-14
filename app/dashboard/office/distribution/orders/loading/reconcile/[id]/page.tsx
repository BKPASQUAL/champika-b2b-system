"use client";

import React, { useState, useEffect, use, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { clearReconcileTicks, useReconcileTicks, type TickSnapshot } from "@/hooks/useReconcileTicks";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Edit3,
  AlertCircle,
  User,
  Lock,
  Plus,
  Receipt,
  Trash2,
  Truck,
  Package,
  TrendingDown,
  ClipboardList,
  Undo2,
  PackageOpen,
  Search,
  ChevronDown,
  CalendarDays,
} from "lucide-react";
import { UnloadingReportDialog, type UnloadReturnInput } from "@/components/orders/UnloadingReportDialog";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ExpenseFormDialog } from "@/app/dashboard/admin/expenses/_components/ExpenseDialogs";
import { ExpenseFormData } from "@/app/dashboard/admin/expenses/types";
import { cn } from "@/lib/utils";
import { PayToLorryReconcilePanel } from "@/components/PayToLorryReconcilePanel";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import { getOrderPortal } from "@/app/dashboard/office/distribution/orders/_components/useOrderPortal";

interface ReconcileReturnItem {
  id: string;
  returnNumber: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  returnType: "Good" | "Damage" | "Exchange";
  actualCondition: "Good" | "Damage" | null;
  price: number;
  totalValue: number;
  createdAt: string;
}

interface OrderItem {
  id: string;
  orderId: string;
  invoiceId: string | null;
  returnNoteNumber?: string | null;
  invoiceNo: string;
  customer: string;
  currentAmount: number;
  originalAmount: number;
  editCount: number; // invoice edit-history entries
  status: string;
  paymentStatus: string;
  returns?: ReconcileReturnItem[];
}

// Status/notes picked on this page are saved per load in the browser
const reconcileStateKey = (loadId: string) => `reconcile-state:${loadId}`;
function readSavedReconcile(loadId: string): ReconcileState {
  try {
    const raw = localStorage.getItem(reconcileStateKey(loadId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

// What a tick remembers about an invoice (see hooks/useReconcileTicks.ts)
const snapshotOf = (o: OrderItem): TickSnapshot => ({
  amount: o.currentAmount,
  edits: o.editCount,
  returnsSig: (o.returns || [])
    .map((r) => `${r.id}:${r.quantity}:${r.actualCondition || r.returnType}`)
    .sort()
    .join("|"),
});

interface ExpenseItem {
  id: string;
  description: string;
  amount: number;
  category: string;
}

// Delivery Status choices on this page:
//   "Delivered"
//   "Loading"        — shown as "Reschedule": back to Loading, deliver later
//   "Cancel Request" — back to Loading AND a cancel request is filed
//                      (approved in Orders → Cancel Requests)
const CANCEL_REQUEST = "Cancel Request";

interface ReconcileState {
  [orderId: string]: {
    status: string;
    paymentStatus: string;
    notes: string;
    cancelReason?: string;
  };
}

// Amounts always with 2 decimals so the columns line up
const money = (n: number) =>
  (Number(n) || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function KpiCard({
  label,
  value,
  sub,
  subTone,
  icon: Icon,
  highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  subTone?: "up" | "down";
  icon: (props: { className?: string }) => React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-none min-w-0",
        highlight && "border-slate-900 bg-slate-900 text-white"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={cn(
            "text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide truncate",
            highlight ? "text-white/60" : "text-slate-500"
          )}
        >
          {label}
        </p>
        <Icon className={cn("w-4 h-4 shrink-0", highlight ? "text-white/60" : "text-slate-400")} />
      </div>
      <p className="mt-1.5 font-mono text-sm sm:text-lg font-bold tabular-nums leading-tight break-words">{value}</p>
      {sub && (
        <p
          className={cn(
            "mt-0.5 text-[11px] truncate",
            subTone === "up" && "text-green-600 font-semibold",
            subTone === "down" && "text-red-600 font-semibold",
            !subTone && (highlight ? "text-white/60" : "text-slate-500")
          )}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

export default function OfficeReconcileLoadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  // This page is also used by the admin portal (re-exported there)
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/dashboard/admin");
  // Also shared by the Orange / Sierra office portals
  const portal = getOrderPortal(pathname);
  const basePath = isAdmin ? "/dashboard/admin" : portal.basePath;
  const returnsPath = isAdmin ? `${basePath}/inventory/returns` : portal.returnsPath;
  // Admin keeps the old behaviour (lorry expenses go to Distribution)
  const expenseBusinessId = isAdmin ? BUSINESS_IDS.CHAMPIKA_DISTRIBUTION : portal.businessId;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadDetails, setLoadDetails] = useState<any>(null);
  // "Pay to lorry": reload the promises after a collected / not collected mark
  const refreshPromises = async () => {
    try {
      const r = await fetch(`/api/orders/loading/history/${id}`, { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        setLoadDetails((prev: any) => (prev ? { ...prev, payToLorryPromises: d.payToLorryPromises || [] } : d));
      }
    } catch {
      toast.error("Could not refresh pay to lorry collections");
    }
  };
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loadExpenses, setLoadExpenses] = useState<ExpenseItem[]>([]);
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string } | null>(null);
  const [isExpenseDialogOpen, setIsExpenseDialogOpen] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<string | null>(null);
  const [reconcileData, setReconcileData] = useState<ReconcileState>({});
  const [unloadOpen, setUnloadOpen] = useState(false);
  const [cancelDialog, setCancelDialog] = useState<{ orderId: string; reason: string } | null>(null);
  // Invoice table filter + search
  const [rowFilter, setRowFilter] = useState<"all" | "unchecked" | "changed" | "returns" | "not_delivered">("all");
  const [rowSearch, setRowSearch] = useState("");
  const [returnsOpen, setReturnsOpen] = useState(true);

  // Inputs for the Unloading Report: statuses picked here + returns collected
  const unloadStatuses = useMemo(() => {
    const m: Record<string, string> = {};
    Object.entries(reconcileData).forEach(([oid, s]) => (m[oid] = s.status));
    return m;
  }, [reconcileData]);
  const unloadCancelReasons = useMemo(() => {
    const m: Record<string, string> = {};
    Object.entries(reconcileData).forEach(([oid, s]) => {
      if (s.cancelReason) m[oid] = s.cancelReason;
    });
    return m;
  }, [reconcileData]);
  const unloadReturns = useMemo<UnloadReturnInput[]>(
    () =>
      orders.flatMap((o) =>
        (o.returns || []).map((r) => ({
          orderId: o.id,
          invoiceNo: o.invoiceNo,
          customer: o.customer,
          productId: r.productId,
          productName: r.productName,
          sku: r.sku,
          quantity: r.quantity,
          // Same rule as the Lorry Returns Summary: unless marked Good
          // (or a plain Good return), it's a damaged return
          condition: (r.actualCondition || (r.returnType === "Good" ? "Good" : "Damage")) as "Good" | "Damage",
          returnType: r.returnType,
        }))
      ),
    [orders]
  );

  // ── Per-invoice "checked" ticks ──
  const tickItems = useMemo(
    () => (loading ? null : orders.map((o) => ({ id: o.id, snapshot: snapshotOf(o) }))),
    [orders, loading]
  );
  const ticks = useReconcileTicks(id, tickItems);
  // Only delivered invoices need checking. Reschedule (Loading), Cancel Request
  // and Cancelled go back to the store, so they count as ticked automatically.
  const isAutoTicked = (orderId: string) => {
    const s = reconcileData[orderId]?.status;
    return s === "Loading" || s === CANCEL_REQUEST || s === "Cancelled";
  };
  const tickable = orders.filter((o) => !isAutoTicked(o.id));
  const tickedCount = tickable.filter((o) => ticks.isTicked(o.id)).length;
  const allTicked = orders.length > 0 && tickedCount === tickable.length;

  const fetchData = async () => {
    try {
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("currentUser");
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (parsed?.id) setCurrentUser(parsed);
          } catch {}
        }
      }

      const res = await fetch(`/api/orders/loading/history/${id}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setLoadDetails(data);

      const expRes = await fetch("/api/expenses");
      if (expRes.ok) {
        const allExpenses = await expRes.json();
        setLoadExpenses(allExpenses.filter((e: any) => e.loadId === id));
      }

      const ordersWithHistory = await Promise.all(
        data.orders.map(async (o: any) => {
          let originalAmount = o.totalAmount;
          let editCount = 0;
          if (o.invoiceId) {
            try {
              const histRes = await fetch(`/api/invoices/${o.invoiceId}/history`);
              if (histRes.ok) {
                const history = await histRes.json();
                // Only real edits count; status changes are also in history
                // but don't carry an amount. History is newest first, so the
                // last edit holds the amount the invoice was created with.
                const edits = (history || []).filter((h: any) => h.isAmountEdit);
                editCount = edits.length;
                // Diff counts only changes made AFTER this loading sheet was created: the
                // base is the amount the bill had when it was loaded. Edits made earlier
                // (pending / checking) are not a reconcile difference.
                const loadedAt = new Date(data.createdAt).getTime();
                const afterLoad = edits.filter((h: any) => new Date(h.changedAt).getTime() >= loadedAt);
                if (afterLoad.length > 0) originalAmount = Number(afterLoad[afterLoad.length - 1].previousTotal) || 0;
              }
            } catch {}
          }
          return {
            id: o.id,
            orderId: o.orderId,
            invoiceId: o.invoiceId,
            returnNoteNumber: o.returnNoteNumber || null,
            invoiceNo: o.invoiceNo || "N/A",
            customer: o.customer.shopName,
            currentAmount: o.totalAmount,
            originalAmount,
            editCount,
            status: o.status,
            paymentStatus: "Credit",
            returns: o.returns || [],
          };
        })
      );

      setOrders(ordersWithHistory);
      setReconcileData((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        // Restore status/notes picked before leaving to edit an invoice
        const saved = readSavedReconcile(id);
        const init: ReconcileState = {};
        ordersWithHistory.forEach((o: OrderItem) => {
          const defaultStatus =
            o.status === "In Transit" || o.status === "Loading" ? "Delivered" : o.status;
          const s = saved[o.id];
          init[o.id] = {
            // A saved pick only applies while the order is still on the lorry
            status: s?.status && (o.status === "In Transit" || o.status === "Loading") ? s.status : defaultStatus,
            paymentStatus: s?.paymentStatus || "Credit",
            notes: s?.notes || "",
            cancelReason: s?.cancelReason || "",
          };
        });
        return init;
      });
    } catch {
      toast.error("Failed to load delivery sheet");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [id]);

  // Save status/notes picks so they survive going to the invoice edit page
  useEffect(() => {
    if (loading || Object.keys(reconcileData).length === 0) return;
    if (loadDetails?.status === "Completed") return;
    try {
      localStorage.setItem(reconcileStateKey(id), JSON.stringify(reconcileData));
    } catch {
      /* storage unavailable */
    }
  }, [reconcileData, loading, id, loadDetails?.status]);

  const updateOrderState = (orderId: string, field: string, value: any) => {
    if (loadDetails?.status === "Completed") return;
    setReconcileData((prev) => ({
      ...prev,
      [orderId]: { ...prev[orderId], [field]: value },
    }));
  };

  // Set a returned item's physical condition (Good / Damage).
  // Exchange returns: only actual_condition is saved, so they keep showing as
  // "Exchange"; stock moves when the load is finalized.
  // Normal returns: the return type itself is Good or Damage.
  const handleSetReturnCondition = async (ret: ReconcileReturnItem, condition: "Good" | "Damage") => {
    if (loadDetails?.status === "Completed") {
      toast.info("Load is completed. Returns cannot be modified.");
      return;
    }
    const isExchange = ret.returnType === "Exchange";
    const patch = (r: ReconcileReturnItem): ReconcileReturnItem =>
      isExchange ? { ...r, actualCondition: condition } : { ...r, returnType: condition, actualCondition: null };

    // Show the change straight away
    const previous = orders;
    setOrders((prev) =>
      prev.map((o) => ({ ...o, returns: o.returns?.map((r) => (r.id === ret.id ? patch(r) : r)) }))
    );

    try {
      const res = await fetch(`/api/inventory/returns/${ret.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isExchange ? { actual_condition: condition } : { return_type: condition }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "");
      toast.success(`${ret.productName} marked as ${condition}`);
    } catch (e: any) {
      setOrders(previous);
      toast.error(e.message || "Failed to update return condition");
    }
  };

  const handleEditInvoice = (invoiceId: string | null, returnNoteNumber?: string | null) => {
    if (loadDetails?.status === "Completed") {
      toast.info("Load is completed. Invoices cannot be edited.");
      return;
    }
    // Return-note pickups are edited on the return note itself
    if (returnNoteNumber) {
      router.push(
        `${returnsPath}/${encodeURIComponent(returnNoteNumber)}?edit=1&returnTo=${basePath}/orders/loading/reconcile/${id}`
      );
      return;
    }
    if (!invoiceId) { toast.error("Invoice not found"); return; }
    router.push(
      `${basePath}/invoices/${invoiceId}/edit?returnTo=${basePath}/orders/loading/reconcile/${id}`
    );
  };

  const handleSubmitExpense = async (data: ExpenseFormData) => {
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, loadId: id, businessId: expenseBusinessId }),
      });
      if (!res.ok) throw new Error();
      toast.success("Expense added");
      fetchData();
    } catch {
      toast.error("Failed to save expense");
    }
  };

  const confirmDeleteExpense = async () => {
    if (!expenseToDelete) return;
    try {
      const res = await fetch(`/api/expenses/${expenseToDelete}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Expense removed");
      fetchData();
    } catch {
      toast.error("Could not delete expense");
    } finally {
      setExpenseToDelete(null);
    }
  };

  const handleFinalize = async () => {
    if (!currentUser?.id) { toast.error("You must be logged in to reconcile."); return; }
    if (!allTicked) {
      toast.error(`Please check and tick every invoice first (${tickable.length - tickedCount} left).`);
      return;
    }
    const cancelRows = Object.entries(reconcileData).filter(([, d]) => d.status === CANCEL_REQUEST);
    const missingReason = cancelRows.find(([, d]) => !d.cancelReason?.trim());
    if (missingReason) {
      const inv = orders.find((o) => o.id === missingReason[0])?.invoiceNo || "";
      toast.error(`Add a cancel reason for ${inv}.`);
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        loadId: id,
        userId: currentUser.id,
        updates: Object.entries(reconcileData).map(([orderId, data]) => ({
          orderId,
          paymentStatus: data.paymentStatus,
          notes: data.notes,
          // Reschedule and Cancel Request both go back to Loading
          status: data.status === CANCEL_REQUEST ? "Loading" : data.status,
          finalAmount: orders.find((o) => o.id === orderId)?.currentAmount || 0,
        })),
        closeLoad: true,
      };
      const res = await fetch("/api/orders/loading/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      const closeResult = await res.json().catch(() => ({}));

      // "Pay to lorry" promises judged on close
      const broken = (closeResult?.payToLorry || []).filter((p: any) => p.outcome === "broken");
      if (broken.length > 0) {
        toast.error(
          `Pay to lorry promise broken: ${broken
            .map((b: any) => b.customerName || "Customer")
            .join(", ")}. Customer locked and Admin notified.`,
          { duration: 10000 }
        );
      }

      // File cancel requests (order is in Loading now, so the API accepts it)
      const failed: string[] = [];
      for (const [orderId, d] of cancelRows) {
        const r = await fetch(`/api/orders/${orderId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "request_cancel", reason: d.cancelReason, userId: currentUser.id }),
        }).catch(() => null);
        if (!r || !r.ok) failed.push(orders.find((o) => o.id === orderId)?.invoiceNo || orderId);
      }
      if (failed.length) {
        toast.warning(`Load closed, but cancel request failed for: ${failed.join(", ")}. Please request it from the order.`);
      } else if (cancelRows.length) {
        toast.success(`${cancelRows.length} cancel request(s) sent to Cancel Requests.`);
      }

      toast.success("Load Reconciled & Closed Successfully!");
      clearReconcileTicks(id);
      try {
        localStorage.removeItem(reconcileStateKey(id));
      } catch {
        /* ignore */
      }
      router.push(`${basePath}/orders/loading/history`);
    } catch {
      toast.error("Failed to finalize reconciliation");
    } finally {
      setSubmitting(false);
    }
  };

  // Derived values
  const isCompleted = loadDetails?.status === "Completed";
  const isUserMissing = !currentUser?.id;

  // Consolidate returns
  const allReturns = useMemo(() => {
    const list: any[] = [];
    orders.forEach((o) => {
      if (o.returns) list.push(...o.returns);
    });
    return list;
  }, [orders]);
  const totalDispatchedValue = orders.reduce((sum, o) => sum + o.originalAmount, 0);
  const totalFinalValue = orders.reduce((sum, o) => sum + o.currentAmount, 0);
  const totalExpenses = loadExpenses.reduce((sum, e) => sum + e.amount, 0);
  const valueDiff = totalFinalValue - totalDispatchedValue;

  const pendingCount = Object.values(reconcileData).filter((s) => s.status === "Pending").length;
  const approvedCount = Object.values(reconcileData).filter((s) => s.status === "Approved").length;
  const processingCount = Object.values(reconcileData).filter((s) => s.status === "Processing").length;
  const checkingCount = Object.values(reconcileData).filter((s) => s.status === "Checking").length;
  const loadingCount = Object.values(reconcileData).filter((s) => s.status === "Loading").length;
  const deliveredCount = Object.values(reconcileData).filter((s) => s.status === "Delivered").length;
  const cancelRequestCount = Object.values(reconcileData).filter((s) => s.status === CANCEL_REQUEST).length;

  const deliveredValue = orders.reduce((sum, o) => {
    const s = reconcileData[o.id]?.status;
    return s === "Delivered" ? sum + o.currentAmount : sum;
  }, 0);


  if (loading) {
    return (
      <div className="space-y-6 pb-20">
        <div className="flex items-center gap-4">
          <div className="h-9 w-9 rounded-md bg-gray-100 animate-pulse" />
          <div className="space-y-2">
            <div className="h-6 w-56 bg-gray-100 rounded animate-pulse" />
            <div className="h-4 w-40 bg-gray-100 rounded animate-pulse" />
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-gray-100 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-96 bg-gray-100 rounded-lg animate-pulse" />
      </div>
    );
  }

  // ── Pieces of one invoice row, shared by the phone cards and the desktop table ──
  type ReconOrder = (typeof orders)[number];
  const rowInfo = (order: ReconOrder) => {
    const state = reconcileData[order.id] || {};
    const currentStatus = state.status || "Delivered";
    const diff = order.currentAmount - order.originalAmount;
    const isCancelled = currentStatus === "Cancelled";
    const autoTicked = !isCompleted && isAutoTicked(order.id);
    const ticked = isCompleted || autoTicked || ticks.isTicked(order.id);
    const change = !isCompleted && !ticked ? ticks.changeFor(order.id) : undefined;
    return { state, currentStatus, diff, isCancelled, autoTicked, ticked, change };
  };
  type RowInfo = ReturnType<typeof rowInfo>;

  const infoById = new Map(orders.map((o) => [o.id, rowInfo(o)]));
  const rowFilters: { key: typeof rowFilter; label: string; count: number; hide?: boolean }[] = [
    { key: "all", label: "All", count: orders.length },
    {
      key: "unchecked",
      label: "Not checked",
      count: orders.filter((o) => { const r = infoById.get(o.id)!; return !r.ticked && !r.isCancelled; }).length,
      hide: isCompleted,
    },
    { key: "changed", label: "Changed", count: orders.filter((o) => !!infoById.get(o.id)!.change).length, hide: isCompleted },
    { key: "returns", label: "Returns", count: orders.filter((o) => (o.returns?.length || 0) > 0).length },
    {
      key: "not_delivered",
      label: "Not delivered",
      count: orders.filter((o) => infoById.get(o.id)!.currentStatus !== "Delivered").length,
    },
  ];
  const searchText = rowSearch.trim().toLowerCase();
  const visibleOrders = orders.filter((o) => {
    const r = infoById.get(o.id)!;
    if (rowFilter === "unchecked" && (r.ticked || r.isCancelled)) return false;
    if (rowFilter === "changed" && !r.change) return false;
    if (rowFilter === "returns" && !(o.returns?.length)) return false;
    if (rowFilter === "not_delivered" && r.currentStatus === "Delivered") return false;
    if (!searchText) return true;
    return [o.invoiceNo, o.orderId, o.customer].some((t) => (t || "").toLowerCase().includes(searchText));
  });

  const checkPct = isCompleted ? 100 : tickable.length ? Math.round((tickedCount / tickable.length) * 100) : 100;
  const totalReturnsValue = allReturns.reduce((sum, r) => sum + r.totalValue, 0);
  const statusSegments = [
    { label: "Delivered", count: deliveredCount, bar: "bg-green-500" },
    { label: "Reschedule", count: loadingCount, bar: "bg-blue-500" },
    { label: "Cancel Request", count: cancelRequestCount, bar: "bg-rose-500" },
    { label: "Pending", count: pendingCount, bar: "bg-slate-400" },
    { label: "Approved", count: approvedCount, bar: "bg-purple-500" },
    { label: "Processing", count: processingCount, bar: "bg-indigo-500" },
    { label: "Checking", count: checkingCount, bar: "bg-cyan-500" },
  ].filter((x) => x.count > 0);

  const rowClass = (r: RowInfo, idx: number) =>
    r.isCancelled
      ? "bg-rose-50/40 opacity-70"
      : r.change
        ? "bg-amber-50 hover:bg-amber-100/60"
        : r.ticked && !isCompleted
          ? "bg-green-50/50"
          : idx % 2 === 0 ? "bg-white" : "bg-slate-50/50";

  const renderTick = (order: ReconOrder, r: RowInfo, extraClass?: string) => (
    <Checkbox
      aria-label={`Tick ${order.invoiceNo}`}
      disabled={isCompleted || r.isCancelled || r.autoTicked}
      title={r.autoTicked ? "Auto-ticked: going back to the store" : undefined}
      checked={r.ticked}
      onCheckedChange={(v) => ticks.setTicked(order.id, snapshotOf(order), v === true)}
      className={cn("data-[state=checked]:bg-green-600 data-[state=checked]:border-green-600", extraClass)}
    />
  );

  const renderChange = (change: RowInfo["change"]) =>
    change ? (
      <div className="mt-1 inline-flex flex-col gap-0.5 rounded border border-amber-300 bg-amber-100 px-1.5 py-1 text-[10px] font-medium text-amber-800">
        <span className="font-bold uppercase tracking-wide">Changed — re-check</span>
        {Math.abs(change.toAmount - change.fromAmount) > 0.005 && (
          <span className="font-mono">
            LKR {change.fromAmount.toLocaleString()} → {change.toAmount.toLocaleString()}
          </span>
        )}
        {change.edited && <span>Invoice items edited</span>}
        {change.returnsChanged && <span>Returns changed</span>}
      </div>
    ) : null;

  const renderDiff = (diff: number) => (
    <span className={cn("text-xs font-mono font-bold", diff > 0 ? "text-green-600" : "text-red-600")}>
      {diff > 0 ? "+" : ""}
      {money(diff)}
    </span>
  );

  const renderReturns = (order: ReconOrder) => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 text-xs border-orange-200 bg-orange-50/30 text-orange-850 hover:bg-orange-100 flex items-center gap-1">
          <Undo2 className="w-3 h-3 text-orange-600" />
          {order.returns!.length} Return{order.returns!.length !== 1 ? "s" : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] p-3" align="start">
        <div className="space-y-2">
          <h4 className="font-bold text-xs text-orange-800 uppercase tracking-wider flex items-center gap-1 border-b pb-1">
            <Undo2 className="w-3.5 h-3.5" /> Return Details
          </h4>
          <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
            {order.returns!.map((ret) => (
              <div key={ret.id} className="text-xs flex justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{ret.productName}</p>
                  <p className="text-[10px] text-muted-foreground font-mono">{ret.sku} · {ret.returnType}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold">{ret.quantity} unit{ret.quantity !== 1 ? "s" : ""}</p>
                  <p className="text-[10px] text-orange-600 font-bold">LKR {ret.totalValue.toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );

  const renderStatus = (order: ReconOrder, r: RowInfo) => {
    const { currentStatus, state } = r;
    if (isCompleted) {
      return (
        <span
          className={cn(
            "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
            currentStatus === "Pending" && "bg-gray-100 text-gray-600 border-gray-200",
            currentStatus === "Approved" && "bg-purple-100 text-purple-700 border-purple-200",
            currentStatus === "Processing" && "bg-indigo-100 text-indigo-700 border-indigo-200",
            currentStatus === "Checking" && "bg-cyan-100 text-cyan-700 border-cyan-200",
            currentStatus === "Loading" && "bg-blue-100 text-blue-700 border-blue-200",
            currentStatus === "Delivered" && "bg-green-100 text-green-700 border-green-200",
          )}
        >
          {currentStatus}
        </span>
      );
    }
    return (
      <div className="space-y-1">
        <Select
          value={currentStatus}
          onValueChange={(val) => {
            if (val === CANCEL_REQUEST) {
              setCancelDialog({ orderId: order.id, reason: state.cancelReason || "" });
              return;
            }
            updateOrderState(order.id, "status", val);
          }}
        >
          <SelectTrigger
            className={cn(
              "w-full h-8 text-xs font-medium border",
              currentStatus === "Pending" && "border-gray-200 bg-gray-50 text-gray-600",
              currentStatus === "Approved" && "border-purple-200 bg-purple-50 text-purple-700",
              currentStatus === "Processing" && "border-indigo-200 bg-indigo-50 text-indigo-700",
              currentStatus === "Checking" && "border-cyan-200 bg-cyan-50 text-cyan-700",
              currentStatus === "Loading" && "border-blue-200 bg-blue-50 text-blue-700",
              currentStatus === "Delivered" && "border-green-200 bg-green-50 text-green-700",
              currentStatus === CANCEL_REQUEST && "border-rose-200 bg-rose-50 text-rose-700",
            )}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Delivered">Delivered</SelectItem>
            {/* Back to Loading, deliver on a later load */}
            <SelectItem value="Loading">Reschedule</SelectItem>
            {/* Back to Loading + cancel request for approval */}
            <SelectItem value={CANCEL_REQUEST}>Cancel Request</SelectItem>
            {!["Delivered", "Loading", CANCEL_REQUEST].includes(currentStatus) && (
              <SelectItem value={currentStatus} disabled>
                {currentStatus}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        {currentStatus === CANCEL_REQUEST && (
          <button
            type="button"
            onClick={() => setCancelDialog({ orderId: order.id, reason: state.cancelReason || "" })}
            className="block w-full text-left text-[10px] text-rose-700 truncate hover:underline"
            title={state.cancelReason}
          >
            Reason: {state.cancelReason || "add reason"}
          </button>
        )}
      </div>
    );
  };

  const renderNotes = (order: ReconOrder, r: RowInfo) => (
    <Input
      disabled={isCompleted || r.isCancelled}
      placeholder="Add note..."
      value={r.state.notes || ""}
      onChange={(e) => updateOrderState(order.id, "notes", e.target.value)}
      className="h-8 text-xs bg-white border-slate-200 focus:border-slate-400 disabled:cursor-not-allowed"
    />
  );

  const renderEdit = (order: ReconOrder, r: RowInfo, extraClass?: string) => (
    <Button
      size="sm"
      variant="ghost"
      disabled={isCompleted || r.isCancelled}
      onClick={() => handleEditInvoice(order.invoiceId, order.returnNoteNumber)}
      className={cn("h-8 w-8 p-0 shrink-0 text-blue-600 hover:bg-blue-50 disabled:opacity-30", extraClass)}
      title={r.isCancelled ? "Order cancelled" : order.returnNoteNumber ? "Edit Return Note" : "Edit Invoice"}
    >
      <Edit3 className="w-3.5 h-3.5" />
    </Button>
  );

  return (
    <>
      <div className="space-y-4 sm:space-y-5 pb-24 min-w-0">

        {/* ── Page Header ── */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-none">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-xl"
                onClick={() => router.back()}
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight">Reconcile Delivery</h1>
                  {loadDetails?.loadId && (
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                      {loadDetails.loadId}
                    </span>
                  )}
                  {isCompleted ? (
                    <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100">
                      <CheckCircle2 className="w-3 h-3 mr-1" /> Completed
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-50">
                      In progress
                    </Badge>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  {loadDetails?.lorryNumber && (
                    <span className="inline-flex items-center gap-1 rounded-full border bg-slate-50 px-2 py-0.5 text-slate-700 font-medium">
                      <Truck className="w-3 h-3 text-slate-400" /> {loadDetails.lorryNumber}
                    </span>
                  )}
                  {loadDetails?.driverName && (
                    <span className="inline-flex items-center gap-1 rounded-full border bg-slate-50 px-2 py-0.5 text-slate-700">
                      <User className="w-3 h-3 text-slate-400" /> {loadDetails.driverName}
                      {loadDetails?.helperName ? <span className="text-slate-400">+ {loadDetails.helperName}</span> : null}
                    </span>
                  )}
                  {loadDetails?.loadingDate && (
                    <span className="inline-flex items-center gap-1 rounded-full border bg-slate-50 px-2 py-0.5 text-slate-700">
                      <CalendarDays className="w-3 h-3 text-slate-400" />
                      {new Date(loadDetails.loadingDate).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full border bg-slate-50 px-2 py-0.5 text-slate-700">
                    <ClipboardList className="w-3 h-3 text-slate-400" /> {orders.length} invoices
                  </span>
                  {currentUser ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-blue-700">
                      Reconciling as <strong>{currentUser.name}</strong>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-100 bg-red-50 px-2 py-0.5 text-red-700 font-medium">
                      <AlertCircle className="w-3 h-3" /> Not Logged In
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              <Button
                variant="outline"
                className="h-10 border-orange-200 text-orange-700 hover:bg-orange-50 w-full sm:w-auto"
                onClick={() => setUnloadOpen(true)}
              >
                <PackageOpen className="w-4 h-4 mr-2" /> Unloading Report
              </Button>
              <div className="hidden md:block">
                {isCompleted ? (
                  <Button
                    variant="outline"
                    disabled
                    className="h-10 bg-green-50 text-green-700 border-green-200 opacity-100"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" /> Load Completed
                  </Button>
                ) : (
                  <Button
                    className="h-10 bg-black hover:bg-gray-800 text-white shadow-none"
                    onClick={handleFinalize}
                    disabled={submitting || isUserMissing || !allTicked}
                    title={allTicked ? undefined : "Tick every invoice to enable"}
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Lock className="w-4 h-4 mr-2" />
                    )}
                    {allTicked
                      ? "Finalize & Close Load"
                      : `Tick all invoices (${tickable.length - tickedCount} left)`}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Auth Alert ── */}
        {isUserMissing && !isCompleted && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Session Required</AlertTitle>
            <AlertDescription>
              No valid session found. Please log out and log in again before reconciling.
            </AlertDescription>
          </Alert>
        )}

        {/* ── Summary: values + progress ── */}
        <div className="grid gap-3 lg:grid-cols-5">
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:col-span-3">
            <KpiCard
              label="Dispatched Value"
              value={`LKR ${money(totalDispatchedValue)}`}
              sub={`${orders.length} invoices loaded`}
              icon={Truck}
            />
            <KpiCard
              label="Final Order Value"
              value={`LKR ${money(totalFinalValue)}`}
              sub={
                Math.abs(valueDiff) > 0.005
                  ? `${valueDiff > 0 ? "+" : ""}${money(valueDiff)} since loading`
                  : "No change since loading"
              }
              subTone={valueDiff > 0.005 ? "up" : valueDiff < -0.005 ? "down" : undefined}
              icon={Package}
            />
            <KpiCard
              label="Load Expenses"
              value={`LKR ${money(totalExpenses)}`}
              sub={loadExpenses.length ? `${loadExpenses.length} entr${loadExpenses.length === 1 ? "y" : "ies"}` : "None added"}
              icon={TrendingDown}
            />
            <KpiCard
              label="Delivered Value"
              value={`LKR ${money(deliveredValue)}`}
              sub={`${deliveredCount} of ${orders.length} delivered`}
              icon={CheckCircle2}
              highlight
            />
          </div>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-none space-y-4">
            {/* Check progress */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Invoices checked</p>
                <p className="text-xs font-semibold text-slate-700 tabular-nums">
                  {isCompleted ? "Closed" : `${tickedCount} / ${tickable.length}`}
                  <span className="ml-1.5 text-slate-400">{checkPct}%</span>
                </p>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all", checkPct === 100 ? "bg-green-500" : "bg-amber-500")}
                  style={{ width: `${checkPct}%` }}
                />
              </div>
            </div>

            {/* Delivery status */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Delivery status</p>
              <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                {statusSegments.map((seg) => (
                  <div
                    key={seg.label}
                    className={cn("h-full first:rounded-l-full last:rounded-r-full", seg.bar)}
                    style={{ width: `${(seg.count / Math.max(orders.length, 1)) * 100}%` }}
                    title={`${seg.label}: ${seg.count}`}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {statusSegments.map((seg) => (
                  <span key={seg.label} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                    <span className={cn("h-2 w-2 rounded-full", seg.bar)} />
                    {seg.label} <strong className="text-slate-900 tabular-nums">{seg.count}</strong>
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t pt-3 text-xs">
              <div>
                <p className="text-slate-500">Returns value</p>
                <p className="font-mono font-bold text-orange-600 tabular-nums">LKR {money(totalReturnsValue)}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">Delivered less expenses</p>
                <p className="font-mono font-bold text-slate-900 tabular-nums">LKR {money(deliveredValue - totalExpenses)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Main Two-Column Layout ── */}
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">

          {/* Left: Expenses & Returns Summary */}
          {/* Scrolls with the page: no inner scrollbar, cards never slide under each other */}
          <div className="lg:col-span-1 space-y-4 min-w-0">
            <Card className="border-slate-200 shadow-none">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base">Load Expenses</CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Fuel, meals &amp; miscellaneous
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsExpenseDialogOpen(true)}
                  disabled={isCompleted}
                  className="shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add
                </Button>
              </CardHeader>
              <CardContent>
                {loadExpenses.length === 0 ? (
                  <div className="flex items-center gap-3 rounded-lg border border-dashed bg-slate-50/60 px-3 py-3">
                    <Receipt className="w-5 h-5 text-muted-foreground/50 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-600">No expenses yet</p>
                      <p className="text-xs text-muted-foreground">Add fuel, tolls, meals, etc.</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {loadExpenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="flex items-center gap-2 p-2.5 rounded-lg border bg-white hover:bg-slate-50 transition-colors group"
                      >
                        <div className="p-1.5 bg-red-50 text-red-600 rounded-md shrink-0">
                          <Receipt className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold">{exp.category}</p>
                          <p
                            className="text-xs text-muted-foreground truncate"
                            title={exp.description}
                          >
                            {exp.description || "—"}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-sm font-bold">
                            {money(exp.amount)}
                          </span>
                          {!isCompleted && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-red-600 transition-opacity"
                              onClick={() => setExpenseToDelete(exp.id)}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}

                    <Separator className="my-2" />
                    <div className="flex justify-between items-center px-1">
                      <span className="text-sm font-semibold">Total</span>
                      <span className="font-mono text-sm font-bold text-red-600">
                        LKR {money(totalExpenses)}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Lorry Returns: one block per shop, Good / Damage per item */}
            {allReturns.length > 0 && (() => {
              const returnOrders = orders.filter((o) => o.returns && o.returns.length > 0);
              const conditionOf = (ret: ReconcileReturnItem) =>
                ret.actualCondition || (ret.returnType === "Good" ? "Good" : "Damage");
              const goodCount = allReturns.filter((r) => conditionOf(r) === "Good").length;
              const damageCount = allReturns.length - goodCount;
              return (
                <Card className="overflow-hidden gap-0 py-0 border-slate-200 shadow-none">
                  <button
                    type="button"
                    onClick={() => setReturnsOpen((v) => !v)}
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="rounded-lg bg-orange-50 p-2 shrink-0">
                      <Undo2 className="w-4 h-4 text-orange-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">Lorry Returns</p>
                      <p className="text-xs text-muted-foreground">
                        {returnOrders.length} shop{returnOrders.length !== 1 ? "s" : ""} · {allReturns.length} item
                        {allReturns.length !== 1 ? "s" : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-orange-600 tabular-nums">
                        {money(totalReturnsValue)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        <span className="text-green-700 font-semibold">{goodCount} good</span> ·{" "}
                        <span className="text-red-600 font-semibold">{damageCount} damage</span>
                      </p>
                    </div>
                    <ChevronDown
                      className={cn("w-4 h-4 text-slate-400 shrink-0 transition-transform", returnsOpen && "rotate-180")}
                    />
                  </button>

                  {returnsOpen && (
                    <div className="border-t">
                      {!isCompleted && (
                        <p className="px-4 pt-2.5 text-[11px] text-muted-foreground">
                          Set each item to Good or Damage before closing the load.
                        </p>
                      )}
                      <div className="divide-y">
                        {returnOrders.map((o) => (
                          <div key={o.id} className="px-4 py-3">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 truncate" title={o.customer}>
                                {o.customer}
                              </p>
                              <span className="font-mono text-xs font-bold text-slate-700 tabular-nums shrink-0">
                                {money(o.returns!.reduce((sum, r) => sum + r.totalValue, 0))}
                              </span>
                            </div>
                            <p className="font-mono text-[10px] text-muted-foreground">{o.invoiceNo}</p>

                            <div className="mt-2 space-y-1.5">
                              {o.returns!.map((ret) => {
                                const isGood = conditionOf(ret) === "Good";
                                return (
                                  <div
                                    key={ret.id}
                                    className={cn(
                                      "flex items-center gap-2 rounded-lg border px-2.5 py-2",
                                      isGood ? "border-green-100 bg-green-50/40" : "border-red-100 bg-red-50/40"
                                    )}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-medium text-slate-800 truncate" title={ret.productName}>
                                        {ret.productName}
                                      </p>
                                      <p className="text-[10px] text-muted-foreground font-mono">
                                        {ret.sku} · {ret.quantity} Pcs · {money(ret.totalValue)}
                                        {ret.returnType === "Exchange" && (
                                          <span className="ml-1.5 rounded bg-blue-50 px-1 font-sans font-bold text-blue-700">
                                            Exchange
                                          </span>
                                        )}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 rounded-md border border-slate-200 bg-white p-0.5">
                                      <button
                                        type="button"
                                        disabled={isCompleted}
                                        onClick={() => !isGood && handleSetReturnCondition(ret, "Good")}
                                        className={cn(
                                          "h-6 rounded px-2 text-[10px] font-semibold transition-colors disabled:cursor-not-allowed",
                                          isGood ? "bg-green-600 text-white" : "text-slate-500 hover:bg-green-50 hover:text-green-700"
                                        )}
                                        title="Mark as good stock"
                                      >
                                        Good
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isCompleted}
                                        onClick={() => isGood && handleSetReturnCondition(ret, "Damage")}
                                        className={cn(
                                          "h-6 rounded px-2 text-[10px] font-semibold transition-colors disabled:cursor-not-allowed",
                                          !isGood ? "bg-red-600 text-white" : "text-slate-500 hover:bg-red-50 hover:text-red-700"
                                        )}
                                        title="Mark as damaged"
                                      >
                                        Damage
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })()}
            {/* Pay to lorry: just mark collected / not collected (payment entered later) */}
            <PayToLorryReconcilePanel
              loadId={id}
              promises={loadDetails?.payToLorryPromises || []}
              isCompleted={isCompleted}
              onChanged={refreshPromises}
            />
          </div>

          {/* Right: Order Table */}
          <div className="lg:col-span-2 min-w-0 space-y-4 sm:space-y-5">
            <Card className="border-slate-200 shadow-none">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div>
                    <CardTitle>Order Reconciliation</CardTitle>
                    <CardDescription>
                      {isCompleted
                        ? "This load has been closed. Records are locked."
                        : "Check each invoice and tick it. All invoices must be ticked before closing the load."}
                    </CardDescription>
                  </div>
                  {!isCompleted && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0",
                        allTicked
                          ? "bg-green-50 text-green-700 border-green-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      )}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {tickedCount} / {tickable.length} checked
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {rowFilters
                      .filter((f) => !f.hide)
                      .map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setRowFilter(f.key)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                            rowFilter === f.key
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          )}
                        >
                          {f.label}
                          <span
                            className={cn(
                              "rounded-full px-1.5 text-[10px] tabular-nums",
                              rowFilter === f.key ? "bg-white/20" : "bg-slate-100 text-slate-500"
                            )}
                          >
                            {f.count}
                          </span>
                        </button>
                      ))}
                  </div>
                  <div className="relative sm:ml-auto sm:w-60">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={rowSearch}
                      onChange={(e) => setRowSearch(e.target.value)}
                      placeholder="Search invoice or customer"
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {/* Phones & tablets: one card per invoice */}
                <div className="lg:hidden divide-y border-t">
                  {visibleOrders.length === 0 && (
                    <p className="py-10 text-center text-sm text-muted-foreground">No invoices match this filter.</p>
                  )}
                  {visibleOrders.map((order, idx) => {
                    const r = rowInfo(order);
                    return (
                      <div key={order.id} className={cn("p-3 space-y-2.5 transition-colors", rowClass(r, idx))}>
                        <div className="flex items-start gap-3">
                          <div className="pt-0.5">{renderTick(order, r, "h-5 w-5")}</div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-bold font-mono tracking-wide break-all">{order.invoiceNo}</div>
                                <div className="text-xs text-muted-foreground">{order.orderId}</div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono text-sm font-bold tabular-nums">LKR {money(order.currentAmount)}</div>
                                {r.diff !== 0 && renderDiff(r.diff)}
                              </div>
                            </div>
                            <p className="text-sm mt-1 break-words">{order.customer}</p>
                            {renderChange(r.change)}
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">{renderStatus(order, r)}</div>
                          {order.returns && order.returns.length > 0 && <div className="shrink-0">{renderReturns(order)}</div>}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">{renderNotes(order, r)}</div>
                          {renderEdit(order, r, "h-9 w-9 border border-blue-100")}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop: table */}
                <div className="hidden lg:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50 hover:bg-slate-50 [&>th]:text-[11px] [&>th]:font-semibold [&>th]:uppercase [&>th]:tracking-wide [&>th]:text-slate-500">
                        <TableHead className="pl-4 w-10">
                          <Checkbox
                            aria-label="Tick all invoices"
                            disabled={isCompleted || tickable.length === 0}
                            checked={isCompleted || allTicked}
                            onCheckedChange={(v) =>
                              ticks.setAll(
                                tickable.map((o) => ({ id: o.id, snapshot: snapshotOf(o) })),
                                v === true
                              )
                            }
                            className="data-[state=checked]:bg-green-600 data-[state=checked]:border-green-600"
                          />
                        </TableHead>
                        <TableHead className="min-w-[110px]">Invoice</TableHead>
                        <TableHead className="min-w-[170px]">Customer</TableHead>
                        <TableHead className="min-w-[100px]">Returns</TableHead>
                        <TableHead className="min-w-[150px]">Delivery Status</TableHead>
                        <TableHead className="text-right min-w-[90px]">Amount (LKR)</TableHead>
                        <TableHead className="text-right w-[90px]">Diff</TableHead>
                        <TableHead className="min-w-[130px]">Notes</TableHead>
                        <TableHead className="text-center w-12">Edit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleOrders.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                            No invoices match this filter.
                          </TableCell>
                        </TableRow>
                      )}
                      {visibleOrders.map((order, idx) => {
                        const r = rowInfo(order);
                        return (
                          <TableRow key={order.id} className={cn("transition-colors", rowClass(r, idx))}>
                            <TableCell className="pl-4 align-top pt-4">{renderTick(order, r)}</TableCell>
                            <TableCell>
                              <div className="text-sm font-bold font-mono tracking-wide">{order.invoiceNo}</div>
                              <div className="text-xs text-muted-foreground mt-0.5">{order.orderId}</div>
                              {renderChange(r.change)}
                            </TableCell>
                            <TableCell>
                              <span className="text-sm font-medium text-slate-800 block max-w-[240px] truncate" title={order.customer}>
                                {order.customer}
                              </span>
                            </TableCell>
                            <TableCell>
                              {order.returns && order.returns.length > 0 ? (
                                renderReturns(order)
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                            <TableCell>{renderStatus(order, r)}</TableCell>
                            <TableCell className="text-right">
                              <span className="font-mono text-sm font-bold tabular-nums">{money(order.currentAmount)}</span>
                            </TableCell>
                            <TableCell className="text-right">
                              {r.diff !== 0 ? renderDiff(r.diff) : <span className="text-muted-foreground text-sm">—</span>}
                            </TableCell>
                            <TableCell>{renderNotes(order, r)}</TableCell>
                            <TableCell className="text-center">{renderEdit(order, r)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* ── Sticky Mobile Footer ── */}
      {!isCompleted && (
        <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white border-t shadow-lg px-4 py-3">
          <Button
            size="lg"
            className="w-full bg-black hover:bg-gray-800 text-white"
            onClick={handleFinalize}
            disabled={submitting || isUserMissing || !allTicked}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Lock className="w-4 h-4 mr-2" />
            )}
            {allTicked
              ? "Finalize & Close Load"
              : `Tick all invoices (${tickable.length - tickedCount} left)`}
          </Button>
        </div>
      )}

      {/* ── Cancel Request reason ── */}
      <Dialog open={!!cancelDialog} onOpenChange={(o) => !o && setCancelDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Request</DialogTitle>
            <DialogDescription>
              {orders.find((o) => o.id === cancelDialog?.orderId)?.invoiceNo} goes back to Loading and a cancel
              request is sent to Orders → Cancel Requests when you close the load.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            autoFocus
            placeholder="Reason (e.g. shop closed, customer refused the goods)"
            value={cancelDialog?.reason || ""}
            onChange={(e) => setCancelDialog((d) => (d ? { ...d, reason: e.target.value } : d))}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialog(null)}>
              Back
            </Button>
            <Button
              className="bg-rose-600 hover:bg-rose-700 text-white"
              disabled={!cancelDialog?.reason.trim()}
              onClick={() => {
                if (!cancelDialog) return;
                updateOrderState(cancelDialog.orderId, "cancelReason", cancelDialog.reason.trim());
                updateOrderState(cancelDialog.orderId, "status", CANCEL_REQUEST);
                setCancelDialog(null);
              }}
            >
              Set Cancel Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Unloading Report ── */}
      <UnloadingReportDialog
        open={unloadOpen}
        onOpenChange={setUnloadOpen}
        loadId={id}
        statuses={unloadStatuses}
        cancelReasons={unloadCancelReasons}
        returns={unloadReturns}
      />

      {/* ── Expense Add Dialog ── */}
      <ExpenseFormDialog
        open={isExpenseDialogOpen}
        onOpenChange={setIsExpenseDialogOpen}
        onSubmit={handleSubmitExpense}
        isLoadLocked={true}
        initialData={
          {
            description: "",
            amount: 0,
            category: "Fuel",
            expenseDate: new Date().toISOString().split("T")[0],
            paymentMethod: "Cash",
            referenceNo: "",
            loadId: id,
          } as any
        }
      />

      {/* ── Delete Expense Confirm ── */}
      <AlertDialog
        open={!!expenseToDelete}
        onOpenChange={(open) => !open && setExpenseToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Expense</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this expense from the load? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={confirmDeleteExpense}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

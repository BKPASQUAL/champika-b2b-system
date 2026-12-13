"use client";

import Link from "next/link";
import React, { useState, useEffect, use } from "react";
import { useOrderLock } from "@/hooks/useOrderLock";
import { useRouter } from "next/navigation";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import {
  ArrowLeft,
  ClipboardCheck,
  Loader2,
  MapPin,
  Phone,
  ImageIcon,
  Calendar,
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  Package,
  ShieldCheck,
  Edit,
  Save,
  X,
  Trash2,
  FileText,
  XCircle,
  Undo2,
  PackagePlus,
  UserRound,
  ReceiptText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { PayToLorryOrderNotice } from "@/components/PayToLorryOrderNotice";
import { CustomerDueInvoicesCard } from "@/components/CustomerDueInvoicesCard";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ItemChangesCard,
  RemoveItemDialog,
  buildRestore,
  type ItemChange,
} from "@/app/dashboard/office/distribution/orders/_components/ItemChanges";
import {
  AddItemDialog,
  type NewOrderItem,
} from "@/app/dashboard/office/distribution/orders/_components/AddItemDialog";
import {
  EditItemDialog,
  type EditedItemValues,
} from "@/app/dashboard/office/distribution/orders/_components/EditItemDialog";
import { SerialNumberEntry, SerialEntry } from "@/components/orders/SerialNumberEntry";
import { useOrderPortal } from "@/app/dashboard/office/distribution/orders/_components/useOrderPortal";

interface OrderItem {
  id: string;
  productId: string;
  sku: string;
  name: string;
  unit: string;
  image: string | null;
  price: number;
  mrp?: number;
  qty: number;
  free: number;
  discountPercent?: number;
  discountAmount?: number;
  total: number;
  trackSerial?: boolean;
  serials?: SerialEntry[];
}

// Items that need serial numbers are only verified once every unit has one
const serialsOk = (item: OrderItem) =>
  !item.trackSerial || (item.serials?.length || 0) === item.qty + item.free;

export default function CheckOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { basePath } = useOrderPortal();

  useOrderLock(id);

  const [order, setOrder] = useState<any>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [lastCheckedInvoice, setLastCheckedInvoice] = useState<string | null>(null);

  // --- User State ---
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("currentUser");
      if (stored) {
        try {
          setCurrentUser(JSON.parse(stored));
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, []);

  useEffect(() => {
    setLastCheckedInvoice(localStorage.getItem("checking_last_invoice"));
  }, []);

  // --- Edit Mode State ---
  const [isEditing, setIsEditing] = useState(false);
  const [deletedItemIds, setDeletedItemIds] = useState<string[]>([]);
  // Row whose qty box gets focus when editing is started from its pencil icon
  const [editFocusId, setEditFocusId] = useState<string | null>(null);
  // Item / return waiting for "Are you sure?" before it is removed
  const [removeTarget, setRemoveTarget] = useState<
    { kind: "item" | "return"; id: string; name: string } | null
  >(null);
  const [showAddItem, setShowAddItem] = useState(false);
  const [editItem, setEditItem] = useState<OrderItem | null>(null);

  // State to track checked items for QC
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  // --- Returns State & QC ---
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [deletedReturnIds, setDeletedReturnIds] = useState<string[]>([]);
  const [checkedReturnItems, setCheckedReturnItems] = useState<Record<string, boolean>>({});

  // --- Dialog States ---
  const [isConfirmOpen, setIsConfirmOpen] = useState(false); // For "Pass QC"
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState(false); // For "Save Changes"

  const [confirmContent, setConfirmContent] = useState({
    title: "",
    description: "",
  });

  // --- Cancellation Request State ---
  const [showCancelRequestDialog, setShowCancelRequestDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  // silent: refresh in the background after a save (no full-page spinner)
  const fetchOrder = async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) setLoading(true);
      const res = await fetch(`/api/orders/${id}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load order");
      const data = await res.json();
      setOrder(data);
      setItems(data.items);
      setReturnsList(data.returns || []);
    } catch (error) {
      toast.error("Could not fetch order data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
  }, [id]);

  // --- QC Logic (Checkboxes) ---
  const toggleItemCheck = (itemId: string) => {
    if (isEditing) return; // Disable checking while editing
    const item = items.find((i) => i.id === itemId);
    if (item && !checkedItems[itemId] && !serialsOk(item)) {
      toast.error(`Enter all serial numbers for ${item.name} first`);
      return;
    }
    setCheckedItems((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const toggleSelectAll = () => {
    if (isEditing) return;
    if (areAllItemsChecked) {
      setCheckedItems({});
    } else {
      const allChecked: Record<string, boolean> = {};
      items.forEach((item) => {
        if (serialsOk(item)) allChecked[item.id] = true;
      });
      setCheckedItems(allChecked);
      if (items.some((i) => !serialsOk(i))) {
        toast.warning("Items still missing serial numbers were not ticked");
      }
    }
  };

  // --- Editing Logic ---
  const handleItemChange = (
    itemId: string,
    field: "qty" | "free" | "discountPercent",
    value: string
  ) => {
    const numValue =
      field === "discountPercent"
        ? Math.min(100, Math.max(0, parseFloat(value) || 0))
        : Math.max(0, parseInt(value) || 0);

    setItems((prevItems) =>
      prevItems.map((item) => {
        if (item.id === itemId) {
          const updatedItem = { ...item, [field]: numValue };
          // Recalculate total
          // Line total = gross less the item discount %
          const gross = updatedItem.price * updatedItem.qty;
          const disc = (gross * (updatedItem.discountPercent || 0)) / 100;
          updatedItem.discountAmount = disc;
          updatedItem.total = gross - disc;
          return updatedItem;
        }
        return item;
      })
    );
  };

  // Serial added / removed: update the item and tick it once all serials are in
  const handleSerialsChange = (itemId: string, serials: SerialEntry[]) => {
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, serials } : i)));
    const item = items.find((i) => i.id === itemId);
    if (item) {
      setCheckedItems((c) => ({ ...c, [itemId]: serialsOk({ ...item, serials }) }));
    }
  };

  const handleRemoveItem = (itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    setDeletedItemIds((prev) => [...prev, itemId]);
    const newChecked = { ...checkedItems };
    delete newChecked[itemId];
    setCheckedItems(newChecked);
    toast.info("Item removed. Save changes to apply.");
  };

  // --- Returns Handlers & QC ---
  const toggleReturnItemCheck = (returnId: string) => {
    if (isEditing) return;
    setCheckedReturnItems((prev) => ({
      ...prev,
      [returnId]: !prev[returnId],
    }));
  };

  const areAllReturnItemsChecked =
    returnsList.length > 0 &&
    returnsList.every((ret) => checkedReturnItems[ret.id]);

  const toggleSelectAllReturns = () => {
    if (isEditing) return;
    if (areAllReturnItemsChecked) {
      setCheckedReturnItems({});
    } else {
      const allChecked: Record<string, boolean> = {};
      returnsList.forEach((ret) => {
        allChecked[ret.id] = true;
      });
      setCheckedReturnItems(allChecked);
    }
  };

  const handleReturnItemChange = (returnId: string, value: string) => {
    const numValue = Math.max(1, parseInt(value) || 1);
    setReturnsList((prev) =>
      prev.map((ret) => (ret.id === returnId ? { ...ret, quantity: numValue } : ret))
    );
  };

  const handleRemoveReturnItem = (returnId: string) => {
    setReturnsList((prev) => prev.filter((r) => r.id !== returnId));
    setDeletedReturnIds((prev) => [...prev, returnId]);
    const newChecked = { ...checkedReturnItems };
    delete newChecked[returnId];
    setCheckedReturnItems(newChecked);
    toast.info("Return item removed. Save changes to apply.");
  };

  const startEditing = (focusItemId?: string) => {
    setEditFocusId(focusItemId || null);
    setIsEditing(true);
  };

  const requestRemoveItem = (item: OrderItem) => {
    if (items.length <= 1) {
      toast.error("An order needs at least one item. Use Request Cancellation instead.");
      return;
    }
    setRemoveTarget({ kind: "item", id: item.id, name: item.name });
  };

  // Confirmed in the popup. In edit mode the removal waits for Save Changes;
  // from the normal table it is saved straight away.
  const confirmRemove = () => {
    const target = removeTarget;
    setRemoveTarget(null);
    if (!target) return;

    if (isEditing) {
      if (target.kind === "item") handleRemoveItem(target.id);
      else handleRemoveReturnItem(target.id);
      return;
    }

    // Drop the tick of the removed row so the progress count stays right
    const untick = (prev: Record<string, boolean>) => {
      const next = { ...prev };
      delete next[target.id];
      return next;
    };
    if (target.kind === "item") setCheckedItems(untick);
    else setCheckedReturnItems(untick);

    if (target.kind === "item") {
      saveOrderChanges({
        items: items.filter((i) => i.id !== target.id),
        deletedItemIds: [...deletedItemIds, target.id],
        returnsList,
        deletedReturnIds,
      });
    } else {
      saveOrderChanges({
        items,
        deletedItemIds,
        returnsList: returnsList.filter((r) => r.id !== target.id),
        deletedReturnIds: [...deletedReturnIds, target.id],
      });
    }
  };

  // Restore one row of the Changed / Removed Items table
  const restoreChange = (c: ItemChange) => {
    if (isEditing) {
      toast.warning("Please save or cancel your changes first.");
      return;
    }
    if (!c.productId) {
      toast.error("This product could not be found, so it can't be restored.");
      return;
    }
    const r = buildRestore(c, items, returnsList, deletedItemIds);
    if (!r) {
      toast.error("This item is no longer in the order.");
      return;
    }
    if (r.items.length + r.newItems.length === 0) {
      toast.error("An order needs at least one item. Use Request Cancellation instead.");
      return;
    }
    saveOrderChanges({
      ...r,
      deletedReturnIds,
      restoreOf: { historyId: c.historyId, index: c.index },
      successMessage:
        c.type === "added"
          ? `${c.productName} taken out of the order`
          : `${c.productName} restored`,
    });
  };

  // New product from the Add Item popup: saved straight away
  // Pen icon: edit one item (qty / free / unit price / discount) in a popup, saved straight away
  const handleEditItemSave = (itemId: string, v: EditedItemValues) => {
    const target = items.find((i) => i.id === itemId);
    setEditItem(null);
    saveOrderChanges({
      items: items.map((i) => (i.id === itemId ? { ...i, ...v } : i)),
      deletedItemIds,
      returnsList,
      deletedReturnIds,
      successMessage: `${target?.name || "Item"} updated`,
    });
  };

  const handleAddItem = (ni: NewOrderItem) => {
    setShowAddItem(false);
    saveOrderChanges({
      items,
      deletedItemIds,
      returnsList,
      deletedReturnIds,
      newItems: [ni],
      successMessage: `${ni.name} added to the order`,
    });
  };

  const saveOrderChanges = async (override?: {
    items: OrderItem[];
    deletedItemIds: string[];
    returnsList: any[];
    deletedReturnIds: string[];
    newItems?: any[];
    restoreOf?: { historyId: string; index: number };
    successMessage?: string;
  }) => {
    setProcessing(true);
    setIsSaveConfirmOpen(false);

    const saveNewItems = override?.newItems ?? [];
    const saveItems = override?.items ?? items;
    const saveDeletedItemIds = override?.deletedItemIds ?? deletedItemIds;
    const saveReturns = override?.returnsList ?? returnsList;
    const saveDeletedReturnIds = override?.deletedReturnIds ?? deletedReturnIds;

    // Show the change at once (remove / qty / restore); the server answer confirms it
    if (override) {
      setItems(saveItems);
      setReturnsList(saveReturns);
    }

    // Recalculate Grand Total (minus non-exchange returns)
    const returnsDeduction = (saveReturns || []).reduce(
      (sum, r) => {
        const rType = r.return_type || r.returnType || "Exchange";
        if (rType === "Exchange") return sum;
        return sum + (Number(r.quantity) || 0) * (Number(r.price || r.products?.selling_price || r.sellingPrice || 0));
      },
      0
    );
    const subtotal = [...(saveItems || []), ...saveNewItems].reduce(
      (acc, item) => acc + (item.total || 0),
      0
    );
    const newTotalAmount = Math.max(0, subtotal - returnsDeduction);

    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_items",
          items: saveItems,
          deletedItemIds: saveDeletedItemIds,
          returnsList: saveReturns,
          deletedReturnIds: saveDeletedReturnIds,
          newItems: saveNewItems,
          restoreOf: override?.restoreOf,
          totalAmount: newTotalAmount,
          userId: user?.id || currentUser?.id,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update order");
      }

      toast.success(
        override?.successMessage ||
          (override ? "Item removed from the order" : "Order Updated Successfully!")
      );
      setIsEditing(false);
      setDeletedItemIds([]);
      setDeletedReturnIds([]);
      fetchOrder({ silent: true });
    } catch (error: any) {
      toast.error(error.message || "Failed to save changes");
      fetchOrder({ silent: true }); // undo the on-screen change
    } finally {
      setProcessing(false);
    }
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setDeletedItemIds([]);
    setDeletedReturnIds([]);
    fetchOrder({ silent: true });
  };

  // --- Calculations ---
  const totalItems = items.length + returnsList.length;
  const checkedCount =
    items.filter((i) => checkedItems[i.id] && serialsOk(i)).length +
    Object.values(checkedReturnItems).filter(Boolean).length;
  const progressPercentage =
    totalItems > 0 ? (checkedCount / totalItems) * 100 : 0;
  const areAllItemsChecked = totalItems > 0 && checkedCount === totalItems;
  const totalQuantity = items.reduce((acc, i) => acc + i.qty + i.free, 0);

  // --- Status Update Logic ---
  const handleCompleteChecking = () => {
    if (isEditing) {
      toast.warning("Please save or cancel your changes first.");
      return;
    }

    if (!areAllItemsChecked) {
      toast.error(`Please verify all items first. ${checkedCount}/${totalItems} checked.`);
      return;
    }

    setConfirmContent({
      title: "Pass Quality Control",
      description:
        "Are you sure you want to mark this order as Verified and move it to the Loading stage?",
    });
    setIsConfirmOpen(true);
  };

  const confirmStatusUpdate = async () => {
    setIsConfirmOpen(false);
    setProcessing(true);

    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Loading", userId: user?.id || currentUser?.id }),
      });

      if (!res.ok) throw new Error("Failed to update order");

      if (order?.invoiceNo) {
        localStorage.setItem("checking_last_invoice", order.invoiceNo);
      }
      toast.success("QC Passed! Order moved to Loading.");
      router.push(`${basePath}/orders/checking`);
    } catch (error) {
      toast.error("Something went wrong");
    } finally {
      setProcessing(false);
    }
  };

  const cancelRequestReason = order?.notes
    ? order.notes.match(/\[CANCEL_REQUEST:\s*(.*?)\]/)?.[1]
    : null;
  const isCancelPending = !!cancelRequestReason;

  const handleRequestCancel = async () => {
    if (!cancelReason.trim()) {
      toast.error("Please provide a reason for cancellation");
      return;
    }
    setProcessing(true);
    try {
      const user = getUserBusinessContext();
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_cancel",
          reason: cancelReason,
          userId: user?.id || currentUser?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to request cancellation");

      toast.success("Cancellation request submitted successfully");
      setShowCancelRequestDialog(false);
      setCancelReason("");
      fetchOrder({ silent: true });
    } catch (error: any) {
      toast.error(error.message || "Failed to request cancellation");
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!order) return null;

  return (
    <div className="pb-24 lg:pb-0">
      {/* --- Header Section --- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b pb-3">
        <div className="flex items-start gap-2 sm:gap-3 min-w-0">
          <Button variant="ghost" size="icon" className="shrink-0 -ml-2 sm:ml-0" onClick={() => router.back()}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight leading-tight">
              Checking Order
            </h1>
            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
              <span className="flex items-center gap-1 font-mono font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded text-xs sm:text-sm">
                <FileText className="h-3.5 w-3.5" />
                {order.invoiceNo || "N/A"}
              </span>
              {lastCheckedInvoice && lastCheckedInvoice !== order.invoiceNo && (
                <span className="flex items-center gap-1.5 text-[11px] sm:text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-medium">
                  <CheckCircle2 className="h-3 w-3" />
                  Last checked: <span className="font-mono font-bold">{lastCheckedInvoice}</span>
                </span>
              )}
            </div>
          </div>

          {/* Phone / tablet actions: icon buttons beside the title */}
          <div className="flex items-center gap-1.5 shrink-0 lg:hidden">
            {!isCancelPending && (
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 hover:text-orange-800"
                onClick={() => setShowCancelRequestDialog(true)}
                disabled={processing}
                title="Request Cancellation"
              >
                <XCircle className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Desktop actions & stats */}
        <div className="flex items-center gap-2 min-w-0">
          {!isCancelPending && (
            <Button
              variant="outline"
              size="sm"
              className="hidden lg:inline-flex shrink-0 bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 hover:text-orange-800"
              onClick={() => setShowCancelRequestDialog(true)}
              disabled={processing}
            >
              <XCircle className="w-4 h-4 mr-2" />
              Request Cancellation
            </Button>
          )}
          <div className="grid grid-cols-[auto_1fr_auto] sm:grid-cols-4 gap-3 sm:gap-4 bg-purple-50/70 px-3 py-2 sm:p-3 rounded-lg border border-purple-100 flex-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0 hidden sm:flex">
              <div className="hidden sm:flex p-1.5 bg-white rounded-md border border-purple-100 shadow-sm text-purple-600 shrink-0">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] sm:text-xs text-purple-700/70 uppercase tracking-wide">Invoice</span>
                <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate">{order.invoiceNo || "N/A"}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex p-1.5 bg-white rounded-md border border-purple-100 shadow-sm text-purple-600 shrink-0">
                <Calendar className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] sm:text-xs text-purple-700/70 uppercase tracking-wide">Date</span>
                <span className="font-semibold text-xs sm:text-sm text-slate-900 whitespace-nowrap">{new Date(order.date).toLocaleDateString()}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex p-1.5 bg-white rounded-md border border-purple-100 shadow-sm text-purple-600 shrink-0">
                <Briefcase className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] sm:text-xs text-purple-700/70 uppercase tracking-wide">Rep</span>
                <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate">{order.salesRep}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex p-1.5 bg-white rounded-md border border-purple-100 shadow-sm text-purple-600 shrink-0">
                <Package className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] sm:text-xs text-purple-700/70 uppercase tracking-wide">Qty</span>
                <span className="font-bold text-base sm:text-lg leading-none text-primary">{totalQuantity}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isCancelPending && (
        <div className="mt-4 flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg p-4 text-amber-800 shadow-sm">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" />
          <div>
            <h4 className="font-semibold text-amber-900">Cancellation request pending Admin approval</h4>
            <p className="text-sm text-amber-800 mt-1">
              <strong>Reason:</strong> {cancelRequestReason}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3 mt-4 sm:mt-6">
        {/* --- LEFT COLUMN: QC Checklist --- */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          <Card className="gap-3 py-4 sm:gap-6 sm:py-6">
            <CardHeader className="px-4 pb-2 sm:px-6 sm:pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardCheck className="w-5 h-5 text-purple-600" />
                    QC Checklist
                  </CardTitle>
                  <CardDescription>
                    {isEditing
                      ? "Correct item quantities or remove items."
                      : "Verify items against the packing list."}
                  </CardDescription>
                </div>

                {/* Actions: Edit / Save / Progress */}
                <div className="flex flex-wrap items-center gap-2">
                  {isEditing ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={cancelEditing}
                        disabled={processing}
                      >
                        <X className="w-4 h-4 mr-2" /> Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setIsSaveConfirmOpen(true)}
                        disabled={processing}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        {processing ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4 mr-2" />
                        )}
                        Save Changes
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAddItem(true)}
                        disabled={processing}
                        className="border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800"
                      >
                        <PackagePlus className="w-4 h-4 sm:mr-2" />
                        <span className="hidden sm:inline">Add Item</span>
                      </Button>
                      {/* Progress Bar */}
                      <div className="flex min-w-[96px] flex-1 flex-col gap-1 sm:ml-4 sm:w-[120px] sm:flex-none">
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                          <div
                            className="h-full bg-purple-600 transition-all duration-500 ease-out"
                            style={{ width: `${progressPercentage}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-center text-muted-foreground">
                          {checkedCount} / {totalItems} Verified
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile: item cards */}
              <div className="divide-y border-t md:hidden">
                {!isEditing && items.length > 0 && (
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
                    className="flex w-full cursor-pointer items-center gap-3 bg-slate-50/70 px-3 py-2 text-left text-xs font-medium text-slate-600"
                  >
                    <Checkbox
                      checked={areAllItemsChecked}
                      tabIndex={-1}
                      className={cn(
                        "pointer-events-none h-5 w-5 border-2",
                        areAllItemsChecked ? "border-purple-600 bg-purple-600" : "border-slate-400"
                      )}
                    />
                    {areAllItemsChecked ? "All items verified" : "Select all items"}
                    <span className="font-mono text-slate-400">{checkedCount}/{totalItems}</span>
                    <span className="ml-auto w-16 text-center font-semibold text-slate-700">Qty</span>
                    <span className="w-10 text-center font-semibold text-slate-700">Free</span>
                  </div>
                )}
                {items.map((item) => {
                  const isChecked = (checkedItems[item.id] || false) && serialsOk(item);
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "px-3 py-2.5 transition-colors",
                        !isEditing && "cursor-pointer active:bg-slate-100",
                        isChecked && !isEditing && "bg-slate-50"
                      )}
                      onClick={() => !isEditing && toggleItemCheck(item.id)}
                    >
                      <div className="flex items-start gap-3">
                        {!isEditing && (
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggleItemCheck(item.id)}
                            onClick={(e) => e.stopPropagation()}
                            className={cn(
                              "mt-2.5 h-6 w-6 shrink-0 border-2",
                              isChecked
                                ? "border-purple-600 data-[state=checked]:bg-purple-600"
                                : "border-slate-300"
                            )}
                          />
                        )}
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white shadow-sm">
                          {item.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.image}
                              alt={item.name}
                              className={cn(
                                "h-full w-full object-cover",
                                isChecked && !isEditing ? "opacity-50 grayscale" : ""
                              )}
                            />
                          ) : (
                            <ImageIcon className="h-5 w-5 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-3">
                            <div
                              className={cn(
                                "min-w-0 flex-1 break-words text-sm font-semibold leading-snug",
                                isChecked && !isEditing
                                  ? "text-slate-500 line-through decoration-slate-400"
                                  : "text-slate-900"
                              )}
                            >
                              {item.name}
                            </div>
                            {!isEditing && (
                              <>
                                <div className="w-16 shrink-0 pt-0.5 text-center leading-none">
                                  <span className={cn("text-lg font-bold tabular-nums", isChecked ? "text-slate-400" : "text-slate-900")}>
                                    {item.qty}
                                  </span>
                                  <span className="ml-0.5 text-[11px] text-muted-foreground">({item.unit})</span>
                                </div>
                                <div
                                  className={cn(
                                    "w-10 shrink-0 pt-1 text-center text-sm tabular-nums",
                                    item.free > 0
                                      ? isChecked ? "font-bold text-slate-400" : "font-bold text-green-700"
                                      : "text-slate-300"
                                  )}
                                >
                                  {item.free > 0 ? item.free : "-"}
                                </div>
                              </>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 whitespace-nowrap text-[11px]">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-muted-foreground">{item.sku}</span>
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">Rs. {item.price.toFixed(2)}</span>
                              {(item.discountPercent || 0) > 0 && (
                                <span className="rounded bg-orange-50 px-1.5 py-0.5 text-orange-700">Disc {item.discountPercent}%</span>
                              )}
                            </div>
                            {!isEditing && (
                              <div className="-my-1 -mr-1.5 flex shrink-0 items-center">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-slate-500 hover:bg-purple-50 hover:text-purple-700"
                                  title="Edit item"
                                  disabled={processing}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditItem(item);
                                  }}
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-700"
                                  title="Remove item"
                                  disabled={processing}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestRemoveItem(item);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="mt-3 grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                          <label className="min-w-0 space-y-1">
                            <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Qty ({item.unit})</span>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              className="h-9 px-1 text-center"
                              value={item.qty}
                              autoFocus={editFocusId === item.id}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => handleItemChange(item.id, "qty", e.target.value)}
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Free</span>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              className="h-9 px-1 text-center border-green-200 focus:border-green-500"
                              value={item.free}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => handleItemChange(item.id, "free", e.target.value)}
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Disc %</span>
                            <Input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max="100"
                              step="0.01"
                              className="h-9 px-1 text-center border-orange-200 focus:border-orange-500"
                              value={item.discountPercent || 0}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => handleItemChange(item.id, "discountPercent", e.target.value)}
                            />
                          </label>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-red-500 hover:bg-red-50 hover:text-red-700"
                            title="Remove item"
                            disabled={processing}
                            onClick={() => requestRemoveItem(item)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : null}

                      {item.trackSerial && !isEditing && (
                        <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                          <SerialNumberEntry
                            orderId={id}
                            orderItemId={item.id}
                            productName={item.name}
                            needed={item.qty + item.free}
                            serials={item.serials || []}
                            onChange={(list) => handleSerialsChange(item.id, list)}
                            userId={currentUser?.id}
                            disabled={processing}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/50">
                      <TableHead className="w-[50px] text-center">
                        {!isEditing && (
                          <Checkbox
                            checked={areAllItemsChecked}
                            onCheckedChange={toggleSelectAll}
                            aria-label="Select all"
                            className={cn(
                              "translate-y-[2px] w-5 h-5 border-2",
                              areAllItemsChecked
                                ? "border-purple-600 bg-purple-600"
                                : "border-slate-400"
                            )}
                          />
                        )}
                      </TableHead>
                      <TableHead>
                        Product Details
                      </TableHead>
                      <TableHead className="text-center w-20 sm:w-[120px]">
                        Qty
                      </TableHead>
                      <TableHead className="text-center w-[60px] sm:w-[100px]">
                        Free
                      </TableHead>
                      {isEditing && (
                        <TableHead className="text-center w-[90px]">Disc %</TableHead>
                      )}
                      <TableHead className={cn(isEditing ? "w-[50px]" : "w-[90px]")}></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const isChecked = (checkedItems[item.id] || false) && serialsOk(item);
                      return (
                        <React.Fragment key={item.id}>
                        <TableRow
                          className={cn(
                            "transition-colors",
                            item.trackSerial && !isEditing && "border-b-0",
                            !isEditing && "cursor-pointer",
                            isChecked && !isEditing
                              ? "bg-slate-50"
                              : "hover:bg-slate-50/50"
                          )}
                          onClick={() => !isEditing && toggleItemCheck(item.id)}
                        >
                          <TableCell className="text-center">
                            {!isEditing && (
                              <Checkbox
                                checked={isChecked}
                                onCheckedChange={() => toggleItemCheck(item.id)}
                                onClick={(e) => e.stopPropagation()}
                                className={cn(
                                  "w-6 h-6 border-2",
                                  isChecked
                                    ? "border-purple-600 data-[state=checked]:bg-purple-600"
                                    : "border-slate-300"
                                )}
                              />
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-start gap-2 sm:gap-4 py-1">
                              {/* IMAGE RENDERING */}
                              <div className="h-9 w-9 sm:h-14 sm:w-14 rounded-md border bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                {item.image ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={item.image}
                                    alt={item.name}
                                    className={cn(
                                      "h-full w-full object-cover transition-opacity",
                                      isChecked && !isEditing
                                        ? "opacity-50 grayscale"
                                        : "opacity-100"
                                    )}
                                  />
                                ) : (
                                  <ImageIcon className="h-6 w-6 text-slate-300" />
                                )}
                              </div>
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span
                                  className={cn(
                                    "font-semibold text-xs sm:text-base transition-all truncate",
                                    isChecked && !isEditing
                                      ? "text-slate-500 line-through decoration-slate-400"
                                      : "text-slate-900"
                                  )}
                                >
                                  {item.name}
                                </span>
                                <div className="flex items-center gap-1 flex-wrap">
                                  <span className="text-xs text-muted-foreground font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                    {item.sku}
                                  </span>
                                  <span className="text-xs text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {item.unit}
                                  </span>
                                  <span className="text-xs text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                    Rs. {item.price.toFixed(2)}
                                  </span>
                                  {(item.discountPercent || 0) > 0 && (
                                    <span className="text-xs text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded">
                                      Disc {item.discountPercent}%
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            {isEditing ? (
                              <div className="flex items-center gap-1 justify-center">
                                <Input
                                  type="number"
                                  min="1"
                                  className="w-20 text-center h-8"
                                  value={item.qty}
                                  autoFocus={editFocusId === item.id}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleItemChange(
                                      item.id,
                                      "qty",
                                      e.target.value
                                    )
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                />
                                <span className="text-xs text-muted-foreground shrink-0">{item.unit}</span>
                              </div>
                            ) : (
                              <div
                                className={cn(
                                  "flex items-center justify-center font-bold text-xl",
                                  isChecked
                                    ? "text-slate-400"
                                    : "text-slate-900"
                                )}
                              >
                                {item.qty}{" "}
                                <span className="text-xs font-normal text-muted-foreground ml-1">({item.unit})</span>
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            {isEditing ? (
                              <div className="flex items-center gap-1 justify-center">
                                <Input
                                  type="number"
                                  min="0"
                                  className="w-16 text-center h-8 border-green-200 focus:border-green-500"
                                  value={item.free}
                                  onChange={(e) =>
                                    handleItemChange(
                                      item.id,
                                      "free",
                                      e.target.value
                                    )
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>
                            ) : item.free > 0 ? (
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "font-bold",
                                  isChecked
                                    ? "bg-slate-200 text-slate-500"
                                    : "bg-green-100 text-green-700 border-green-200"
                                )}
                              >
                                +{item.free}
                              </Badge>
                            ) : (
                              <span className="text-slate-300 font-medium">
                                -
                              </span>
                            )}
                          </TableCell>

                          {isEditing && (
                            <TableCell className="text-center">
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                className="w-20 text-center h-8 border-orange-200 focus:border-orange-500 mx-auto"
                                value={item.discountPercent || 0}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  handleItemChange(item.id, "discountPercent", e.target.value)
                                }
                                onClick={(e) => e.stopPropagation()}
                              />
                            </TableCell>
                          )}

                          {/* Row actions: edit (normal table only) + delete with confirm */}
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              {!isEditing && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-slate-500 hover:text-purple-700 hover:bg-purple-50"
                                  title="Edit item"
                                  disabled={processing}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditItem(item);
                                  }}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                                title="Remove item"
                                disabled={processing}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestRemoveItem(item);
                                }}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                        {item.trackSerial && !isEditing && (
                          <TableRow className="hover:bg-transparent">
                            <TableCell />
                            <TableCell colSpan={4} className="pt-0 pb-3">
                              <SerialNumberEntry
                                orderId={id}
                                orderItemId={item.id}
                                productName={item.name}
                                needed={item.qty + item.free}
                                serials={item.serials || []}
                                onChange={(list) => handleSerialsChange(item.id, list)}
                                userId={currentUser?.id}
                                disabled={processing}
                              />
                            </TableCell>
                          </TableRow>
                        )}
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Customer Returns Card (Separated for QC Checking) */}
          {returnsList.length > 0 && (
            <Card className="border-l-4 border-l-orange-500 overflow-hidden shadow-sm">
              <CardHeader className="bg-orange-50/50 pb-3 border-b">
                <div className="flex justify-between items-start gap-2">
                  <CardTitle className="text-sm sm:text-lg font-bold text-orange-800 flex items-center gap-2">
                    <Undo2 className="w-5 h-5 text-orange-600" />
                    Customer Returns / Exchanges (Separated)
                  </CardTitle>
                  <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-200 border-none">
                    {returnsList.length} Item(s)
                  </Badge>
                </div>
                <CardDescription className="text-xs text-orange-700/80">
                  {isEditing
                    ? "Adjust quantities or remove returned items for this order."
                    : "Check off returned or exchange items as you verify them."}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {/* Mobile: return cards */}
                <div className="divide-y md:hidden">
                  {returnsList.map((ret: any) => {
                    const isChecked = checkedReturnItems[ret.id] || false;
                    return (
                      <div
                        key={ret.id}
                        className={cn(
                          "flex items-center gap-3 px-3 py-3 transition-colors",
                          !isEditing && "cursor-pointer active:bg-orange-50",
                          isChecked && !isEditing && "bg-orange-50/40"
                        )}
                        onClick={() => !isEditing && toggleReturnItemCheck(ret.id)}
                      >
                        {!isEditing && (
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggleReturnItemCheck(ret.id)}
                            onClick={(e) => e.stopPropagation()}
                            className={cn(
                              "h-6 w-6 shrink-0 border-2",
                              isChecked
                                ? "border-orange-600 data-[state=checked]:bg-orange-600"
                                : "border-orange-300"
                            )}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div
                            className={cn(
                              "break-words text-sm font-semibold leading-snug",
                              isChecked && !isEditing
                                ? "text-slate-500 line-through decoration-slate-400"
                                : "text-slate-900"
                            )}
                          >
                            {ret.productName}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] text-muted-foreground">{ret.sku}</span>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                                ret.returnType === "Good"
                                  ? "bg-green-50 text-green-700 border-green-200"
                                  : ret.returnType === "Exchange"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-red-50 text-red-700 border-red-200"
                              )}
                            >
                              {ret.returnType}
                            </span>
                          </div>
                        </div>
                        {isEditing ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              className="h-9 w-16 px-1 text-center border-orange-200"
                              value={ret.quantity}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => handleReturnItemChange(ret.id, e.target.value)}
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-red-500 hover:bg-red-50 hover:text-red-700"
                              onClick={() =>
                                setRemoveTarget({ kind: "return", id: ret.id, name: ret.productName })
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <div className={cn("shrink-0 text-right", isChecked && "text-slate-400")}>
                            <div className="text-lg font-bold leading-none">{ret.quantity}</div>
                            <div className="text-[10px] text-muted-foreground">{ret.unit}</div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="hidden overflow-x-auto md:block">
                  <Table>
                    <TableHeader className="bg-orange-50/30">
                      <TableRow>
                        <TableHead className="w-[50px] text-center">
                          {!isEditing && (
                            <Checkbox
                              checked={areAllReturnItemsChecked}
                              onCheckedChange={toggleSelectAllReturns}
                              aria-label="Select all returns"
                              className={cn(
                                "translate-y-[2px] w-5 h-5 border-2",
                                areAllReturnItemsChecked
                                  ? "border-orange-600 bg-orange-600"
                                  : "border-orange-400"
                              )}
                            />
                          )}
                        </TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-center">Type</TableHead>
                        <TableHead className="text-center pr-4">Qty</TableHead>
                        {isEditing && <TableHead className="w-[50px]"></TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {returnsList.map((ret: any, idx: number) => {
                        const isChecked = checkedReturnItems[ret.id] || false;
                        return (
                          <TableRow
                            key={ret.id}
                            className={cn(
                              "transition-colors",
                              !isEditing && "cursor-pointer",
                              isChecked && !isEditing
                                ? "bg-orange-50/40"
                                : "hover:bg-orange-50/10"
                            )}
                            onClick={() => !isEditing && toggleReturnItemCheck(ret.id)}
                          >
                            <TableCell className="text-center">
                              {!isEditing && (
                                <Checkbox
                                  checked={isChecked}
                                  onCheckedChange={() => toggleReturnItemCheck(ret.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  className={cn(
                                    "w-6 h-6 border-2",
                                    isChecked
                                      ? "border-orange-600 data-[state=checked]:bg-orange-600"
                                      : "border-orange-300"
                                  )}
                                />
                              )}
                            </TableCell>
                            <TableCell>
                              <div
                                className={cn(
                                  "font-semibold text-xs sm:text-sm transition-all",
                                  isChecked && !isEditing
                                    ? "text-slate-500 line-through decoration-slate-400"
                                    : "text-slate-900"
                                )}
                              >
                                {ret.productName}
                              </div>
                              <div className="text-[10px] font-mono text-muted-foreground">{ret.sku}</div>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider",
                                ret.returnType === "Good"
                                  ? "bg-green-50 text-green-700 border-green-200"
                                  : ret.returnType === "Exchange"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-red-50 text-red-700 border-red-200"
                              )}>
                                {ret.returnType}
                              </span>
                            </TableCell>
                            <TableCell className="text-center font-bold text-xs sm:text-sm pr-4">
                              {isEditing ? (
                                <div className="flex items-center gap-1 justify-center">
                                  <Input
                                    type="number"
                                    min="1"
                                    className="w-20 text-center h-8 border-orange-200"
                                    value={ret.quantity}
                                    onChange={(e) =>
                                      handleReturnItemChange(ret.id, e.target.value)
                                    }
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <span className="text-xs text-muted-foreground shrink-0">{ret.unit}</span>
                                </div>
                              ) : (
                                <span className={cn(isChecked && "text-slate-400")}>
                                  {ret.quantity} {ret.unit}
                                </span>
                              )}
                            </TableCell>
                            {isEditing && (
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRemoveTarget({
                                      kind: "return",
                                      id: ret.id,
                                      name: ret.productName,
                                    });
                                  }}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* --- RIGHT COLUMN: Info & Actions --- */}
        <div className="lg:col-span-1 space-y-4 sm:space-y-6 min-w-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                Customer Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-1">
                <span className="text-lg font-bold">
                  {order.customer?.shopName}
                </span>
                <span className="text-sm text-muted-foreground">
                  {order.customer?.name}
                </span>
                <span className="flex items-center gap-1.5 font-mono font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded text-xs w-fit mt-1">
                  <FileText className="h-3 w-3" />
                  {order.invoiceNo || "N/A"}
                </span>
              </div>
              {/* Quick links: customer profile (due bills, history) and this bill */}
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" className="h-9" asChild disabled={!order.customerId}>
                  <Link href={`${basePath}/customers/${order.customerId}`}>
                    <UserRound className="w-4 h-4 mr-1.5" /> View Customer
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="h-9" asChild disabled={!order.invoiceId}>
                  <Link href={`${basePath}/invoices/${order.invoiceId}`}>
                    <ReceiptText className="w-4 h-4 mr-1.5" /> View Bill
                  </Link>
                </Button>
              </div>
              <Separator />
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div className="flex flex-col">
                    <span className="font-medium">Route / Area</span>
                    <span className="text-muted-foreground">
                      {order.customer?.route}
                    </span>
                    <span className="text-xs text-muted-foreground mt-0.5">
                      {order.customer?.address}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-purple-600 shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-medium">Contact</span>
                    <span className="text-muted-foreground">
                      {order.customer?.phone}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={cn(
              "hidden lg:block lg:sticky lg:top-6 shadow-md border-purple-200 bg-purple-50/30",
              isEditing && "opacity-50 pointer-events-none"
            )}
          >
            <CardHeader>
              <CardTitle className="text-purple-700">QC Completed?</CardTitle>
              <CardDescription>
                Once verified, move the order to the <strong>Loading</strong>{" "}
                stage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                size="lg"
                className="w-full h-12 text-base font-semibold shadow-lg bg-purple-600 hover:bg-purple-700 text-white"
                onClick={handleCompleteChecking}
                disabled={processing || isEditing || !areAllItemsChecked || isCancelPending}
              >
                {processing ? (
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                ) : (
                  <ShieldCheck className="w-5 h-5 mr-2" />
                )}
                Pass Quality Control
              </Button>
            </CardContent>
            {!areAllItemsChecked && !isEditing && (
              <CardFooter className="pb-4 pt-0">
                <div className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-md w-full border border-amber-100">
                  <AlertTriangle className="w-3 h-3" />
                  <span>
                    {totalItems - checkedCount} items pending verification
                  </span>
                </div>
              </CardFooter>
            )}
          </Card>

          {/* Overdue unlock used for this bill: rep's reason / message */}
          <PayToLorryOrderNotice customerId={order.customerId} invoiceId={order.invoiceId} />

          {/* Customer's other unpaid bills */}
          <CustomerDueInvoicesCard customerId={order.customerId} excludeInvoiceNo={order.invoiceNo} />
        </div>
      </div>

      {/* --- Changed / Removed Items log (with Restore) --- */}
      <ItemChangesCard
        changes={order.itemChanges}
        isEditing={isEditing}
        processing={processing}
        onRestore={restoreChange}
      />

      {/* --- Confirmation Alert Dialog (QC Pass) --- */}
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmContent.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmContent.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsConfirmOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmStatusUpdate}
              className="bg-purple-600 hover:bg-purple-700"
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* --- Save Confirmation Dialog (New) --- */}
      <AlertDialog open={isSaveConfirmOpen} onOpenChange={setIsSaveConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save Changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to save the changes to this order? This will
              update the inventory and invoice amount.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsSaveConfirmOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => saveOrderChanges()}
              className="bg-green-600 hover:bg-green-700"
            >
              Save Changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* --- Add New Item --- */}
      <EditItemDialog
        item={editItem}
        onOpenChange={(o) => !o && setEditItem(null)}
        processing={processing}
        onSave={handleEditItemSave}
      />

      <AddItemDialog
        open={showAddItem}
        onOpenChange={setShowAddItem}
        salesRepId={order.salesRepId}
        businessId={order.businessId}
        existingProductIds={items.map((i) => i.productId)}
        processing={processing}
        onAdd={handleAddItem}
      />

      {/* --- Remove Item Confirmation --- */}
      <RemoveItemDialog
        target={removeTarget}
        isEditing={isEditing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={confirmRemove}
      />

      {/* --- Mobile Sticky Action Bar --- */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-background border-t shadow-lg px-4 py-3">
        {isEditing ? (
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={cancelEditing} disabled={processing}>
              <X className="w-4 h-4 mr-2" /> Cancel
            </Button>
            <Button className="flex-1 bg-green-600 hover:bg-green-700" onClick={() => setIsSaveConfirmOpen(true)} disabled={processing}>
              {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Changes
            </Button>
          </div>
        ) : (
          <Button
            size="lg"
            className="w-full h-11 font-semibold bg-purple-600 hover:bg-purple-700 text-white"
            onClick={handleCompleteChecking}
            disabled={processing || !areAllItemsChecked || isCancelPending}
          >
            {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <ShieldCheck className="w-5 h-5 mr-2" />}
            Pass Quality Control
          </Button>
        )}
      </div>

      {/* --- Request Cancellation Dialog --- */}
      <Dialog open={showCancelRequestDialog} onOpenChange={(open) => { setShowCancelRequestDialog(open); if (!open) setCancelReason(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-600">
              <XCircle className="h-5 w-5" />
              Request Cancellation for Order #{order.orderId}
            </DialogTitle>
            <DialogDescription>
              Please provide a reason for requesting order/invoice cancellation. An admin must accept this request before the cancellation is finalized.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2">
            <Label htmlFor="cancel-reason">Reason for Cancellation</Label>
            <textarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Customer requested changes, delivery details incorrect..."
              className="w-full min-h-[100px] border border-slate-200 rounded-md p-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent resize-none"
              required
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setShowCancelRequestDialog(false); setCancelReason(""); }}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              onClick={handleRequestCancel}
              disabled={processing || !cancelReason.trim()}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <XCircle className="w-4 h-4 mr-2" />
              )}
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

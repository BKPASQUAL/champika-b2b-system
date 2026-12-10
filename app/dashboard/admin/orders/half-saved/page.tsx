"use client";

// Bill saves that stopped half way: an order was made but its invoice never was (connection
// or server problem in the middle of "Save bill"). New saves clean themselves up; this page
// is for older ones and for any the automatic clean-up could not remove.
import React, { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import { Loader2, RefreshCw, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

type HalfSavedOrder = {
  id: string;
  orderNo: string;
  orderDate: string;
  createdAt: string;
  totalAmount: number;
  status: string;
  customerName: string;
  repName: string | null;
  itemCount: number;
};

const money = (n: number) => `LKR ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function HalfSavedOrdersPage() {
  const [orders, setOrders] = useState<HalfSavedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/half-saved-orders", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load");
      setOrders(data.orders || []);
      setSelected(new Set());
    } catch (e: any) {
      toast.error(e.message || "Could not load half-saved orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allSelected = orders.length > 0 && selected.size === orders.length;
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(orders.map((o) => o.id)));

  const removeSelected = async () => {
    setRemoving(true);
    try {
      const res = await fetch("/api/admin/half-saved-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: Array.from(selected) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove");
      const failed = (data.results || []).filter((r: any) => !r.undone);
      if (data.removed > 0) toast.success(`${data.removed} half-saved order(s) removed, stock costs fixed`);
      if (failed.length > 0) toast.error(`${failed.length} not removed: ${failed[0].reason}`);
      setConfirmOpen(false);
      await load();
    } catch (e: any) {
      toast.error(e.message || "Could not remove");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-4 p-1 md:p-0">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold">Half-saved Orders</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            A bill save stopped half way: the order was made but no invoice. These are not real bills. Removing
            one deletes the order, its items and rep commission, and gives the stock cost back (FIFO).
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="destructive" disabled={selected.size === 0 || removing} onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4 mr-2" />
            Remove selected ({selected.size})
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <span className="text-sm text-muted-foreground">
            Last 180 days · {orders.length} order{orders.length === 1 ? "" : "s"}
          </span>
        </CardHeader>
        <CardContent className="p-0 md:p-6 md:pt-0">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading…
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 text-green-600 mb-2" />
              No half-saved orders. All bill saves finished properly.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Select all" />
                    </TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="hidden md:table-cell">Rep</TableHead>
                    <TableHead className="hidden md:table-cell">Started</TableHead>
                    <TableHead className="text-center">Items</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((o) => (
                    <TableRow key={o.id} className="cursor-pointer" onClick={() => toggle(o.id)}>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selected.has(o.id)} onCheckedChange={() => toggle(o.id)} />
                      </TableCell>
                      <TableCell>
                        <div className="font-mono text-xs">{o.orderNo}</div>
                        <Badge variant="outline" className="mt-1 text-[10px]">
                          No invoice
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">{o.customerName}</TableCell>
                      <TableCell className="hidden md:table-cell">{o.repName || "—"}</TableCell>
                      <TableCell className="hidden md:table-cell text-sm">
                        {new Date(o.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-center">{o.itemCount}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{money(o.totalAmount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={(v) => !removing && setConfirmOpen(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {selected.size} half-saved order(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              The orders, their items and rep commission are deleted and the FIFO stock cost is rebuilt for those
              products. Orders that have an invoice are never removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                removeSelected();
              }}
              disabled={removing}
              className="bg-red-600 hover:bg-red-700"
            >
              {removing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

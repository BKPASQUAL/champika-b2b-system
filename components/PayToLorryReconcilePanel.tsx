"use client";

import { useState } from "react";
import { Truck, CheckCircle2, XCircle, AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PAY_ON_DELIVERY_BROKEN_BAN_DAYS } from "@/lib/customer-unlock-constants";

export type PayToLorryMark = "collected" | "not_collected";

export interface PayToLorryPromiseRow {
  unlockId: string;
  customerId: string;
  customerName: string | null;
  requestedByName: string | null;
  createdAt: string;
  invoiceNos: string[];
  promised: Array<{
    id: string;
    invoiceNo: string;
    dueAmount: number;
    currentDue: number;
    collected: number;
    isPaid: boolean;
  }>;
  promisedTotal: number;
  collectedTotal: number;
  promiseStatus: "kept" | "broken" | null;
  lorryMark?: PayToLorryMark | null;
  lorryMarkBy?: string | null;
}

const fmt = (n: number) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Reconciliation: for each "pay to lorry" customer, the office just marks whether the lorry
 * collected the promised money. The payment itself is entered in Payment Entry afterwards.
 */
export function PayToLorryReconcilePanel({
  loadId,
  promises,
  isCompleted,
  onChanged,
}: {
  loadId: string;
  promises: PayToLorryPromiseRow[];
  isCompleted: boolean;
  onChanged?: () => void;
}) {
  // Local marks so a click shows at once; the server is the source of truth on reload
  const [marks, setMarks] = useState<Record<string, PayToLorryMark | null>>({});
  const [saving, setSaving] = useState<string | null>(null);

  if (!promises || promises.length === 0) return null;

  const markOf = (p: PayToLorryPromiseRow) => (p.unlockId in marks ? marks[p.unlockId] : p.lorryMark ?? null);

  const saveMark = async (p: PayToLorryPromiseRow, next: PayToLorryMark) => {
    const current = markOf(p);
    const value = current === next ? null : next; // click again to clear
    setSaving(p.unlockId);
    setMarks((m) => ({ ...m, [p.unlockId]: value }));
    try {
      const res = await fetch(`/api/orders/loading/history/${loadId}/pay-to-lorry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unlockId: p.unlockId, mark: value }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Could not save");
      onChanged?.();
    } catch (e: any) {
      setMarks((m) => ({ ...m, [p.unlockId]: current }));
      toast.error(e.message || "Could not save the mark");
    } finally {
      setSaving(null);
    }
  };

  const open = promises.filter((p) => !p.promiseStatus && !p.promised.every((b) => b.isPaid));
  const unmarked = open.filter((p) => !markOf(p)).length;
  const notCollected = open.filter((p) => markOf(p) === "not_collected").length;

  return (
    <Card className="border-emerald-200 shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Truck className="h-4 w-4 text-emerald-700" />
          Pay to Lorry: Collected or Not
        </CardTitle>
        <CardDescription className="text-xs mt-0.5">
          {isCompleted
            ? "Result when this load was closed."
            : "Mark whether the lorry collected each promised amount. Enter the payment in Payment Entry after reconciling, as usual."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!isCompleted && (unmarked > 0 || notCollected > 0) && (
          <div className="flex gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-md p-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-px" />
            <span>
              {unmarked > 0 && <>{unmarked} customer(s) not marked yet. </>}
              When the load is closed, any promise not marked <b>Collected</b> (and not already paid) is marked{" "}
              <b>Broken</b>: the customer is locked at once, Admin is notified, and &quot;pay to lorry&quot; is blocked
              for {PAY_ON_DELIVERY_BROKEN_BAN_DAYS} days.
            </span>
          </div>
        )}

        {promises.map((p) => {
          const allPaid = p.promised.every((b) => b.isPaid);
          const mark = markOf(p);
          const busy = saving === p.unlockId;
          const locked = isCompleted || !!p.promiseStatus;
          return (
            <div
              key={p.unlockId}
              className={cn(
                "rounded-lg border p-2.5 text-xs space-y-2",
                mark === "collected" || p.promiseStatus === "kept"
                  ? "border-green-200 bg-green-50/40"
                  : mark === "not_collected" || p.promiseStatus === "broken"
                  ? "border-red-200 bg-red-50/40"
                  : "border-slate-200"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{p.customerName || "Customer"}</p>
                  <p className="text-[10px] text-muted-foreground">
                    New bill {p.invoiceNos.join(", ") || "-"}
                    {p.requestedByName ? ` · promise by ${p.requestedByName}` : ""}
                  </p>
                </div>
                {p.promiseStatus === "broken" ? (
                  <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100 shrink-0">
                    <XCircle className="h-3 w-3 mr-1" /> Broken
                  </Badge>
                ) : p.promiseStatus === "kept" ? (
                  <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 shrink-0">
                    <CheckCircle2 className="h-3 w-3 mr-1" /> Kept
                  </Badge>
                ) : allPaid ? (
                  <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 shrink-0">
                    <CheckCircle2 className="h-3 w-3 mr-1" /> Already paid
                  </Badge>
                ) : null}
              </div>

              <div className="space-y-0.5">
                <div className="grid grid-cols-[1fr_auto] gap-x-3 text-[10px] text-muted-foreground font-semibold">
                  <span>Promised bill</span>
                  <span className="text-right">Amount</span>
                </div>
                {p.promised.map((b) => (
                  <div key={b.id} className="grid grid-cols-[1fr_auto] gap-x-3 font-mono">
                    <span>
                      {b.invoiceNo}
                      {b.isPaid && <span className="ml-1.5 font-sans text-[10px] text-green-700">(paid)</span>}
                    </span>
                    <span className="text-right">{fmt(b.dueAmount)}</span>
                  </div>
                ))}
                <div className="grid grid-cols-[1fr_auto] gap-x-3 font-mono font-bold border-t pt-0.5">
                  <span className="font-sans">Total to collect</span>
                  <span className="text-right">{fmt(p.promisedTotal)}</span>
                </div>
              </div>

              {!allPaid && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={locked || busy}
                    onClick={() => saveMark(p, "collected")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed",
                      mark === "collected"
                        ? "border-green-600 bg-green-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-green-300 hover:bg-green-50",
                      locked && mark !== "collected" && "opacity-50"
                    )}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Collected
                  </button>
                  <button
                    type="button"
                    disabled={locked || busy}
                    onClick={() => saveMark(p, "not_collected")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed",
                      mark === "not_collected"
                        ? "border-red-600 bg-red-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50",
                      locked && mark !== "not_collected" && "opacity-50"
                    )}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Not collected
                  </button>
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                  {!busy && mark && p.lorryMarkBy && !(p.unlockId in marks) && (
                    <span className="text-[10px] text-muted-foreground">marked by {p.lorryMarkBy}</span>
                  )}
                  {!mark && !locked && <span className="text-[10px] text-amber-700">Not marked</span>}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

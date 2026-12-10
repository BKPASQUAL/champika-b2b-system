"use client";

import { Truck, RefreshCw, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PAY_ON_DELIVERY_BROKEN_BAN_DAYS } from "@/lib/customer-unlock-constants";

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
}

const fmt = (n: number) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Reconciliation: what each "pay to lorry" customer promised vs what is paid now. */
export function PayToLorryReconcilePanel({
  promises,
  isCompleted,
  onRefresh,
  refreshing,
}: {
  promises: PayToLorryPromiseRow[];
  isCompleted: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  if (!promises || promises.length === 0) return null;

  const unpaidCount = promises.filter((p) => p.promised.some((b) => !b.isPaid)).length;

  return (
    <Card className="border-emerald-200">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-700" />
              Pay to Lorry: Promised vs Collected
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              {isCompleted
                ? "Result when this load was closed."
                : "Enter the money the driver collected in Payment Entry first, then refresh."}
            </CardDescription>
          </div>
          {!isCompleted && onRefresh && (
            <Button size="sm" variant="outline" onClick={onRefresh} disabled={refreshing} className="h-7 text-xs shrink-0">
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!isCompleted && unpaidCount > 0 && (
          <div className="flex gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-md p-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-px" />
            <span>
              {unpaidCount} customer(s) have not paid the promised bill(s). If the load is closed like this
              (and the new invoice is Delivered), the promise is marked <b>Broken</b>: the customer is locked at
              once, Admin is notified, and &quot;pay to lorry&quot; is blocked for {PAY_ON_DELIVERY_BROKEN_BAN_DAYS} days.
            </span>
          </div>
        )}

        {promises.map((p) => {
          const allPaid = p.promised.every((b) => b.isPaid);
          const state = p.promiseStatus || (allPaid ? "paid" : "unpaid");
          return (
            <div key={p.unlockId} className="rounded-lg border border-slate-200 p-2.5 text-xs space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{p.customerName || "Customer"}</p>
                  <p className="text-[10px] text-muted-foreground">
                    New bill {p.invoiceNos.join(", ") || "-"}
                    {p.requestedByName ? ` · promise by ${p.requestedByName}` : ""}
                  </p>
                </div>
                {state === "broken" ? (
                  <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100 shrink-0">
                    <XCircle className="h-3 w-3 mr-1" /> Broken
                  </Badge>
                ) : state === "kept" || state === "paid" ? (
                  <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 shrink-0">
                    <CheckCircle2 className="h-3 w-3 mr-1" /> {state === "kept" ? "Kept" : "Paid"}
                  </Badge>
                ) : (
                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100 shrink-0">
                    Not paid yet
                  </Badge>
                )}
              </div>

              <div className="space-y-0.5">
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 text-[10px] text-muted-foreground font-semibold">
                  <span>Promised bill</span>
                  <span className="text-right">Promised</span>
                  <span className="text-right">Collected</span>
                </div>
                {p.promised.map((b) => (
                  <div key={b.id} className="grid grid-cols-[1fr_auto_auto] gap-x-3 font-mono">
                    <span>{b.invoiceNo}</span>
                    <span className="text-right">{fmt(b.dueAmount)}</span>
                    <span className={`text-right font-bold ${b.isPaid ? "text-green-700" : "text-red-700"}`}>
                      {fmt(b.collected)}
                    </span>
                  </div>
                ))}
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 font-mono font-bold border-t pt-0.5">
                  <span className="font-sans">Total</span>
                  <span className="text-right">{fmt(p.promisedTotal)}</span>
                  <span className={`text-right ${allPaid ? "text-green-700" : "text-red-700"}`}>{fmt(p.collectedTotal)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

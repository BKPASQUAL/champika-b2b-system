"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * The customer's unpaid (due) invoices, for the side of an order page.
 * Same look as the "Outstanding Invoices" card on the order details page.
 * excludeInvoiceNo: the order's own bill, left out of the list.
 */
export function CustomerDueInvoicesCard({
  customerId,
  excludeInvoiceNo,
}: {
  customerId?: string | null;
  excludeInvoiceNo?: string | null;
}) {
  const [invoices, setInvoices] = useState<any[] | null>(null);

  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;
    fetch(`/api/customers/${customerId}/invoices?unpaid=true`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: any[]) => {
        if (!cancelled)
          setInvoices((list || []).filter((inv) => inv.invoiceNo !== excludeInvoiceNo));
      })
      .catch(() => !cancelled && setInvoices([]));
    return () => {
      cancelled = true;
    };
  }, [customerId, excludeInvoiceNo]);

  if (!customerId) return null;

  if (invoices === null) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading due invoices...
        </CardContent>
      </Card>
    );
  }

  const due = (inv: any) => Number(inv.dueAmount ?? inv.amount ?? 0);
  const total = invoices.reduce((s, inv) => s + due(inv), 0);
  const hasDue = invoices.length > 0;

  return (
    <Card className={hasDue ? "border-orange-200 bg-orange-50/50" : "border-green-200 bg-green-50/50"}>
      <CardHeader className="pb-3">
        <CardTitle
          className={`text-base flex items-center gap-2 ${hasDue ? "text-orange-700" : "text-green-700"}`}
        >
          <AlertTriangle className="w-4 h-4" />
          Due Invoices
        </CardTitle>
        {hasDue && (
          <CardDescription className="text-xs text-orange-600">
            {invoices.length} unpaid invoice{invoices.length > 1 ? "s" : ""} for this customer
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        {!hasDue ? (
          <p className="text-xs text-green-700 text-center py-2">No unpaid invoices for this customer</p>
        ) : (
          <>
            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {invoices.map((inv) => {
                const days = Math.floor((Date.now() - new Date(inv.date).getTime()) / 86400000);
                return (
                  <div
                    key={inv.id}
                    className="p-2.5 rounded-md border border-orange-200 bg-white text-sm space-y-1"
                  >
                    <div className="flex justify-between items-center">
                      <a
                        href={`/invoice/${inv.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono font-semibold text-orange-800 text-xs hover:underline inline-flex items-center gap-1"
                      >
                        {inv.invoiceNo}
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </a>
                      <Badge variant="outline" className="text-[10px] h-4 border-orange-300 text-orange-700">
                        {inv.status}
                      </Badge>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Invoice Date</span>
                      <span className="font-medium">
                        {new Date(inv.date).toLocaleDateString()}{" "}
                        <span className="text-muted-foreground">({days} days ago)</span>
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Due Amount</span>
                      <span className="font-semibold text-red-600">LKR {due(inv).toLocaleString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-xs font-semibold pt-2 border-t border-orange-200">
              <span className="text-orange-700">Total Due</span>
              <span className="text-red-600">LKR {total.toLocaleString()}</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

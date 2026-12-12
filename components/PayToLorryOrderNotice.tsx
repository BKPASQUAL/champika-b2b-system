"use client";

import { useCallback, useEffect, useState } from "react";
import { Truck, ExternalLink, User, MessageSquareText, Unlock, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CustomerUnlockRequestRecord } from "@/lib/customer-overdue";

const fmt = (n: number) =>
  (n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDateTime = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

interface Props {
  customerId?: string | null;
  invoiceId?: string | null;
}

/**
 * Order details (right side): shows the rep's "pay to lorry" message when this order's
 * invoice was created under a pay-to-lorry unlock,
 */
export function PayToLorryOrderNotice({ customerId, invoiceId }: Props) {
  const [record, setRecord] = useState<CustomerUnlockRequestRecord | null>(null);

  const load = useCallback(async () => {
    if (!customerId || !invoiceId) return;
    try {
      const res = await fetch(`/api/customer-unlock-requests?customerId=${customerId}`);
      if (!res.ok) return;
      const list: CustomerUnlockRequestRecord[] = await res.json();
      // Any unlock this invoice was created under (pay to lorry, one-time, 7 / 14 days)
      const usedFor = (r: CustomerUnlockRequestRecord) => {
        const ids = (r.overdue_details as any)?.used_invoice_ids;
        return (
          r.used_in_invoice_id === invoiceId ||
          (Array.isArray(ids) && ids.includes(invoiceId)) ||
          (r.pay_to_lorry?.usedInvoices || []).some((u) => u.id === invoiceId)
        );
      };
      const match =
        list.find((r) => r.unlock_type === "pay_on_delivery" && usedFor(r)) ||
        list.find((r) => r.status !== "rejected" && usedFor(r));
      setRecord(match || null);
    } catch {
      /* card is optional; ignore */
    }
  }, [customerId, invoiceId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!record) return null;

  if (record.unlock_type !== "pay_on_delivery") {
    const typeLabel =
      record.unlock_type === "one_time"
        ? "One-Time Creation"
        : record.unlock_type === "7_days"
        ? "7 Days Grace"
        : "14 Days Grace";
    return (
      <Card className="border-amber-300 bg-amber-50/60">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2 text-amber-900">
              <Unlock className="w-4 h-4 text-amber-600" />
              Overdue Unlock
            </CardTitle>
            <Badge variant="outline" className="border-amber-300 text-amber-800 text-[10px]">
              {typeLabel}
            </Badge>
          </div>
          <CardDescription className="text-xs text-amber-800">
            This invoice was created while the customer was locked for overdue bills.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="rounded-lg border border-amber-200 bg-white p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-slate-800 flex items-center gap-1">
                <User className="w-3 h-3 text-muted-foreground" />
                {record.requested_by_name || "Sales Rep"}
              </span>
              <span className="text-[10px] text-muted-foreground">{fmtDateTime(record.created_at)}</span>
            </div>
            <p className="text-slate-800 flex gap-1.5">
              <MessageSquareText className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span className="italic">&quot;{record.reason}&quot;</span>
            </p>
          </div>
          {(record.approved_by_name || record.admin_notes) && (
            <div className="rounded-lg border border-emerald-200 bg-white p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-emerald-800 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Approved by {record.approved_by_name || "Admin"}
                </span>
                <span className="text-[10px] text-muted-foreground">{fmtDateTime(record.approved_at)}</span>
              </div>
              {record.admin_notes && <p className="text-slate-700">{record.admin_notes}</p>}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  const track = record.pay_to_lorry;
  const promised = track?.promised || [];
  const promisedTotal = promised.reduce((s, p) => s + (p.dueAmount || 0), 0);
  const stillDue = promised.reduce((s, p) => s + (p.isPaid ? 0 : p.currentDue || 0), 0);

  return (
    <Card className="border-amber-300 bg-amber-50/60">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2 text-amber-900">
            <Truck className="w-4 h-4 text-amber-600" />
            Pay to Lorry Unlock
          </CardTitle>
        </div>
        <CardDescription className="text-xs text-amber-800">
          This invoice was created after the customer promised to pay an overdue bill to the delivery lorry.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        {/* Rep's message */}
        <div className="rounded-lg border border-amber-200 bg-white p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-semibold text-slate-800 flex items-center gap-1">
              <User className="w-3 h-3 text-muted-foreground" />
              {record.requested_by_name || "Sales Rep"}
            </span>
            <span className="text-[10px] text-muted-foreground">{fmtDateTime(record.created_at)}</span>
          </div>
          <p className="text-slate-800 flex gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span className="italic">&quot;{record.reason}&quot;</span>
          </p>
        </div>

        {/* Promised bills */}
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-700">Bills to collect by lorry</span>
          {promised.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-md border bg-white px-2.5 py-1.5"
            >
              <a
                href={`/invoice/${p.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-bold text-slate-900 hover:text-blue-700 inline-flex items-center gap-1"
              >
                {p.invoiceNo}
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-slate-700">LKR {fmt(p.dueAmount)}</span>
                {p.isPaid ? (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[9px] px-1 py-0">PAID</Badge>
                ) : (
                  <Badge className="bg-red-100 text-red-800 border-red-300 text-[9px] px-1 py-0">DUE</Badge>
                )}
              </span>
            </div>
          ))}
          <div className="flex justify-between pt-1 font-semibold">
            <span className="text-slate-600">Promised total</span>
            <span className="font-mono">LKR {fmt(promisedTotal)}</span>
          </div>
          {stillDue > 0 && (
            <div className="flex justify-between font-semibold text-red-700">
              <span>Still to collect</span>
              <span className="font-mono">LKR {fmt(stillDue)}</span>
            </div>
          )}
        </div>

        {track?.usedInvoices && (
          <p className="text-[10px] text-muted-foreground">
            Invoices under this unlock: {track.usedInvoices.map((u) => u.invoiceNo).join(", ")} (
            {track.usedInvoices.length} of {track.maxInvoices || 4})
          </p>
        )}

      </CardContent>
    </Card>
  );
}

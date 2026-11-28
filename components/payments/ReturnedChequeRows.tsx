"use client";

// Returned cheques on Payment Entry.
// Each returned cheque the customer still owes is shown as its own red row in the
// Pending Invoices table ("RTN CHQ ..."). Its row id starts with "rtn:" so the page's
// normal tick / settle / auto-allocate logic works on it unchanged. On save, the row
// is sent to the cheque's invoice with `returnedChequeId`, and the server splits it
// into the cheque part (on the invoice) and the bank fee part.

import React, { useState } from "react";
import { AlertTriangle, Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";

export const RTN_PREFIX = "rtn:";

export interface OpenReturnedCheque {
  id: string;
  orderId: string;
  invoiceId: string;
  invoiceNo: string;
  invoiceDate: string | null;
  chequeNo: string | null;
  chequeDate: string | null;
  paymentDate: string | null;
  bankName: string | null;
  amount: number;
  recovered: number;
  fee: number;
  feePaid: number;
  chequeOwed: number;
  feeOwed: number;
  owed: number;
}

/** A Pending Invoices row that is really a returned cheque */
export interface ReturnedChequeRow {
  id: string;
  invoiceNo: string;
  manualInvoiceNo?: string;
  date: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status?: string;
  payments: any[];
  returnedCheque: OpenReturnedCheque;
}

export const isReturnedChequeRow = (row: any): row is ReturnedChequeRow =>
  typeof row?.id === "string" && row.id.startsWith(RTN_PREFIX) && !!row.returnedCheque;

export async function fetchOpenReturnedCheques(customerId: string, businessId?: string | null): Promise<OpenReturnedCheque[]> {
  try {
    const qs = new URLSearchParams({ customerId });
    if (businessId) qs.set("businessId", businessId);
    const res = await fetch(`/api/payments/returned-cheques?${qs.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(
        String(err.error || "").includes("return_")
          ? "Returned cheques can't load: run supabase/migrations/returned_cheque_recovery.sql in Supabase first"
          : `Could not load returned cheques${err.error ? `: ${err.error}` : ""}`
      );
      return [];
    }
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/**
 * Adds a row per returned cheque and takes the returned-cheque part out of its
 * invoice's balance (so the same money isn't shown twice). Invoices whose whole
 * balance is returned cheques drop out of the list.
 */
export function mergeReturnedCheques<T extends { id: string; balance: number; paidAmount: number; totalAmount: number }>(
  invoices: T[],
  cheques: OpenReturnedCheque[]
): (T | ReturnedChequeRow)[] {
  if (cheques.length === 0) return invoices;

  const owedByOrder = new Map<string, number>();
  cheques.forEach((c) => owedByOrder.set(c.orderId, (owedByOrder.get(c.orderId) || 0) + c.chequeOwed));

  const adjusted = invoices.flatMap((inv) => {
    const owed = owedByOrder.get(inv.id) || 0;
    if (owed <= 0) return [inv];
    const balance = Math.round(Math.max(0, inv.balance - owed) * 100) / 100;
    if (balance <= 0.009 && inv.balance > 0.009) return [];
    return [{ ...inv, balance, paidAmount: inv.totalAmount - balance }];
  });

  const rows: ReturnedChequeRow[] = cheques.map((c) => ({
    id: `${RTN_PREFIX}${c.id}`,
    invoiceNo: `RTN CHQ ${c.chequeNo || ""}`.trim(),
    // Bill date, so Date and Age (Days) match the bill the cheque was for
    date: (c.invoiceDate || c.chequeDate || c.paymentDate || "").split("T")[0],
    totalAmount: c.amount + c.fee,
    paidAmount: c.amount + c.fee - c.owed,
    balance: c.owed,
    status: "Returned",
    payments: [],
    returnedCheque: c,
  }));

  return [...rows, ...adjusted];
}

/** What to send for a settled row: the real order id, plus the returned cheque when it is one. */
export function settlementTarget(rowId: string, rows: any[]): { orderId: string; returnedChequeId?: string } {
  if (!rowId.startsWith(RTN_PREFIX)) return { orderId: rowId };
  const row = rows.find((r) => r.id === rowId);
  const c: OpenReturnedCheque | undefined = row?.returnedCheque;
  return { orderId: c?.orderId || rowId, returnedChequeId: c?.id || rowId.slice(RTN_PREFIX.length) };
}

const fmt = (n: number) => n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Red row styling for a returned-cheque row */
export const RETURNED_ROW_CLASS = "bg-red-50/70 hover:bg-red-50 border-l-2 border-l-red-400";

/** Invoice No cell content for a returned-cheque row: cheque, bank, invoice, and bank fee editor */
export function ReturnedChequeCell({ row, onChanged }: { row: ReturnedChequeRow; onChanged?: () => void }) {
  const c = row.returnedCheque;
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
        <span className="font-mono font-semibold text-red-700">{row.invoiceNo}</span>
        <span className="rounded border border-red-200 bg-red-100 px-1.5 py-0 text-[10px] font-semibold uppercase text-red-700">
          Returned
        </span>
      </div>
      <div className="text-[11px] text-red-700/80">
        {c.bankName ? `${c.bankName} · ` : ""}Bill {c.invoiceNo} · Cheque LKR {fmt(c.amount)}
        {c.chequeDate || c.paymentDate
          ? ` · Cheque date ${new Date(c.chequeDate || c.paymentDate || "").toLocaleDateString()}`
          : ""}
        {c.recovered > 0 ? ` · paid back ${fmt(c.recovered)}` : ""}
      </div>
      <ReturnFeeEditor cheque={c} onSaved={onChanged} />
    </div>
  );
}

function ReturnFeeEditor({ cheque, onSaved }: { cheque: OpenReturnedCheque; onSaved?: () => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(cheque.fee || ""));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const fee = Number(value || 0);
    if (!Number.isFinite(fee) || fee < 0) { toast.error("Enter a valid fee"); return; }
    setSaving(true);
    try {
      const res = await fetch(`/api/payments/${cheque.id}/return-fee`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fee }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data.error || "Could not save fee"); return; }
      toast.success(fee > 0 ? `Bank fee LKR ${fmt(fee)} added` : "Bank fee removed");
      setOpen(false);
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setValue(String(cheque.fee || "")); }}>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 underline-offset-2 hover:underline">
          <Pencil className="h-3 w-3" />
          {cheque.fee > 0
            ? `Bank fee LKR ${fmt(cheque.fee)}${cheque.feePaid > 0 ? ` (paid ${fmt(cheque.feePaid)})` : ""}`
            : "Add bank fee"}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-2" align="start">
        <p className="text-sm font-medium">Return cheque bank fee</p>
        <p className="text-xs text-muted-foreground">Charged to the customer on top of the cheque amount. Not added to the bill.</p>
        <Input
          type="number"
          min={cheque.feePaid}
          step="0.01"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }}
          placeholder="0.00"
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Save
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

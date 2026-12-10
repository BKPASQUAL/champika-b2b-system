// Bulk Approve button + review dialog for Pending orders.
// Used by Distribution, Orange, Sierra (shared page) and Admin pending pages.
// Rules live in lib/bulk-approve.ts and are re-checked on the server.
"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";

type BulkCheck = { id: string; invoiceNo: string; shopName: string; eligible: boolean; reasons: string[] };

interface Props {
  /** Selected order ids (return notes excluded) */
  orderIds: string[];
  /** Called with the ids that were approved */
  onApproved: (approvedIds: string[]) => void;
  /** Extra classes for the trigger button (e.g. full width on phones) */
  className?: string;
  /** Short label "Approve (n)" for tight spaces */
  compact?: boolean;
}

export function BulkApprove({ orderIds, onApproved, className, compact }: Props) {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [approving, setApproving] = useState(false);
  const [checks, setChecks] = useState<BulkCheck[]>([]);

  const openDialog = async () => {
    if (orderIds.length === 0) {
      toast.error("Select orders to approve (return notes are approved one by one)");
      return;
    }
    setChecks([]);
    setOpen(true);
    setChecking(true);
    try {
      const res = await fetch("/api/orders/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds, dryRun: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Check failed");
      setChecks(data.checks || []);
    } catch (err: any) {
      toast.error(err.message || "Failed to check orders");
      setOpen(false);
    } finally {
      setChecking(false);
    }
  };

  const approve = async () => {
    const ids = checks.filter((c) => c.eligible).map((c) => c.id);
    if (ids.length === 0) return;
    setApproving(true);
    try {
      const res = await fetch("/api/orders/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: ids, userId: getUserBusinessContext()?.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk approve failed");
      const approved: BulkCheck[] = data.approved || [];
      const skipped: BulkCheck[] = data.skipped || [];
      toast.success(
        `${approved.length} order${approved.length !== 1 ? "s" : ""} approved — moved to Approved.` +
          (skipped.length ? ` ${skipped.length} left for manual review.` : "")
      );
      setOpen(false);
      onApproved(approved.map((a) => a.id));
    } catch (err: any) {
      toast.error(err.message || "Bulk approve failed");
    } finally {
      setApproving(false);
    }
  };

  const ok = checks.filter((c) => c.eligible);
  const manual = checks.filter((c) => !c.eligible);

  return (
    <>
      <Button onClick={openDialog} className={`bg-green-600 hover:bg-green-700 text-white ${className || ""}`}>
        <CheckCircle2 className="w-4 h-4 mr-2" />
        {compact ? "Approve" : "Bulk Approve"} ({orderIds.length})
      </Button>

      <Dialog open={open} onOpenChange={(o) => !approving && setOpen(o)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bulk Approve Orders</DialogTitle>
            <DialogDescription className="text-xs">
              Approved only when no price was changed, no price is below its minimum, and the
              shop has no unpaid bill 65+ days old (Orange / Sierra / Wireman / Water Tec) or
              95+ days old (others). The rest stay in Pending for manual review.
            </DialogDescription>
          </DialogHeader>

          {checking ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Checking orders…
            </div>
          ) : (
            <div className="max-h-[55vh] overflow-y-auto space-y-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-semibold text-green-700 mb-1.5">
                  <CheckCircle2 className="h-4 w-4" /> Ready to approve ({ok.length})
                </div>
                {ok.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None of the selected orders pass the checks.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {ok.map((c) => (
                      <span
                        key={c.id}
                        className="text-xs bg-green-50 border border-green-200 text-green-800 rounded px-2 py-0.5"
                      >
                        <span className="font-mono font-semibold">{c.invoiceNo}</span> · {c.shopName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {manual.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-red-700 mb-1.5">
                    <XCircle className="h-4 w-4" /> Manual review — stays in Pending ({manual.length})
                  </div>
                  <div className="space-y-1.5">
                    {manual.map((c) => (
                      <div key={c.id} className="rounded border border-red-200 bg-red-50/60 px-2.5 py-1.5">
                        <div className="text-xs font-semibold text-slate-800">
                          <span className="font-mono">{c.invoiceNo}</span> · {c.shopName}
                        </div>
                        <ul className="mt-0.5 list-disc pl-4 text-[11px] text-red-700">
                          {c.reasons.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={approving}>
              Close
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700 text-white"
              onClick={approve}
              disabled={checking || approving || ok.length === 0}
            >
              {approving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Approve {ok.length}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

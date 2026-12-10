import { NextRequest, NextResponse } from "next/server";
import {
  getCustomerUnlockRequests,
  createCustomerUnlockRequest,
  updateCustomerUnlockRequestStatus,
  checkCustomerOverdueStatus,
  getPromisedInvoices,
  getUsedInvoiceIds,
  PAY_ON_DELIVERY_MAX_INVOICES,
  CustomerUnlockType,
  PromisedLorryInvoice,
} from "@/lib/customer-overdue";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * For "pay to lorry" records, add live tracking for admin: the current balance of each
 * promised bill (paid or still due) and the invoice number the unlock was used for.
 */
async function attachPayToLorryTracking<T extends { unlock_type: string; used_in_invoice_id?: string | null; overdue_details?: Record<string, unknown> | null }>(
  records: T[]
): Promise<T[]> {
  const lorryRecords = records.filter((r) => r.unlock_type === "pay_on_delivery");
  if (lorryRecords.length === 0) return records;

  const ids = new Set<string>();
  for (const r of lorryRecords) {
    getPromisedInvoices(r).forEach((p) => ids.add(p.id));
    getUsedInvoiceIds(r).forEach((id) => ids.add(id));
  }

  const invMap = new Map<string, { invoice_no: string | null; manual_invoice_no: string | null; due_amount: number | null; total_amount: number | null; paid_amount: number | null; status: string | null }>();
  if (ids.size > 0) {
    const { data } = await supabaseAdmin
      .from("invoices")
      .select("id, invoice_no, manual_invoice_no, due_amount, total_amount, paid_amount, status")
      .in("id", Array.from(ids));
    (data || []).forEach((inv: any) => invMap.set(inv.id, inv));
  }

  return records.map((r) => {
    if (r.unlock_type !== "pay_on_delivery") return r;
    const promised = getPromisedInvoices(r).map((p) => {
      const inv = invMap.get(p.id);
      const currentDue = inv
        ? Number(inv.due_amount ?? Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)))
        : p.dueAmount;
      return {
        ...p,
        currentDue: Math.round(currentDue * 100) / 100,
        isPaid: inv ? inv.status === "Paid" || currentDue <= 0.01 : false,
      };
    });
    const usedInvoices = getUsedInvoiceIds(r).map((id) => {
      const inv = invMap.get(id);
      return { id, invoiceNo: inv ? inv.manual_invoice_no || inv.invoice_no || "View" : "View" };
    });
    return {
      ...r,
      pay_to_lorry: {
        promised,
        allPaid: promised.length > 0 && promised.every((p) => p.isPaid),
        usedInvoiceNo: usedInvoices[0]?.invoiceNo || null,
        usedInvoices,
        maxInvoices: PAY_ON_DELIVERY_MAX_INVOICES,
      },
    };
  });
}

// GET: List customer unlock requests
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "all";
    const customerId = searchParams.get("customerId") || undefined;

    const requests = await getCustomerUnlockRequests({ status, customerId });
    return NextResponse.json(await attachPayToLorryTracking(requests));
  } catch (error: any) {
    console.error("Error fetching customer unlock requests:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch customer unlock requests" },
      { status: 500 }
    );
  }
}

// POST: Rep or Distribution user submits an unlock request
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      customerId,
      customerName,
      requestedBy,
      requestedByName,
      requestedByEmail,
      requestedByRole,
      unlockType,
      reason,
      overdueDetails,
    } = body;

    if (!customerId) {
      return NextResponse.json({ error: "Customer ID is required" }, { status: 400 });
    }
    if (!reason || !reason.trim()) {
      return NextResponse.json({ error: "A valid reason for unlock is required" }, { status: 400 });
    }

    const validTypes: CustomerUnlockType[] = ["one_time", "7_days", "14_days", "pay_on_delivery"];
    const targetType: CustomerUnlockType = validTypes.includes(unlockType) ? unlockType : "one_time";

    let finalOverdueDetails = overdueDetails;

    // "Pay to lorry": auto-approved, but only for real overdue bills not promised before.
    if (targetType === "pay_on_delivery") {
      const promisedIds: string[] = Array.isArray(body.promisedInvoiceIds)
        ? body.promisedInvoiceIds.filter((x: unknown) => typeof x === "string")
        : [];
      if (promisedIds.length === 0) {
        return NextResponse.json(
          { error: "Select the overdue bill(s) the customer will pay to the lorry" },
          { status: 400 }
        );
      }

      // Rep context so the overdue rules are always evaluated
      const status = await checkCustomerOverdueStatus(customerId, { isRep: true });
      if (status.activeUnlock) {
        return NextResponse.json(
          { error: "This customer is already unlocked. Create the invoice first." },
          { status: 400 }
        );
      }

      const promised: PromisedLorryInvoice[] = [];
      for (const pid of promisedIds) {
        const inv = status.overdueInvoices.find((o) => o.id === pid);
        if (!inv) {
          return NextResponse.json(
            { error: "A selected bill is not an overdue bill of this customer (it may already be paid)." },
            { status: 400 }
          );
        }
        if (inv.payToLorryUsed) {
          return NextResponse.json(
            {
              error: `Bill ${inv.invoiceNo} was already used for a "pay to lorry" unlock on ${new Date(
                inv.payToLorryUsed.requestedAt
              ).toLocaleDateString("en-GB")}. Only Admin can unlock this customer now.`,
            },
            { status: 409 }
          );
        }
        promised.push({
          id: inv.id,
          invoiceNo: inv.invoiceNo,
          dueAmount: inv.dueAmount,
          daysOverdue: inv.daysOverdue,
        });
      }

      finalOverdueDetails = {
        totalOverdueAmount: status.totalOverdueAmount,
        oldestDaysOverdue: status.oldestDaysOverdue,
        invoices: status.overdueInvoices.map(({ payToLorryUsed, ...rest }) => rest),
        promised_invoices: promised,
        promised_total: Math.round(promised.reduce((s, p) => s + p.dueAmount, 0) * 100) / 100,
      };
    }

    const newRequest = await createCustomerUnlockRequest({
      customerId,
      customerName,
      requestedBy,
      requestedByName,
      requestedByEmail,
      requestedByRole,
      unlockType: targetType,
      reason: reason.trim(),
      overdueDetails: finalOverdueDetails,
    });

    return NextResponse.json(
      {
        success: true,
        message:
          targetType === "pay_on_delivery"
            ? `Customer unlocked for up to ${PAY_ON_DELIVERY_MAX_INVOICES} invoices (pay to lorry)`
            : "Unlock request submitted successfully",
        data: newRequest,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error creating customer unlock request:", error);
    return NextResponse.json(
      { error: error.message || "Failed to submit unlock request" },
      { status: 500 }
    );
  }
}

// PATCH: Admin approves or rejects request
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { requestId, action, unlockType, durationDays, adminId, adminName, adminNotes } = body;

    if (!requestId || !action) {
      return NextResponse.json({ error: "requestId and action are required" }, { status: 400 });
    }

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json({ error: "Invalid action. Must be 'approve' or 'reject'" }, { status: 400 });
    }

    const updated = await updateCustomerUnlockRequestStatus({
      requestId,
      action,
      unlockType,
      durationDays,
      adminId,
      adminName,
      adminNotes,
    });

    return NextResponse.json({
      success: true,
      message: action === "approve" ? "Customer unlocked successfully!" : "Unlock request rejected.",
      data: updated,
    });
  } catch (error: any) {
    console.error("Error updating customer unlock request:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update unlock request" },
      { status: 500 }
    );
  }
}

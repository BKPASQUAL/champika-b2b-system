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
  CustomerUnlockRequestRecord,
} from "@/lib/customer-overdue";
import { checkPayToLorryCoverage } from "@/lib/customer-unlock-constants";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" });

/** The logged-in user, from the session cookie (null when not logged in). */
async function getSessionUser(): Promise<{ id: string; name: string; email: string; role: string } | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name, role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile || profile.is_active === false) return null;
    return {
      id: user.id,
      name: profile.full_name || user.email || "User",
      email: user.email || "",
      role: profile.role || "rep",
    };
  } catch {
    return null;
  }
}

/**
 * Another "pay to lorry" unlock for this customer, made before `mine`, whose promised bills
 * are still unpaid (i.e. one that was created at the same moment and slipped past the checks).
 */
async function findEarlierOpenPayToLorry(
  customerId: string,
  mine: CustomerUnlockRequestRecord
): Promise<CustomerUnlockRequestRecord | null> {
  const all = await getCustomerUnlockRequests({ customerId });
  const others = all.filter(
    (r) => r.id !== mine.id && r.unlock_type === "pay_on_delivery" && r.status !== "rejected"
  );
  if (others.length === 0) return null;

  const billIds = Array.from(new Set(others.flatMap((r) => getPromisedInvoices(r).map((p) => p.id))));
  const unpaid = new Set<string>();
  if (billIds.length > 0) {
    const { data } = await supabaseAdmin
      .from("invoices")
      .select("id, status, due_amount, total_amount, paid_amount")
      .in("id", billIds);
    (data || []).forEach((b: any) => {
      const due = Number(b.due_amount ?? Math.max(0, Number(b.total_amount || 0) - Number(b.paid_amount || 0)));
      if (b.status !== "Paid" && due > 0.01) unpaid.add(b.id);
    });
  }

  const isBefore = (a: CustomerUnlockRequestRecord) => {
    const ta = new Date(a.created_at).getTime();
    const tm = new Date(mine.created_at).getTime();
    return ta < tm || (ta === tm && a.id < mine.id);
  };
  return (
    others.find((r) => isBefore(r) && getPromisedInvoices(r).some((p) => unpaid.has(p.id))) || null
  );
}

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
    const { customerId, customerName, unlockType, reason, overdueDetails } = body;

    // Who is asking comes from the login session, never from the request body
    const me = await getSessionUser();
    if (!me) {
      return NextResponse.json({ error: "Please log in again to request an unlock" }, { status: 401 });
    }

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

      // Broke a promise recently: no "pay to lorry" until the ban ends.
      const ban = status.payToLorryBan;
      if (ban) {
        return NextResponse.json(
          {
            error: `This customer broke a "pay to lorry" promise on ${fmtDate(ban.brokenAt)} (the lorry came back without the money). "Pay to lorry" is not allowed until ${fmtDate(ban.until)}. Only Admin can unlock this customer now.`,
          },
          { status: 409 }
        );
      }

      // Only one open promise per customer: earlier promised bills must be paid first.
      const open = status.openPayToLorryPromise;
      if (open) {
        return NextResponse.json(
          {
            error: `The bill(s) promised to the lorry on ${fmtDate(open.requestedAt)} are not paid yet (${open.unpaidBills.map((b) => b.invoiceNo).join(", ")} - LKR ${open.unpaidTotal.toLocaleString()}). A new "pay to lorry" unlock is allowed only after they are paid. Only Admin can unlock this customer now.`,
          },
          { status: 409 }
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
              error: `Bill ${inv.invoiceNo} was already used for a "pay to lorry" unlock on ${fmtDate(
                inv.payToLorryUsed.requestedAt
              )}. Only Admin can unlock this customer now.`,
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

      // The promise must include the oldest bill or cover enough of the total overdue
      const coverage = checkPayToLorryCoverage(status.overdueInvoices, promisedIds);
      if (!coverage.ok) {
        return NextResponse.json(
          { error: coverage.message || "Promise does not cover enough of the overdue amount." },
          { status: 400 }
        );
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
      requestedBy: me.id,
      requestedByName: me.name,
      requestedByEmail: me.email,
      requestedByRole: me.role,
      unlockType: targetType,
      reason: reason.trim(),
      overdueDetails: finalOverdueDetails,
    });

    // Two "pay to lorry" requests for the same customer at the same moment both pass the
    // checks above. Keep only the earliest; cancel this one if another got in first.
    if (targetType === "pay_on_delivery") {
      const duplicate = await findEarlierOpenPayToLorry(customerId, newRequest);
      if (duplicate) {
        try {
          await updateCustomerUnlockRequestStatus({
            requestId: newRequest.id,
            action: "reject",
            adminName: "System",
            adminNotes: `Cancelled: another "pay to lorry" unlock was made for this customer at the same time (${duplicate.requested_by_name || "another user"}).`,
          });
        } catch (err) {
          console.error("Failed to cancel duplicate pay-to-lorry unlock:", err);
        }
        return NextResponse.json(
          {
            error: `Another "pay to lorry" unlock was just made for this customer by ${duplicate.requested_by_name || "another user"}. Only one is allowed.`,
          },
          { status: 409 }
        );
      }
    }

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
    const { requestId, action, unlockType, durationDays, adminNotes } = body;

    // The approver comes from the login session; reps and drivers cannot approve
    const me = await getSessionUser();
    if (!me) {
      return NextResponse.json({ error: "Please log in again" }, { status: 401 });
    }
    if (me.role === "rep" || me.role === "delivery") {
      return NextResponse.json({ error: "Only Admin can approve or reject unlock requests" }, { status: 403 });
    }
    const adminId = me.id;
    const adminName = me.name;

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

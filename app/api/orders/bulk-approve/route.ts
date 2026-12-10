import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkBulkApprove } from "@/lib/bulk-approve";

// POST { orderIds, dryRun: true }  -> eligibility only
// POST { orderIds, userId }        -> re-checks, approves the eligible ones, skips the rest
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const orderIds: string[] = Array.isArray(body?.orderIds) ? body.orderIds : [];
    if (orderIds.length === 0) {
      return NextResponse.json({ error: "No orders selected" }, { status: 400 });
    }
    if (orderIds.length > 300) {
      return NextResponse.json({ error: "Select at most 300 orders at a time" }, { status: 400 });
    }

    const checks = await checkBulkApprove(orderIds);
    if (body?.dryRun) return NextResponse.json({ checks });

    const eligible = checks.filter((c) => c.eligible);
    const skipped = checks.filter((c) => !c.eligible);
    if (eligible.length === 0) {
      return NextResponse.json({ approved: [], skipped });
    }

    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          },
        },
      }
    );
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const activeUserId = user?.id || body?.userId || null;

    // Only orders still Pending move, so a double click cannot re-approve
    const { data: updated, error } = await supabaseAdmin
      .from("orders")
      .update({ status: "Approved" })
      .in(
        "id",
        eligible.map((c) => c.id)
      )
      .eq("status", "Pending")
      .select("id");
    if (error) throw error;

    const approvedIds = new Set((updated || []).map((r: any) => r.id));

    if (approvedIds.size > 0) {
      const { data: invoices } = await supabaseAdmin
        .from("invoices")
        .select("id, order_id")
        .in("order_id", [...approvedIds]);
      const now = new Date().toISOString();
      const rows = (invoices || []).map((inv: any) => ({
        invoice_id: inv.id,
        previous_data: { status: "Pending", new_status: "Approved" },
        changed_by: activeUserId,
        change_reason: "Bulk approved (Pending → Approved)",
        changed_at: now,
      }));
      if (rows.length > 0) {
        const { error: histErr } = await supabaseAdmin.from("invoice_history").insert(rows);
        if (histErr) console.error("Bulk approve history log failed:", histErr);
      }
    }

    return NextResponse.json({
      approved: eligible.filter((c) => approvedIds.has(c.id)),
      skipped: [
        ...skipped,
        ...eligible
          .filter((c) => !approvedIds.has(c.id))
          .map((c) => ({ ...c, eligible: false, reasons: ["No longer Pending"] })),
      ],
    });
  } catch (error: any) {
    console.error("Bulk approve error:", error);
    return NextResponse.json({ error: error.message || "Bulk approve failed" }, { status: 500 });
  }
}

// app/api/orders/loading/history/[id]/pay-to-lorry/route.ts
// Reconcile page: mark a "pay to lorry" promise on this load as collected / not collected.
// Only a mark: the money is entered in Payment Entry afterwards, as before.
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getUsedInvoiceIds, setPayToLorryMark } from "@/lib/customer-overdue";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    // Who is marking (from the session, never the body)
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
    const { data: me } = await supabaseAdmin
      .from("profiles")
      .select("full_name, role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (!me || me.is_active === false) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
    if (me.role === "rep" || me.role === "delivery") {
      return NextResponse.json({ error: "Only the office can mark lorry collections" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const unlockId: string | undefined = body?.unlockId;
    const mark = body?.mark === "collected" || body?.mark === "not_collected" ? body.mark : body?.mark === null ? null : undefined;
    if (!unlockId || mark === undefined) {
      return NextResponse.json({ error: "unlockId and mark are required" }, { status: 400 });
    }

    // The load must still be open
    const { data: sheet } = await supabaseAdmin.from("loading_sheets").select("id, status").eq("id", id).maybeSingle();
    if (!sheet) return NextResponse.json({ error: "Loading sheet not found" }, { status: 404 });
    if (sheet.status === "Completed") {
      return NextResponse.json({ error: "This load is closed. Marks are locked." }, { status: 409 });
    }

    // The promise must belong to a bill on this load
    const { data: unlock } = await supabaseAdmin
      .from("customer_unlock_requests")
      .select("id, unlock_type, status, used_in_invoice_id, overdue_details")
      .eq("id", unlockId)
      .maybeSingle();
    if (!unlock || unlock.unlock_type !== "pay_on_delivery" || unlock.status === "rejected") {
      return NextResponse.json({ error: "Pay to lorry promise not found" }, { status: 404 });
    }
    const { data: loadOrders } = await supabaseAdmin.from("orders").select("id").eq("load_id", id);
    const orderIds = (loadOrders || []).map((o: { id: string }) => o.id);
    const { data: loadInvoices } = orderIds.length
      ? await supabaseAdmin.from("invoices").select("id").in("order_id", orderIds)
      : { data: [] as { id: string }[] };
    const loadInvoiceIds = new Set((loadInvoices || []).map((i: { id: string }) => i.id));
    if (!getUsedInvoiceIds(unlock).some((invId) => loadInvoiceIds.has(invId))) {
      return NextResponse.json({ error: "This promise is not on this load" }, { status: 400 });
    }

    const result = await setPayToLorryMark(unlockId, mark, me.full_name || user.email || null);
    if (result.alreadyJudged) {
      return NextResponse.json({ error: "This promise was already judged when the load closed" }, { status: 409 });
    }
    if (!result.ok) return NextResponse.json({ error: "Could not save the mark" }, { status: 500 });
    return NextResponse.json({ success: true, mark });
  } catch (error) {
    return NextResponse.json({ error: (error as Error)?.message || "Failed to save mark" }, { status: 500 });
  }
}

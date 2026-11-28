import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

// PATCH /api/payments/:id/return-fee  { fee }
// Sets the bank charge on a returned cheque. The difference is added to (or taken off)
// the customer's outstanding balance.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const fee = Math.round(Number(body.fee) * 100) / 100;
    if (!Number.isFinite(fee) || fee < 0) {
      return NextResponse.json({ error: "Enter a valid fee" }, { status: 400 });
    }

    const { data: p, error } = await supabaseAdmin
      .from("payments")
      .select("id, customer_id, cheque_status, is_cancelled, return_fee, return_fee_paid, return_recovered, amount")
      .eq("id", id)
      .single();
    if (error || !p) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    if (p.cheque_status !== "Returned" || p.is_cancelled) {
      return NextResponse.json({ error: "Only a returned cheque can have a return fee" }, { status: 400 });
    }
    if (fee < Number(p.return_fee_paid || 0)) {
      return NextResponse.json(
        { error: `LKR ${Number(p.return_fee_paid).toLocaleString()} of the fee is already paid — fee can't be lower` },
        { status: 400 }
      );
    }

    const delta = fee - Number(p.return_fee || 0);
    const done =
      Number(p.return_recovered || 0) >= Number(p.amount || 0) - 0.009 &&
      Number(p.return_fee_paid || 0) >= fee - 0.009;

    const { error: upErr } = await supabaseAdmin
      .from("payments")
      .update({
        return_fee: fee,
        // A new unpaid fee re-opens the cheque; the list endpoint settles it again if nothing is owed
        return_settled_at: done ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (upErr) throw upErr;

    if (delta !== 0 && p.customer_id) {
      const { data: c } = await supabaseAdmin
        .from("customers")
        .select("outstanding_balance")
        .eq("id", p.customer_id)
        .single();
      if (c) {
        await supabaseAdmin
          .from("customers")
          .update({ outstanding_balance: Number(c.outstanding_balance || 0) + delta, updated_at: new Date().toISOString() })
          .eq("id", p.customer_id);
      }
    }

    return NextResponse.json({ success: true, fee });
  } catch (error: any) {
    console.error("PATCH /api/payments/[id]/return-fee error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

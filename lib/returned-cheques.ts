// lib/returned-cheques.ts — server side
// A returned cheque (cheque_status = 'Returned') was reversed off its invoice, so the
// invoice balance went back up. Payment Entry shows each one as its own row
// ("RTN CHQ ...") so the customer can pay it back, plus any bank fee.
//
// Cheque part still owed = min(cheque amount − paid back, what is left of the invoice
// balance). So if the invoice gets paid some other way, the returned cheque is
// settled automatically too.
import { supabaseAdmin } from "@/lib/supabase-admin";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Bank charge added to the customer for every returned cheque (editable per cheque later) */
export const RETURN_CHEQUE_FEE = 150;

/**
 * Charge the standard return fee when a cheque is marked Returned.
 * One fee per cheque: if the same cheque number paid several bills, only the first row gets it.
 * Adds the fee to the customer's outstanding balance. Returns the fee charged (0 if none).
 */
export async function chargeReturnChequeFee(paymentId: string): Promise<number> {
  const { data: p } = await supabaseAdmin
    .from("payments")
    .select("id, customer_id, cheque_no, return_fee")
    .eq("id", paymentId)
    .single();
  if (!p || Number(p.return_fee || 0) > 0) return 0;

  if (p.cheque_no && p.customer_id) {
    const { data: siblings } = await supabaseAdmin
      .from("payments")
      .select("id")
      .eq("customer_id", p.customer_id)
      .eq("cheque_no", p.cheque_no)
      .neq("id", p.id)
      .gt("return_fee", 0)
      .limit(1);
    if (siblings && siblings.length > 0) return 0;
  }

  await supabaseAdmin
    .from("payments")
    .update({ return_fee: RETURN_CHEQUE_FEE, return_settled_at: null })
    .eq("id", p.id);

  if (p.customer_id) {
    const { data: c } = await supabaseAdmin
      .from("customers")
      .select("outstanding_balance")
      .eq("id", p.customer_id)
      .single();
    if (c) {
      await supabaseAdmin
        .from("customers")
        .update({ outstanding_balance: Number(c.outstanding_balance || 0) + RETURN_CHEQUE_FEE })
        .eq("id", p.customer_id);
    }
  }
  return RETURN_CHEQUE_FEE;
}

export interface OpenReturnedCheque {
  id: string;              // payment id of the returned cheque
  orderId: string;         // order of the invoice it was paid on (Payment Entry key)
  invoiceId: string;
  invoiceNo: string;
  invoiceDate: string | null;  // bill date — the row's Date / Age (Days) use this
  chequeNo: string | null;
  chequeDate: string | null;
  paymentDate: string | null;
  bankName: string | null;
  amount: number;          // cheque amount
  recovered: number;       // cheque amount paid back so far
  fee: number;             // bank charge
  feePaid: number;
  chequeOwed: number;      // cheque part still owed (part of the invoice balance)
  feeOwed: number;
  owed: number;            // chequeOwed + feeOwed
}

/** Open returned cheques for a customer (optionally one business). Settles finished ones. */
export async function getOpenReturnedCheques(customerId: string, businessId?: string | null): Promise<OpenReturnedCheque[]> {
  const { data, error } = await supabaseAdmin
    .from("payments")
    .select(
      `id, amount, cheque_no, cheque_date, payment_date, return_fee, return_fee_paid, return_recovered, is_cancelled,
       bank_codes ( bank_name ),
       invoices!inner ( id, invoice_no, order_id, total_amount, paid_amount, status, created_at, orders!inner ( id, business_id, order_date ) )`
    )
    .eq("customer_id", customerId)
    .eq("cheque_status", "Returned")
    .is("return_settled_at", null);
  if (error) throw error;

  const one = (v: any) => (Array.isArray(v) ? v[0] : v);
  const rows = (data || []).filter((p: any) => {
    if (p.is_cancelled) return false;
    const order = one(one(p.invoices)?.orders);
    return !businessId || order?.business_id === businessId;
  });

  // Group per invoice: the invoice balance is shared by its returned cheques.
  // Newest cheque takes the balance first, so the oldest is treated as paid back first.
  const byInvoice = new Map<string, any[]>();
  rows.forEach((p: any) => {
    const invId = one(p.invoices).id;
    if (!byInvoice.has(invId)) byInvoice.set(invId, []);
    byInvoice.get(invId)!.push(p);
  });

  const result: OpenReturnedCheque[] = [];
  const toSettle: string[] = [];

  byInvoice.forEach((list) => {
    const inv = one(list[0].invoices);
    const invBalance = String(inv.status).toLowerCase() === "paid"
      ? 0
      : Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0));
    let pool = invBalance;
    const dateKey = (p: any) => String(p.cheque_date || p.payment_date || "");
    [...list].sort((a, b) => dateKey(b).localeCompare(dateKey(a))).forEach((p: any) => {
      const amount = Number(p.amount || 0);
      const recovered = Number(p.return_recovered || 0);
      const fee = Number(p.return_fee || 0);
      const feePaid = Number(p.return_fee_paid || 0);
      const chequeOwed = round2(Math.max(0, Math.min(amount - recovered, pool)));
      pool = round2(pool - chequeOwed);
      const feeOwed = round2(Math.max(0, fee - feePaid));
      if (chequeOwed <= 0.009 && feeOwed <= 0.009) {
        toSettle.push(p.id);
        return;
      }
      result.push({
        id: p.id,
        orderId: inv.order_id || one(inv.orders)?.id,
        invoiceId: inv.id,
        invoiceNo: inv.invoice_no,
        invoiceDate: String(one(inv.orders)?.order_date || inv.created_at || "").split("T")[0] || null,
        chequeNo: p.cheque_no || null,
        chequeDate: p.cheque_date || null,
        paymentDate: p.payment_date || null,
        bankName: one(p.bank_codes)?.bank_name || null,
        amount,
        recovered,
        fee,
        feePaid,
        chequeOwed,
        feeOwed,
        owed: round2(chequeOwed + feeOwed),
      });
    });
  });

  if (toSettle.length > 0) {
    await supabaseAdmin
      .from("payments")
      .update({ return_settled_at: new Date().toISOString() })
      .in("id", toSettle);
  }

  return result.sort((a, b) => String(a.chequeDate || a.paymentDate).localeCompare(String(b.chequeDate || b.paymentDate)));
}

/** Split an amount paid on a returned-cheque row into cheque part and fee part. */
export async function splitReturnedChequePayment(returnedPaymentId: string, amount: number) {
  const { data: r, error } = await supabaseAdmin
    .from("payments")
    .select("id, amount, cheque_status, return_fee, return_fee_paid, return_recovered, return_settled_at, invoice_id, customer_id")
    .eq("id", returnedPaymentId)
    .single();
  if (error || !r) throw new Error("Returned cheque not found");
  if (r.cheque_status !== "Returned") throw new Error("This cheque is not marked Returned");
  if (r.return_settled_at) throw new Error("This returned cheque is already paid");

  const chequeLeft = Math.max(0, Number(r.amount || 0) - Number(r.return_recovered || 0));
  const feeLeft = Math.max(0, Number(r.return_fee || 0) - Number(r.return_fee_paid || 0));
  const chequePart = round2(Math.min(amount, chequeLeft));
  const feePart = round2(Math.min(amount - chequePart, feeLeft));
  // Anything above cheque + fee just goes on the invoice as a normal payment
  const invoicePart = round2(amount - feePart);
  return { returned: r, chequePart, feePart, invoicePart };
}

/** Add (or with negative numbers remove) paid-back amounts and set/clear "Returned - Paid". */
export async function addReturnedChequeRecovery(returnedPaymentId: string, chequeDelta: number, feeDelta: number) {
  const { data: r } = await supabaseAdmin
    .from("payments")
    .select("amount, return_fee, return_fee_paid, return_recovered")
    .eq("id", returnedPaymentId)
    .single();
  if (!r) return;
  const recovered = round2(Math.max(0, Number(r.return_recovered || 0) + chequeDelta));
  const feePaid = round2(Math.max(0, Number(r.return_fee_paid || 0) + feeDelta));
  const done = recovered >= Number(r.amount || 0) - 0.009 && feePaid >= Number(r.return_fee || 0) - 0.009;
  await supabaseAdmin
    .from("payments")
    .update({
      return_recovered: recovered,
      return_fee_paid: feePaid,
      return_settled_at: done ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", returnedPaymentId);
}

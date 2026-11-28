import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { addReturnedChequeRecovery, chargeReturnChequeFee } from "@/lib/returned-cheques";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { chequeStatus, depositAccountId } = body;

    if (!chequeStatus) {
      return NextResponse.json({ error: "chequeStatus is required" }, { status: 400 });
    }

    const validStatuses = ["Pending", "Deposited", "Cleared", "Bounced", "Returned"];
    if (!validStatuses.includes(chequeStatus)) {
      return NextResponse.json({ error: "Invalid cheque status" }, { status: 400 });
    }

    // Fetch current payment with all fields needed for reversal
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("payments")
      .select("amount, deposit_account_id, cheque_status, invoice_id, customer_id, is_return_fee, recovers_payment_id")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    const updatePayload: Record<string, unknown> = {
      cheque_status: chequeStatus,
      updated_at: new Date().toISOString(),
    };

    // Save deposit account when marking as Deposited
    if (depositAccountId) {
      updatePayload.deposit_account_id = depositAccountId;
    }

    // Update the payment status
    const { data, error } = await supabaseAdmin
      .from("payments")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    // When cheque is Cleared, record transaction and directly update bank account balance
    if (chequeStatus === "Cleared") {
      const resolvedAccountId = depositAccountId || existing.deposit_account_id;

      if (resolvedAccountId) {
        const { error: txError } = await supabaseAdmin
          .from("account_transactions")
          .insert({
            transaction_no: `CHQ-CLR-${id.substring(0, 8).toUpperCase()}-${Date.now()}`,
            transaction_type: "Cheque Cleared",
            from_account_id: null,
            to_account_id: resolvedAccountId,
            amount: Number(existing.amount),
            transaction_date: new Date().toISOString().split("T")[0],
            description: `Cheque cleared — ref ${id.substring(0, 8).toUpperCase()}`,
            payment_id: id,
          });

        if (txError) {
          console.error("Failed to create account transaction for cleared cheque:", txError);
        }

        // Directly update bank account current_balance
        const { data: accountData, error: fetchBalanceError } = await supabaseAdmin
          .from("bank_accounts")
          .select("current_balance")
          .eq("id", resolvedAccountId)
          .single();

        if (fetchBalanceError || !accountData) {
          console.error("Failed to fetch account balance:", fetchBalanceError);
        } else {
          const newBalance = Number(accountData.current_balance || 0) + Number(existing.amount);
          const { error: balanceError } = await supabaseAdmin
            .from("bank_accounts")
            .update({ current_balance: newBalance, updated_at: new Date().toISOString() })
            .eq("id", resolvedAccountId);

          if (balanceError) {
            console.error("Failed to update account balance:", balanceError);
          }
        }
      }
    }

    // When cheque is Returned — reverse the payment fully
    if (chequeStatus === "Returned") {
      const amount = Number(existing.amount);

      // 1. Restore customer outstanding balance
      if (existing.customer_id) {
        const { data: customer } = await supabaseAdmin
          .from("customers")
          .select("outstanding_balance")
          .eq("id", existing.customer_id)
          .single();

        if (customer) {
          await supabaseAdmin
            .from("customers")
            .update({
              outstanding_balance: Number(customer.outstanding_balance || 0) + amount,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.customer_id);
        }
      }

      // 1a. Standard bank charge for a returned cheque (once per cheque)
      if (existing.cheque_status !== "Returned") {
        await chargeReturnChequeFee(id);
      }

      // 1b. This cheque was paying back an earlier returned cheque — that one is owed again
      if (existing.recovers_payment_id && existing.cheque_status !== "Returned") {
        await addReturnedChequeRecovery(
          existing.recovers_payment_id,
          existing.is_return_fee ? 0 : -amount,
          existing.is_return_fee ? -amount : 0
        );
      }

      // 2. Reverse invoice paid_amount and recalculate status
      //    (a returned-cheque bank fee was never on the invoice)
      if (existing.invoice_id && !existing.is_return_fee) {
        const { data: invoice } = await supabaseAdmin
          .from("invoices")
          .select("paid_amount, total_amount")
          .eq("id", existing.invoice_id)
          .single();

        if (invoice) {
          const newPaidAmount = Math.max(0, Number(invoice.paid_amount || 0) - amount);
          const isFullyPaid = (Number(invoice.total_amount) - newPaidAmount) < 100;
          const finalPaidAmount = isFullyPaid ? Number(invoice.total_amount) : newPaidAmount;
          const newStatus =
            finalPaidAmount <= 0 ? "Unpaid" :
            isFullyPaid ? "Paid" : "Partial";

          await supabaseAdmin
            .from("invoices")
            .update({
              paid_amount: finalPaidAmount,
              status: newStatus,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.invoice_id);
        }
      }

      // 3. If the cheque was previously Cleared, reverse the bank account balance
      if (existing.cheque_status === "Cleared") {
        const resolvedAccountId = existing.deposit_account_id;
        if (resolvedAccountId) {
          const { data: accountData } = await supabaseAdmin
            .from("bank_accounts")
            .select("current_balance")
            .eq("id", resolvedAccountId)
            .single();

          if (accountData) {
            const newBalance = Number(accountData.current_balance || 0) - amount;
            await supabaseAdmin
              .from("bank_accounts")
              .update({ current_balance: newBalance, updated_at: new Date().toISOString() })
              .eq("id", resolvedAccountId);

            // Record the reversal transaction
            await supabaseAdmin
              .from("account_transactions")
              .insert({
                transaction_no: `CHQ-RTN-${id.substring(0, 8).toUpperCase()}-${Date.now()}`,
                transaction_type: "Withdrawal",
                from_account_id: resolvedAccountId,
                to_account_id: null,
                amount,
                transaction_date: new Date().toISOString().split("T")[0],
                description: `Cheque returned — ref ${id.substring(0, 8).toUpperCase()}`,
                payment_id: id,
              });
          }
        }
      }
    }

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error("PATCH /api/payments/[id]/status error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

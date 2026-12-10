// Bulk approve rules for Pending orders.
// An order can be approved in bulk only when:
//  1. The customer has no unpaid bill that is too old:
//     - bills with Orange / Sierra / Wireman / Water Tec items: under 65 days
//     - all other bills: under 95 days
//  2. No line price was changed from the item's selling price.
//  3. No line is below its minimum-price rule (the red warning on the order page).
// Anything else stays in Pending for manual review.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import {
  DEFAULT_DISCOUNT_LIMITS,
  DISCOUNT_LIMITS_KEY,
  checkDiscountLimit,
  normalizeDiscountLimits,
  type DiscountLimit,
} from "@/lib/discount-limits";

export const AGENCY_BILL_MAX_DAYS = 65;
export const OTHER_BILL_MAX_DAYS = 95;

export interface BulkApproveCheck {
  id: string;
  invoiceNo: string;
  shopName: string;
  eligible: boolean;
  reasons: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Orange (Orel), Sierra, Wireman or Water Tec item. */
export function isShortCreditSupplier(name?: string | null): boolean {
  const s = (name || "").toLowerCase().replace(/[^a-z]/g, "");
  return (
    s.includes("orange") ||
    s.includes("orel") ||
    s.includes("sierra") ||
    s.includes("wireman") ||
    s.includes("watertec")
  );
}

const SHORT_CREDIT_BUSINESSES = new Set<string>([
  BUSINESS_IDS.ORANGE_AGENCY,
  BUSINESS_IDS.SIERRA_AGENCY,
  BUSINESS_IDS.WIREMAN_AGENCY,
]);

const one = <T,>(v: T | T[] | null | undefined): T | undefined =>
  Array.isArray(v) ? v[0] : v ?? undefined;

async function loadDiscountLimits(): Promise<DiscountLimit[]> {
  const { data } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", DISCOUNT_LIMITS_KEY)
    .maybeSingle();
  const raw = (data?.value as any)?.limits;
  return Array.isArray(raw) ? normalizeDiscountLimits(raw) : DEFAULT_DISCOUNT_LIMITS;
}

export async function checkBulkApprove(orderIds: string[]): Promise<BulkApproveCheck[]> {
  const ids = [...new Set(orderIds.filter(Boolean))];
  if (ids.length === 0) return [];

  const [{ data: orders, error }, limits] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select(
        `id, status, notes, customer_id,
         customers ( shop_name ),
         invoices ( invoice_no ),
         order_items (
           quantity, free_quantity, unit_price, total_price,
           products ( name, selling_price, mrp, category, sub_category )
         )`
      )
      .in("id", ids),
    loadDiscountLimits(),
  ]);
  if (error) throw error;

  // Unpaid bills of every customer involved, in one query
  const customerIds = [...new Set((orders || []).map((o: any) => o.customer_id).filter(Boolean))];
  const billsByCustomer = new Map<string, any[]>();
  if (customerIds.length > 0) {
    const { data: bills, error: billErr } = await supabaseAdmin
      .from("invoices")
      .select(
        `id, invoice_no, manual_invoice_no, customer_id, order_id, status,
         total_amount, paid_amount, due_amount, created_at,
         orders ( business_id, order_date, status,
           order_items ( products ( supplier_name, brand ) ) )`
      )
      .in("customer_id", customerIds)
      .neq("status", "Paid");
    if (billErr) throw billErr;
    for (const b of bills || []) {
      const list = billsByCustomer.get(b.customer_id) || [];
      list.push(b);
      billsByCustomer.set(b.customer_id, list);
    }
  }

  const now = Date.now();
  const byId = new Map((orders || []).map((o: any) => [o.id, o]));

  return ids.map((id) => {
    const o: any = byId.get(id);
    if (!o) {
      return { id, invoiceNo: "-", shopName: "-", eligible: false, reasons: ["Order not found"] };
    }
    const reasons: string[] = [];
    const invoiceNo = one<any>(o.invoices)?.invoice_no || "N/A";
    const shopName = one<any>(o.customers)?.shop_name || "Unknown";

    if (o.status !== "Pending") reasons.push(`Already ${o.status}`);
    if (String(o.notes || "").includes("[CANCEL_REQUEST:")) reasons.push("Has a cancel request");

    // 1. Old unpaid bills
    for (const b of billsByCustomer.get(o.customer_id) || []) {
      if (b.order_id === o.id || b.status === "Cancelled") continue;
      const ord: any = one(b.orders);
      if (ord?.status === "Cancelled" || ord?.status === "Pending") continue;
      const due = Number(
        b.due_amount ?? Math.max(0, Number(b.total_amount || 0) - Number(b.paid_amount || 0))
      );
      if (due <= 0.01) continue;

      const days = Math.floor((now - new Date(ord?.order_date || b.created_at).getTime()) / DAY_MS);
      const shortCredit =
        SHORT_CREDIT_BUSINESSES.has(ord?.business_id) ||
        (ord?.order_items || []).some((it: any) => {
          const p: any = one(it?.products);
          return isShortCreditSupplier(p?.supplier_name) || isShortCreditSupplier(p?.brand);
        });
      const max = shortCredit ? AGENCY_BILL_MAX_DAYS : OTHER_BILL_MAX_DAYS;
      if (days >= max) {
        reasons.push(
          `Bill ${b.manual_invoice_no || b.invoice_no} is ${days} days old (limit ${max}${
            shortCredit ? ", Orange/Sierra/Wireman/Water Tec" : ""
          }) · due LKR ${due.toLocaleString()}`
        );
      }
    }

    // 2 + 3. Prices
    for (const it of o.order_items || []) {
      const p: any = one(it.products) || {};
      const name = p.name || "Item";
      const price = Number(it.unit_price) || 0;
      const selling = p.selling_price == null ? price : Number(p.selling_price);
      if (Math.abs(price - selling) > 0.005) {
        reasons.push(`Price changed: ${name} ${price.toLocaleString()} (list ${selling.toLocaleString()})`);
        continue;
      }
      const issue = checkDiscountLimit(
        {
          category: p.category,
          subCategory: p.sub_category,
          mrp: Number(p.mrp) || 0,
          sellingPrice: selling,
          qty: Number(it.quantity) || 0,
          free: Number(it.free_quantity) || 0,
          total: Number(it.total_price) || 0,
        },
        limits
      );
      if (issue) reasons.push(`Price too low: ${name} (${issue.ruleName})`);
    }

    return { id, invoiceNo, shopName, eligible: reasons.length === 0, reasons };
  });
}

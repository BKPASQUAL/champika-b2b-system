import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  BILL_CATEGORIES_SETTING_KEY,
  DEFAULT_BILL_CATEGORIES,
  doesProductMatchCategory,
  type BillDiscountCategory,
} from "@/lib/bill-categories";

export const dynamic = "force-dynamic";

export interface CustomerCategoryTierInfo {
  unlockedTier: 0 | 1 | 2;
  unlockedPercent: number;
  highestBillAmount: number;
  qualifyingBillCount: number;
}

/**
 * GET /api/customers/[id]/bill-category-tiers
 * Returns each active bill category's permanently unlocked discount tier for this customer
 * based on their past non-cancelled bills in that category:
 *  - Past bill >= tier2Min (e.g. 100,000) -> always unlocked Tier 2 (e.g. 4%)
 *  - Past bill >= tier1Min (e.g. 50,000)  -> always unlocked Tier 1 (e.g. 2%)
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await params;
    if (!customerId) {
      return NextResponse.json({ tiers: {} });
    }

    const { data: catSetting } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", BILL_CATEGORIES_SETTING_KEY)
      .maybeSingle();

    const categories: BillDiscountCategory[] = Array.isArray(catSetting?.value?.categories)
      ? catSetting.value.categories
      : DEFAULT_BILL_CATEGORIES;

    const activeCats = categories.filter(
      (c) => c.isActive && ((c.tier1Min > 0 && c.tier1Percent > 0) || (c.tier2Min > 0 && c.tier2Percent > 0))
    );

    if (activeCats.length === 0) {
      return NextResponse.json({ tiers: {} });
    }

    const minThreshold = Math.min(
      ...activeCats
        .flatMap((c) => [c.tier1Min, c.tier2Min])
        .filter((v) => v > 0)
    );

    // Fetch customer's non-cancelled orders that could reach at least Tier 1
    const { data: orders, error: ordersErr } = await supabaseAdmin
      .from("orders")
      .select("id, total_amount, status, invoices ( total_amount )")
      .eq("customer_id", customerId)
      .neq("status", "Cancelled")
      .gte("total_amount", minThreshold);

    if (ordersErr) throw ordersErr;
    if (!orders || orders.length === 0) {
      return NextResponse.json({ tiers: {} });
    }

    const orderIds = orders.map((o: any) => o.id);
    const { data: orderItems, error: itemsErr } = await supabaseAdmin
      .from("order_items")
      .select("order_id, product_id, products ( id, supplier_name, category )")
      .in("order_id", orderIds);

    if (itemsErr) throw itemsErr;

    const itemsByOrder = new Map<string, any[]>();
    for (const it of orderItems ?? []) {
      const arr = itemsByOrder.get(it.order_id);
      if (arr) arr.push(it);
      else itemsByOrder.set(it.order_id, [it]);
    }

    const tiers: Record<string, CustomerCategoryTierInfo> = {};

    for (const o of orders as any[]) {
      const its = itemsByOrder.get(o.id);
      if (!its || its.length === 0) continue;

      const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
      const billAmount = Math.max(
        Number(o.total_amount || 0),
        Number(inv?.total_amount || 0)
      );

      for (const cat of activeCats) {
        const allMatch = its.every((it) =>
          doesProductMatchCategory(
            {
              id: it.product_id || it.products?.id,
              supplier_name: it.products?.supplier_name,
              category: it.products?.category,
            },
            cat
          )
        );
        if (!allMatch) continue;

        const existing = tiers[cat.id] || {
          unlockedTier: 0 as 0 | 1 | 2,
          unlockedPercent: 0,
          highestBillAmount: 0,
          qualifyingBillCount: 0,
        };

        let billTier: 0 | 1 | 2 = 0;
        let billPercent = 0;

        if (cat.tier2Min > 0 && cat.tier2Percent > 0 && billAmount >= cat.tier2Min) {
          billTier = 2;
          billPercent = cat.tier2Percent;
        } else if (cat.tier1Min > 0 && cat.tier1Percent > 0 && billAmount >= cat.tier1Min) {
          billTier = 1;
          billPercent = cat.tier1Percent;
        }

        if (billTier > 0) {
          existing.qualifyingBillCount += 1;
          existing.highestBillAmount = Math.max(existing.highestBillAmount, billAmount);
          if (billTier > existing.unlockedTier) {
            existing.unlockedTier = billTier;
            existing.unlockedPercent = billPercent;
          }
          tiers[cat.id] = existing;
        }
      }
    }

    return NextResponse.json({ tiers });
  } catch (error: any) {
    console.error("Error fetching customer bill category tiers:", error);
    return NextResponse.json({ tiers: {} });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  DEFAULT_DISCOUNT_LIMITS,
  DISCOUNT_LIMITS_KEY,
  normalizeDiscountLimits,
} from "@/lib/discount-limits";

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", DISCOUNT_LIMITS_KEY)
      .single();

    if (error || !Array.isArray(data?.value?.limits)) {
      return NextResponse.json({ limits: DEFAULT_DISCOUNT_LIMITS });
    }
    return NextResponse.json({ limits: normalizeDiscountLimits(data.value.limits) });
  } catch {
    return NextResponse.json({ limits: DEFAULT_DISCOUNT_LIMITS });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const limits = normalizeDiscountLimits(body?.limits);

    const { error } = await supabaseAdmin
      .from("app_settings")
      .upsert(
        { key: DISCOUNT_LIMITS_KEY, value: { limits }, updated_at: new Date().toISOString() },
        { onConflict: "key" }
      );
    if (error) throw error;

    return NextResponse.json({ success: true, limits });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

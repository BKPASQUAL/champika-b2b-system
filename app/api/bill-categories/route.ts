import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  BILL_CATEGORIES_SETTING_KEY,
  DEFAULT_BILL_CATEGORIES,
  type BillDiscountCategory,
} from "@/lib/bill-categories";

export const dynamic = "force-dynamic";

async function loadCategories(): Promise<BillDiscountCategory[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", BILL_CATEGORIES_SETTING_KEY)
      .maybeSingle();

    if (error || !data?.value || !Array.isArray(data.value.categories)) {
      return DEFAULT_BILL_CATEGORIES;
    }

    return data.value.categories as BillDiscountCategory[];
  } catch {
    return DEFAULT_BILL_CATEGORIES;
  }
}

async function saveCategories(categories: BillDiscountCategory[]) {
  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      key: BILL_CATEGORIES_SETTING_KEY,
      value: { categories },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );
  if (error) throw error;
  return categories;
}

export async function GET() {
  try {
    const categories = await loadCategories();
    return NextResponse.json({ categories });
  } catch (error: any) {
    console.error("Error fetching bill categories:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to load bill categories" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Replace full array if provided
    if (Array.isArray(body.categories)) {
      const saved = await saveCategories(body.categories);
      return NextResponse.json({ success: true, categories: saved });
    }

    // Delete a category by id
    if (body.action === "delete" && typeof body.id === "string") {
      const existing = await loadCategories();
      const filtered = existing.filter((c) => c.id !== body.id);
      const saved = await saveCategories(filtered);
      return NextResponse.json({ success: true, categories: saved });
    }

    // Assign or unassign a single product to a bill category (enforcing exclusivity)
    if (body.action === "assign-product" && typeof body.productId === "string") {
      const pid = body.productId;
      const targetCatId = typeof body.categoryId === "string" && body.categoryId ? body.categoryId : null;
      const existing = await loadCategories();
      const next = existing.map((c) => {
        const without = c.productIds.filter((id) => id !== pid);
        if (targetCatId && c.id === targetCatId) {
          return { ...c, productIds: [...without, pid] };
        }
        return { ...c, productIds: without };
      });
      const saved = await saveCategories(next);
      return NextResponse.json({ success: true, categories: saved });
    }

    // Upsert single category
    const cat = body.category as BillDiscountCategory | undefined;
    if (!cat || !cat.name?.trim()) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 });
    }

    const sanitized: BillDiscountCategory = {
      id: cat.id || `cat-${Date.now()}`,
      name: cat.name.trim(),
      code: (cat.code || cat.name).trim().slice(0, 12).toUpperCase(),
      color: ["sky", "emerald", "violet", "amber", "rose"].includes(cat.color)
        ? cat.color
        : "sky",
      isActive: cat.isActive !== false,
      countsTowardTarget: Boolean(cat.countsTowardTarget),
      suppliers: Array.isArray(cat.suppliers) ? cat.suppliers.filter(Boolean) : [],
      productCategories: Array.isArray(cat.productCategories)
        ? cat.productCategories.filter(Boolean)
        : [],
      productIds: Array.isArray(cat.productIds) ? cat.productIds.filter(Boolean) : [],
      tier1Min: Math.max(0, Number(cat.tier1Min) || 0),
      tier1Percent: Math.max(0, Math.min(100, Number(cat.tier1Percent) || 0)),
      tier2Min: Math.max(0, Number(cat.tier2Min) || 0),
      tier2Percent: Math.max(0, Math.min(100, Number(cat.tier2Percent) || 0)),
      cashDiscountPercent: Math.max(0, Math.min(100, Number(cat.cashDiscountPercent) || 0)),
    };

    const existing = await loadCategories();

    // Enforce exclusivity: a supplier, product category, or specific product cannot belong to two categories
    const others = existing.filter((c) => c.id !== sanitized.id);
    const norm = (s: string) => s.trim().toLowerCase();

    for (const other of others) {
      const dupSup = sanitized.suppliers.find((s) =>
        other.suppliers.some((os) => norm(os) === norm(s))
      );
      if (dupSup) {
        return NextResponse.json(
          { error: `Supplier "${dupSup}" is already assigned to "${other.name}". A supplier/product cannot be in two categories.` },
          { status: 400 }
        );
      }

      const dupCat = sanitized.productCategories.find((c) =>
        other.productCategories.some((oc) => norm(oc) === norm(c))
      );
      if (dupCat) {
        return NextResponse.json(
          { error: `Product category "${dupCat}" is already assigned to "${other.name}". Items cannot be in two categories.` },
          { status: 400 }
        );
      }

      const dupProd = sanitized.productIds.find((pid) => other.productIds.includes(pid));
      if (dupProd) {
        return NextResponse.json(
          { error: `One or more selected products are already assigned to "${other.name}". A product cannot be in two categories.` },
          { status: 400 }
        );
      }
    }

    const idx = existing.findIndex((c) => c.id === sanitized.id);
    const next =
      idx >= 0
        ? existing.map((c, i) => (i === idx ? sanitized : c))
        : [...existing, sanitized];

    const saved = await saveCategories(next);
    return NextResponse.json({ success: true, category: sanitized, categories: saved });
  } catch (error: any) {
    console.error("Error saving bill categories:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to save bill categories" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import {
  computeChTargetsReport,
  getChTargetConfig,
  saveChTargetConfig,
} from "@/lib/ch-targets";

export const dynamic = "force-dynamic";

/**
 * GET /api/ch-targets
 * Query params:
 *   month=YYYY-MM (defaults to current Sri Lanka month)
 *   categoryId=<id> (optional — target category to inspect; defaults to first target-enabled category)
 *   repId=<uuid>  (optional — filter to a single sales rep; also returns repCategorySummaries across all target categories)
 *   businessId=<uuid> (optional)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month") || undefined;
    const repId = searchParams.get("repId");
    const businessId = searchParams.get("businessId");
    const categoryId = searchParams.get("categoryId");

    const report = await computeChTargetsReport({ month, repId, businessId, categoryId });
    return NextResponse.json(report);
  } catch (error: any) {
    console.error("Error computing bill targets:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to load bill target analytics" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ch-targets
 * Updates per-category default target and/or individual rep monthly targets (used by Distribution Office).
 * Body:
 *   { categoryId?: string, defaultTarget?: number, repId?: string, monthlyTarget?: number, month?: string, monthTarget?: number | null }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const current = await getChTargetConfig();
    const next = {
      defaultTarget: current.defaultTarget,
      repTargets: { ...current.repTargets },
      categoryTargets: { ...(current.categoryTargets || {}) },
    };

    const catId = typeof body.categoryId === "string" && body.categoryId ? body.categoryId : null;

    if (catId) {
      const existingCat = next.categoryTargets[catId] || {
        defaultTarget: current.defaultTarget,
        repTargets: {},
      };
      const updatedCat = {
        defaultTarget:
          typeof body.defaultTarget === "number" && body.defaultTarget >= 0
            ? Number(body.defaultTarget)
            : existingCat.defaultTarget,
        repTargets: { ...(existingCat.repTargets || {}) },
      };

      if (body.repId && typeof body.repId === "string") {
        const existingRep = updatedCat.repTargets[body.repId] || {
          monthlyTarget: updatedCat.defaultTarget,
          monthOverrides: {},
        };
        const updatedRep = {
          monthlyTarget:
            typeof body.monthlyTarget === "number" && body.monthlyTarget >= 0
              ? Number(body.monthlyTarget)
              : existingRep.monthlyTarget,
          monthOverrides: { ...(existingRep.monthOverrides || {}) },
        };
        if (body.month && /^\d{4}-\d{2}$/.test(body.month)) {
          if (body.monthTarget === null || body.monthTarget === "") {
            delete updatedRep.monthOverrides[body.month];
          } else if (typeof body.monthTarget === "number" && body.monthTarget >= 0) {
            updatedRep.monthOverrides[body.month] = Number(body.monthTarget);
          }
        }
        updatedCat.repTargets[body.repId] = updatedRep;
      }

      next.categoryTargets[catId] = updatedCat;
    } else {
      // Legacy fallback when categoryId is omitted
      if (typeof body.defaultTarget === "number" && body.defaultTarget >= 0) {
        next.defaultTarget = Number(body.defaultTarget);
      }
      if (body.repId && typeof body.repId === "string") {
        const existing = next.repTargets[body.repId] || {
          monthlyTarget: next.defaultTarget,
          monthOverrides: {},
        };
        next.repTargets[body.repId] = {
          monthlyTarget:
            typeof body.monthlyTarget === "number" && body.monthlyTarget >= 0
              ? Number(body.monthlyTarget)
              : existing.monthlyTarget,
          monthOverrides: existing.monthOverrides,
        };
      }
    }

    const saved = await saveChTargetConfig(next);
    return NextResponse.json({ success: true, config: saved });
  } catch (error: any) {
    console.error("Error saving bill target config:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to save bill target settings" },
      { status: 500 }
    );
  }
}

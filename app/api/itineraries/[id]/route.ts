import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { z } from "zod";

export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  action: z.enum(["approve", "reject", "reopen"]),
  reviewedBy: z.string().uuid().optional().nullable(),
  reviewNote: z.string().max(500).optional().default(""),
});

/**
 * PATCH /api/itineraries/[id]
 * Approve, Reject, or Reopen (back to Draft) a rep's monthly itinerary.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review payload" },
        { status: 400 }
      );
    }

    const { action, reviewedBy, reviewNote } = parsed.data;
    const nowIso = new Date().toISOString();

    const statusMap = {
      approve: "Approved",
      reject: "Rejected",
      reopen: "Draft",
    } as const;

    const nextStatus = statusMap[action];

    const { data, error } = await supabaseAdmin
      .from("rep_itineraries")
      .update({
        status: nextStatus,
        reviewed_by: reviewedBy || null,
        reviewed_at: nowIso,
        review_note: reviewNote.trim() || null,
        updated_at: nowIso,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "Itinerary not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      id: data.id,
      status: data.status,
      reviewNote: data.review_note,
      reviewedAt: data.reviewed_at,
    });
  } catch (error: any) {
    console.error("Error updating itinerary status:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to update itinerary status" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  buildFullMonthDays,
  getSriLankaCurrentMonth,
  getSriLankaToday,
  type ItineraryDayRecord,
  type ItineraryDayType,
  type ItineraryStatus,
  type RepItineraryRecord,
  type TodayRepItineraryRow,
} from "@/lib/itinerary";
import { z } from "zod";

export const dynamic = "force-dynamic";

const dayInputSchema = z.object({
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format"),
  dayType: z.enum(["Unset", "Working", "Off", "Leave", "Holiday"]),
  routeArea: z.string().max(300).optional().default(""),
  notes: z.string().max(500).optional().default(""),
});

const upsertItinerarySchema = z.object({
  repId: z.string().uuid("Invalid rep ID"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM"),
  action: z.enum(["save_draft", "submit", "admin_save"]).default("save_draft"),
  actorId: z.string().uuid().optional().nullable(),
  approveOnSave: z.boolean().optional().default(false),
  days: z.array(dayInputSchema),
});

function isMissingTableError(error: any): boolean {
  const code = error?.code || "";
  const msg = String(error?.message || "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("rep_itineraries") && msg.includes("does not exist") ||
    msg.includes("Could not find the table")
  );
}

/**
 * GET /api/itineraries
 * Query params:
 *   month=YYYY-MM (defaults to current Sri Lanka month)
 *   date=YYYY-MM-DD (defaults to today in Sri Lanka; used for Today's All Reps overview)
 *   repId=<uuid> (optional)
 *   businessId=<uuid> (optional — filters reps to those assigned/accessible to this business)
 *   status=Draft|Submitted|Approved|Rejected (optional)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month") || getSriLankaCurrentMonth();
    const overviewDate = searchParams.get("date") || getSriLankaToday();
    const repId = searchParams.get("repId");
    const businessId = searchParams.get("businessId");
    const statusFilter = searchParams.get("status");

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: "Invalid month format (expected YYYY-MM)" }, { status: 400 });
    }

    // 1. Fetch active sales reps
    let repQuery = supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, phone, role, is_active, business_id, businesses(name)")
      .eq("role", "rep")
      .order("full_name", { ascending: true });

    if (repId) {
      repQuery = repQuery.eq("id", repId);
    } else {
      repQuery = repQuery.eq("is_active", true);
    }

    const { data: rawReps, error: repError } = await repQuery;
    if (repError) throw repError;

    // Fetch multi-business access for reps so Distribution Office sees all reps with distribution access
    const rawRepIds = (rawReps || []).map((r: any) => r.id);
    const { data: accessRows } = rawRepIds.length
      ? await supabaseAdmin
          .from("user_business_access")
          .select("user_id, business_id")
          .in("user_id", rawRepIds)
      : { data: [] };

    const accessMap = new Map<string, Set<string>>();
    for (const row of accessRows || []) {
      if (!accessMap.has(row.user_id)) accessMap.set(row.user_id, new Set());
      accessMap.get(row.user_id)!.add(row.business_id);
    }

    const scopedReps = (rawReps || [])
      .filter((r: any) => {
        if (!businessId || repId) return true;
        if (r.business_id === businessId) return true;
        return accessMap.get(r.id)?.has(businessId) ?? false;
      })
      .map((r: any) => ({
        id: r.id as string,
        fullName: (r.full_name || r.email || "Sales Rep") as string,
        email: (r.email || "") as string,
        phone: (r.phone || "") as string,
        businessId: (r.business_id || null) as string | null,
        businessName: (Array.isArray(r.businesses)
          ? r.businesses[0]?.name
          : r.businesses?.name) || null,
      }));

    const scopedRepIds = scopedReps.map((r) => r.id);
    const repById = new Map(scopedReps.map((r) => [r.id, r]));

    // 2. Fetch distinct route suggestions from customers table
    let routeQuery = supabaseAdmin
      .from("customers")
      .select("route")
      .not("route", "is", null)
      .neq("route", "")
      .limit(2000);

    if (businessId) {
      routeQuery = routeQuery.eq("business_id", businessId);
    }

    const { data: routeRows } = await routeQuery;
    const routeSet = new Set<string>();
    for (const row of routeRows || []) {
      const cleaned = String(row.route || "").trim();
      if (cleaned && cleaned.toLowerCase() !== "general") {
        routeSet.add(cleaned);
      }
    }
    const routeSuggestions = Array.from(routeSet).sort((a, b) => a.localeCompare(b));

    // 3. Fetch monthly itineraries for scoped reps
    const overviewMonth = overviewDate.slice(0, 7);
    const monthsToFetch = Array.from(new Set([month, overviewMonth]));

    let itinRows: any[] = [];
    if (scopedRepIds.length > 0) {
      const { data, error: itinError } = await supabaseAdmin
        .from("rep_itineraries")
        .select("*")
        .in("rep_id", scopedRepIds)
        .in("month", monthsToFetch)
        .order("updated_at", { ascending: false });

      if (itinError) {
        if (isMissingTableError(itinError)) {
          return NextResponse.json(
            {
              error:
                "Itinerary tables are not set up yet. Please run supabase/migrations/create_rep_itineraries.sql in Supabase SQL Editor.",
              migrationRequired: true,
              month,
              date: overviewDate,
              reps: scopedReps,
              itineraries: [],
              todayOverview: [],
              routeSuggestions,
            },
            { status: 503 }
          );
        }
        throw itinError;
      }
      itinRows = data || [];
    }

    // Fetch reviewer names
    const reviewerIds = Array.from(
      new Set(itinRows.map((i) => i.reviewed_by).filter(Boolean))
    );
    const reviewerMap = new Map<string, string>();
    if (reviewerIds.length > 0) {
      const { data: reviewers } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email")
        .in("id", reviewerIds);
      for (const rv of reviewers || []) {
        reviewerMap.set(rv.id, rv.full_name || rv.email || "Reviewer");
      }
    }

    // Fetch days for all fetched itineraries
    const itinIds = itinRows.map((i) => i.id);
    let dayRows: any[] = [];
    if (itinIds.length > 0) {
      const { data: dData, error: dError } = await supabaseAdmin
        .from("rep_itinerary_days")
        .select("*")
        .in("itinerary_id", itinIds)
        .order("plan_date", { ascending: true });
      if (dError) throw dError;
      dayRows = dData || [];
    }

    const daysByItinId = new Map<string, ItineraryDayRecord[]>();
    for (const d of dayRows) {
      if (!daysByItinId.has(d.itinerary_id)) {
        daysByItinId.set(d.itinerary_id, []);
      }
      daysByItinId.get(d.itinerary_id)!.push({
        id: d.id,
        planDate: String(d.plan_date).slice(0, 10),
        dayType: d.day_type as ItineraryDayType,
        routeArea: d.route_area || "",
        notes: d.notes || "",
      });
    }

    // 4. Build monthly itinerary records for `month`
    const monthItineraries: RepItineraryRecord[] = itinRows
      .filter((row) => row.month === month)
      .filter((row) => !statusFilter || statusFilter === "All" || row.status === statusFilter)
      .map((row) => {
        const rep = repById.get(row.rep_id);
        const savedDays = daysByItinId.get(row.id) || [];
        const fullDays = buildFullMonthDays(month, savedDays);
        const workingDaysCount = fullDays.filter((d) => d.dayType === "Working").length;
        const offDaysCount = fullDays.filter(
          (d) => d.dayType === "Off" || d.dayType === "Leave" || d.dayType === "Holiday"
        ).length;
        const plannedRoutesCount = fullDays.filter(
          (d) => d.dayType === "Working" && d.routeArea.trim().length > 0
        ).length;

        return {
          id: row.id,
          repId: row.rep_id,
          repName: rep?.fullName || "Sales Rep",
          repEmail: rep?.email || "",
          repPhone: rep?.phone || "",
          businessId: row.business_id || rep?.businessId || null,
          businessName: rep?.businessName || null,
          month: row.month,
          status: row.status as ItineraryStatus,
          submittedAt: row.submitted_at,
          reviewedBy: row.reviewed_by,
          reviewedByName: row.reviewed_by ? reviewerMap.get(row.reviewed_by) || null : null,
          reviewedAt: row.reviewed_at,
          reviewNote: row.review_note,
          updatedAt: row.updated_at,
          days: fullDays,
          workingDaysCount,
          offDaysCount,
          plannedRoutesCount,
        };
      });

    // 5. Build Today's (or selected date's) All-Reps Overview
    const overviewItinByRep = new Map<string, any>();
    for (const row of itinRows) {
      if (row.month === overviewMonth) {
        overviewItinByRep.set(row.rep_id, row);
      }
    }

    const todayOverview: TodayRepItineraryRow[] = scopedReps.map((rep) => {
      const itin = overviewItinByRep.get(rep.id);
      if (!itin) {
        return {
          repId: rep.id,
          repName: rep.fullName,
          repEmail: rep.email,
          repPhone: rep.phone,
          businessId: rep.businessId,
          businessName: rep.businessName,
          itineraryId: null,
          itineraryStatus: "Not Created",
          planDate: overviewDate,
          dayType: "Unplanned",
          routeArea: "",
          notes: "",
        };
      }
      const savedDays = daysByItinId.get(itin.id) || [];
      const dayMatch = savedDays.find((d) => d.planDate === overviewDate);
      return {
        repId: rep.id,
        repName: rep.fullName,
        repEmail: rep.email,
        repPhone: rep.phone,
        businessId: rep.businessId,
        businessName: rep.businessName,
        itineraryId: itin.id,
        itineraryStatus: itin.status as ItineraryStatus,
        planDate: overviewDate,
        dayType: dayMatch ? dayMatch.dayType : "Unplanned",
        routeArea: dayMatch ? dayMatch.routeArea : "",
        notes: dayMatch ? dayMatch.notes : "",
      };
    });

    return NextResponse.json({
      month,
      date: overviewDate,
      reps: scopedReps,
      itineraries: monthItineraries,
      todayOverview,
      routeSuggestions,
    });
  } catch (error: any) {
    console.error("Error fetching itineraries:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch itineraries" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/itineraries
 * Create or update a rep's monthly itinerary and its days.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = upsertItinerarySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid itinerary payload" },
        { status: 400 }
      );
    }

    const { repId, month, action, actorId, approveOnSave, days } = parsed.data;

    // Validate all planDates belong to the target month
    const invalidDate = days.find((d) => !d.planDate.startsWith(`${month}-`));
    if (invalidDate) {
      return NextResponse.json(
        { error: `Date ${invalidDate.planDate} does not belong to month ${month}` },
        { status: 400 }
      );
    }

    // Validate on submit: at least one working day with route/area
    if (action === "submit") {
      const plannedWorking = days.filter(
        (d) => d.dayType === "Working" && d.routeArea.trim().length > 0
      );
      if (plannedWorking.length === 0) {
        return NextResponse.json(
          { error: "Please enter a route/area for at least one working day before submitting." },
          { status: 400 }
        );
      }
    }

    // Fetch rep profile for business_id
    const { data: repProfile, error: repErr } = await supabaseAdmin
      .from("profiles")
      .select("id, business_id")
      .eq("id", repId)
      .maybeSingle();

    if (repErr) throw repErr;
    if (!repProfile) {
      return NextResponse.json({ error: "Sales rep not found" }, { status: 404 });
    }

    // Check existing itinerary
    const { data: existing, error: existingErr } = await supabaseAdmin
      .from("rep_itineraries")
      .select("*")
      .eq("rep_id", repId)
      .eq("month", month)
      .maybeSingle();

    if (existingErr) {
      if (isMissingTableError(existingErr)) {
        return NextResponse.json(
          {
            error:
              "Itinerary tables are not set up yet. Please run supabase/migrations/create_rep_itineraries.sql in Supabase SQL Editor.",
            migrationRequired: true,
          },
          { status: 503 }
        );
      }
      throw existingErr;
    }

    // Reps cannot overwrite an already-Approved itinerary
    if (existing && existing.status === "Approved" && action !== "admin_save") {
      return NextResponse.json(
        {
          error:
            "This itinerary is already Approved. Contact Admin or Office Distribution to make changes.",
        },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    let nextStatus: ItineraryStatus = existing?.status || "Draft";
    let submittedAt = existing?.submitted_at || null;
    let reviewedBy = existing?.reviewed_by || null;
    let reviewedAt = existing?.reviewed_at || null;
    let reviewNote = existing?.review_note || null;

    if (action === "save_draft") {
      nextStatus = existing?.status === "Submitted" ? "Submitted" : "Draft";
    } else if (action === "submit") {
      nextStatus = "Submitted";
      submittedAt = nowIso;
      reviewNote = null;
    } else if (action === "admin_save") {
      if (approveOnSave) {
        nextStatus = "Approved";
        reviewedBy = actorId || reviewedBy;
        reviewedAt = nowIso;
      } else if (!existing) {
        nextStatus = "Approved";
        reviewedBy = actorId || null;
        reviewedAt = nowIso;
      }
    }

    let itineraryId: string;
    if (existing) {
      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("rep_itineraries")
        .update({
          business_id: existing.business_id || repProfile.business_id || null,
          status: nextStatus,
          submitted_at: submittedAt,
          reviewed_by: reviewedBy,
          reviewed_at: reviewedAt,
          review_note: reviewNote,
          updated_at: nowIso,
        })
        .eq("id", existing.id)
        .select("id")
        .single();
      if (updateErr) throw updateErr;
      itineraryId = updated.id;
    } else {
      const { data: created, error: insertErr } = await supabaseAdmin
        .from("rep_itineraries")
        .insert({
          rep_id: repId,
          business_id: repProfile.business_id || null,
          month,
          status: nextStatus,
          submitted_at: submittedAt,
          reviewed_by: reviewedBy,
          reviewed_at: reviewedAt,
          review_note: reviewNote,
          updated_at: nowIso,
        })
        .select("id")
        .single();
      if (insertErr) throw insertErr;
      itineraryId = created.id;
    }

    // Upsert selected days and remove any days cleared back to Unset
    if (days.length > 0) {
      const selectedDays = days.filter((d) => d.dayType !== "Unset");
      const unsetDates = days
        .filter((d) => d.dayType === "Unset")
        .map((d) => d.planDate);

      if (selectedDays.length > 0) {
        const dayPayloads = selectedDays.map((d) => ({
          itinerary_id: itineraryId,
          plan_date: d.planDate,
          day_type: d.dayType,
          route_area: d.dayType === "Working" ? d.routeArea.trim() : "",
          notes: (d.notes || "").trim(),
          updated_at: nowIso,
        }));

        const { error: daysErr } = await supabaseAdmin
          .from("rep_itinerary_days")
          .upsert(dayPayloads, { onConflict: "itinerary_id,plan_date" });

        if (daysErr) throw daysErr;
      }

      if (unsetDates.length > 0) {
        const { error: delErr } = await supabaseAdmin
          .from("rep_itinerary_days")
          .delete()
          .eq("itinerary_id", itineraryId)
          .in("plan_date", unsetDates);

        if (delErr) throw delErr;
      }
    }

    return NextResponse.json({
      success: true,
      id: itineraryId,
      status: nextStatus,
      month,
    });
  } catch (error: any) {
    console.error("Error saving itinerary:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to save itinerary" },
      { status: 500 }
    );
  }
}

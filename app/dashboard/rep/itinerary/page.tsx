"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import {
  formatMonthLabel,
  getSriLankaCurrentMonth,
  getSriLankaToday,
  shiftMonth,
  type RepItineraryRecord,
  type TodayRepItineraryRow,
} from "@/lib/itinerary";
import { ItineraryMonthEditor } from "@/components/itinerary/ItineraryMonthEditor";

export default function RepItineraryPage() {
  const [month, setMonth] = useState<string>(getSriLankaCurrentMonth());
  const [repId, setRepId] = useState<string | null>(null);
  const [repName, setRepName] = useState<string>("Sales Rep");

  const [itinerary, setItinerary] = useState<RepItineraryRecord | null>(null);
  const [todayPlan, setTodayPlan] = useState<TodayRepItineraryRow | null>(null);
  const [routeSuggestions, setRouteSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);

  useEffect(() => {
    const user = getUserBusinessContext();
    if (user?.id) {
      setRepId(user.id);
      setRepName(user.name || "Sales Rep");
    }
  }, []);

  const fetchMyItinerary = useCallback(async () => {
    if (!repId) return;
    setLoading(true);
    try {
      const today = getSriLankaToday();
      const params = new URLSearchParams({
        month,
        date: today,
        repId,
      });
      const res = await fetch(`/api/itineraries?${params.toString()}`);
      const data = await res.json();

      if (data.migrationRequired) {
        setMigrationRequired(true);
        setItinerary(null);
        setTodayPlan(null);
        setRouteSuggestions(data.routeSuggestions || []);
        return;
      }

      if (!res.ok) {
        toast.error(data.error || "Failed to load your itinerary");
        return;
      }

      setMigrationRequired(false);
      setItinerary(data.itineraries?.[0] || null);
      setTodayPlan(data.todayOverview?.[0] || null);
      setRouteSuggestions(data.routeSuggestions || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load itinerary");
    } finally {
      setLoading(false);
    }
  }, [repId, month]);

  useEffect(() => {
    fetchMyItinerary();
  }, [fetchMyItinerary]);

  return (
    <div className="space-y-5 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-green-600" />
            My Monthly Itinerary
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Plan your working days and routes/areas for every day of the month, then submit for approval.
          </p>
        </div>

        {/* Month switcher */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) setMonth(e.target.value);
            }}
            className="w-[165px] h-8 text-sm font-medium"
          />
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={fetchMyItinerary}
            disabled={loading}
            title="Refresh"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Today's Route Highlight Card */}
      {todayPlan && (
        <Card className="shadow-none border-green-200 bg-gradient-to-r from-green-50 to-emerald-50/50">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-lg bg-green-600 text-white flex items-center justify-center shrink-0">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
                    Today&apos;s Plan ({todayPlan.planDate})
                  </p>
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-white border-green-300 text-green-800"
                  >
                    {todayPlan.dayType}
                  </Badge>
                </div>
                <p className="text-base font-bold text-gray-900 mt-0.5">
                  {todayPlan.dayType === "Working"
                    ? todayPlan.routeArea.trim() || "No route planned for today yet"
                    : todayPlan.dayType === "Unplanned" || todayPlan.dayType === "Unset"
                      ? "Not selected yet — tap today on the calendar to set"
                      : `Marked as ${todayPlan.dayType}`}
                </p>
                {todayPlan.notes && (
                  <p className="text-xs text-gray-600 mt-0.5">{todayPlan.notes}</p>
                )}
              </div>
            </div>
            <div className="text-xs text-muted-foreground sm:text-right">
              Viewing: <span className="font-semibold text-gray-800">{formatMonthLabel(month)}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Migration Warning */}
      {migrationRequired && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold">Itinerary setup pending</p>
            <p className="mt-1">
              Please ask Admin to run{" "}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
                supabase/migrations/create_rep_itineraries.sql
              </code>{" "}
              in Supabase SQL Editor.
            </p>
          </div>
        </div>
      )}

      {/* Editor */}
      {loading || !repId ? (
        <div className="py-16 flex flex-col items-center justify-center text-muted-foreground gap-2">
          <Loader2 className="h-7 w-7 animate-spin text-green-600" />
          <p className="text-sm">Loading {formatMonthLabel(month)} itinerary...</p>
        </div>
      ) : (
        <ItineraryMonthEditor
          mode="rep"
          repId={repId}
          repName={repName}
          month={month}
          itinerary={itinerary}
          routeSuggestions={routeSuggestions}
          actorId={repId}
          onSaved={fetchMyItinerary}
        />
      )}
    </div>
  );
}

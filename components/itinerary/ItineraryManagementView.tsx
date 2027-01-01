"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import {
  formatMonthLabel,
  getDayOfWeek,
  getSriLankaCurrentMonth,
  getSriLankaToday,
  shiftMonth,
  SHORT_WEEKDAYS,
  type RepItineraryRecord,
  type TodayRepItineraryRow,
} from "@/lib/itinerary";
import {
  getStatusBadgeClass,
  ItineraryMonthEditor,
} from "@/components/itinerary/ItineraryMonthEditor";

interface RepOption {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  businessId: string | null;
  businessName: string | null;
}

interface ItineraryManagementViewProps {
  /** If provided, scopes reps & routes to this business (e.g. Distribution Office). Omit for Admin (all reps). */
  businessId?: string;
  portalLabel: string;
}

export function ItineraryManagementView({
  businessId,
  portalLabel,
}: ItineraryManagementViewProps) {
  const [month, setMonth] = useState<string>(getSriLankaCurrentMonth());
  const [overviewDate, setOverviewDate] = useState<string>(getSriLankaToday());
  const [activeTab, setActiveTab] = useState<string>("today");

  const [reps, setReps] = useState<RepOption[]>([]);
  const [itineraries, setItineraries] = useState<RepItineraryRecord[]>([]);
  const [todayOverview, setTodayOverview] = useState<TodayRepItineraryRow[]>([]);
  const [routeSuggestions, setRouteSuggestions] = useState<string[]>([]);

  const [selectedRepId, setSelectedRepId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [actorId, setActorId] = useState<string | null>(null);

  useEffect(() => {
    const user = getUserBusinessContext();
    if (user?.id) setActorId(user.id);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        month,
        date: overviewDate,
      });
      if (businessId) params.set("businessId", businessId);

      const res = await fetch(`/api/itineraries?${params.toString()}`);
      const data = await res.json();

      if (data.migrationRequired) {
        setMigrationRequired(true);
        setReps(data.reps || []);
        setItineraries([]);
        setTodayOverview([]);
        setRouteSuggestions(data.routeSuggestions || []);
        return;
      }

      if (!res.ok) {
        toast.error(data.error || "Failed to load rep itineraries");
        return;
      }

      setMigrationRequired(false);
      setReps(data.reps || []);
      setItineraries(data.itineraries || []);
      setTodayOverview(data.todayOverview || []);
      setRouteSuggestions(data.routeSuggestions || []);

      setSelectedRepId((prev) => {
        if (prev && (data.reps || []).some((r: RepOption) => r.id === prev)) {
          return prev;
        }
        return data.reps?.[0]?.id || null;
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to load itineraries");
    } finally {
      setLoading(false);
    }
  }, [month, overviewDate, businessId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const itineraryByRepId = useMemo(() => {
    const map = new Map<string, RepItineraryRecord>();
    for (const it of itineraries) {
      map.set(it.repId, it);
    }
    return map;
  }, [itineraries]);

  const filteredReps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reps.filter((rep) => {
      const it = itineraryByRepId.get(rep.id);
      const st = it?.status || "Not Created";
      if (statusFilter !== "All" && st !== statusFilter) return false;
      if (!q) return true;
      return (
        rep.fullName.toLowerCase().includes(q) ||
        rep.email.toLowerCase().includes(q) ||
        (rep.businessName || "").toLowerCase().includes(q)
      );
    });
  }, [reps, itineraryByRepId, searchQuery, statusFilter]);

  const filteredToday = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return todayOverview;
    return todayOverview.filter(
      (row) =>
        row.repName.toLowerCase().includes(q) ||
        row.routeArea.toLowerCase().includes(q) ||
        (row.businessName || "").toLowerCase().includes(q)
    );
  }, [todayOverview, searchQuery]);

  const todayStats = useMemo(() => {
    const working = todayOverview.filter((r) => r.dayType === "Working").length;
    const withRoute = todayOverview.filter(
      (r) => r.dayType === "Working" && r.routeArea.trim().length > 0
    ).length;
    const offLeave = todayOverview.filter(
      (r) => r.dayType === "Off" || r.dayType === "Leave" || r.dayType === "Holiday"
    ).length;
    const unplanned = todayOverview.filter((r) => r.dayType === "Unplanned").length;
    const pendingReview = itineraries.filter((i) => i.status === "Submitted").length;
    return { working, withRoute, offLeave, unplanned, pendingReview };
  }, [todayOverview, itineraries]);

  const selectedRep = useMemo(
    () => reps.find((r) => r.id === selectedRepId) || null,
    [reps, selectedRepId]
  );
  const selectedItinerary = selectedRepId
    ? itineraryByRepId.get(selectedRepId) || null
    : null;

  const handleReviewAction = async (
    itineraryId: string,
    action: "approve" | "reject" | "reopen",
    reviewNote = ""
  ) => {
    const res = await fetch(`/api/itineraries/${itineraryId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        reviewedBy: actorId,
        reviewNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to update status");
      return;
    }
    toast.success(
      action === "approve"
        ? "Itinerary approved!"
        : action === "reject"
        ? "Itinerary rejected and sent back to rep"
        : "Itinerary reopened as Draft"
    );
    await fetchData();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MapPin className="h-6 w-6 text-primary" />
            Rep Itineraries
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {portalLabel} — View daily rep route coverage, review monthly working-day plans, and approve or edit itineraries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {todayStats.pendingReview > 0 && (
            <Badge className="bg-blue-600 text-white hover:bg-blue-700 gap-1">
              <Clock className="h-3.5 w-3.5" />
              {todayStats.pendingReview} Pending Approval
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Migration Notice if SQL hasn't been run yet */}
      {migrationRequired && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold">Database table setup required</p>
            <p className="mt-1">
              Please run the SQL migration file{" "}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
                supabase/migrations/create_rep_itineraries.sql
              </code>{" "}
              in your Supabase SQL Editor, then click Refresh.
            </p>
          </div>
        </div>
      )}

      {/* Main Tabs: Today's All Reps vs Monthly Schedule Grid */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="today" className="gap-1.5">
              <Users className="h-4 w-4" />
              Daily All Reps
            </TabsTrigger>
            <TabsTrigger value="monthly" className="gap-1.5">
              <CalendarDays className="h-4 w-4" />
              Monthly Schedules
            </TabsTrigger>
          </TabsList>

          {/* Search input */}
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rep or route..."
              className="pl-8 h-9 text-sm"
            />
          </div>
        </div>

        {/* TAB 1: DAILY ALL REPS OVERVIEW */}
        <TabsContent value="today" className="space-y-4">
          {/* Date selector + KPI summary */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border rounded-lg p-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Viewing Date:
              </span>
              <Input
                type="date"
                value={overviewDate}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    setOverviewDate(val);
                    setMonth(val.slice(0, 7));
                  }
                }}
                className="w-[165px] h-8 text-sm"
              />
              <Badge variant="outline" className="text-xs">
                {SHORT_WEEKDAYS[getDayOfWeek(overviewDate)]}
              </Badge>
              {overviewDate !== getSriLankaToday() && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  onClick={() => {
                    const t = getSriLankaToday();
                    setOverviewDate(t);
                    setMonth(t.slice(0, 7));
                  }}
                >
                  Jump to Today
                </Button>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                Working: {todayStats.working} ({todayStats.withRoute} with route)
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                Off / Leave / Holiday: {todayStats.offLeave}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                Unplanned: {todayStats.unplanned}
              </span>
            </div>
          </div>

          {/* All Reps Table for the Selected Day */}
          <Card className="shadow-none overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="py-12 flex items-center justify-center text-muted-foreground gap-2">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Loading daily rep coverage...
                </div>
              ) : filteredToday.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  No sales reps found.
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                      <th className="py-3 px-4 font-semibold">Sales Rep</th>
                      {!businessId && (
                        <th className="py-3 px-4 font-semibold">Business</th>
                      )}
                      <th className="py-3 px-4 font-semibold">Day Type</th>
                      <th className="py-3 px-4 font-semibold">Planned Route / Area</th>
                      <th className="py-3 px-4 font-semibold">Notes</th>
                      <th className="py-3 px-4 font-semibold">Month Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredToday.map((row) => (
                      <tr key={row.repId} className="hover:bg-muted/20">
                        <td className="py-3 px-4">
                          <p className="font-medium text-gray-900">{row.repName}</p>
                          {row.repPhone && (
                            <p className="text-xs text-muted-foreground">
                              {row.repPhone}
                            </p>
                          )}
                        </td>
                        {!businessId && (
                          <td className="py-3 px-4 text-xs text-muted-foreground">
                            {row.businessName || "—"}
                          </td>
                        )}
                        <td className="py-3 px-4">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xs",
                              row.dayType === "Working"
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : row.dayType === "Off"
                                ? "bg-slate-100 text-slate-600 border-slate-200"
                                : row.dayType === "Leave"
                                ? "bg-amber-100 text-amber-800 border-amber-200"
                                : row.dayType === "Holiday"
                                ? "bg-rose-100 text-rose-700 border-rose-200"
                                : "bg-gray-100 text-gray-500 border-gray-200"
                            )}
                          >
                            {row.dayType}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          {row.dayType === "Working" ? (
                            row.routeArea.trim() ? (
                              <span className="font-medium text-gray-800 inline-flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                {row.routeArea}
                              </span>
                            ) : (
                              <span className="text-xs text-amber-600 italic">
                                No route entered
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground max-w-[200px] truncate">
                          {row.notes || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xs",
                              getStatusBadgeClass(row.itineraryStatus)
                            )}
                          >
                            {row.itineraryStatus}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setSelectedRepId(row.repId);
                              setMonth(overviewDate.slice(0, 7));
                              setActiveTab("monthly");
                            }}
                          >
                            View / Edit Month
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: MONTHLY REP SCHEDULES */}
        <TabsContent value="monthly" className="space-y-4">
          {/* Month Selector & Status Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border rounded-lg p-3">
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
                className="w-[170px] h-8 text-sm font-medium"
              />
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="text-sm font-semibold text-gray-700 hidden md:inline ml-1">
                {formatMonthLabel(month)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Status:</span>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-[150px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Statuses</SelectItem>
                  <SelectItem value="Submitted">Submitted (Pending)</SelectItem>
                  <SelectItem value="Approved">Approved</SelectItem>
                  <SelectItem value="Draft">Draft</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                  <SelectItem value="Not Created">Not Created</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Rep List Sidebar */}
            <Card className="lg:col-span-4 xl:col-span-3 shadow-none overflow-hidden">
              <CardHeader className="py-3 px-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span>Sales Reps ({filteredReps.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2 max-h-[640px] overflow-y-auto space-y-1.5">
                {loading ? (
                  <div className="py-8 flex items-center justify-center text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading reps...
                  </div>
                ) : filteredReps.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No reps match this filter.
                  </p>
                ) : (
                  filteredReps.map((rep) => {
                    const it = itineraryByRepId.get(rep.id);
                    const st = it?.status || "Not Created";
                    const isSelected = rep.id === selectedRepId;

                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedRepId(rep.id)}
                        className={cn(
                          "w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer",
                          isSelected
                            ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                            : "border-transparent hover:bg-muted/50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">
                              {rep.fullName}
                            </p>
                            {!businessId && rep.businessName && (
                              <p className="text-[11px] text-muted-foreground truncate">
                                {rep.businessName}
                              </p>
                            )}
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] shrink-0",
                              getStatusBadgeClass(st)
                            )}
                          >
                            {st}
                          </Badge>
                        </div>

                        {it ? (
                          <p className="text-[11px] text-muted-foreground mt-1.5">
                            {it.workingDaysCount} working days · {it.plannedRoutesCount} routes planned
                          </p>
                        ) : (
                          <p className="text-[11px] text-muted-foreground/70 mt-1.5 italic">
                            No itinerary created yet
                          </p>
                        )}
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Selected Rep's Full Monthly Calendar & Editor */}
            <div className="lg:col-span-8 xl:col-span-9">
              {selectedRep ? (
                <ItineraryMonthEditor
                  mode="manager"
                  repId={selectedRep.id}
                  repName={selectedRep.fullName}
                  month={month}
                  itinerary={selectedItinerary}
                  routeSuggestions={routeSuggestions}
                  actorId={actorId}
                  onSaved={fetchData}
                  onApprove={(id) => handleReviewAction(id, "approve")}
                  onReject={(id, note) => handleReviewAction(id, "reject", note)}
                  onReopen={(id) => handleReviewAction(id, "reopen")}
                />
              ) : (
                <Card className="shadow-none">
                  <CardContent className="py-16 text-center text-sm text-muted-foreground">
                    Select a sales rep on the left to view, edit, or approve their monthly itinerary.
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

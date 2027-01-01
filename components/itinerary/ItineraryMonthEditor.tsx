"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  CloudUpload,
  Eraser,
  FileEdit,
  List,
  Loader2,
  MapPin,
  Moon,
  RotateCcw,
  Save,
  Send,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  buildFullMonthDays,
  formatMonthLabel,
  getDayOfWeek,
  getSriLankaToday,
  SHORT_WEEKDAYS,
  type ItineraryDayRecord,
  type ItineraryDayType,
  type ItineraryStatus,
  type RepItineraryRecord,
} from "@/lib/itinerary";
import {
  getHolidayTags,
  getSriLankaHoliday,
  getSriLankaHolidaysForMonth,
  type SriLankaHoliday,
} from "@/lib/sri-lanka-holidays";

interface ItineraryMonthEditorProps {
  mode: "rep" | "manager";
  repId: string;
  repName: string;
  month: string; // YYYY-MM
  itinerary: RepItineraryRecord | null;
  routeSuggestions: string[];
  actorId?: string | null;
  onSaved?: () => void;
  onApprove?: (itineraryId: string) => Promise<void>;
  onReject?: (itineraryId: string, note: string) => Promise<void>;
  onReopen?: (itineraryId: string) => Promise<void>;
}

const DAY_TYPE_STYLES: Record<
  ItineraryDayType,
  { badge: string; cell: string; label: string; shortLabel: string }
> = {
  Unset: {
    badge: "bg-gray-50 text-gray-400 border-gray-200",
    cell: "bg-gray-50/40 border-dashed border-gray-200 hover:border-gray-400 hover:bg-white",
    label: "Not Set",
    shortLabel: "—",
  },
  Working: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    cell: "bg-white border-emerald-200 hover:border-emerald-400",
    label: "Working",
    shortLabel: "Work",
  },
  Off: {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    cell: "bg-slate-50/90 border-slate-200 hover:border-slate-300",
    label: "Off",
    shortLabel: "Off",
  },
  Leave: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    cell: "bg-amber-50/60 border-amber-200 hover:border-amber-300",
    label: "Leave",
    shortLabel: "Lv",
  },
  Holiday: {
    badge: "bg-rose-100 text-rose-700 border-rose-200",
    cell: "bg-rose-50/60 border-rose-200 hover:border-rose-300",
    label: "Holiday",
    shortLabel: "Hol",
  },
};

const ONE_LETTER_WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

export function getStatusBadgeClass(status: ItineraryStatus | "Not Created") {
  switch (status) {
    case "Approved":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "Submitted":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "Rejected":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "Draft":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-gray-100 text-gray-600 border-gray-200";
  }
}

export function ItineraryMonthEditor({
  mode,
  repId,
  repName,
  month,
  itinerary,
  routeSuggestions,
  actorId,
  onSaved,
  onApprove,
  onReject,
  onReopen,
}: ItineraryMonthEditorProps) {
  const [days, setDays] = useState<ItineraryDayRecord[]>(() =>
    buildFullMonthDays(month, itinerary?.days || [])
  );
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [savingAction, setSavingAction] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Auto-save state for Rep mode
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [localStatus, setLocalStatus] = useState<ItineraryStatus | "Not Created">(
    itinerary?.status || "Not Created"
  );
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDaysRef = useRef<ItineraryDayRecord[]>(days);

  // Day edit modal (for Calendar Grid click)
  const [editingDate, setEditingDate] = useState<string | null>(null);

  // Reject dialog (for Manager mode)
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");

  useEffect(() => {
    const initial = buildFullMonthDays(month, itinerary?.days || []);
    setDays(initial);
    latestDaysRef.current = initial;
    setLocalStatus(itinerary?.status || "Not Created");
    setHasUnsavedChanges(false);
    setAutoSaveState("idle");
    setEditingDate(null);
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, [month, repId, itinerary?.id, itinerary?.updatedAt]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const status: ItineraryStatus | "Not Created" = localStatus;
  const isLockedForRep = mode === "rep" && status === "Approved";
  const todayStr = getSriLankaToday();

  const stats = useMemo(() => {
    const working = days.filter((d) => d.dayType === "Working");
    const planned = working.filter((d) => d.routeArea.trim().length > 0);
    const off = days.filter((d) => d.dayType === "Off").length;
    const leave = days.filter((d) => d.dayType === "Leave").length;
    const holiday = days.filter((d) => d.dayType === "Holiday").length;
    const unset = days.filter((d) => d.dayType === "Unset").length;
    return {
      total: days.length,
      working: working.length,
      planned: planned.length,
      unplannedWorking: working.length - planned.length,
      off,
      leave,
      holiday,
      unset,
    };
  }, [days]);

  const performAutoSaveDraft = useCallback(
    async (daysToSave: ItineraryDayRecord[]) => {
      if (mode !== "rep" || isLockedForRep) return;
      setAutoSaveState("saving");
      try {
        const res = await fetch("/api/itineraries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repId,
            month,
            action: "save_draft",
            actorId: actorId || null,
            approveOnSave: false,
            days: daysToSave,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAutoSaveState("error");
          toast.error(data.error || "Auto-save failed");
          return;
        }
        if (data.status) {
          setLocalStatus(data.status as ItineraryStatus);
        }
        setHasUnsavedChanges(false);
        setAutoSaveState("saved");
      } catch {
        setAutoSaveState("error");
      }
    },
    [mode, isLockedForRep, repId, month, actorId]
  );

  const scheduleAutoSave = useCallback(
    (nextDays: ItineraryDayRecord[]) => {
      if (mode !== "rep" || isLockedForRep) return;
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      setAutoSaveState("saving");
      autoSaveTimerRef.current = setTimeout(() => {
        autoSaveTimerRef.current = null;
        performAutoSaveDraft(nextDays);
      }, 650);
    },
    [mode, isLockedForRep, performAutoSaveDraft]
  );

  const flushAutoSaveNow = useCallback(() => {
    if (mode !== "rep" || isLockedForRep) return;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
      performAutoSaveDraft(latestDaysRef.current);
    }
  }, [mode, isLockedForRep, performAutoSaveDraft]);

  const updateDay = (planDate: string, patch: Partial<ItineraryDayRecord>) => {
    if (isLockedForRep) return;
    setDays((prev) => {
      const nextDays = prev.map((d) => {
        if (d.planDate !== planDate) return d;
        const next = { ...d, ...patch };
        // Auto-select Working if user enters a route/area on an Unset day
        if (
          d.dayType === "Unset" &&
          !patch.dayType &&
          patch.routeArea !== undefined &&
          patch.routeArea.trim().length > 0
        ) {
          next.dayType = "Working";
        }
        if (patch.dayType && patch.dayType !== "Working") {
          next.routeArea = "";
        }
        if (patch.dayType === "Unset") {
          next.routeArea = "";
          next.notes = "";
        }
        return next;
      });
      latestDaysRef.current = nextDays;
      scheduleAutoSave(nextDays);
      return nextDays;
    });
    setHasUnsavedChanges(true);
  };

  const handleMarkSundaysOff = () => {
    if (isLockedForRep) return;
    setDays((prev) => {
      const nextDays = prev.map((d) =>
        getDayOfWeek(d.planDate) === 0
          ? { ...d, dayType: "Off" as ItineraryDayType, routeArea: "" }
          : d
      );
      latestDaysRef.current = nextDays;
      scheduleAutoSave(nextDays);
      return nextDays;
    });
    setHasUnsavedChanges(true);
    toast.success("Marked all Sundays as Off");
  };

  const handleSave = async (
    action: "save_draft" | "submit" | "admin_save",
    approveOnSave = false
  ) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setSavingAction(approveOnSave ? "approve_save" : action);
    try {
      const res = await fetch("/api/itineraries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repId,
          month,
          action,
          actorId: actorId || null,
          approveOnSave,
          days: latestDaysRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save itinerary");
        return;
      }
      setHasUnsavedChanges(false);
      setAutoSaveState("saved");
      if (data.status) {
        setLocalStatus(data.status as ItineraryStatus);
      }
      if (action === "submit") {
        toast.success("Itinerary submitted for approval!");
      } else if (approveOnSave) {
        toast.success("Itinerary saved and approved!");
      } else if (action === "admin_save") {
        toast.success("Itinerary changes saved!");
      } else {
        toast.success("Draft saved!");
      }
      onSaved?.();
    } catch (err: any) {
      toast.error(err?.message || "Network error saving itinerary");
    } finally {
      setSavingAction(null);
    }
  };

  // Calendar grid cells (leading blanks so day 1 aligns with its weekday)
  const calendarCells = useMemo(() => {
    if (days.length === 0) return [];
    const firstDow = getDayOfWeek(days[0].planDate);
    const leading: (ItineraryDayRecord | null)[] = Array(firstDow).fill(null);
    return [...leading, ...days];
  }, [days]);

  const editingDay = useMemo(
    () => (editingDate ? days.find((d) => d.planDate === editingDate) || null : null),
    [editingDate, days]
  );

  const monthHolidays = useMemo(() => getSriLankaHolidaysForMonth(month), [month]);

  const getHolidayPillStyle = (h: SriLankaHoliday) => {
    if (h.isPoya) return "bg-amber-100/90 text-amber-900 border-amber-300";
    if (h.isMercantile) return "bg-purple-100/90 text-purple-900 border-purple-300";
    return "bg-rose-100/90 text-rose-800 border-rose-200";
  };

  const datalistId = `route-suggestions-${repId}`;

  return (
    <div className="space-y-4">
      {/* Shared datalist for route autocomplete */}
      <datalist id={datalistId}>
        {routeSuggestions.map((route) => (
          <option key={route} value={route} />
        ))}
      </datalist>

      {/* Top Status & Review Banner */}
      {status === "Rejected" && itinerary?.reviewNote && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 flex items-start gap-2.5">
          <XCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <p className="font-semibold">Itinerary Returned for Revision</p>
            <p className="text-rose-700 mt-0.5">{itinerary.reviewNote}</p>
            {itinerary.reviewedByName && (
              <p className="text-xs text-rose-600 mt-1">
                Reviewed by {itinerary.reviewedByName}
              </p>
            )}
          </div>
        </div>
      )}

      {status === "Approved" && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
          <div>
            <p className="font-semibold">
              Approved Itinerary — {formatMonthLabel(month)}
            </p>
            <p className="text-emerald-700 mt-0.5">
              {mode === "rep"
                ? "Your itinerary has been approved. Contact Admin or Office Distribution if you need any changes."
                : itinerary?.reviewedByName
                  ? `Approved by ${itinerary.reviewedByName}. You can still edit and save changes if needed.`
                  : "This itinerary is approved. You can still edit and save changes if needed."}
            </p>
          </div>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <Card className="shadow-none">
          <CardContent className="p-3 sm:p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Working Days</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-0.5">
              {stats.working}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.unset > 0
                ? `${stats.unset} day(s) not set yet`
                : `of ${stats.total} days`}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3 sm:p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Routes Planned</p>
            <p className="text-xl sm:text-2xl font-bold text-blue-700 mt-0.5">
              {stats.planned}
              <span className="text-sm font-normal text-muted-foreground">
                /{stats.working}
              </span>
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.working === 0
                ? "Tap days to select"
                : stats.unplannedWorking > 0
                  ? `${stats.unplannedWorking} missing route`
                  : "All working days covered"}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3 sm:p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Off / Leave / Hol</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-700 mt-0.5">
              {stats.off + stats.leave + stats.holiday}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.off} Off · {stats.leave} Lv · {stats.holiday} Hol
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3 sm:p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Status</p>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
              <Badge
                variant="outline"
                className={cn("font-semibold text-xs", getStatusBadgeClass(status))}
              >
                {status}
              </Badge>
              {mode === "rep" && !isLockedForRep && autoSaveState === "saving" && (
                <span className="text-[11px] font-medium text-blue-600 inline-flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving...
                </span>
              )}
              {mode === "rep" && !isLockedForRep && autoSaveState === "saved" && (
                <span className="text-[11px] font-medium text-emerald-600 inline-flex items-center gap-1">
                  <Check className="h-3 w-3" />
                  Draft saved
                </span>
              )}
              {mode === "manager" && hasUnsavedChanges && (
                <span className="text-[11px] font-medium text-amber-600">
                  Unsaved
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              {repName}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar: View Switch + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border rounded-lg p-2.5 sm:p-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "calendar" ? "default" : "ghost"}
              className="h-8 gap-1.5 text-xs px-2.5"
              onClick={() => setViewMode("calendar")}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Calendar
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "list" ? "default" : "ghost"}
              className="h-8 gap-1.5 text-xs px-2.5"
              onClick={() => setViewMode("list")}
            >
              <List className="h-3.5 w-3.5" />
              Day List
            </Button>
          </div>

          {!isLockedForRep && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs px-2.5"
              onClick={handleMarkSundaysOff}
            >
              Mark Sundays Off
            </Button>
          )}
        </div>

        {/* Save / Submit / Approve Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {mode === "rep" && !isLockedForRep && (
            <>
              <span className="text-[11px] text-muted-foreground hidden sm:inline-flex items-center gap-1 mr-1">
                <CloudUpload className="h-3.5 w-3.5 text-emerald-600" />
                Auto-saves draft
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingAction !== null}
                onClick={() => handleSave("save_draft")}
                className="gap-1.5 h-8 text-xs"
              >
                {savingAction === "save_draft" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save Draft
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingAction !== null}
                onClick={() => handleSave("submit")}
                className="bg-green-600 hover:bg-green-700 text-white gap-1.5 h-8 text-xs"
              >
                {savingAction === "submit" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {status === "Submitted" ? "Update Submission" : "Submit for Approval"}
              </Button>
            </>
          )}

          {mode === "manager" && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingAction !== null}
                onClick={() => handleSave("admin_save", false)}
                className="gap-1.5 h-8 text-xs"
              >
                {savingAction === "admin_save" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save Changes
              </Button>

              {status !== "Approved" && (
                <Button
                  type="button"
                  size="sm"
                  disabled={savingAction !== null}
                  onClick={async () => {
                    if (hasUnsavedChanges || !itinerary) {
                      await handleSave("admin_save", true);
                    } else if (onApprove && itinerary) {
                      setSavingAction("approve");
                      try {
                        await onApprove(itinerary.id);
                      } finally {
                        setSavingAction(null);
                      }
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-8 text-xs"
                >
                  {savingAction === "approve" || savingAction === "approve_save" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {hasUnsavedChanges || !itinerary ? "Save & Approve" : "Approve"}
                </Button>
              )}

              {itinerary && status === "Submitted" && onReject && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={savingAction !== null}
                  onClick={() => {
                    setRejectNote(itinerary.reviewNote || "");
                    setRejectOpen(true);
                  }}
                  className="gap-1.5 h-8 text-xs"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </Button>
              )}

              {itinerary && status === "Approved" && onReopen && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={savingAction !== null}
                  onClick={async () => {
                    setSavingAction("reopen");
                    try {
                      await onReopen(itinerary.id);
                    } finally {
                      setSavingAction(null);
                    }
                  }}
                  className="gap-1.5 h-8 text-xs"
                >
                  {savingAction === "reopen" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Reopen for Rep
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* VIEW 1: RESPONSIVE CALENDAR GRID (Fits phones, mini tablets, and desktops without horizontal scrolling) */}
      {viewMode === "calendar" && (
        <Card className="shadow-none overflow-hidden">
          <CardHeader className="py-2.5 px-3 sm:px-4 border-b bg-muted/20 space-y-2">
            <CardTitle className="text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
              <span>{formatMonthLabel(month)}</span>
              <span className="text-[11px] sm:text-xs font-normal text-muted-foreground">
                {isLockedForRep ? "Read-only" : "Tap any day to select & auto-save"}
              </span>
            </CardTitle>

            {monthHolidays.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mr-0.5">
                  SL Holidays:
                </span>
                {monthHolidays.map((h) => (
                  <button
                    key={h.date}
                    type="button"
                    onClick={() => setEditingDate(h.date)}
                    title={`${h.name} (${getHolidayTags(h).join(" / ")})`}
                    className={cn(
                      "inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium px-1.5 py-0.5 rounded border cursor-pointer hover:opacity-85 transition-opacity",
                      getHolidayPillStyle(h)
                    )}
                  >
                    {h.isPoya && (
                      <Moon className="h-2.5 w-2.5 shrink-0 fill-amber-500 text-amber-600" />
                    )}
                    <span className="font-bold">{Number(h.date.slice(8, 10))}</span>
                    <span>{h.shortName}</span>
                    {h.isMercantile && (
                      <span className="text-[9px] px-1 rounded bg-purple-200/80 text-purple-900 font-bold">
                        M
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </CardHeader>
          <CardContent className="p-1.5 sm:p-2.5 md:p-3">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1 sm:mb-1.5">
              {SHORT_WEEKDAYS.map((wd, idx) => (
                <div
                  key={wd}
                  className={cn(
                    "text-center text-[11px] sm:text-xs font-semibold py-1 rounded bg-muted/40",
                    idx === 0 ? "text-rose-600" : "text-muted-foreground"
                  )}
                >
                  <span className="sm:hidden">{ONE_LETTER_WEEKDAYS[idx]}</span>
                  <span className="hidden sm:inline">{wd}</span>
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {calendarCells.map((day, idx) => {
                if (!day) {
                  return (
                    <div
                      key={`blank-${idx}`}
                      className="min-h-[62px] sm:min-h-[80px] md:min-h-[96px] rounded-md sm:rounded-lg bg-muted/15 border border-dashed border-muted"
                    />
                  );
                }
                const dayNum = Number(day.planDate.slice(8, 10));
                const isToday = day.planDate === todayStr;
                const style = DAY_TYPE_STYLES[day.dayType];
                const slHoliday = getSriLankaHoliday(day.planDate);

                return (
                  <button
                    key={day.planDate}
                    type="button"
                    onClick={() => setEditingDate(day.planDate)}
                    title={
                      slHoliday
                        ? `${slHoliday.name} (${getHolidayTags(slHoliday).join(" / ")})`
                        : undefined
                    }
                    className={cn(
                      "min-h-[68px] sm:min-h-[86px] md:min-h-[104px] p-1 sm:p-1.5 md:p-2 rounded-md sm:rounded-lg border text-left flex flex-col justify-between transition-all cursor-pointer overflow-hidden",
                      style.cell,
                      slHoliday && day.dayType === "Unset" && (
                        slHoliday.isPoya
                          ? "bg-amber-50/40 border-amber-200"
                          : slHoliday.isMercantile
                            ? "bg-purple-50/40 border-purple-200"
                            : "bg-rose-50/35 border-rose-200"
                      ),
                      isToday && "ring-2 ring-blue-500 border-blue-400"
                    )}
                  >
                    <div className="space-y-1 w-full min-w-0">
                      <div className="flex items-center justify-between gap-0.5 w-full">
                        <span
                          className={cn(
                            "text-[11px] sm:text-xs font-bold leading-none",
                            isToday
                              ? "bg-blue-600 text-white px-1 py-0.5 rounded"
                              : getDayOfWeek(day.planDate) === 0 || slHoliday
                                ? "text-rose-600"
                                : "text-gray-700"
                          )}
                        >
                          {dayNum}
                        </span>

                        {day.dayType !== "Unset" && (
                          <span
                            className={cn(
                              "text-[9px] sm:text-[10px] font-medium px-1 sm:px-1.5 py-0.5 rounded border leading-none truncate",
                              style.badge
                            )}
                          >
                            <span className="md:hidden">{style.shortLabel}</span>
                            <span className="hidden md:inline">{style.label}</span>
                          </span>
                        )}
                      </div>

                      {slHoliday && (
                        <div
                          className={cn(
                            "inline-flex items-center gap-0.5 max-w-full text-[9px] sm:text-[10px] font-semibold px-1 py-0.5 rounded border leading-tight",
                            getHolidayPillStyle(slHoliday)
                          )}
                        >
                          {slHoliday.isPoya && (
                            <Moon className="h-2.5 w-2.5 shrink-0 fill-amber-500 text-amber-600" />
                          )}
                          <span className="truncate">{slHoliday.shortName}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-1 w-full min-w-0">
                      {day.dayType === "Unset" ? (
                        <p className="text-[10px] text-gray-400 truncate">
                          <span className="hidden sm:inline">Tap to set</span>
                          <span className="sm:hidden">+</span>
                        </p>
                      ) : day.dayType === "Working" ? (
                        day.routeArea.trim() ? (
                          <p className="text-[10px] sm:text-xs font-medium text-gray-800 line-clamp-2 leading-tight break-words">
                            <MapPin className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-emerald-600 inline mr-0.5 -mt-0.5" />
                            {day.routeArea}
                          </p>
                        ) : (
                          <p className="text-[10px] sm:text-[11px] text-amber-600 italic truncate">
                            + Route
                          </p>
                        )
                      ) : day.notes.trim() ? (
                        <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">
                          {day.notes}
                        </p>
                      ) : (
                        <p className="text-[10px] text-muted-foreground/50">—</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* VIEW 2: FULL DAY LIST (Cards on Mobile / Mini Tablets, Table on Desktop) */}
      {viewMode === "list" && (
        <Card className="shadow-none overflow-hidden">
          <CardHeader className="py-2.5 px-3 sm:px-4 border-b bg-muted/20">
            <CardTitle className="text-xs sm:text-sm font-semibold">
              {formatMonthLabel(month)} — Daily Route Schedule
            </CardTitle>
          </CardHeader>

          {/* Mobile & Mini-Tablet Card List (< md) */}
          <CardContent className="p-2.5 space-y-2 md:hidden">
            {days.map((day) => {
              const dow = getDayOfWeek(day.planDate);
              const isToday = day.planDate === todayStr;
              const slHoliday = getSriLankaHoliday(day.planDate);

              return (
                <div
                  key={day.planDate}
                  className={cn(
                    "rounded-lg border p-2.5 space-y-2",
                    isToday
                      ? "bg-blue-50/50 border-blue-300"
                      : day.dayType === "Unset"
                        ? "bg-gray-50/40 border-dashed"
                        : "bg-white"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs font-bold text-gray-800">
                        {day.planDate}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-medium px-1.5 py-0.5 rounded",
                          dow === 0
                            ? "bg-rose-100 text-rose-700"
                            : "bg-gray-100 text-gray-600"
                        )}
                      >
                        {SHORT_WEEKDAYS[dow]}
                      </span>
                      {isToday && (
                        <span className="text-[10px] font-bold bg-blue-600 text-white px-1.5 py-0.5 rounded">
                          Today
                        </span>
                      )}
                      {slHoliday && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border",
                            getHolidayPillStyle(slHoliday)
                          )}
                        >
                          {slHoliday.isPoya && (
                            <Moon className="h-2.5 w-2.5 fill-amber-500 text-amber-600" />
                          )}
                          {slHoliday.shortName}
                        </span>
                      )}
                    </div>

                    <Select
                      disabled={isLockedForRep}
                      value={day.dayType}
                      onValueChange={(val) =>
                        updateDay(day.planDate, {
                          dayType: val as ItineraryDayType,
                        })
                      }
                    >
                      <SelectTrigger className="h-7 text-xs w-[115px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Unset">Not Selected</SelectItem>
                        <SelectItem value="Working">Working</SelectItem>
                        <SelectItem value="Off">Off</SelectItem>
                        <SelectItem value="Leave">Leave</SelectItem>
                        <SelectItem value="Holiday">Holiday</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {(day.dayType === "Working" || day.dayType === "Unset") && (
                    <Input
                      list={datalistId}
                      disabled={isLockedForRep}
                      value={day.routeArea}
                      onChange={(e) =>
                        updateDay(day.planDate, { routeArea: e.target.value })
                      }
                      placeholder="Enter route / area (auto-sets Working)..."
                      className="h-8 text-xs"
                    />
                  )}

                  <Input
                    disabled={isLockedForRep}
                    value={day.notes}
                    onChange={(e) =>
                      updateDay(day.planDate, { notes: e.target.value })
                    }
                    placeholder="Optional note..."
                    className="h-8 text-xs"
                  />
                </div>
              );
            })}
          </CardContent>

          {/* Desktop Table (md:+) */}
          <CardContent className="p-0 overflow-x-auto hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                  <th className="py-2.5 px-3 font-semibold w-[140px]">Date</th>
                  <th className="py-2.5 px-3 font-semibold w-[150px]">Day Type</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[220px]">
                    Route / Area
                  </th>
                  <th className="py-2.5 px-3 font-semibold min-w-[180px]">
                    Notes (Optional)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {days.map((day) => {
                  const dow = getDayOfWeek(day.planDate);
                  const isToday = day.planDate === todayStr;
                  const slHoliday = getSriLankaHoliday(day.planDate);

                  return (
                    <tr
                      key={day.planDate}
                      className={cn(
                        isToday && "bg-blue-50/50",
                        day.dayType === "Unset" && !isToday && "bg-gray-50/30"
                      )}
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-gray-800">
                              {day.planDate}
                            </span>
                            <span
                              className={cn(
                                "text-[11px] font-medium px-1.5 py-0.5 rounded",
                                dow === 0
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-gray-100 text-gray-600"
                              )}
                            >
                              {SHORT_WEEKDAYS[dow]}
                            </span>
                            {isToday && (
                              <span className="text-[10px] font-bold bg-blue-600 text-white px-1.5 py-0.5 rounded">
                                Today
                              </span>
                            )}
                          </div>
                          {slHoliday && (
                            <div
                              className={cn(
                                "inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border",
                                getHolidayPillStyle(slHoliday)
                              )}
                              title={`${slHoliday.name} (${getHolidayTags(slHoliday).join(" / ")})`}
                            >
                              {slHoliday.isPoya && (
                                <Moon className="h-2.5 w-2.5 fill-amber-500 text-amber-600" />
                              )}
                              <span>{slHoliday.shortName}</span>
                              {slHoliday.isMercantile && (
                                <span className="text-[9px] px-1 rounded bg-purple-200/80 text-purple-900 font-bold">
                                  M
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <Select
                          disabled={isLockedForRep}
                          value={day.dayType}
                          onValueChange={(val) =>
                            updateDay(day.planDate, {
                              dayType: val as ItineraryDayType,
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs w-[130px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Unset">Not Selected</SelectItem>
                            <SelectItem value="Working">Working</SelectItem>
                            <SelectItem value="Off">Off</SelectItem>
                            <SelectItem value="Leave">Leave</SelectItem>
                            <SelectItem value="Holiday">Holiday</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-2 px-3">
                        {day.dayType === "Working" || day.dayType === "Unset" ? (
                          <Input
                            list={datalistId}
                            disabled={isLockedForRep}
                            value={day.routeArea}
                            onChange={(e) =>
                              updateDay(day.planDate, { routeArea: e.target.value })
                            }
                            placeholder="e.g., Colombo, Kandy, Galle..."
                            className="h-8 text-xs"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground italic">
                            Not a working day ({day.dayType})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          disabled={isLockedForRep}
                          value={day.notes}
                          onChange={(e) =>
                            updateDay(day.planDate, { notes: e.target.value })
                          }
                          placeholder="Optional remark..."
                          className="h-8 text-xs"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Day Edit Dialog (when clicking a date on Calendar Grid) */}
      <Dialog
        open={Boolean(editingDay)}
        onOpenChange={(open) => {
          if (!open) {
            flushAutoSaveNow();
            setEditingDate(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          {editingDay && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <FileEdit className="h-4 w-4 text-primary" />
                  {editingDay.planDate} ({SHORT_WEEKDAYS[getDayOfWeek(editingDay.planDate)]})
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {isLockedForRep
                    ? "Approved day plan (read-only)."
                    : mode === "rep"
                      ? "Select day type and route/area. Changes auto-save as draft."
                      : "Choose Working or Off/Leave/Holiday, and set the route/area."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {(() => {
                  const slHoliday = getSriLankaHoliday(editingDay.planDate);
                  if (!slHoliday) return null;
                  return (
                    <div
                      className={cn(
                        "rounded-lg border p-2.5 text-xs flex items-start gap-2",
                        getHolidayPillStyle(slHoliday)
                      )}
                    >
                      {slHoliday.isPoya && (
                        <Moon className="h-4 w-4 shrink-0 mt-0.5 fill-amber-500 text-amber-600" />
                      )}
                      <div>
                        <p className="font-semibold">{slHoliday.name}</p>
                        <p className="text-[11px] opacity-85 mt-0.5">
                          Sri Lanka Holiday: {getHolidayTags(slHoliday).join(" · ")}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Day Type</Label>
                    {!isLockedForRep && editingDay.dayType !== "Unset" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px] text-muted-foreground hover:text-rose-600 gap-1"
                        onClick={() =>
                          updateDay(editingDay.planDate, { dayType: "Unset" })
                        }
                      >
                        <Eraser className="h-3 w-3" />
                        Clear
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(["Working", "Off", "Leave", "Holiday"] as ItineraryDayType[]).map(
                      (type) => (
                        <Button
                          key={type}
                          type="button"
                          size="sm"
                          disabled={isLockedForRep}
                          variant={editingDay.dayType === type ? "default" : "outline"}
                          className="text-xs h-9"
                          onClick={() =>
                            updateDay(editingDay.planDate, { dayType: type })
                          }
                        >
                          {type}
                        </Button>
                      )
                    )}
                  </div>
                </div>

                {(editingDay.dayType === "Working" || editingDay.dayType === "Unset") && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Route / Area</Label>
                    <Input
                      list={datalistId}
                      disabled={isLockedForRep}
                      value={editingDay.routeArea}
                      onChange={(e) =>
                        updateDay(editingDay.planDate, {
                          routeArea: e.target.value,
                        })
                      }
                      placeholder="e.g., Colombo, Negombo, Kandy..."
                    />
                    {!isLockedForRep && routeSuggestions.length > 0 && (
                      <div className="pt-1">
                        <p className="text-[11px] text-muted-foreground mb-1.5">
                          Quick pick routes:
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                          {routeSuggestions.slice(0, 24).map((route) => {
                            const active = editingDay.routeArea
                              .split(",")
                              .map((s) => s.trim().toLowerCase())
                              .includes(route.toLowerCase());
                            return (
                              <button
                                key={route}
                                type="button"
                                onClick={() => {
                                  const parts = editingDay.routeArea
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  const existsIdx = parts.findIndex(
                                    (p) => p.toLowerCase() === route.toLowerCase()
                                  );
                                  const nextParts =
                                    existsIdx >= 0
                                      ? parts.filter((_, i) => i !== existsIdx)
                                      : [...parts, route];
                                  updateDay(editingDay.planDate, {
                                    routeArea: nextParts.join(", "),
                                  });
                                }}
                                className={cn(
                                  "text-xs px-2.5 py-1 rounded-full border transition-colors cursor-pointer",
                                  active
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : "bg-muted/40 hover:bg-muted text-gray-700 border-gray-200"
                                )}
                              >
                                {route}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Notes (Optional)</Label>
                  <Textarea
                    disabled={isLockedForRep}
                    rows={2}
                    value={editingDay.notes}
                    onChange={(e) =>
                      updateDay(editingDay.planDate, { notes: e.target.value })
                    }
                    placeholder="Optional note for this day..."
                  />
                </div>
              </div>

              <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2">
                <div className="text-[11px] text-muted-foreground">
                  {mode === "rep" && !isLockedForRep && autoSaveState === "saving" && (
                    <span className="inline-flex items-center gap-1 text-blue-600">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving draft...
                    </span>
                  )}
                  {mode === "rep" && !isLockedForRep && autoSaveState === "saved" && (
                    <span className="inline-flex items-center gap-1 text-emerald-600">
                      <Check className="h-3 w-3" />
                      Draft saved
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    flushAutoSaveNow();
                    setEditingDate(null);
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Reason Dialog (Manager mode) */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Itinerary</DialogTitle>
            <DialogDescription>
              Add a short note explaining what {repName} should update before resubmitting.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Textarea
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="e.g., Please add routes for the second week and confirm Saturday coverage..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={savingAction !== null}
              onClick={async () => {
                if (!itinerary || !onReject) return;
                setSavingAction("reject");
                try {
                  await onReject(itinerary.id, rejectNote);
                  setRejectOpen(false);
                } finally {
                  setSavingAction(null);
                }
              }}
            >
              {savingAction === "reject" && (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              )}
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

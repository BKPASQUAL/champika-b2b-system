"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  FileEdit,
  List,
  Loader2,
  MapPin,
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
  { badge: string; cell: string; label: string }
> = {
  Working: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    cell: "bg-white hover:border-emerald-400",
    label: "Working",
  },
  Off: {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    cell: "bg-slate-50/90 hover:border-slate-300",
    label: "Off",
  },
  Leave: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    cell: "bg-amber-50/60 hover:border-amber-300",
    label: "Leave",
  },
  Holiday: {
    badge: "bg-rose-100 text-rose-700 border-rose-200",
    cell: "bg-rose-50/60 hover:border-rose-300",
    label: "Holiday",
  },
};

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

  // Day edit modal (for Calendar Grid click)
  const [editingDate, setEditingDate] = useState<string | null>(null);

  // Reject dialog (for Manager mode)
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");

  useEffect(() => {
    setDays(buildFullMonthDays(month, itinerary?.days || []));
    setHasUnsavedChanges(false);
    setEditingDate(null);
  }, [month, repId, itinerary?.id, itinerary?.updatedAt]);

  const status: ItineraryStatus | "Not Created" = itinerary?.status || "Not Created";
  const isLockedForRep = mode === "rep" && status === "Approved";
  const todayStr = getSriLankaToday();

  const stats = useMemo(() => {
    const working = days.filter((d) => d.dayType === "Working");
    const planned = working.filter((d) => d.routeArea.trim().length > 0);
    const off = days.filter((d) => d.dayType === "Off").length;
    const leave = days.filter((d) => d.dayType === "Leave").length;
    const holiday = days.filter((d) => d.dayType === "Holiday").length;
    return {
      total: days.length,
      working: working.length,
      planned: planned.length,
      unplannedWorking: working.length - planned.length,
      off,
      leave,
      holiday,
    };
  }, [days]);

  const updateDay = (planDate: string, patch: Partial<ItineraryDayRecord>) => {
    if (isLockedForRep) return;
    setDays((prev) =>
      prev.map((d) => {
        if (d.planDate !== planDate) return d;
        const next = { ...d, ...patch };
        if (patch.dayType && patch.dayType !== "Working") {
          next.routeArea = "";
        }
        return next;
      })
    );
    setHasUnsavedChanges(true);
  };

  const handleMarkSundaysOff = () => {
    if (isLockedForRep) return;
    setDays((prev) =>
      prev.map((d) =>
        getDayOfWeek(d.planDate) === 0
          ? { ...d, dayType: "Off", routeArea: "" }
          : d
      )
    );
    setHasUnsavedChanges(true);
    toast.success("Marked all Sundays as Off");
  };

  const handleSave = async (
    action: "save_draft" | "submit" | "admin_save",
    approveOnSave = false
  ) => {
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
          days,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save itinerary");
        return;
      }
      setHasUnsavedChanges(false);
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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Working Days</p>
            <p className="text-2xl font-bold text-emerald-700 mt-0.5">{stats.working}</p>
            <p className="text-[11px] text-muted-foreground">
              of {stats.total} days in month
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Routes Planned</p>
            <p className="text-2xl font-bold text-blue-700 mt-0.5">
              {stats.planned}
              <span className="text-sm font-normal text-muted-foreground">
                /{stats.working}
              </span>
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.unplannedWorking > 0
                ? `${stats.unplannedWorking} working day(s) missing route`
                : "All working days covered"}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Off / Leave / Holiday</p>
            <p className="text-2xl font-bold text-slate-700 mt-0.5">
              {stats.off + stats.leave + stats.holiday}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.off} Off · {stats.leave} Leave · {stats.holiday} Holiday
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground font-medium">Status</p>
            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
              <Badge
                variant="outline"
                className={cn("font-semibold", getStatusBadgeClass(status))}
              >
                {status}
              </Badge>
              {hasUnsavedChanges && (
                <span className="text-[11px] font-medium text-amber-600">
                  Unsaved changes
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border rounded-lg p-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "calendar" ? "default" : "ghost"}
              className="h-8 gap-1.5 text-xs"
              onClick={() => setViewMode("calendar")}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Calendar Grid
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "list" ? "default" : "ghost"}
              className="h-8 gap-1.5 text-xs"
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
              className="h-8 text-xs"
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
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingAction !== null}
                onClick={() => handleSave("save_draft")}
                className="gap-1.5"
              >
                {savingAction === "save_draft" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Draft
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingAction !== null}
                onClick={() => handleSave("submit")}
                className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
              >
                {savingAction === "submit" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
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
                className="gap-1.5"
              >
                {savingAction === "admin_save" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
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
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                >
                  {savingAction === "approve" || savingAction === "approve_save" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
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
                  className="gap-1.5"
                >
                  <XCircle className="h-4 w-4" />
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
                  className="gap-1.5"
                >
                  {savingAction === "reopen" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Reopen for Rep
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* VIEW 1: CALENDAR GRID */}
      {viewMode === "calendar" && (
        <Card className="shadow-none overflow-hidden">
          <CardHeader className="py-3 px-4 border-b bg-muted/20">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>{formatMonthLabel(month)} — Monthly Calendar</span>
              <span className="text-xs font-normal text-muted-foreground">
                {isLockedForRep ? "Read-only" : "Click any day to set status & route"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 sm:p-3 overflow-x-auto">
            <div className="min-w-[640px]">
              {/* Weekday headers */}
              <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                {SHORT_WEEKDAYS.map((wd, idx) => (
                  <div
                    key={wd}
                    className={cn(
                      "text-center text-xs font-semibold py-1.5 rounded bg-muted/40",
                      idx === 0 ? "text-rose-600" : "text-muted-foreground"
                    )}
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((day, idx) => {
                  if (!day) {
                    return (
                      <div
                        key={`blank-${idx}`}
                        className="min-h-[96px] rounded-lg bg-muted/15 border border-dashed border-muted"
                      />
                    );
                  }
                  const dayNum = Number(day.planDate.slice(8, 10));
                  const isToday = day.planDate === todayStr;
                  const style = DAY_TYPE_STYLES[day.dayType];

                  return (
                    <button
                      key={day.planDate}
                      type="button"
                      onClick={() => setEditingDate(day.planDate)}
                      className={cn(
                        "min-h-[96px] p-2 rounded-lg border text-left flex flex-col justify-between transition-all cursor-pointer",
                        style.cell,
                        isToday && "ring-2 ring-blue-500 border-blue-400"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span
                          className={cn(
                            "text-xs font-bold",
                            isToday
                              ? "bg-blue-600 text-white px-1.5 py-0.5 rounded"
                              : getDayOfWeek(day.planDate) === 0
                              ? "text-rose-600"
                              : "text-gray-700"
                          )}
                        >
                          {dayNum}
                        </span>
                        <span
                          className={cn(
                            "text-[10px] font-medium px-1.5 py-0.5 rounded border",
                            style.badge
                          )}
                        >
                          {style.label}
                        </span>
                      </div>

                      <div className="mt-1.5 w-full">
                        {day.dayType === "Working" ? (
                          day.routeArea.trim() ? (
                            <p className="text-xs font-medium text-gray-800 line-clamp-2 leading-snug flex items-start gap-1">
                              <MapPin className="h-3 w-3 text-emerald-600 shrink-0 mt-0.5" />
                              <span className="truncate">{day.routeArea}</span>
                            </p>
                          ) : (
                            <p className="text-[11px] text-amber-600 italic">
                              + Add route/area
                            </p>
                          )
                        ) : day.notes.trim() ? (
                          <p className="text-[11px] text-muted-foreground truncate">
                            {day.notes}
                          </p>
                        ) : (
                          <p className="text-[11px] text-muted-foreground/60">—</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* VIEW 2: FULL DAY LIST / SCHEDULE TABLE */}
      {viewMode === "list" && (
        <Card className="shadow-none overflow-hidden">
          <CardHeader className="py-3 px-4 border-b bg-muted/20">
            <CardTitle className="text-sm font-semibold">
              {formatMonthLabel(month)} — Daily Route Schedule
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                  <th className="py-2.5 px-3 font-semibold w-[130px]">Date</th>
                  <th className="py-2.5 px-3 font-semibold w-[140px]">Day Type</th>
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
                  const isNonWorking = day.dayType !== "Working";

                  return (
                    <tr
                      key={day.planDate}
                      className={cn(
                        isToday && "bg-blue-50/50",
                        isNonWorking && !isToday && "bg-slate-50/60"
                      )}
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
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
                          <SelectTrigger className="h-8 text-xs w-[120px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Working">Working</SelectItem>
                            <SelectItem value="Off">Off</SelectItem>
                            <SelectItem value="Leave">Leave</SelectItem>
                            <SelectItem value="Holiday">Holiday</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-2 px-3">
                        {day.dayType === "Working" ? (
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
          if (!open) setEditingDate(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {editingDay && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileEdit className="h-4 w-4 text-primary" />
                  {editingDay.planDate} ({SHORT_WEEKDAYS[getDayOfWeek(editingDay.planDate)]})
                </DialogTitle>
                <DialogDescription>
                  {isLockedForRep
                    ? "Approved day plan (read-only)."
                    : "Choose whether this is a Working day or Off/Leave/Holiday, and set the route/area."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Day Type</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {(["Working", "Off", "Leave", "Holiday"] as ItineraryDayType[]).map(
                      (type) => (
                        <Button
                          key={type}
                          type="button"
                          size="sm"
                          disabled={isLockedForRep}
                          variant={editingDay.dayType === type ? "default" : "outline"}
                          className="text-xs h-8"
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

                {editingDay.dayType === "Working" && (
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
                        <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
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
                                  "text-[11px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer",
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

              <DialogFooter>
                <Button type="button" onClick={() => setEditingDate(null)}>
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

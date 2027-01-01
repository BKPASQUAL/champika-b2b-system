export type ItineraryStatus = "Draft" | "Submitted" | "Approved" | "Rejected";
export type ItineraryDayType = "Working" | "Off" | "Leave" | "Holiday";

export interface ItineraryDayRecord {
  id?: string;
  planDate: string; // YYYY-MM-DD
  dayType: ItineraryDayType;
  routeArea: string;
  notes: string;
}

export interface RepItineraryRecord {
  id: string;
  repId: string;
  repName: string;
  repEmail: string;
  repPhone: string;
  businessId: string | null;
  businessName: string | null;
  month: string; // YYYY-MM
  status: ItineraryStatus;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
  days: ItineraryDayRecord[];
  workingDaysCount: number;
  offDaysCount: number;
  plannedRoutesCount: number;
}

export interface TodayRepItineraryRow {
  repId: string;
  repName: string;
  repEmail: string;
  repPhone: string;
  businessId: string | null;
  businessName: string | null;
  itineraryId: string | null;
  itineraryStatus: ItineraryStatus | "Not Created";
  planDate: string;
  dayType: ItineraryDayType | "Unplanned";
  routeArea: string;
  notes: string;
}

/**
 * Returns current date in Sri Lanka (UTC+5:30) as YYYY-MM-DD
 */
export function getSriLankaToday(): string {
  const now = new Date();
  const slOffsetMs = 5.5 * 60 * 60 * 1000;
  const slDate = new Date(now.getTime() + slOffsetMs);
  return slDate.toISOString().slice(0, 10);
}

/**
 * Returns current month in Sri Lanka (UTC+5:30) as YYYY-MM
 */
export function getSriLankaCurrentMonth(): string {
  return getSriLankaToday().slice(0, 7);
}

/**
 * Generate all YYYY-MM-DD dates in a given YYYY-MM month
 */
export function getDatesInMonth(month: string): string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return [];
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1; // 0-based
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const dates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = String(d).padStart(2, "0");
    dates.push(`${match[1]}-${match[2]}-${dayStr}`);
  }
  return dates;
}

/**
 * Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD date string
 */
export function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function formatMonthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return date.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shiftMonth(month: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return getSriLankaCurrentMonth();
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Build a full list of days for a month, merging saved rows with defaults.
 * Sundays default to "Off", Mon-Sat default to "Working" (rep can change any day).
 */
export function buildFullMonthDays(
  month: string,
  existingDays: ItineraryDayRecord[] = []
): ItineraryDayRecord[] {
  const byDate = new Map<string, ItineraryDayRecord>();
  for (const d of existingDays) {
    byDate.set(d.planDate, d);
  }
  return getDatesInMonth(month).map((planDate) => {
    const saved = byDate.get(planDate);
    if (saved) return saved;
    const dow = getDayOfWeek(planDate);
    return {
      planDate,
      dayType: dow === 0 ? "Off" : "Working",
      routeArea: "",
      notes: "",
    };
  });
}

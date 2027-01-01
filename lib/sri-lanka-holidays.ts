export interface SriLankaHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  shortName: string;
  isPoya?: boolean;
  isMercantile?: boolean;
  isPublic?: boolean;
  isBank?: boolean;
}

const HOLIDAYS_2026: SriLankaHoliday[] = [
  { date: "2026-01-03", name: "Duruthu Full Moon Poya Day", shortName: "Duruthu Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-01-15", name: "Tamil Thai Pongal Day", shortName: "Thai Pongal", isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-02-01", name: "Navam Full Moon Poya Day", shortName: "Navam Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-02-04", name: "National Independence Day", shortName: "Independence Day", isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-02-15", name: "Maha Sivarathri Day", shortName: "Maha Sivarathri", isPublic: true, isBank: true },
  { date: "2026-03-02", name: "Medin Full Moon Poya Day", shortName: "Medin Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-03-21", name: "Id-Ul-Fitr (Ramazan Festival)", shortName: "Ramazan / Eid", isPublic: true, isBank: true },
  { date: "2026-04-01", name: "Bak Full Moon Poya Day", shortName: "Bak Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-04-03", name: "Good Friday", shortName: "Good Friday", isPublic: true, isBank: true },
  { date: "2026-04-13", name: "Day Prior to Sinhala & Tamil New Year", shortName: "New Year Eve", isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-04-14", name: "Sinhala & Tamil New Year Day", shortName: "New Year Day", isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-05-01", name: "Vesak Full Moon Poya & May Day", shortName: "Vesak & May Day", isPoya: true, isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-05-02", name: "Day Following Vesak Full Moon Poya", shortName: "After Vesak", isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-05-28", name: "Id-Ul-Alha (Hadji Festival)", shortName: "Hadji Festival", isPublic: true, isBank: true },
  { date: "2026-05-30", name: "Adhi Poson Full Moon Poya Day", shortName: "Adhi Poson Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-06-29", name: "Poson Full Moon Poya Day", shortName: "Poson Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-07-29", name: "Esala Full Moon Poya Day", shortName: "Esala Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-08-26", name: "Milad-Un-Nabi (Holy Prophet's Birthday)", shortName: "Milad-Un-Nabi", isMercantile: true, isPublic: true, isBank: true },
  { date: "2026-08-27", name: "Nikini Full Moon Poya Day", shortName: "Nikini Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-09-26", name: "Binara Full Moon Poya Day", shortName: "Binara Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-10-25", name: "Vap Full Moon Poya Day", shortName: "Vap Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-11-08", name: "Deepavali Festival Day", shortName: "Deepavali", isPublic: true, isBank: true },
  { date: "2026-11-24", name: "Il Full Moon Poya Day", shortName: "Il Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-12-23", name: "Unduvap Full Moon Poya Day", shortName: "Unduvap Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2026-12-25", name: "Christmas Day", shortName: "Christmas", isMercantile: true, isPublic: true, isBank: true },
];

const HOLIDAYS_2027: SriLankaHoliday[] = [
  { date: "2027-01-15", name: "Tamil Thai Pongal Day", shortName: "Thai Pongal", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-01-22", name: "Duruthu Full Moon Poya Day", shortName: "Duruthu Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-02-04", name: "National Independence Day", shortName: "Independence Day", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-02-20", name: "Navam Full Moon Poya Day", shortName: "Navam Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-03-06", name: "Maha Sivarathri Day", shortName: "Maha Sivarathri", isPublic: true, isBank: true },
  { date: "2027-03-10", name: "Id-Ul-Fitr (Ramazan Festival)", shortName: "Ramazan / Eid", isPublic: true, isBank: true },
  { date: "2027-03-22", name: "Medin Full Moon Poya Day", shortName: "Medin Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-03-26", name: "Good Friday", shortName: "Good Friday", isPublic: true, isBank: true },
  { date: "2027-04-13", name: "Day Prior to Sinhala & Tamil New Year", shortName: "New Year Eve", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-04-14", name: "Sinhala & Tamil New Year Day", shortName: "New Year Day", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-04-20", name: "Bak Full Moon Poya Day", shortName: "Bak Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-05-01", name: "May Day (Workers' Day)", shortName: "May Day", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-05-17", name: "Id-Ul-Alha (Hadji Festival)", shortName: "Hadji Festival", isPublic: true, isBank: true },
  { date: "2027-05-19", name: "Vesak Full Moon Poya Day", shortName: "Vesak Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-05-20", name: "Day Following Vesak Full Moon Poya", shortName: "After Vesak", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-06-18", name: "Poson Full Moon Poya Day", shortName: "Poson Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-07-18", name: "Esala Full Moon Poya Day", shortName: "Esala Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-08-15", name: "Milad-Un-Nabi (Holy Prophet's Birthday)", shortName: "Milad-Un-Nabi", isMercantile: true, isPublic: true, isBank: true },
  { date: "2027-08-16", name: "Nikini Full Moon Poya Day", shortName: "Nikini Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-09-15", name: "Binara Full Moon Poya Day", shortName: "Binara Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-10-15", name: "Vap Full Moon Poya Day", shortName: "Vap Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-10-28", name: "Deepavali Festival Day", shortName: "Deepavali", isPublic: true, isBank: true },
  { date: "2027-11-13", name: "Il Full Moon Poya Day", shortName: "Il Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-12-13", name: "Unduvap Full Moon Poya Day", shortName: "Unduvap Poya", isPoya: true, isPublic: true, isBank: true },
  { date: "2027-12-25", name: "Christmas Day", shortName: "Christmas", isMercantile: true, isPublic: true, isBank: true },
];

const FIXED_ANNUAL_FALLBACKS: Array<Omit<SriLankaHoliday, "date"> & { mmdd: string }> = [
  { mmdd: "01-15", name: "Tamil Thai Pongal Day", shortName: "Thai Pongal", isMercantile: true, isPublic: true, isBank: true },
  { mmdd: "02-04", name: "National Independence Day", shortName: "Independence Day", isMercantile: true, isPublic: true, isBank: true },
  { mmdd: "04-13", name: "Day Prior to Sinhala & Tamil New Year", shortName: "New Year Eve", isMercantile: true, isPublic: true, isBank: true },
  { mmdd: "04-14", name: "Sinhala & Tamil New Year Day", shortName: "New Year Day", isMercantile: true, isPublic: true, isBank: true },
  { mmdd: "05-01", name: "May Day (Workers' Day)", shortName: "May Day", isMercantile: true, isPublic: true, isBank: true },
  { mmdd: "12-25", name: "Christmas Day", shortName: "Christmas", isMercantile: true, isPublic: true, isBank: true },
];

const HOLIDAY_BY_DATE = new Map<string, SriLankaHoliday>(
  [...HOLIDAYS_2026, ...HOLIDAYS_2027].map((h) => [h.date, h])
);

const COVERED_YEARS = new Set(["2026", "2027"]);

/**
 * Returns the Sri Lanka holiday (Poya, Mercantile, Public/Bank) for a YYYY-MM-DD date, if any.
 */
export function getSriLankaHoliday(dateStr: string): SriLankaHoliday | null {
  const exact = HOLIDAY_BY_DATE.get(dateStr);
  if (exact) return exact;

  const year = dateStr.slice(0, 4);
  if (COVERED_YEARS.has(year)) return null;

  const mmdd = dateStr.slice(5, 10);
  const fallback = FIXED_ANNUAL_FALLBACKS.find((f) => f.mmdd === mmdd);
  if (!fallback) return null;

  return {
    date: dateStr,
    name: fallback.name,
    shortName: fallback.shortName,
    isPoya: fallback.isPoya,
    isMercantile: fallback.isMercantile,
    isPublic: fallback.isPublic,
    isBank: fallback.isBank,
  };
}

/**
 * Returns all Sri Lanka holidays in a given YYYY-MM month, sorted by date.
 */
export function getSriLankaHolidaysForMonth(month: string): SriLankaHoliday[] {
  const year = month.slice(0, 4);
  if (COVERED_YEARS.has(year)) {
    return [...HOLIDAYS_2026, ...HOLIDAYS_2027].filter((h) =>
      h.date.startsWith(`${month}-`)
    );
  }
  const mm = month.slice(5, 7);
  return FIXED_ANNUAL_FALLBACKS.filter((f) => f.mmdd.startsWith(`${mm}-`)).map(
    (f) => ({
      date: `${year}-${f.mmdd}`,
      name: f.name,
      shortName: f.shortName,
      isPoya: f.isPoya,
      isMercantile: f.isMercantile,
      isPublic: f.isPublic,
      isBank: f.isBank,
    })
  );
}

/**
 * Returns short tag list like ["Poya", "Mercantile", "Public"]
 */
export function getHolidayTags(h: SriLankaHoliday): string[] {
  const tags: string[] = [];
  if (h.isPoya) tags.push("Poya");
  if (h.isMercantile) tags.push("Mercantile");
  if (h.isPublic) tags.push("Public");
  if (h.isBank) tags.push("Bank");
  return tags;
}

import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  BILL_CATEGORIES_SETTING_KEY,
  DEFAULT_BILL_CATEGORIES,
  doesProductMatchCategory,
  type BillCategoryColor,
  type BillDiscountCategory,
} from "@/lib/bill-categories";

export const CH_TARGET_SETTING_KEY = "ch_bill_targets";
export const DEFAULT_CH_MONTHLY_TARGET = 5;
export const CH_FULL_BILL_MIN = 100000; // 1.0 unit
export const CH_HALF_BILL_MIN = 50000;  // 0.5 unit (2 x 50k = 1 x 100k)
export const MAX_COLLECTION_DAYS = 100;
export const MAX_CHEQUE_REALIZE_DAYS = 105;

export interface CategoryTargetSettings {
  defaultTarget: number;
  repTargets: Record<
    string,
    {
      monthlyTarget: number;
      monthOverrides?: Record<string, number>;
    }
  >;
}

export interface ChTargetConfig {
  defaultTarget: number;
  repTargets: Record<
    string,
    {
      monthlyTarget: number;
      monthOverrides?: Record<string, number>;
    }
  >;
  categoryTargets: Record<string, CategoryTargetSettings>;
}

export type ChBillStatus =
  | "qualified"
  | "pending_collection"
  | "pending_cheque"
  | "disqualified_late"
  | "disqualified_cheque"
  | "expired";

export interface ChBillRecord {
  invoiceId: string;
  orderId: string;
  invoiceNo: string;
  repId: string;
  repName: string;
  customerName: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  invoiceDate: string;      // YYYY-MM-DD
  createdMonth: string;     // YYYY-MM
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  tier: "100k" | "50k";
  units: number;            // 1 or 0.5
  status: ChBillStatus;
  statusReason: string;
  salaryMonth: string | null;
  collectionDate: string | null;
  daysToCollect: number | null;
  daysSinceInvoice: number;
  daysRemaining: number | null;
  hasCheque: boolean;
  chequeRealizeDate: string | null;
}

export interface RepChTargetSummary {
  repId: string;
  repName: string;
  repEmail: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  categoryColor: BillCategoryColor;
  month: string;
  targetUnits: number;
  qualifiedUnits: number;
  qualified100kCount: number;
  qualified50kCount: number;
  qualifiedAmount: number;
  createdUnits: number;
  created100kCount: number;
  created50kCount: number;
  createdAmount: number;
  pendingUnits: number;
  pending100kCount: number;
  pending50kCount: number;
  pendingChequeCount: number;
  pendingAmount: number;
  disqualifiedUnits: number;
  disqualifiedCount: number;
  achievementPercent: number;
  bills: ChBillRecord[];
}

export interface TargetCategoryMeta {
  id: string;
  name: string;
  code: string;
  color: BillCategoryColor;
  defaultTarget: number;
  tier1Min: number;
  tier2Min: number;
}

export function getSriLankaToday(): string {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export function getCurrentMonth(): string {
  return getSriLankaToday().slice(0, 7);
}

function toDateOnly(input?: string | null): string | null {
  if (!input) return null;
  const s = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function diffDays(fromDate: string, toDate: string): number {
  const a = new Date(`${fromDate}T00:00:00Z`).getTime();
  const b = new Date(`${toDate}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export async function getChTargetConfig(): Promise<ChTargetConfig> {
  try {
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", CH_TARGET_SETTING_KEY)
      .maybeSingle();

    if (error || !data?.value) {
      return {
        defaultTarget: DEFAULT_CH_MONTHLY_TARGET,
        repTargets: {},
        categoryTargets: {},
      };
    }

    const val = data.value as Partial<ChTargetConfig>;
    return {
      defaultTarget:
        typeof val.defaultTarget === "number" && val.defaultTarget >= 0
          ? val.defaultTarget
          : DEFAULT_CH_MONTHLY_TARGET,
      repTargets: val.repTargets && typeof val.repTargets === "object" ? val.repTargets : {},
      categoryTargets:
        val.categoryTargets && typeof val.categoryTargets === "object"
          ? val.categoryTargets
          : {},
    };
  } catch {
    return {
      defaultTarget: DEFAULT_CH_MONTHLY_TARGET,
      repTargets: {},
      categoryTargets: {},
    };
  }
}

export async function saveChTargetConfig(config: ChTargetConfig): Promise<ChTargetConfig> {
  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      key: CH_TARGET_SETTING_KEY,
      value: config,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );
  if (error) throw error;
  return config;
}

export function resolveCategoryDefaultTarget(config: ChTargetConfig, categoryId: string): number {
  const catCfg = config.categoryTargets[categoryId];
  if (catCfg && typeof catCfg.defaultTarget === "number") {
    return catCfg.defaultTarget;
  }
  return config.defaultTarget;
}

export function resolveRepTarget(
  config: ChTargetConfig,
  repId: string,
  month: string,
  categoryId?: string
): number {
  if (categoryId) {
    const catCfg = config.categoryTargets[categoryId];
    if (catCfg) {
      const entry = catCfg.repTargets?.[repId];
      if (entry) {
        if (entry.monthOverrides && typeof entry.monthOverrides[month] === "number") {
          return entry.monthOverrides[month];
        }
        if (typeof entry.monthlyTarget === "number") return entry.monthlyTarget;
      }
      return typeof catCfg.defaultTarget === "number"
        ? catCfg.defaultTarget
        : config.defaultTarget;
    }
  }
  const entry = config.repTargets[repId];
  if (!entry) return config.defaultTarget;
  if (entry.monthOverrides && typeof entry.monthOverrides[month] === "number") {
    return entry.monthOverrides[month];
  }
  return typeof entry.monthlyTarget === "number" ? entry.monthlyTarget : config.defaultTarget;
}

async function fetchInBatches<T>(
  table: string,
  select: string,
  column: string,
  ids: string[]
): Promise<T[]> {
  if (ids.length === 0) return [];
  const BATCH = 200;
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const chunk = ids.slice(i, i + BATCH);
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin
        .from(table)
        .select(select)
        .in(column, chunk)
        .order("id")
        .range(from, from + 999);
      if (error) throw error;
      if (data && data.length > 0) out.push(...(data as T[]));
      if (!data || data.length < 1000) break;
    }
  }
  return out;
}

/**
 * Computes per-category 100k-equivalent bill targets & collection analytics
 * dynamically for all target-enabled Bill Discount Categories.
 */
export async function computeChTargetsReport(opts: {
  month?: string;
  repId?: string | null;
  businessId?: string | null;
  categoryId?: string | null;
}): Promise<{
  month: string;
  config: ChTargetConfig;
  categories: TargetCategoryMeta[];
  selectedCategory: TargetCategoryMeta | null;
  reps: RepChTargetSummary[];
  /** When repId is provided, contains one RepChTargetSummary per target-enabled category */
  repCategorySummaries: RepChTargetSummary[];
  totals: {
    targetUnits: number;
    qualifiedUnits: number;
    createdUnits: number;
    pendingUnits: number;
    disqualifiedUnits: number;
  };
}> {
  const month = opts.month && /^\d{4}-\d{2}$/.test(opts.month) ? opts.month : getCurrentMonth();
  const today = getSriLankaToday();

  const [config, { data: catSetting }] = await Promise.all([
    getChTargetConfig(),
    supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", BILL_CATEGORIES_SETTING_KEY)
      .maybeSingle(),
  ]);

  const allConfiguredCategories: BillDiscountCategory[] = Array.isArray(
    catSetting?.value?.categories
  )
    ? catSetting.value.categories
    : DEFAULT_BILL_CATEGORIES;

  const targetCategories = allConfiguredCategories.filter(
    (c) => c.isActive && c.countsTowardTarget
  );

  const categoriesMeta: TargetCategoryMeta[] = targetCategories.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    color: c.color,
    defaultTarget: resolveCategoryDefaultTarget(config, c.id),
    tier1Min: c.tier1Min > 0 ? c.tier1Min : CH_HALF_BILL_MIN,
    tier2Min: c.tier2Min > 0 ? c.tier2Min : CH_FULL_BILL_MIN,
  }));

  const selectedCatObj =
    (opts.categoryId && targetCategories.find((c) => c.id === opts.categoryId)) ||
    targetCategories[0] ||
    null;

  const selectedCategory: TargetCategoryMeta | null = selectedCatObj
    ? categoriesMeta.find((m) => m.id === selectedCatObj.id) || null
    : null;

  if (targetCategories.length === 0) {
    return {
      month,
      config,
      categories: [],
      selectedCategory: null,
      reps: [],
      repCategorySummaries: [],
      totals: {
        targetUnits: 0,
        qualifiedUnits: 0,
        createdUnits: 0,
        pendingUnits: 0,
        disqualifiedUnits: 0,
      },
    };
  }

  // 1. Load sales reps
  let repQuery = supabaseAdmin
    .from("profiles")
    .select("id, full_name, email, role, business_id")
    .eq("role", "rep")
    .order("full_name");

  if (opts.repId) {
    repQuery = repQuery.eq("id", opts.repId);
  } else if (opts.businessId) {
    repQuery = repQuery.eq("business_id", opts.businessId);
  }

  const { data: repProfiles, error: repErr } = await repQuery;
  if (repErr) throw repErr;

  const repsList = repProfiles ?? [];
  const repMap = new Map(
    repsList.map((r: any) => [
      r.id,
      { id: r.id, name: r.full_name || r.email || "Sales Rep", email: r.email || "" },
    ])
  );

  const repIds = Array.from(repMap.keys());
  if (repIds.length === 0) {
    return {
      month,
      config,
      categories: categoriesMeta,
      selectedCategory,
      reps: [],
      repCategorySummaries: [],
      totals: {
        targetUnits: 0,
        qualifiedUnits: 0,
        createdUnits: 0,
        pendingUnits: 0,
        disqualifiedUnits: 0,
      },
    };
  }

  // 2. Fetch candidate orders for these reps
  const minThreshold = Math.min(
    ...categoriesMeta.map((c) => Math.min(c.tier1Min, c.tier2Min))
  );
  const [yr, mo] = month.split("-").map(Number);
  const monthEndDate = new Date(Date.UTC(yr, mo, 0));
  const lookbackStart = new Date(monthEndDate.getTime() - 240 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const orders: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        `id, order_id, sales_rep_id, status, total_amount, order_date, created_at,
         customers ( shop_name ),
         invoices ( id, invoice_no, manual_invoice_no, status, total_amount, paid_amount, due_amount, created_at )`
      )
      .in("sales_rep_id", repIds)
      .neq("status", "Cancelled")
      .gte("total_amount", minThreshold)
      .gte("order_date", lookbackStart)
      .order("order_date", { ascending: false })
      .range(from, from + 999);

    if (error) throw error;
    if (data && data.length > 0) orders.push(...data);
    if (!data || data.length < 1000) break;
  }

  // 3. Load order_items + product details
  const orderItems = await fetchInBatches<any>(
    "order_items",
    "id, order_id, product_id, products ( id, supplier_name, category )",
    "order_id",
    orders.map((o) => o.id)
  );

  const itemsByOrder = new Map<string, any[]>();
  for (const it of orderItems) {
    const arr = itemsByOrder.get(it.order_id);
    if (arr) arr.push(it);
    else itemsByOrder.set(it.order_id, [it]);
  }

  // Match each order to its single exclusive target category (if all items match that category)
  const matchedOrders: { order: any; category: BillDiscountCategory }[] = [];
  const invoiceIds: string[] = [];

  for (const o of orders) {
    const its = itemsByOrder.get(o.id);
    if (!its || its.length === 0) continue;

    const matchedCat = targetCategories.find((cat) =>
      its.every((it) =>
        doesProductMatchCategory(
          {
            id: it.product_id || it.products?.id,
            supplier_name: it.products?.supplier_name,
            category: it.products?.category,
          },
          cat
        )
      )
    );

    if (matchedCat) {
      matchedOrders.push({ order: o, category: matchedCat });
      const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
      if (inv?.id) invoiceIds.push(inv.id);
    }
  }

  // 4. Fetch payments for all matched invoices
  const payments = await fetchInBatches<any>(
    "payments",
    "id, invoice_id, amount, method, payment_date, cheque_date, cheque_status, is_return_fee, created_at, updated_at",
    "invoice_id",
    invoiceIds
  );

  const paymentsByInvoice = new Map<string, any[]>();
  for (const p of payments) {
    if (p.is_return_fee) continue;
    const arr = paymentsByInvoice.get(p.invoice_id);
    if (arr) arr.push(p);
    else paymentsByInvoice.set(p.invoice_id, [p]);
  }

  // 5. Evaluate every matched bill (grouped by categoryId -> repId)
  const billsByCatRep = new Map<string, ChBillRecord[]>();
  const keyOf = (catId: string, rId: string) => `${catId}::${rId}`;

  for (const { order: o, category: cat } of matchedOrders) {
    const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
    const totalAmount = Number(inv?.total_amount ?? o.total_amount ?? 0);
    const fullMin = cat.tier2Min > 0 ? cat.tier2Min : CH_FULL_BILL_MIN;
    const halfMin = cat.tier1Min > 0 ? cat.tier1Min : CH_HALF_BILL_MIN;
    if (totalAmount < halfMin) continue;

    const tier: "100k" | "50k" = totalAmount >= fullMin ? "100k" : "50k";
    const units = tier === "100k" ? 1 : 0.5;
    const invoiceDate =
      toDateOnly(o.order_date) || toDateOnly(inv?.created_at) || toDateOnly(o.created_at) || today;
    const createdMonth = invoiceDate.slice(0, 7);
    const daysSinceInvoice = Math.max(0, diffDays(invoiceDate, today));

    const invPayments = inv?.id ? paymentsByInvoice.get(inv.id) ?? [] : [];
    const activePayments = invPayments.filter((p) => {
      const st = String(p.cheque_status || "").toLowerCase();
      return st !== "returned" && st !== "bounced";
    });

    const settledPayments: { date: string; method: string; amount: number; days: number }[] = [];
    const pendingCheques: { chequeDate: string | null; amount: number; days: number | null }[] = [];

    for (const p of activePayments) {
      const method = String(p.method || "").toLowerCase();
      const amt = Number(p.amount || 0);
      if (method === "cheque") {
        const st = String(p.cheque_status || "Pending").toLowerCase();
        const chqDate = toDateOnly(p.cheque_date) || toDateOnly(p.payment_date);
        const chqDays = chqDate ? diffDays(invoiceDate, chqDate) : null;
        if (st === "cleared") {
          const effDate = chqDate || toDateOnly(p.updated_at) || today;
          settledPayments.push({
            date: effDate,
            method: "cheque",
            amount: amt,
            days: diffDays(invoiceDate, effDate),
          });
        } else {
          pendingCheques.push({ chequeDate: chqDate, amount: amt, days: chqDays });
        }
      } else {
        const payDate = toDateOnly(p.payment_date) || toDateOnly(p.created_at) || today;
        settledPayments.push({
          date: payDate,
          method,
          amount: amt,
          days: diffDays(invoiceDate, payDate),
        });
      }
    }

    const settledTotal = settledPayments.reduce((s, p) => s + p.amount, 0);
    const pendingChequeTotal = pendingCheques.reduce((s, c) => s + c.amount, 0);
    const paidAmount = Math.min(totalAmount, settledTotal + pendingChequeTotal);
    const dueAmount = Math.max(0, totalAmount - settledTotal);
    const hasCheque =
      settledPayments.some((p) => p.method === "cheque") || pendingCheques.length > 0;

    const allChequeDates = [
      ...settledPayments.filter((p) => p.method === "cheque").map((p) => p.date),
      ...(pendingCheques.map((c) => c.chequeDate).filter(Boolean) as string[]),
    ].sort();
    const chequeRealizeDate = allChequeDates.length > 0 ? allChequeDates[allChequeDates.length - 1] : null;

    const isFullySettled =
      pendingCheques.length === 0 &&
      (settledTotal >= totalAmount - 1 ||
        (inv?.status === "Paid" && settledPayments.length > 0));

    let status: ChBillStatus;
    let statusReason: string;
    let collectionDate: string | null = null;
    let salaryMonth: string | null = null;
    let daysToCollect: number | null = null;
    let daysRemaining: number | null = null;

    if (isFullySettled) {
      const sortedDates = settledPayments.map((p) => p.date).sort();
      collectionDate = sortedDates[sortedDates.length - 1] || invoiceDate;
      salaryMonth = collectionDate.slice(0, 7);
      daysToCollect = Math.max(0, diffDays(invoiceDate, collectionDate));

      const lateCheque = settledPayments.find(
        (p) => p.method === "cheque" && p.days > MAX_CHEQUE_REALIZE_DAYS
      );
      const lateNonCheque = settledPayments.find(
        (p) => p.method !== "cheque" && p.days > MAX_COLLECTION_DAYS
      );

      if (lateCheque) {
        status = "disqualified_cheque";
        statusReason = `Cheque realized after ${lateCheque.days} days (limit ${MAX_CHEQUE_REALIZE_DAYS}d)`;
      } else if (lateNonCheque) {
        status = "disqualified_late";
        statusReason = `Collected after ${lateNonCheque.days} days (limit ${MAX_COLLECTION_DAYS}d)`;
      } else {
        status = "qualified";
        statusReason = hasCheque
          ? `Cheque cleared in ${daysToCollect}d (≤ ${MAX_CHEQUE_REALIZE_DAYS}d)`
          : `Collected in ${daysToCollect}d (≤ ${MAX_COLLECTION_DAYS}d)`;
      }
    } else if (pendingCheques.length > 0) {
      const overLimitCheque = pendingCheques.find(
        (c) => c.days !== null && c.days > MAX_CHEQUE_REALIZE_DAYS
      );
      if (overLimitCheque) {
        status = "disqualified_cheque";
        statusReason = `Cheque realize date is ${overLimitCheque.days}d after bill (> ${MAX_CHEQUE_REALIZE_DAYS}d)`;
        daysToCollect = overLimitCheque.days;
        salaryMonth = overLimitCheque.chequeDate?.slice(0, 7) || null;
      } else {
        status = "pending_cheque";
        const latestPending = pendingCheques
          .map((c) => c.chequeDate)
          .filter(Boolean)
          .sort()
          .pop();
        const chqDays = latestPending ? diffDays(invoiceDate, latestPending) : null;
        daysRemaining = Math.max(0, MAX_CHEQUE_REALIZE_DAYS - daysSinceInvoice);
        statusReason = latestPending
          ? `Pending cheque clearance (${latestPending}${chqDays !== null ? ` · ${chqDays}d` : ""})`
          : "Pending cheque clearance";
      }
    } else {
      if (daysSinceInvoice > MAX_COLLECTION_DAYS) {
        status = "expired";
        statusReason = `Unpaid after ${daysSinceInvoice} days (limit ${MAX_COLLECTION_DAYS}d)`;
        daysRemaining = 0;
      } else {
        status = "pending_collection";
        daysRemaining = Math.max(0, MAX_COLLECTION_DAYS - daysSinceInvoice);
        statusReason = `${daysRemaining}d left to collect (100d limit)`;
      }
    }

    const repInfo = repMap.get(o.sales_rep_id);
    const record: ChBillRecord = {
      invoiceId: inv?.id || o.id,
      orderId: o.id,
      invoiceNo:
        inv?.manual_invoice_no || inv?.invoice_no || o.order_id || o.id.slice(0, 8).toUpperCase(),
      repId: o.sales_rep_id,
      repName: repInfo?.name || "Sales Rep",
      customerName: (o.customers as any)?.shop_name || "Unknown Customer",
      categoryId: cat.id,
      categoryName: cat.name,
      categoryCode: cat.code,
      invoiceDate,
      createdMonth,
      totalAmount,
      paidAmount,
      dueAmount,
      tier,
      units,
      status,
      statusReason,
      salaryMonth,
      collectionDate,
      daysToCollect,
      daysSinceInvoice,
      daysRemaining,
      hasCheque,
      chequeRealizeDate,
    };

    const k = keyOf(cat.id, o.sales_rep_id);
    const arr = billsByCatRep.get(k);
    if (arr) arr.push(record);
    else billsByCatRep.set(k, [record]);
  }

  const buildSummary = (cat: BillDiscountCategory, repId: string): RepChTargetSummary => {
    const repInfo = repMap.get(repId)!;
    const allRepBills = billsByCatRep.get(keyOf(cat.id, repId)) ?? [];
    const targetUnits = resolveRepTarget(config, repId, month, cat.id);

    const qualifiedBills = allRepBills.filter(
      (b) => b.status === "qualified" && b.salaryMonth === month
    );
    const qualifiedUnits = qualifiedBills.reduce((s, b) => s + b.units, 0);
    const qualified100kCount = qualifiedBills.filter((b) => b.tier === "100k").length;
    const qualified50kCount = qualifiedBills.filter((b) => b.tier === "50k").length;
    const qualifiedAmount = qualifiedBills.reduce((s, b) => s + b.totalAmount, 0);

    const createdBills = allRepBills.filter((b) => b.createdMonth === month);
    const createdUnits = createdBills.reduce((s, b) => s + b.units, 0);
    const created100kCount = createdBills.filter((b) => b.tier === "100k").length;
    const created50kCount = createdBills.filter((b) => b.tier === "50k").length;
    const createdAmount = createdBills.reduce((s, b) => s + b.totalAmount, 0);

    const pendingBills = allRepBills.filter(
      (b) =>
        (b.status === "pending_collection" || b.status === "pending_cheque") &&
        b.createdMonth <= month
    );
    const pendingUnits = pendingBills.reduce((s, b) => s + b.units, 0);
    const pending100kCount = pendingBills.filter((b) => b.tier === "100k").length;
    const pending50kCount = pendingBills.filter((b) => b.tier === "50k").length;
    const pendingChequeCount = pendingBills.filter((b) => b.status === "pending_cheque").length;
    const pendingAmount = pendingBills.reduce((s, b) => s + b.dueAmount, 0);

    const disqualifiedBills = allRepBills.filter(
      (b) =>
        (b.status === "disqualified_late" ||
          b.status === "disqualified_cheque" ||
          b.status === "expired") &&
        (b.salaryMonth === month || b.createdMonth === month)
    );
    const disqualifiedUnits = disqualifiedBills.reduce((s, b) => s + b.units, 0);
    const disqualifiedCount = disqualifiedBills.length;

    const relevantIds = new Set<string>([
      ...qualifiedBills.map((b) => b.invoiceId),
      ...createdBills.map((b) => b.invoiceId),
      ...pendingBills.map((b) => b.invoiceId),
      ...disqualifiedBills.map((b) => b.invoiceId),
    ]);
    const relevantBills = allRepBills.filter((b) => relevantIds.has(b.invoiceId));

    const achievementPercent =
      targetUnits > 0 ? Math.min(100, Math.round((qualifiedUnits / targetUnits) * 100)) : 0;

    return {
      repId,
      repName: repInfo.name,
      repEmail: repInfo.email,
      categoryId: cat.id,
      categoryName: cat.name,
      categoryCode: cat.code,
      categoryColor: cat.color,
      month,
      targetUnits,
      qualifiedUnits,
      qualified100kCount,
      qualified50kCount,
      qualifiedAmount,
      createdUnits,
      created100kCount,
      created50kCount,
      createdAmount,
      pendingUnits,
      pending100kCount,
      pending50kCount,
      pendingChequeCount,
      pendingAmount,
      disqualifiedUnits,
      disqualifiedCount,
      achievementPercent,
      bills: relevantBills,
    };
  };

  // Build reps array for the selected category
  const reps: RepChTargetSummary[] = selectedCatObj
    ? repIds.map((rId) => buildSummary(selectedCatObj, rId))
    : [];

  // If single rep requested, also return one summary per target-enabled category (for Rep Dashboard!)
  const repCategorySummaries: RepChTargetSummary[] = opts.repId && repMap.has(opts.repId)
    ? targetCategories.map((cat) => buildSummary(cat, opts.repId!))
    : [];

  const totals = reps.reduce(
    (acc, r) => ({
      targetUnits: acc.targetUnits + r.targetUnits,
      qualifiedUnits: acc.qualifiedUnits + r.qualifiedUnits,
      createdUnits: acc.createdUnits + r.createdUnits,
      pendingUnits: acc.pendingUnits + r.pendingUnits,
      disqualifiedUnits: acc.disqualifiedUnits + r.disqualifiedUnits,
    }),
    { targetUnits: 0, qualifiedUnits: 0, createdUnits: 0, pendingUnits: 0, disqualifiedUnits: 0 }
  );

  return {
    month,
    config,
    categories: categoriesMeta,
    selectedCategory,
    reps,
    repCategorySummaries,
    totals,
  };
}

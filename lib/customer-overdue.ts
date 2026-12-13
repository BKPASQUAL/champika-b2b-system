import { supabaseAdmin } from "@/lib/supabase-admin";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import {
  PAY_ON_DELIVERY_MAX_INVOICES,
  PAY_ON_DELIVERY_VALID_HOURS,
  PAY_ON_DELIVERY_BROKEN_BAN_DAYS,
} from "@/lib/customer-unlock-constants";

export type CustomerUnlockType = "one_time" | "7_days" | "14_days" | "pay_on_delivery";

/** Unlock types that allow exactly one invoice and are consumed when it is saved. */
export function isSingleUseUnlock(type?: string | null): boolean {
  return type === "one_time" || type === "pay_on_delivery";
}

/** A bill the customer promised to pay to the delivery lorry (stored in overdue_details.promised_invoices). */
export interface PromisedLorryInvoice {
  id: string;
  invoiceNo: string;
  dueAmount: number;
  daysOverdue: number;
}

export { PAY_ON_DELIVERY_MAX_INVOICES, PAY_ON_DELIVERY_VALID_HOURS, PAY_ON_DELIVERY_BROKEN_BAN_DAYS };

/** Max invoices an unlock allows (null = unlimited within its time window). */
export function getUnlockInvoiceLimit(type?: string | null): number | null {
  if (type === "pay_on_delivery") return PAY_ON_DELIVERY_MAX_INVOICES;
  if (type === "one_time") return 1;
  return null;
}

/** Invoices already created under an unlock (overdue_details.used_invoice_ids + used_in_invoice_id). */
export function getUsedInvoiceIds(record: {
  used_in_invoice_id?: string | null;
  overdue_details?: Record<string, unknown> | null;
}): string[] {
  const list = (record.overdue_details as any)?.used_invoice_ids;
  const ids = new Set<string>(Array.isArray(list) ? list.filter((x: unknown) => typeof x === "string") : []);
  if (record.used_in_invoice_id) ids.add(record.used_in_invoice_id);
  return Array.from(ids);
}

export function getPromisedInvoices(record: { overdue_details?: Record<string, unknown> | null }): PromisedLorryInvoice[] {
  const list = (record.overdue_details as any)?.promised_invoices;
  return Array.isArray(list) ? (list as PromisedLorryInvoice[]) : [];
}
export type CustomerUnlockStatus = "pending" | "approved" | "rejected" | "used" | "expired" | "resolved";

export interface OverdueInvoiceDetail {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string | null;
  daysOverdue: number;
  dueAmount: number;
  totalAmount: number;
  supplierNames?: string[];
  hasOrangeOrSierra?: boolean;
  thresholdDays?: number;
  /** Set when this bill was already used for a "pay to lorry" unlock — it cannot be used again. */
  payToLorryUsed?: {
    requestId: string;
    requestedAt: string;
    requestedByName?: string | null;
  } | null;
}

export interface ActiveCustomerUnlock {
  id: string;
  unlockType: CustomerUnlockType;
  approvedAt: string;
  expiresAt: string;
  approvedByName: string;
  /** Invoices already created under this unlock / max allowed (null = no count limit). */
  invoicesUsed?: number;
  maxInvoices?: number | null;
}

export interface PendingCustomerUnlock {
  id: string;
  unlockType: CustomerUnlockType;
  requestedAt: string;
  reason: string;
  requestedByName?: string;
}

export interface OpenPayToLorryPromise {
  requestId: string;
  requestedAt: string;
  requestedByName?: string | null;
  /** Promised bills that are still unpaid. */
  unpaidBills: Array<{ id: string; invoiceNo: string; dueAmount: number }>;
  unpaidTotal: number;
}

export interface PayToLorryBan {
  requestId: string;
  brokenAt: string;
  /** "pay to lorry" is allowed again after this time. */
  until: string;
  requestedByName?: string | null;
  unpaidBills: Array<{ id: string; invoiceNo: string; dueAmount: number }>;
}

export interface CustomerOverdueStatusResult {
  customerId: string;
  customerName: string;
  customerStatus: string;
  isBlocked: boolean;
  hasOverdue: boolean;
  blockReason?: string;
  totalOverdueAmount: number;
  oldestDaysOverdue: number;
  overdueInvoices: OverdueInvoiceDetail[];
  activeUnlock: ActiveCustomerUnlock | null;
  pendingRequest: PendingCustomerUnlock | null;
  /**
   * An earlier "pay to lorry" promise whose bills are not all paid yet. While set, a new
   * "pay to lorry" unlock is not allowed for this customer — only Admin can unlock.
   */
  openPayToLorryPromise?: OpenPayToLorryPromise | null;
  /** Set while the customer is banned from "pay to lorry" after a broken promise. */
  payToLorryBan?: PayToLorryBan | null;
  isFeatureDisabled?: boolean;
  isUserExempt?: boolean;
  enforcementMode?: "enforced" | "globally_disabled" | "user_exempt" | "business_exempt" | "walkin_exempt";
}

export interface OverdueBlockingConfig {
  globalEnabled: boolean; // default: true
  defaultEnforced: boolean; // default: true
  userOverrides: Record<string, boolean>; // userId -> boolean (true: enforced, false: exempt/bypassed)
  exemptRoles?: string[]; // array of role names exempt from blocking
  updatedAt?: string;
  updatedBy?: string;
}

export const OVERDUE_BLOCKING_CONFIG_KEY = "customer_overdue_blocking_config";

export const DEFAULT_OVERDUE_BLOCKING_CONFIG: OverdueBlockingConfig = {
  globalEnabled: true,
  defaultEnforced: true,
  userOverrides: {},
  exemptRoles: [],
};

export async function getOverdueBlockingConfig(): Promise<OverdueBlockingConfig> {
  try {
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", OVERDUE_BLOCKING_CONFIG_KEY)
      .maybeSingle();

    if (error || !data?.value) {
      return { ...DEFAULT_OVERDUE_BLOCKING_CONFIG };
    }

    const val = data.value as any;
    return {
      globalEnabled: typeof val.globalEnabled === "boolean" ? val.globalEnabled : true,
      defaultEnforced: typeof val.defaultEnforced === "boolean" ? val.defaultEnforced : true,
      userOverrides: val.userOverrides && typeof val.userOverrides === "object" ? val.userOverrides : {},
      exemptRoles: Array.isArray(val.exemptRoles) ? val.exemptRoles : [],
      updatedAt: val.updatedAt,
      updatedBy: val.updatedBy,
    };
  } catch (err) {
    console.warn("Error reading overdue blocking config from app_settings:", err);
    return { ...DEFAULT_OVERDUE_BLOCKING_CONFIG };
  }
}

export async function saveOverdueBlockingConfig(
  config: Partial<OverdueBlockingConfig>,
  adminName?: string
): Promise<OverdueBlockingConfig> {
  const current = await getOverdueBlockingConfig();
  const updated: OverdueBlockingConfig = {
    ...current,
    ...config,
    userOverrides: {
      ...current.userOverrides,
      ...(config.userOverrides || {}),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: adminName || "Admin",
  };

  await supabaseAdmin
    .from("app_settings")
    .upsert(
      {
        key: OVERDUE_BLOCKING_CONFIG_KEY,
        value: updated as unknown as Record<string, unknown>,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

  return updated;
}

export function isOverdueBlockingEnforcedForUser(
  config: OverdueBlockingConfig,
  userId?: string | null,
  userRole?: string | null
): { isEnforced: boolean; reason: "enforced" | "globally_disabled" | "user_exempt" } {
  // 1. If global master switch is turned OFF
  if (!config.globalEnabled) {
    return { isEnforced: false, reason: "globally_disabled" };
  }

  // 2. If a specific user is identified and has an override
  if (userId && config.userOverrides && typeof config.userOverrides[userId] === "boolean") {
    const userVal = config.userOverrides[userId];
    if (!userVal) {
      return { isEnforced: false, reason: "user_exempt" };
    }
    return { isEnforced: true, reason: "enforced" };
  }

  // 3. If user's role is exempt
  if (userRole && config.exemptRoles && config.exemptRoles.includes(userRole.toLowerCase())) {
    return { isEnforced: false, reason: "user_exempt" };
  }

  // 4. Fallback to defaultEnforced
  const enforced = config.defaultEnforced ?? true;
  return {
    isEnforced: enforced,
    reason: enforced ? "enforced" : "globally_disabled",
  };
}

export interface CustomerUnlockRequestRecord {
  id: string;
  customer_id: string;
  customer_name: string;
  requested_by?: string | null;
  requested_by_name?: string | null;
  requested_by_email?: string | null;
  requested_by_role?: string | null;
  unlock_type: CustomerUnlockType;
  reason: string;
  status: CustomerUnlockStatus;
  approved_by?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  expires_at?: string | null;
  used_at?: string | null;
  used_in_invoice_id?: string | null;
  overdue_details?: Record<string, unknown> | null;
  admin_notes?: string | null;
  created_at: string;
  updated_at: string;
  /** Live tracking added by GET /api/customer-unlock-requests for "pay to lorry" records. */
  pay_to_lorry?: {
    promised: Array<PromisedLorryInvoice & { currentDue: number; isPaid: boolean }>;
    allPaid: boolean;
    usedInvoiceNo: string | null;
    usedInvoices?: Array<{ id: string; invoiceNo: string }>;
    maxInvoices?: number;
  };
  customers?: {
    shop_name?: string;
    phone?: string;
    owner_name?: string;
  } | null;
}

const SETTINGS_KEY = "customer_overdue_unlock_requests";

// Fallback helper to query app_settings when dedicated table is not yet created
async function getRequestsFromSettings(): Promise<CustomerUnlockRequestRecord[]> {
  const { data } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", SETTINGS_KEY)
    .maybeSingle();

  if (!data?.value || !Array.isArray(data.value)) {
    return [];
  }
  return data.value as CustomerUnlockRequestRecord[];
}

async function saveRequestsToSettings(requests: CustomerUnlockRequestRecord[]): Promise<void> {
  await supabaseAdmin
    .from("app_settings")
    .upsert({
      key: SETTINGS_KEY,
      value: requests as unknown as Record<string, unknown>,
      updated_at: new Date().toISOString(),
    }, { onConflict: "key" });
}

/**
 * Checks if a given supplier name corresponds to Orange (Orel Corporation) or Sierra Cables Plc.
 */
export function isOrangeOrSierraSupplier(supplierName?: string | null): boolean {
  if (!supplierName) return false;
  const s = supplierName.toLowerCase();
  const isOrange = s.includes("orange");
  const isSierra = s.includes("sierra");
  return isOrange || isSierra;
}

/**
 * Checks if a customer is a retail walk-in or guest customer based on their shop/customer name.
 * Walk-in and guest customers are counter retail sales and are NEVER subject to overdue invoicing blocks.
 */
export function isWalkInOrGuestCustomer(customerName?: string | null): boolean {
  if (!customerName) return false;
  const n = customerName.toLowerCase().trim();
  return (
    n.includes("walk-in") ||
    n.includes("walk in") ||
    n.includes("walking") ||
    n.includes("walkin") ||
    n.includes("guest")
  );
}

/**
 * Determines whether customer overdue invoicing blocking applies to a given business and role context.
 * Rule:
 *  - Overdue invoicing block ONLY applies to Champika Hardware Distribution, Orange Agency and Sales Rep portals.
 *  - Retail Division (Champika Retail), Sierra Agency and Wireman Agency are EXEMPT.
 */
export function isOverdueBlockingEnforcedForBusiness(
  businessId?: string | null,
  userRole?: string | null,
  isRep?: boolean
): boolean {
  const roleLower = (userRole || "").toLowerCase().trim();
  const isRepRole = isRep || roleLower === "rep" || roleLower === "sales_rep" || roleLower === "salesrep";

  // Rep portals are always subject to overdue blocking
  if (isRepRole) {
    return true;
  }

  // If businessId is provided:
  if (businessId) {
    // Champika Distribution and Orange Agency are subject to overdue blocking
    return (
      businessId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION ||
      businessId === BUSINESS_IDS.ORANGE_AGENCY
    );
  }

  // If no businessId provided and not rep, default to true (e.g. general distribution queries)
  return true;
}

export interface CheckCustomerOverdueContext {
  userId?: string | null;
  userRole?: string | null;
  businessId?: string | null;
  isRep?: boolean;
}

/**
 * Checks if a customer has overdue unsettled invoices and determines
 * if the customer is blocked or has an active Admin override.
 * Rule:
 *  - Overdue ≥ 60 days for invoices containing Orange (Orel Corporation) or Sierra Cables Plc items
 *  - Overdue ≥ 90 days for invoices containing only other suppliers
 *  - Overdue blocking ONLY applies to Champika Hardware Distribution, Orange Agency and Sales Rep portals.
 *  - Retail Division, Sierra Agency, Wireman Agency, and Walk-in customers are ALWAYS EXEMPT.
 */
export async function checkCustomerOverdueStatus(
  customerId: string,
  userContext?: CheckCustomerOverdueContext
): Promise<CustomerOverdueStatusResult> {
  if (!customerId) {
    throw new Error("Customer ID is required");
  }

  // 1. Fetch Customer info
  const { data: customer, error: custErr } = await supabaseAdmin
    .from("customers")
    .select("id, shop_name, status, credit_limit, outstanding_balance, business_id")
    .eq("id", customerId)
    .single();

  if (custErr || !customer) {
    throw new Error(custErr?.message || "Customer not found");
  }

  // 1a. Walk-in / Guest Customer Exemption:
  // Retail walk-in sales & guest customer accounts must NEVER be blocked by overdue invoices.
  if (isWalkInOrGuestCustomer(customer.shop_name)) {
    return {
      customerId: customer.id,
      customerName: customer.shop_name,
      customerStatus: customer.status,
      isBlocked: false,
      hasOverdue: false,
      blockReason: undefined,
      totalOverdueAmount: 0,
      oldestDaysOverdue: 0,
      overdueInvoices: [],
      activeUnlock: null,
      pendingRequest: null,
      isFeatureDisabled: false,
      isUserExempt: true,
      enforcementMode: "walkin_exempt",
    };
  }

  // 1b. Business-level Exemption:
  // Overdue invoicing blocking ONLY applies to Champika Hardware Distribution, Orange Agency and Rep portals.
  // Retail, Sierra, and Wireman are EXEMPT.
  const targetBusinessId = userContext?.businessId || customer.business_id || null;
  const isBusinessEnforced = isOverdueBlockingEnforcedForBusiness(
    targetBusinessId,
    userContext?.userRole,
    userContext?.isRep
  );

  if (!isBusinessEnforced) {
    return {
      customerId: customer.id,
      customerName: customer.shop_name,
      customerStatus: customer.status,
      isBlocked: false,
      hasOverdue: false,
      blockReason: undefined,
      totalOverdueAmount: 0,
      oldestDaysOverdue: 0,
      overdueInvoices: [],
      activeUnlock: null,
      pendingRequest: null,
      isFeatureDisabled: false,
      isUserExempt: true,
      enforcementMode: "business_exempt",
    };
  }

  // 2. Fetch all unsettled invoices for this customer with order and products details
  const { data: invoices, error: invErr } = await supabaseAdmin
    .from("invoices")
    .select(`
      id,
      invoice_no,
      manual_invoice_no,
      total_amount,
      paid_amount,
      due_amount,
      status,
      due_date,
      created_at,
      order_id,
      orders (
        id,
        business_id,
        order_date,
        status,
        order_items (
          id,
          products (
            id,
            name,
            supplier_name,
            brand
          )
        )
      )
    `)
    .eq("customer_id", customerId)
    .neq("status", "Paid")
    .order("created_at", { ascending: true });

  if (invErr) {
    console.error("Error fetching invoices for overdue check:", invErr);
  }

  const now = new Date();
  const overdueInvoices: OverdueInvoiceDetail[] = [];
  let totalOverdueAmount = 0;
  let oldestDaysOverdue = 0;

  for (const inv of invoices || []) {
    const rawDue = Number(
      inv.due_amount ?? Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0))
    );

    // Only consider invoices with actual remaining due balance
    if (rawDue <= 0.01) continue;

    const orderData = Array.isArray(inv.orders) ? inv.orders[0] : inv.orders;
    if (orderData?.status === "Cancelled" || inv.status === "Cancelled") {
      continue;
    }

    const invDateStr = orderData?.order_date || inv.created_at;
    const invDate = new Date(invDateStr);
    const diffDays = Math.floor((now.getTime() - invDate.getTime()) / (1000 * 60 * 60 * 24));

    // Determine suppliers for this invoice
    let hasOrangeOrSierra = false;
    const supplierNamesSet = new Set<string>();

    if (orderData?.business_id === BUSINESS_IDS.ORANGE_AGENCY) {
      hasOrangeOrSierra = true;
      supplierNamesSet.add("Orange (Orel Corporation)");
    } else if (orderData?.business_id === BUSINESS_IDS.SIERRA_AGENCY) {
      hasOrangeOrSierra = true;
      supplierNamesSet.add("Sierra Cables Plc");
    }

    const orderItems = Array.isArray(orderData?.order_items) ? orderData.order_items : [];
    for (const item of orderItems) {
      const rawProd = item?.products;
      const product: any = Array.isArray(rawProd) ? rawProd[0] : rawProd;
      const supp = product?.supplier_name || product?.brand;
      if (supp) {
        supplierNamesSet.add(String(supp).trim());
        if (isOrangeOrSierraSupplier(supp)) {
          hasOrangeOrSierra = true;
        }
      }
    }

    // Rule:
    // 60+ Days threshold for invoices with Orange (Orel Corporation) or Sierra Cables Plc
    // 90+ Days threshold for invoices containing only other suppliers
    const thresholdDays = hasOrangeOrSierra ? 60 : 90;

    if (diffDays >= thresholdDays) {
      const roundedDue = Math.round(rawDue * 100) / 100;
      totalOverdueAmount += roundedDue;
      if (diffDays > oldestDaysOverdue) {
        oldestDaysOverdue = diffDays;
      }
      overdueInvoices.push({
        id: inv.id,
        invoiceNo: inv.manual_invoice_no || inv.invoice_no || "N/A",
        invoiceDate: invDate.toISOString().split("T")[0],
        dueDate: inv.due_date ? String(inv.due_date).split("T")[0] : null,
        daysOverdue: diffDays,
        dueAmount: roundedDue,
        totalAmount: Number(inv.total_amount || 0),
        supplierNames: Array.from(supplierNamesSet),
        hasOrangeOrSierra,
        thresholdDays,
      });
    }
  }

  // Sort oldest first
  overdueInvoices.sort((a, b) => b.daysOverdue - a.daysOverdue);

  const hasOverdue = overdueInvoices.length > 0;

  // 3. Check for Active / Pending Unlock Requests
  const allRequests = await getCustomerUnlockRequests({ customerId });
  let activeUnlock: ActiveCustomerUnlock | null = null;
  let pendingRequest: PendingCustomerUnlock | null = null;

  for (const req of allRequests) {
    if (req.status === "approved") {
      // Check if expired
      const isExpired = req.expires_at ? new Date(req.expires_at) < now : false;
      const limit = getUnlockInvoiceLimit(req.unlock_type);
      const usedCount =
        req.unlock_type === "pay_on_delivery"
          ? getUsedInvoiceIds(req).length
          : req.used_at
          ? 1
          : 0;
      const isOneTimeUsed = limit !== null && usedCount >= limit;

      if (!isExpired && !isOneTimeUsed) {
        activeUnlock = {
          id: req.id,
          unlockType: req.unlock_type,
          approvedAt: req.approved_at || req.created_at,
          expiresAt: req.expires_at || "",
          approvedByName: req.approved_by_name || "Admin",
          invoicesUsed: usedCount,
          maxInvoices: limit,
        };
        break; // Found active unlock
      }
    } else if (req.status === "pending" && !pendingRequest) {
      pendingRequest = {
        id: req.id,
        unlockType: req.unlock_type,
        requestedAt: req.created_at,
        reason: req.reason,
        requestedByName: req.requested_by_name || undefined,
      };
    }
  }

  // 3b. Mark bills already used for a "pay to lorry" unlock (each bill can be promised only once)
  for (const req of allRequests) {
    if (req.unlock_type !== "pay_on_delivery" || req.status === "rejected") continue;
    for (const promised of getPromisedInvoices(req)) {
      const inv = overdueInvoices.find((o) => o.id === promised.id);
      if (inv && !inv.payToLorryUsed) {
        inv.payToLorryUsed = {
          requestId: req.id,
          requestedAt: req.created_at,
          requestedByName: req.requested_by_name,
        };
      }
    }
  }

  // 3c. One open "pay to lorry" promise per customer: a new one is allowed only after every
  // bill promised earlier is paid. A promised bill still in the overdue list is unpaid.
  let openPayToLorryPromise: OpenPayToLorryPromise | null = null;
  for (const req of allRequests) {
    if (req.unlock_type !== "pay_on_delivery" || req.status === "rejected") continue;
    const unpaidBills = getPromisedInvoices(req)
      .map((p) => overdueInvoices.find((o) => o.id === p.id))
      .filter((o): o is OverdueInvoiceDetail => Boolean(o))
      .map((o) => ({ id: o.id, invoiceNo: o.invoiceNo, dueAmount: o.dueAmount }));
    if (unpaidBills.length === 0) continue;
    if (!openPayToLorryPromise || new Date(req.created_at) > new Date(openPayToLorryPromise.requestedAt)) {
      openPayToLorryPromise = {
        requestId: req.id,
        requestedAt: req.created_at,
        requestedByName: req.requested_by_name,
        unpaidBills,
        unpaidTotal: Math.round(unpaidBills.reduce((s, b) => s + b.dueAmount, 0) * 100) / 100,
      };
    }
  }

  // 3d. Broken promise ban: no "pay to lorry" for PAY_ON_DELIVERY_BROKEN_BAN_DAYS after the
  // lorry came back without the promised money.
  let payToLorryBan: PayToLorryBan | null = null;
  for (const req of allRequests) {
    if (req.unlock_type !== "pay_on_delivery" || req.status === "rejected") continue;
    const details = (req.overdue_details as any) || {};
    if (details.promise_status !== "broken" || !details.broken_at) continue;
    const until = new Date(
      new Date(details.broken_at).getTime() + PAY_ON_DELIVERY_BROKEN_BAN_DAYS * 24 * 60 * 60 * 1000
    );
    if (until <= now) continue;
    if (!payToLorryBan || until > new Date(payToLorryBan.until)) {
      payToLorryBan = {
        requestId: req.id,
        brokenAt: details.broken_at,
        until: until.toISOString(),
        requestedByName: req.requested_by_name,
        unpaidBills: Array.isArray(details.promise_unpaid_bills) ? details.promise_unpaid_bills : [],
      };
    }
  }

  // 4. Check system configuration and user-specific exemption rules
  const blockingConfig = await getOverdueBlockingConfig();
  const { isEnforced, reason: enforcementMode } = isOverdueBlockingEnforcedForUser(
    blockingConfig,
    userContext?.userId,
    userContext?.userRole
  );

  // 5. Determine blocking status
  let isBlocked = false;
  let blockReason: string | undefined = undefined;

  if (customer.status === "Blocked") {
    isBlocked = true;
    blockReason = "Customer account is manually blocked by administration.";
  } else if (hasOverdue) {
    if (activeUnlock) {
      isBlocked = false;
    } else if (!isEnforced) {
      // Overdue blocking is disabled either globally or for this user!
      isBlocked = false;
      if (enforcementMode === "globally_disabled") {
        blockReason = "Overdue invoicing blocking is disabled system-wide by Admin.";
      } else if (enforcementMode === "user_exempt") {
        blockReason = "Overdue invoicing blocking is bypassed for this user by Admin.";
      }
    } else {
      isBlocked = true;
      blockReason = `Customer has ${overdueInvoices.length} invoice(s) exceeding credit limits (Orange/Sierra overdue ≥60 days or other suppliers overdue ≥90 days). Total overdue: LKR ${totalOverdueAmount.toLocaleString()}. Invoicing is blocked until payment is settled or Admin unlocks.`;
    }
  }

  return {
    customerId: customer.id,
    customerName: customer.shop_name,
    customerStatus: customer.status,
    isBlocked,
    hasOverdue,
    blockReason,
    totalOverdueAmount: Math.round(totalOverdueAmount * 100) / 100,
    oldestDaysOverdue,
    overdueInvoices,
    activeUnlock,
    pendingRequest,
    openPayToLorryPromise,
    payToLorryBan,
    isFeatureDisabled: enforcementMode === "globally_disabled",
    isUserExempt: enforcementMode === "user_exempt",
    enforcementMode,
  };
}

/**
 * Fetch all unlock requests with optional filters.
 */
export async function getCustomerUnlockRequests(filters?: {
  status?: string;
  customerId?: string;
}): Promise<CustomerUnlockRequestRecord[]> {
  const now = new Date();

  // Try dedicated table first
  let records: CustomerUnlockRequestRecord[] = [];
  try {
    let query = supabaseAdmin
      .from("customer_unlock_requests")
      .select(`
        *,
        customers (
          shop_name,
          phone,
          owner_name
        )
      `)
      .order("created_at", { ascending: false });

    if (filters?.customerId) {
      query = query.eq("customer_id", filters.customerId);
    }
    if (filters?.status && filters.status !== "all") {
      query = query.eq("status", filters.status);
    }

    const { data, error } = await query;
    if (error) {
      // Table might not exist yet, fallback to app_settings
      records = await getRequestsFromSettings();
    } else {
      records = (data || []).map((r: CustomerUnlockRequestRecord) => ({
        ...r,
        customer_name: r.customers?.shop_name || r.customer_name || "Unknown Customer",
      }));
    }
  } catch {
    records = await getRequestsFromSettings();
  }

  // Apply in-memory filters for fallback
  if (filters?.customerId) {
    records = records.filter((r) => r.customer_id === filters.customerId);
  }
  if (filters?.status && filters.status !== "all") {
    records = records.filter((r) => r.status === filters.status);
  }

  // Check and mark expired records
  let hasExpiredUpdates = false;
  for (const r of records) {
    if (r.status === "approved" && r.expires_at) {
      if (new Date(r.expires_at) < now) {
        r.status = "expired";
        hasExpiredUpdates = true;
      }
    }
  }

  if (hasExpiredUpdates) {
    try {
      // Background update in DB
      for (const r of records.filter((x) => x.status === "expired")) {
        await supabaseAdmin
          .from("customer_unlock_requests")
          .update({ status: "expired" })
          .eq("id", r.id);
      }
    } catch {}
  }

  return records;
}

/**
 * Create a new unlock request from a Rep or Distribution user.
 */
export async function createCustomerUnlockRequest(params: {
  customerId: string;
  customerName?: string;
  requestedBy?: string;
  requestedByName?: string;
  requestedByEmail?: string;
  requestedByRole?: string;
  unlockType: CustomerUnlockType;
  reason: string;
  overdueDetails?: Record<string, unknown> | null;
}): Promise<CustomerUnlockRequestRecord> {
  // "Pay to lorry" unlocks are approved automatically (no admin wait) and allow one invoice.
  const isAutoApproved = params.unlockType === "pay_on_delivery";
  const nowIso = new Date().toISOString();
  const newRecord: CustomerUnlockRequestRecord = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `cur-${Date.now()}`,
    customer_id: params.customerId,
    customer_name: params.customerName || "Customer",
    requested_by: params.requestedBy || null,
    requested_by_name: params.requestedByName || "Sales Rep",
    requested_by_email: params.requestedByEmail || null,
    requested_by_role: params.requestedByRole || "rep",
    unlock_type: params.unlockType || "one_time",
    reason: params.reason,
    status: isAutoApproved ? "approved" : "pending",
    approved_by: null,
    approved_by_name: isAutoApproved ? "Auto (Pay to lorry)" : null,
    approved_at: isAutoApproved ? nowIso : null,
    expires_at: isAutoApproved
      ? new Date(Date.now() + PAY_ON_DELIVERY_VALID_HOURS * 60 * 60 * 1000).toISOString()
      : null,
    used_at: null,
    used_in_invoice_id: null,
    overdue_details: params.overdueDetails || null,
    admin_notes: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Try dedicated table
  try {
    const { data, error } = await supabaseAdmin
      .from("customer_unlock_requests")
      .insert({
        id: newRecord.id,
        customer_id: newRecord.customer_id,
        customer_name: newRecord.customer_name,
        requested_by: newRecord.requested_by,
        requested_by_name: newRecord.requested_by_name,
        requested_by_email: newRecord.requested_by_email,
        requested_by_role: newRecord.requested_by_role,
        unlock_type: newRecord.unlock_type,
        reason: newRecord.reason,
        status: newRecord.status,
        approved_by_name: newRecord.approved_by_name,
        approved_at: newRecord.approved_at,
        expires_at: newRecord.expires_at,
        overdue_details: newRecord.overdue_details,
      })
      .select()
      .single();

    if (!error && data) {
      return data as CustomerUnlockRequestRecord;
    }
  } catch (err) {
    console.warn("customer_unlock_requests insert error, falling back to app_settings:", err);
  }

  // Fallback to app_settings
  const existing = await getRequestsFromSettings();
  const updated = [newRecord, ...existing];
  await saveRequestsToSettings(updated);

  return newRecord;
}

/**
 * Approve or Reject an unlock request (Admin action).
 */
export async function updateCustomerUnlockRequestStatus(params: {
  requestId: string;
  action: "approve" | "reject";
  unlockType?: CustomerUnlockType;
  durationDays?: number;
  adminId?: string;
  adminName?: string;
  adminNotes?: string;
}): Promise<CustomerUnlockRequestRecord> {
  const now = new Date();
  let expiresAt: string | null = null;

  const targetType = params.unlockType || "one_time";

  if (params.action === "approve") {
    if (isSingleUseUnlock(targetType)) {
      // 48 hours to create the 1 invoice
      expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
    } else if (targetType === "7_days" || params.durationDays === 7) {
      expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    } else if (targetType === "14_days" || params.durationDays === 14) {
      expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
    } else {
      expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    }
  }

  const updateFields = {
    status: params.action === "approve" ? ("approved" as CustomerUnlockStatus) : ("rejected" as CustomerUnlockStatus),
    unlock_type: targetType,
    approved_by: params.adminId || null,
    approved_by_name: params.adminName || "Admin",
    approved_at: params.action === "approve" ? now.toISOString() : null,
    expires_at: expiresAt,
    admin_notes: params.adminNotes || null,
    updated_at: now.toISOString(),
  };

  // Try DB table update
  try {
    const { data, error } = await supabaseAdmin
      .from("customer_unlock_requests")
      .update(updateFields)
      .eq("id", params.requestId)
      .select()
      .single();

    if (!error && data) {
      return data as CustomerUnlockRequestRecord;
    }
  } catch (err) {
    console.warn("customer_unlock_requests update error, falling back to app_settings:", err);
  }

  // Fallback to app_settings
  const existing = await getRequestsFromSettings();
  const idx = existing.findIndex((r) => r.id === params.requestId);
  if (idx === -1) {
    throw new Error("Unlock request not found");
  }

  existing[idx] = {
    ...existing[idx],
    ...updateFields,
  };

  await saveRequestsToSettings(existing);
  return existing[idx];
}

/**
 * Mark a one-time unlock request as used when an invoice is successfully created.
 */
export async function markCustomerUnlockAsUsed(
  unlockId: string,
  invoiceId: string,
  unlockType?: CustomerUnlockType
): Promise<void> {
  if (unlockType === "pay_on_delivery") {
    await recordPayToLorryInvoice(unlockId, invoiceId);
    return;
  }

  const updateFields = {
    status: "used" as CustomerUnlockStatus,
    used_at: new Date().toISOString(),
    used_in_invoice_id: invoiceId,
    updated_at: new Date().toISOString(),
  };

  try {
    await supabaseAdmin
      .from("customer_unlock_requests")
      .update(updateFields)
      .eq("id", unlockId);
  } catch {}

  try {
    const existing = await getRequestsFromSettings();
    const idx = existing.findIndex((r) => r.id === unlockId);
    if (idx !== -1) {
      existing[idx] = { ...existing[idx], ...updateFields };
      await saveRequestsToSettings(existing);
    }
  } catch {}
}

/**
 * "Pay to lorry" unlock: add the invoice to the unlock's list; the unlock is used up
 * (customer locks again) once PAY_ON_DELIVERY_MAX_INVOICES invoices were created.
 */
async function recordPayToLorryInvoice(unlockId: string, invoiceId: string): Promise<void> {
  const apply = (rec: CustomerUnlockRequestRecord) => {
    const usedIds = getUsedInvoiceIds(rec);
    if (!usedIds.includes(invoiceId)) usedIds.push(invoiceId);
    const nowIso = new Date().toISOString();
    return {
      // A broken/expired unlock stays ended; otherwise it is used up at the invoice limit
      status: (rec.status !== "approved"
        ? rec.status
        : usedIds.length >= PAY_ON_DELIVERY_MAX_INVOICES
        ? "used"
        : "approved") as CustomerUnlockStatus,
      used_at: nowIso,
      used_in_invoice_id: rec.used_in_invoice_id || invoiceId, // first invoice
      overdue_details: { ...((rec.overdue_details as Record<string, unknown>) || {}), used_invoice_ids: usedIds },
      updated_at: nowIso,
    };
  };

  await updateUnlockRecordSafely(unlockId, apply);
}

/**
 * Read-modify-write of one unlock record without losing a change made at the same moment:
 * the write only lands if `updated_at` is unchanged since the read, otherwise it re-reads
 * and tries again. Falls back to the settings store when the table is unavailable.
 */
async function updateUnlockRecordSafely(
  unlockId: string,
  apply: (rec: CustomerUnlockRequestRecord) => Partial<CustomerUnlockRequestRecord> | null
): Promise<boolean> {
  let tableAvailable = false;
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const { data, error } = await supabaseAdmin
        .from("customer_unlock_requests")
        .select("*")
        .eq("id", unlockId)
        .maybeSingle();
      if (error || !data) break;
      tableAvailable = true;

      const changes = apply(data as CustomerUnlockRequestRecord);
      if (!changes) return true; // nothing to change

      // Always move updated_at forward so a concurrent writer sees the change
      const nextUpdatedAt = new Date(
        Math.max(Date.now(), new Date(data.updated_at || 0).getTime() + 1)
      ).toISOString();
      let query = supabaseAdmin
        .from("customer_unlock_requests")
        .update({ ...changes, updated_at: nextUpdatedAt })
        .eq("id", unlockId);
      query = data.updated_at ? query.eq("updated_at", data.updated_at) : query.is("updated_at", null);
      const { data: written, error: writeErr } = await query.select("id");
      if (writeErr) throw writeErr;
      if (written && written.length > 0) return true;
      // Someone else changed the record in between — read again and retry
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 80));
    }
    if (tableAvailable) {
      console.error(`Unlock ${unlockId}: gave up after repeated concurrent changes`);
      return false;
    }
  } catch (err) {
    if (tableAvailable) {
      console.error("Failed to update unlock record:", err);
      return false;
    }
  }

  try {
    const existing = await getRequestsFromSettings();
    const idx = existing.findIndex((r) => r.id === unlockId);
    if (idx !== -1) {
      const changes = apply(existing[idx]);
      if (!changes) return true;
      existing[idx] = { ...existing[idx], ...changes, updated_at: new Date().toISOString() };
      await saveRequestsToSettings(existing);
      return true;
    }
  } catch {}
  return false;
}

/** Promise outcome stored in overdue_details.promise_status by the load reconciliation. */
export type PayToLorryPromiseStatus = "kept" | "broken";

export interface PayToLorryPromiseResult {
  requestId: string;
  customerId: string;
  customerName: string | null;
  requestedByName: string | null;
  outcome: PayToLorryPromiseStatus;
  unpaidBills: Array<{ id: string; invoiceNo: string; dueAmount: number }>;
}

export type PayToLorryMark = "collected" | "not_collected";

/** The reconcile-page mark for a promise: did the lorry bring the promised money back? */
export function getPayToLorryMark(record: { overdue_details?: Record<string, unknown> | null }): PayToLorryMark | null {
  const m = (record.overdue_details as any)?.lorry_collection;
  return m === "collected" || m === "not_collected" ? m : null;
}

/**
 * Save (or clear, with null) the reconcile-page mark on a promise. Refused once the
 * promise has been judged (load closed). Returns false when the record was not found.
 */
export async function setPayToLorryMark(
  unlockId: string,
  mark: PayToLorryMark | null,
  byName: string | null
): Promise<{ ok: boolean; alreadyJudged?: boolean }> {
  let alreadyJudged = false;
  const ok = await updateUnlockRecordSafely(unlockId, (rec) => {
    const details = (rec.overdue_details as Record<string, unknown>) || {};
    if (details.promise_status) {
      alreadyJudged = true;
      return null;
    }
    const next: Record<string, unknown> = { ...details };
    if (mark) {
      next.lorry_collection = mark;
      next.lorry_collection_by = byName;
      next.lorry_collection_at = new Date().toISOString();
    } else {
      delete next.lorry_collection;
      delete next.lorry_collection_by;
      delete next.lorry_collection_at;
    }
    return { overdue_details: next };
  });
  return { ok: ok && !alreadyJudged, alreadyJudged };
}

/**
 * Load closed: judge every "pay to lorry" promise whose new invoice was DELIVERED on this load.
 * All promised bills paid → "kept". Any still unpaid → "broken": the unlock ends at once (status
 * expired), and the customer cannot use "pay to lorry" for PAY_ON_DELIVERY_BROKEN_BAN_DAYS.
 * Promises already judged are left as they are.
 */
export async function evaluatePayToLorryPromisesForLoad(params: {
  loadId: string;
  deliveredInvoiceIds: string[];
  closedByName?: string | null;
}): Promise<PayToLorryPromiseResult[]> {
  const delivered = new Set(params.deliveredInvoiceIds);
  if (delivered.size === 0) return [];

  const { data: unlocks, error } = await supabaseAdmin
    .from("customer_unlock_requests")
    .select("*")
    .eq("unlock_type", "pay_on_delivery")
    .neq("status", "rejected");
  if (error || !unlocks) return [];

  const relevant = (unlocks as CustomerUnlockRequestRecord[]).filter(
    (u) =>
      !(u.overdue_details as any)?.promise_status &&
      getUsedInvoiceIds(u).some((id) => delivered.has(id))
  );
  if (relevant.length === 0) return [];

  const billIds = Array.from(new Set(relevant.flatMap((u) => getPromisedInvoices(u).map((p) => p.id))));
  const billMap = new Map<string, { due: number; paid: boolean; invoiceNo: string }>();
  if (billIds.length > 0) {
    const { data: bills } = await supabaseAdmin
      .from("invoices")
      .select("id, invoice_no, manual_invoice_no, status, due_amount, total_amount, paid_amount")
      .in("id", billIds);
    (bills || []).forEach((b: any) => {
      const due = Number(b.due_amount ?? Math.max(0, Number(b.total_amount || 0) - Number(b.paid_amount || 0)));
      billMap.set(b.id, {
        due: Math.round(due * 100) / 100,
        paid: b.status === "Paid" || due <= 0.01,
        invoiceNo: b.manual_invoice_no || b.invoice_no || "",
      });
    });
  }

  const results: PayToLorryPromiseResult[] = [];
  const nowIso = new Date().toISOString();
  for (const u of relevant) {
    const unpaidBills = getPromisedInvoices(u)
      .map((p) => {
        const b = billMap.get(p.id);
        // A deleted bill counts as settled
        if (!b || b.paid) return null;
        return { id: p.id, invoiceNo: b.invoiceNo || p.invoiceNo, dueAmount: b.due };
      })
      .filter((x): x is { id: string; invoiceNo: string; dueAmount: number } => Boolean(x));
    // The office marks each promise on the reconcile page ("collected" / "not collected");
    // the money itself is entered in Payment Entry afterwards, as before. Marked collected
    // → kept. Otherwise kept only if the promised bills are already paid (e.g. paid at the office).
    const mark = getPayToLorryMark(u);
    const outcome: PayToLorryPromiseStatus = mark === "collected" || unpaidBills.length === 0 ? "kept" : "broken";

    const ok = await updateUnlockRecordSafely(u.id, (rec) => {
      const details = (rec.overdue_details as Record<string, unknown>) || {};
      if (details.promise_status) return null; // judged by another close meanwhile
      return {
        // Broken: end the unlock now so no more invoices can be made under it
        status: outcome === "broken" && rec.status === "approved" ? "expired" : rec.status,
        overdue_details: {
          ...details,
          promise_status: outcome,
          promise_checked_at: nowIso,
          promise_load_id: params.loadId,
          promise_checked_by: params.closedByName || null,
          promise_unpaid_bills: unpaidBills,
          ...(outcome === "broken" ? { broken_at: nowIso } : {}),
        },
      };
    });
    if (ok) {
      results.push({
        requestId: u.id,
        customerId: u.customer_id,
        customerName: u.customer_name || null,
        requestedByName: u.requested_by_name || null,
        outcome,
        unpaidBills,
      });
    }
  }
  return results;
}

/**
 * Automatically unblock customer if all 60+ days invoices are settled by payment.
 */
export async function checkAndAutoUnblockCustomer(customerId: string): Promise<{ unblocked: boolean }> {
  try {
    const status = await checkCustomerOverdueStatus(customerId);
    if (!status.hasOverdue) {
      // No 60+ days overdue bills remaining!
      // If customer is marked Blocked, update to Active
      if (status.customerStatus === "Blocked") {
        await supabaseAdmin
          .from("customers")
          .update({
            status: "Active",
            updated_at: new Date().toISOString(),
          })
          .eq("id", customerId);
      }

      // Mark any pending unlock requests for this customer as resolved
      try {
        await supabaseAdmin
          .from("customer_unlock_requests")
          .update({
            status: "resolved",
            admin_notes: "Auto-unblocked: Overdue invoices settled by payment.",
            updated_at: new Date().toISOString(),
          })
          .eq("customer_id", customerId)
          .eq("status", "pending");
      } catch {}

      try {
        const existing = await getRequestsFromSettings();
        let changed = false;
        existing.forEach((r) => {
          if (r.customer_id === customerId && r.status === "pending") {
            r.status = "resolved";
            r.admin_notes = "Auto-unblocked: Overdue invoices settled by payment.";
            changed = true;
          }
        });
        if (changed) await saveRequestsToSettings(existing);
      } catch {}

      return { unblocked: true };
    }
  } catch (err) {
    console.error("checkAndAutoUnblockCustomer error:", err);
  }
  return { unblocked: false };
}

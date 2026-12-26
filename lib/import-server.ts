// Server helpers for the China Imports portal: access check, loading, receiving stock, re-costing.
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { BUSINESS_IDS, BUSINESS_PO_PREFIXES } from "@/app/config/business-constants";
import { isLatestBillForProduct, rebuildFifoCostsSafe } from "@/lib/fifo-rebuild";
import { landedCosts, CURRENCY_LABEL, type Currency, type SplitBy } from "@/lib/import-costing";

const num = (v: unknown) => Number(v) || 0;
const round = (v: number, d: number) => Number(v.toFixed(d));

/** An error whose message is safe to show to the user. */
export class ImportError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function fetchAll<T = any>(build: (from: number, to: number) => any): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await build(start, start + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

/** Runs in small parallel groups. A group always finishes before an error is thrown, so undo is safe. */
export async function inBatches<T>(list: T[], size: number, fn: (x: T) => Promise<unknown>) {
  for (let i = 0; i < list.length; i += size) {
    const done = await Promise.allSettled(list.slice(i, i + size).map(fn));
    const failed = done.find((d) => d.status === "rejected");
    if (failed) throw (failed as PromiseRejectedResult).reason;
  }
}

/** Throw on a database error, otherwise return the data. */
export function must<T>(res: { data: T; error: any }): T {
  if (res.error) throw res.error;
  return res.data;
}

/**
 * The logged-in user's id, if they may use this portal: admins, and office staff who were
 * given "China Imports". Supplier names and real costs are private, so every route checks.
 */
async function requireImportsUser(): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ImportError("Please log in again", 401);
  const uid = data.user.id;
  const [{ data: profile }, { data: access }] = await Promise.all([
    supabaseAdmin.from("profiles").select("role, is_active, business_id").eq("id", uid).maybeSingle(),
    supabaseAdmin.from("user_business_access").select("business_id").eq("user_id", uid),
  ]);
  if (profile?.is_active) {
    if (profile.role === "admin" || profile.role === "super_admin") return uid;
    const ids = access?.length ? access.map((a: any) => a.business_id) : [profile.business_id];
    if (profile.role === "office" && ids.includes(BUSINESS_IDS.CHINA_IMPORTS)) return uid;
  }
  throw new ImportError("You do not have access to China Imports", 403);
}

/** Runs an imports API handler after the access check, and turns errors into clear messages. */
export async function importsRoute(fn: (userId: string) => Promise<unknown>) {
  try {
    return NextResponse.json((await fn(await requireImportsUser())) ?? { ok: true });
  } catch (e: any) {
    if (e instanceof ImportError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0].message }, { status: 400 });
    if (e?.code === "PGRST205" || e?.code === "42P01") {
      return NextResponse.json({ error: "Run create-china-imports.sql in Supabase first" }, { status: 503 });
    }
    if (e?.code === "23503") {
      return NextResponse.json({ error: "This is used in a shipment or payment, so it cannot be deleted" }, { status: 409 });
    }
    if (e?.code === "23505") return NextResponse.json({ error: "That number is already used" }, { status: 409 });
    console.error("Imports API error:", e);
    return NextResponse.json({ error: e?.message || "Something went wrong" }, { status: 500 });
  }
}

// --- Input rules ---

export const currencySchema = z.enum(["CNY", "USD", "LKR"]);
const dateSchema = z
  .string().nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Wrong date");
export const textSchema = z.string().nullish().transform((v) => v?.trim() || null);

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  contactPerson: textSchema,
  phone: textSchema,
  wechat: textSchema,
  email: textSchema,
  city: textSchema,
  productsNote: textSchema,
  notes: textSchema,
  currency: currencySchema.default("CNY"),
  isActive: z.boolean().default(true),
});
export const supplierRow = (v: z.infer<typeof supplierSchema>) => ({
  name: v.name, contact_person: v.contactPerson, phone: v.phone, wechat: v.wechat, email: v.email, city: v.city,
  products_note: v.productsNote, notes: v.notes, currency: v.currency, is_active: v.isActive,
  updated_at: new Date().toISOString(),
});

export const shipmentSchema = z.object({
  shipmentNo: z.string().trim().min(1, "Enter a shipment number"),
  name: textSchema,
  status: z.enum(["Planned", "Ordered", "Shipped", "Arrived", "Cancelled"]).optional(),
  plannedDate: dateSchema,
  shippedDate: dateSchema,
  etaDate: dateSchema,
  containerNo: textSchema,
  forwarder: textSchema,
  rateCny: z.number().min(0),
  rateUsd: z.number().min(0),
  notes: textSchema,
});
export const shipmentRow = (v: z.infer<typeof shipmentSchema>) => ({
  shipment_no: v.shipmentNo, name: v.name, planned_date: v.plannedDate, shipped_date: v.shippedDate,
  eta_date: v.etaDate, container_no: v.containerNo, forwarder: v.forwarder,
  rate_cny: v.rateCny, rate_usd: v.rateUsd, notes: v.notes, updated_at: new Date().toISOString(),
});

// --- Loading ---

const ITEM_SELECT =
  "*, supplier:import_suppliers (id, name), product:products (id, name, sku, selling_price)";

const mapItem = (i: any) => ({
  id: i.id as string,
  supplierId: i.supplier_id as string | null,
  supplierName: (i.supplier?.name ?? null) as string | null,
  productId: i.product_id as string | null,
  productName: (i.product?.name ?? null) as string | null,
  sku: (i.product?.sku ?? null) as string | null,
  itemName: i.item_name as string,
  quantity: num(i.quantity),
  receivedQuantity: i.received_quantity === null ? null : num(i.received_quantity),
  currency: i.currency as Currency,
  unitPrice: num(i.unit_price),
  cbm: num(i.cbm),
  sellingPrice: i.selling_price === null ? null : num(i.selling_price),
  currentSellingPrice: num(i.product?.selling_price),
  purchaseId: i.purchase_id as string | null,
});

const mapCost = (c: any) => ({
  id: c.id as string,
  costType: c.cost_type as string,
  description: (c.description ?? "") as string,
  currency: c.currency as Currency,
  amount: num(c.amount),
  splitBy: c.split_by as SplitBy,
});

const mapShipment = (s: any) => ({
  id: s.id as string,
  shipmentNo: s.shipment_no as string,
  name: (s.name ?? "") as string,
  status: s.status as string,
  plannedDate: s.planned_date as string | null,
  shippedDate: s.shipped_date as string | null,
  etaDate: s.eta_date as string | null,
  arrivalDate: s.arrival_date as string | null,
  containerNo: (s.container_no ?? "") as string,
  forwarder: (s.forwarder ?? "") as string,
  rateCny: num(s.rate_cny),
  rateUsd: num(s.rate_usd),
  notes: (s.notes ?? "") as string,
  receivedPurchaseId: s.received_purchase_id as string | null,
});

type ItemBase = ReturnType<typeof mapItem>;

/** Puts landed cost on each item and the shipment totals beside them. */
function withLanded<S extends { rateCny: number; rateUsd: number; costs: ReturnType<typeof mapCost>[] }>(s: S, items: ItemBase[]) {
  const { lines, ...landed } = landedCosts(items, s.costs, s);
  return { ...s, items: items.map((i, n) => ({ ...i, ...lines[n] })), landed };
}

/** Every shipment (or one) with items, costs and landed cost per line. */
export async function loadShipments(id?: string) {
  const build = (table: string, select: string, order: string) => (from: number, to: number) => {
    let q = supabaseAdmin.from(table).select(select).order(order).order("id").range(from, to);
    if (id) q = q.eq(table === "import_shipments" ? "id" : "shipment_id", id);
    return q;
  };
  const [ships, items, costs] = await Promise.all([
    fetchAll(build("import_shipments", "*", "created_at")),
    fetchAll(build("import_shipment_items", ITEM_SELECT, "sort_order")),
    fetchAll(build("import_shipment_costs", "*", "sort_order")),
  ]);
  return ships.map((row) =>
    withLanded(
      { ...mapShipment(row), costs: costs.filter((c) => c.shipment_id === row.id).map(mapCost) },
      items.filter((i) => i.shipment_id === row.id).map(mapItem),
    ),
  );
}
export type LoadedShipment = Awaited<ReturnType<typeof loadShipments>>[number];

export async function loadShipment(id: string): Promise<LoadedShipment> {
  if (!z.uuid().safeParse(id).success) throw new ImportError("Shipment not found", 404);
  const [s] = await loadShipments(id);
  if (!s) throw new ImportError("Shipment not found", 404);
  return s;
}

/** The one "China" supplier that Distribution sells these goods under. */
export async function chinaSupplierId(): Promise<string> {
  const row = must(
    await supabaseAdmin.from("suppliers").select("id").eq("name", "China")
      .eq("business_id", BUSINESS_IDS.CHAMPIKA_DISTRIBUTION).limit(1).maybeSingle(),
  );
  if (!row) throw new ImportError('Supplier "China" was not found in Distribution');
  return row.id;
}

/** Landed cost per product for each Distribution bill of the shipment. */
export function costPerBillProduct(items: LoadedShipment["items"]) {
  const map = new Map<string, { purchaseId: string; productId: string; units: number; total: number }>();
  for (const i of items) {
    if (!i.purchaseId || !i.productId || i.units <= 0) continue;
    const key = `${i.purchaseId}|${i.productId}`;
    const g = map.get(key) ?? { purchaseId: i.purchaseId, productId: i.productId, units: 0, total: 0 };
    g.units += i.units;
    g.total += i.landedTotal;
    map.set(key, g);
  }
  return [...map.values()].map((g) => ({ ...g, unit: round(g.total / g.units, 4) }));
}

function checkRates(s: LoadedShipment) {
  if (s.landed.missingRates.length) {
    throw new ImportError(`Enter the ${s.landed.missingRates.map((c) => CURRENCY_LABEL[c]).join(" and ")} exchange rate first`);
  }
}

// --- Receive: add the shipment to Distribution stock as one "China" bill ---

export async function receiveShipment(id: string, arrivalDate: string, received: Map<string, number>) {
  const before = await loadShipment(id);
  if (before.status === "Received") throw new ImportError("This shipment is already received", 409);
  if (before.status === "Cancelled") throw new ImportError("This shipment is cancelled", 409);
  if (!before.items.length) throw new ImportError("Add items to the shipment first");

  const s = withLanded(before, before.items.map((i) => ({ ...i, receivedQuantity: received.get(i.id) ?? i.quantity })));
  const arrived = s.items.filter((i) => i.units > 0);
  if (!arrived.length) throw new ImportError("Nothing was received");
  const unlinked = arrived.filter((i) => !i.productId);
  if (unlinked.length) {
    throw new ImportError(`Choose the Distribution product for: ${unlinked.map((i) => i.itemName).slice(0, 5).join(", ")}`);
  }
  checkRates(s);
  if (s.landed.landedTotal <= 0) throw new ImportError("Enter the item prices first");

  // Only one press may go through. A try that died midway can be repeated after 5 minutes.
  const stale = new Date(Date.now() - 5 * 60_000).toISOString();
  const claimed = must(
    await supabaseAdmin.from("import_shipments")
      .update({ status: "Receiving", updated_at: new Date().toISOString() })
      .eq("id", id)
      .or(`status.in.(Planned,Ordered,Shipped,Arrived),and(status.eq.Receiving,updated_at.lt.${stale})`)
      .select("id"),
  );
  if (!claimed?.length) throw new ImportError("This shipment is being received now. Please refresh in a minute.", 409);

  const undo: (() => PromiseLike<unknown>)[] = [];
  let saved = false;
  try {
    const supplierId = await chinaSupplierId();
    const business = BUSINESS_IDS.CHAMPIKA_DISTRIBUTION;
    const [dup, last, location] = await Promise.all([
      supabaseAdmin.from("purchases").select("purchase_id").eq("supplier_id", supplierId).eq("invoice_no", s.shipmentNo).limit(1).then(must),
      supabaseAdmin.from("purchases").select("purchase_id").eq("business_id", business)
        .order("created_at", { ascending: false }).limit(1).then(must),
      supabaseAdmin.from("locations").select("id").is("business_id", null).eq("name", "Main Warehouse").maybeSingle().then(must),
    ]);
    if (dup?.length) throw new ImportError(`Distribution already has China bill "${s.shipmentNo}" (${dup[0].purchase_id})`, 409);
    if (!location) throw new ImportError("Main Warehouse was not found");

    // One bill line per product, even when two suppliers sent the same item
    const groups = costPerBillProduct(s.items.map((i) => ({ ...i, purchaseId: "new" })));
    const productIds = groups.map((g) => g.productId);
    const products = new Map<string, any>();
    const stocks = new Map<string, number>();
    for (let i = 0; i < productIds.length; i += 100) {
      const ids = productIds.slice(i, i + 100);
      const [ps, st] = await Promise.all([
        supabaseAdmin.from("products").select("id, mrp, selling_price, stock_quantity, cost_price, actual_cost_price").in("id", ids).then(must),
        supabaseAdmin.from("product_stocks").select("product_id, quantity").eq("location_id", location.id).in("product_id", ids).then(must),
      ]);
      ps!.forEach((p: any) => products.set(p.id, p));
      st!.forEach((x: any) => stocks.set(x.product_id, num(x.quantity)));
    }
    const sellingOf = (pid: string) =>
      arrived.find((i) => i.productId === pid && i.sellingPrice)?.sellingPrice ?? num(products.get(pid)?.selling_price);

    const total = round(groups.reduce((t, g) => t + g.total, 0), 2);
    const lastNo = parseInt(last?.[0]?.purchase_id?.match(/(\d+)$/)?.[1] ?? "1000");
    const purchase = must(
      await supabaseAdmin.from("purchases").insert({
        purchase_id: `${BUSINESS_PO_PREFIXES[business]}PO-${lastNo + 1}`,
        supplier_id: supplierId,
        business_id: business,
        invoice_no: s.shipmentNo,
        purchase_date: arrivalDate,
        arrival_date: arrivalDate,
        total_amount: total,
        extra_discount: 0,
        // China suppliers, freight and duty are paid from this portal, not Distribution "Payments Out"
        paid_amount: total,
        payment_status: "Paid",
        status: "Ordered",
      }).select("id, purchase_id").single(),
    )!;
    undo.push(() => supabaseAdmin.from("purchases").delete().eq("id", purchase.id));

    must(await supabaseAdmin.from("purchase_items").insert(groups.map((g) => ({
      purchase_id: purchase.id, product_id: g.productId, quantity: g.units, free_quantity: 0,
      unit_cost: g.unit, actual_unit_cost: g.unit, mrp: num(products.get(g.productId)?.mrp),
      selling_price: sellingOf(g.productId), discount_percent: 0, discount_amount: 0, total_cost: round(g.total, 2),
    }))));
    undo.push(() => supabaseAdmin.from("purchase_items").delete().eq("purchase_id", purchase.id));

    must(await supabaseAdmin.from("product_cost_layers").insert(groups.map((g) => ({
      product_id: g.productId, purchase_id: purchase.id, cost_price: g.unit,
      original_quantity: g.units, remaining_quantity: g.units,
    }))));
    undo.push(() => supabaseAdmin.from("product_cost_layers").delete().eq("purchase_id", purchase.id));

    await inBatches(groups, 10, async (g) => {
      const { id: _id, ...old } = products.get(g.productId);
      // Only the newest bill (by date) sets the product's current cost and price
      const latest = await isLatestBillForProduct(g.productId, arrivalDate, purchase.id);
      must(await supabaseAdmin.from("products").update({
        stock_quantity: num(old.stock_quantity) + g.units,
        ...(latest && { cost_price: g.unit, actual_cost_price: g.unit, selling_price: sellingOf(g.productId) }),
      }).eq("id", g.productId));
      undo.push(() => supabaseAdmin.from("products").update(old).eq("id", g.productId));

      const had = stocks.get(g.productId);
      const row = () => supabaseAdmin.from("product_stocks");
      if (had === undefined) {
        must(await row().insert({ product_id: g.productId, location_id: location.id, quantity: g.units }));
        undo.push(() => row().delete().eq("product_id", g.productId).eq("location_id", location.id));
      } else {
        must(await row().update({ quantity: had + g.units, last_updated: new Date().toISOString() })
          .eq("product_id", g.productId).eq("location_id", location.id));
        undo.push(() => row().update({ quantity: had }).eq("product_id", g.productId).eq("location_id", location.id));
      }
    });

    undo.push(() => supabaseAdmin.from("import_shipment_items").update({ received_quantity: null, purchase_id: null }).eq("shipment_id", id));
    await inBatches(s.items, 10, async (i) => {
      must(await supabaseAdmin.from("import_shipment_items")
        .update({ received_quantity: i.units, purchase_id: i.units > 0 ? purchase.id : null }).eq("id", i.id));
    });

    const now = new Date().toISOString();
    must(await supabaseAdmin.from("import_shipments").update({
      status: "Received", arrival_date: arrivalDate, received_purchase_id: purchase.id, received_at: now, updated_at: now,
    }).eq("id", id));
    saved = true;

    // Sales made before this stock was entered now take its cost (FIFO)
    await rebuildFifoCostsSafe(productIds);
    return { ok: true, billNo: purchase.purchase_id as string };
  } finally {
    if (!saved) {
      // Nothing half-saved: put everything back, newest step first
      for (const step of undo.reverse()) {
        try {
          must((await step()) as any);
        } catch (e) {
          console.error("Receive undo failed:", e);
        }
      }
      await supabaseAdmin.from("import_shipments")
        .update({ status: before.status === "Receiving" ? "Arrived" : before.status }).eq("id", id);
    }
  }
}

// --- Re-cost: a cost, price or rate changed after receiving (late duty bill etc.) ---

export async function recostShipment(id: string) {
  const s = await loadShipment(id);
  if (s.status !== "Received") throw new ImportError("This shipment is not received yet");
  checkRates(s);
  const groups = costPerBillProduct(s.items);
  const billIds = [...new Set(groups.map((g) => g.purchaseId))];
  if (!billIds.length) throw new ImportError("No Distribution bill is connected to this shipment");

  const [bills, lines] = await Promise.all([
    supabaseAdmin.from("purchases").select("id, purchase_id, purchase_date, payment_status").in("id", billIds).then(must),
    fetchAll((a, b) => supabaseAdmin.from("purchase_items").select("id, purchase_id, product_id, quantity, free_quantity, actual_unit_cost")
      .in("purchase_id", billIds).order("id").range(a, b)),
  ]);
  for (let i = 0; i < lines.length; i += 100) {
    const { data: claims } = await supabaseAdmin.from("supplier_claim_cost_adjustments").select("id")
      .eq("target_type", "purchase_item").in("target_id", lines.slice(i, i + 100).map((l: any) => l.id)).limit(1);
    if (claims?.length) throw new ImportError("This bill has a monthly claim discount, so its cost cannot be changed here");
  }

  const changed = groups.filter((g) =>
    lines.some((l: any) => l.purchase_id === g.purchaseId && l.product_id === g.productId && Math.abs(num(l.actual_unit_cost) - g.unit) > 0.0001));

  await inBatches(changed, 10, async (g) => {
    // The bill this portal created shows the landed cost. An older linked bill keeps its own
    // bill price; only the real cost (stock and profit) changes.
    const own = g.purchaseId === s.receivedPurchaseId;
    const bill = bills!.find((b: any) => b.id === g.purchaseId);
    must(await supabaseAdmin.from("product_cost_layers").update({ cost_price: g.unit })
      .eq("purchase_id", g.purchaseId).eq("product_id", g.productId));
    if (bill && (await isLatestBillForProduct(g.productId, bill.purchase_date, bill.id))) {
      must(await supabaseAdmin.from("products")
        .update({ actual_cost_price: g.unit, ...(own && { cost_price: g.unit }) }).eq("id", g.productId));
    }
    // Last, because this is what marks the item as up to date: a failed try can be repeated
    for (const l of lines.filter((x: any) => x.purchase_id === g.purchaseId && x.product_id === g.productId)) {
      must(await supabaseAdmin.from("purchase_items").update({
        actual_unit_cost: g.unit,
        ...(own && { unit_cost: g.unit, total_cost: round(g.unit * num(l.quantity), 2) }),
      }).eq("id", l.id));
    }
  });

  const ownBill = bills!.find((b: any) => b.id === s.receivedPurchaseId);
  if (ownBill) {
    const total = round(groups.filter((g) => g.purchaseId === ownBill.id).reduce((t, g) => t + g.total, 0), 2);
    must(await supabaseAdmin.from("purchases")
      .update({ total_amount: total, ...(ownBill.payment_status === "Paid" && { paid_amount: total }) }).eq("id", ownBill.id));
  }
  // All products, so a try that stopped before this step is also finished
  await rebuildFifoCostsSafe(groups.map((g) => g.productId));
  return { ok: true, changed: changed.length };
}

import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { triggerAgencyBillsForInvoice } from "@/app/lib/inter-branch-billing";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const CHAMPIKA_BUSINESS_IDS = [
  BUSINESS_IDS.CHAMPIKA_RETAIL,
  BUSINESS_IDS.CHAMPIKA_DISTRIBUTION,
];

// Item discount % of an order line. Older lines may have only the net total
// saved (discount_percent 0), so fall back to (gross - total) / gross.
function lineDiscountPercent(line: {
  unit_price?: any;
  quantity?: any;
  total_price?: any;
  discount_percent?: any;
}): number {
  const saved = Number(line.discount_percent) || 0;
  if (saved > 0) return saved;
  const gross = (Number(line.unit_price) || 0) * (Number(line.quantity) || 0);
  const total = Number(line.total_price) || 0;
  if (gross <= 0 || total >= gross) return 0;
  return parseFloat((((gross - total) / gross) * 100).toFixed(2));
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Fetch Order with all relations
    // UPDATED: Selecting 'invoice_no' from 'invoices' table as well
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select(
        `
        *,
        customers (
          shop_name,
          owner_name,
          phone,
          route,
          address
        ),
        profiles!orders_sales_rep_id_fkey (
          full_name
        ),
        invoices (
          id,
          invoice_no,
          status
        ),
        order_items (
          id,
          product_id,
          quantity,
          free_quantity,
          unit_price,
          total_price,
          discount_percent,
          discount_amount,
          actual_unit_cost,
          products (
            sku,
            name,
            unit_of_measure,
            images,
            selling_price,
            cost_price,
            mrp,
            category,
            sub_category
          )
        )
      `
      )
      .eq("id", id)
      .single();

    if (error) throw error;

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Serial numbers. Loaded separately and errors ignored, so orders still
    // load if add_serial_numbers.sql has not been run yet.
    const serialsByItem: Record<string, { id: string; serialNo: string }[]> = {};
    const serialProductIds = new Set<string>();
    const productIds = [
      ...new Set((order.order_items || []).map((i: any) => i.product_id).filter(Boolean)),
    ];
    if (productIds.length > 0) {
      const { data: trackRows, error: trackErr } = await supabaseAdmin
        .from("products")
        .select("id, track_serial")
        .in("id", productIds)
        .eq("track_serial", true);
      if (!trackErr) {
        for (const r of trackRows || []) serialProductIds.add(r.id);
      }
    }
    if (serialProductIds.size > 0) {
      const { data: serialRows, error: serialErr } = await supabaseAdmin
        .from("order_item_serials")
        .select("id, order_item_id, serial_no, created_at")
        .eq("order_id", id)
        .order("created_at", { ascending: true });
      if (!serialErr) {
        for (const s of serialRows || []) {
          (serialsByItem[s.order_item_id] ||= []).push({ id: s.id, serialNo: s.serial_no });
        }
      }
    }

    // Determine Invoice Number (Check order record first, then invoices table)
    const invoiceNumber =
      order.invoice_no || order.invoices?.[0]?.invoice_no || null;

    // Fetch Returns linked to this order/invoice (by ORD-id, order_id, or invoice_no)
    let returns: any[] = [];
    const searchConditions = [`reason.ilike.%ORD-${id}%`];
    if (order.order_id) {
      searchConditions.push(`reason.ilike.%${order.order_id}%`);
    }
    if (invoiceNumber) {
      searchConditions.push(`reason.ilike.%${invoiceNumber}%`);
    }

    const { data: returnsRaw } = await supabaseAdmin
      .from("inventory_returns")
      .select(`
        id,
        product_id,
        quantity,
        reason,
        return_type,
        created_at,
        products (
          id,
          name,
          sku,
          unit_of_measure,
          selling_price
        )
      `)
      .or(searchConditions.join(","));

    returns = (returnsRaw || []).map((r: any) => ({
      id: r.id,
      productId: r.product_id,
      productName: r.products?.name || "Unknown",
      sku: r.products?.sku || "",
      unit: r.products?.unit_of_measure || "Unit",
      quantity: r.quantity,
      returnType: r.return_type || "Exchange",
      price: r.products?.selling_price || 0,
      totalValue: (r.quantity || 0) * (r.products?.selling_price || 0),
      createdAt: r.created_at,
    }));

    let paymentMethod = "";
    let cashDiscountPercent = 0;
    let cashDiscountAmount = 0;

    if (order.notes) {
      const pmMatch = order.notes.match(/\[PAYMENT_METHOD:([^\]]+)\]/);
      if (pmMatch) paymentMethod = pmMatch[1];

      const cdpMatch = order.notes.match(/\[CASH_DISCOUNT_PERCENT:([\d.]+)\]/);
      if (cdpMatch) cashDiscountPercent = parseFloat(cdpMatch[1]);

      const cdaMatch = order.notes.match(/\[CASH_DISCOUNT_AMOUNT:([\d.]+)\]/);
      if (cdaMatch) cashDiscountAmount = parseFloat(cdaMatch[1]);
    }

    // Item edits (removed / qty changed) logged by update_items
    let itemChanges: any[] = [];
    const invoiceId = order.invoices?.[0]?.id;
    if (invoiceId) {
      const { data: hist } = await supabaseAdmin
        .from("invoice_history")
        .select("id, previous_data, changed_by, changed_at")
        .eq("invoice_id", invoiceId)
        .not("previous_data->item_changes", "is", null)
        .order("changed_at", { ascending: false });

      if (hist && hist.length > 0) {
        const userIds = Array.from(
          new Set(
            hist
              .flatMap((h: any) => [
                h.changed_by,
                ...(h.previous_data?.item_changes || []).map((c: any) => c.restoredBy),
              ])
              .filter(Boolean)
          )
        );
        const nameMap: Record<string, string> = {};
        if (userIds.length > 0) {
          const { data: profs } = await supabaseAdmin
            .from("profiles")
            .select("id, full_name")
            .in("id", userIds);
          (profs || []).forEach((p: any) => (nameMap[p.id] = p.full_name));
        }
        hist.forEach((h: any) => {
          (h.previous_data?.item_changes || []).forEach((c: any, i: number) => {
            itemChanges.push({
              ...c,
              id: `${h.id}-${i}`,
              historyId: h.id,
              index: i,
              changedAt: h.changed_at,
              changedBy: nameMap[h.changed_by] || "Unknown",
              restoredByName: c.restoredAt ? nameMap[c.restoredBy] || "Unknown" : null,
            });
          });
        });

        // Entries logged before productId was stored: find the product by SKU
        const missing = Array.from(
          new Set(itemChanges.filter((c) => !c.productId && c.sku).map((c) => c.sku))
        );
        if (missing.length > 0) {
          const { data: prods } = await supabaseAdmin
            .from("products")
            .select("id, sku")
            .in("sku", missing);
          const skuMap: Record<string, string> = {};
          (prods || []).forEach((p: any) => (skuMap[p.sku] = p.id));
          itemChanges.forEach((c) => {
            if (!c.productId && skuMap[c.sku]) c.productId = skuMap[c.sku];
          });
        }
      }
    }

    // Map DB structure to Frontend structure
    const response = {
      itemChanges,
      id: order.id,
      orderId: order.order_id,
      invoiceNo: invoiceNumber,
      invoiceId: order.invoices?.[0]?.id || null,
      date: order.order_date,
      status: order.status,
      paymentStatus: order.invoices?.[0]?.status || "Unpaid",
      paymentMethod,
      cashDiscountPercent,
      cashDiscountAmount,
      salesRep: order.profiles?.full_name || "Unknown",
      salesRepId: order.sales_rep_id,
      businessId: order.business_id || null,
      customerId: order.customer_id,
      notes: order.notes,

      // Customer Details
      customer: {
        name: order.customers?.owner_name,
        shopName: order.customers?.shop_name,
        phone: order.customers?.phone,
        route: order.customers?.route,
        address: order.customers?.address,
      },

      // Items
      items: order.order_items.map((item: any) => ({
        id: item.id,
        productId: item.product_id,
        sku: item.products?.sku,
        name: item.products?.name,
        unit: item.products?.unit_of_measure || "unit",
        image: item.products?.images?.[0] || null,
        price: item.unit_price,
        mrp: item.products?.mrp || 0,
        category: item.products?.category || null,
        subCategory: item.products?.sub_category || null,
        sellingPrice: item.products?.selling_price ?? item.unit_price,
        costPrice: Number(item.actual_unit_cost) > 0
          ? Number(item.actual_unit_cost)
          : Number(item.products?.cost_price) || 0,
        qty: item.quantity,
        free: item.free_quantity,
        disc: 0,
        discountPercent: lineDiscountPercent(item),
        discountAmount: Math.max(
          0,
          (Number(item.unit_price) || 0) * (Number(item.quantity) || 0) -
            (Number(item.total_price) || 0)
        ),
        total: item.total_price,
        trackSerial: serialProductIds.has(item.product_id),
        serials: serialsByItem[item.id] || [],
      })),

      // Returns
      returns,

      // Total
      totalAmount: order.total_amount,
    };

    return NextResponse.json(response);
  } catch (error: any) {
    console.error("Error fetching order:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// ── Stock helpers ──────────────────────────────────────────────────────────

/** Restore qty back to global + location stocks for a rep */
async function restoreStock(
  productId: string,
  qty: number,
  locationIds: string[]
) {
  // 1. Global stock
  const { data: prod } = await supabaseAdmin
    .from("products")
    .select("stock_quantity")
    .eq("id", productId)
    .single();

  if (prod) {
    await supabaseAdmin
      .from("products")
      .update({ stock_quantity: prod.stock_quantity + qty })
      .eq("id", productId);
  }

  // 2. Location stock
  let targetLocationIds = [...locationIds];

  if (targetLocationIds.length === 0) {
    const { data: mainLoc } = await supabaseAdmin
      .from("locations")
      .select("id")
      .is("business_id", null)
      .eq("name", "Main Warehouse")
      .maybeSingle();

    if (mainLoc?.id) {
      targetLocationIds = [mainLoc.id];
    } else {
      const { data: anyLoc } = await supabaseAdmin
        .from("locations")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (anyLoc?.id) {
        targetLocationIds = [anyLoc.id];
      }
    }
  }

  if (targetLocationIds.length > 0) {
    const { data: locStocks } = await supabaseAdmin
      .from("product_stocks")
      .select("id, quantity")
      .eq("product_id", productId)
      .in("location_id", targetLocationIds)
      .order("quantity", { ascending: false });

    if (locStocks && locStocks.length > 0) {
      await supabaseAdmin
        .from("product_stocks")
        .update({ quantity: locStocks[0].quantity + qty })
        .eq("id", locStocks[0].id);
    } else {
      await supabaseAdmin
        .from("product_stocks")
        .insert({
          product_id: productId,
          location_id: targetLocationIds[0],
          quantity: qty,
        });
    }
  }
}

/** Deduct qty from global + location stocks for a rep (highest-stock-first) */
async function deductStock(
  productId: string,
  qty: number,
  locationIds: string[]
) {
  // 1. Global stock
  const { data: prod } = await supabaseAdmin
    .from("products")
    .select("stock_quantity")
    .eq("id", productId)
    .single();

  if (prod) {
    await supabaseAdmin
      .from("products")
      .update({ stock_quantity: prod.stock_quantity - qty })
      .eq("id", productId);
  }

  // 2. Location stock – waterfall from highest to lowest
  let remaining = qty;
  let targetLocationIds = [...locationIds];

  if (targetLocationIds.length === 0) {
    const { data: mainLoc } = await supabaseAdmin
      .from("locations")
      .select("id")
      .is("business_id", null)
      .eq("name", "Main Warehouse")
      .maybeSingle();

    if (mainLoc?.id) {
      targetLocationIds = [mainLoc.id];
    } else {
      const { data: anyLoc } = await supabaseAdmin
        .from("locations")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (anyLoc?.id) {
        targetLocationIds = [anyLoc.id];
      }
    }
  }

  if (targetLocationIds.length > 0) {
    const { data: locStocks } = await supabaseAdmin
      .from("product_stocks")
      .select("id, quantity")
      .eq("product_id", productId)
      .in("location_id", targetLocationIds)
      .gt("quantity", 0)
      .order("quantity", { ascending: false });

    if (locStocks) {
      for (const ls of locStocks) {
        if (remaining <= 0) break;
        const deduct = Math.min(ls.quantity, remaining);
        await supabaseAdmin
          .from("product_stocks")
          .update({ quantity: ls.quantity - deduct })
          .eq("id", ls.id);
        remaining -= deduct;
      }
    }

    if (remaining > 0) {
      const targetLocationId = targetLocationIds[0];
      const { data: existingStock } = await supabaseAdmin
        .from("product_stocks")
        .select("id, quantity")
        .eq("product_id", productId)
        .eq("location_id", targetLocationId)
        .maybeSingle();

      if (existingStock) {
        await supabaseAdmin
          .from("product_stocks")
          .update({
            quantity: Number(existingStock.quantity) - remaining,
            last_updated: new Date().toISOString(),
          })
          .eq("id", existingStock.id);
      } else {
        await supabaseAdmin
          .from("product_stocks")
          .insert({
            product_id: productId,
            location_id: targetLocationId,
            quantity: -remaining,
          });
      }
    }
  }
}

/** Get assigned location IDs for a sales rep */
async function getRepLocationIds(repId: string): Promise<string[]> {
  if (!repId) return [];
  const { data } = await supabaseAdmin
    .from("location_assignments")
    .select("location_id")
    .eq("user_id", repId);
  return data?.map((a: any) => a.location_id) ?? [];
}

// ── PATCH: Approve, Reject, or EDIT Order Items ─────────────────────────────
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();
    const { status, action, items, totalAmount, userId, reason } = body;

    // --- SCENARIO 1: UPDATE ORDER ITEMS (EDIT MODE) ---
    if (action === "update_items" && items) {
      const { newItems = [], deletedItemIds = [], orderDate, returnsList = [], deletedReturnIds = [] } = body;

      // 1. Fetch current order (need sales_rep_id + customer_id + business_id + old total)
      const { data: currentOrder } = await supabaseAdmin
        .from("orders")
        .select("total_amount, customer_id, sales_rep_id, business_id")
        .eq("id", id)
        .single();

      if (!currentOrder) throw new Error("Order data validation failed");

      const locationIds = await getRepLocationIds(currentOrder.sales_rep_id);
      let targetLocationId = locationIds[0] || null;
      if (!targetLocationId) {
        const { data: mainLoc } = await supabaseAdmin
          .from("locations")
          .select("id")
          .eq("name", "Main Warehouse")
          .maybeSingle();
        targetLocationId = mainLoc?.id || null;
      }

      // Every item that is removed or changes qty is logged (invoice_history),
      // so the order pages can show what was edited, when and by whom.
      const itemChanges: any[] = [];

      // Don't apply the same restore twice (double click / two tabs)
      if (body.restoreOf?.historyId) {
        const { data: h } = await supabaseAdmin
          .from("invoice_history")
          .select("previous_data")
          .eq("id", body.restoreOf.historyId)
          .maybeSingle();
        const entry = h?.previous_data?.item_changes?.[body.restoreOf.index];
        if (!entry) {
          return NextResponse.json({ error: "Change record not found" }, { status: 404 });
        }
        if (entry.restoredAt) {
          return NextResponse.json({ error: "This item was already restored" }, { status: 409 });
        }
      }

      // Handle deleted return items
      for (const delRetId of deletedReturnIds) {
        const { data: oldRet } = await supabaseAdmin
          .from("inventory_returns")
          .select("product_id, quantity, return_type, reason, products(name, sku, unit_of_measure, selling_price)")
          .eq("id", delRetId)
          .maybeSingle();
        if (oldRet) {
          const p: any = Array.isArray(oldRet.products) ? oldRet.products[0] : oldRet.products;
          const tagged = String(oldRet.reason || "").match(/\[PRICE:([\d.]+)\]/);
          itemChanges.push({
            type: "return_removed",
            productId: oldRet.product_id,
            returnId: delRetId,
            price: tagged ? Number(tagged[1]) : Number(p?.selling_price) || 0,
            productName: p?.name || "Unknown",
            sku: p?.sku || "",
            unit: p?.unit_of_measure || "",
            returnType: oldRet.return_type || "Exchange",
            oldQty: Number(oldRet.quantity) || 0,
            newQty: 0,
            oldFree: 0,
            newFree: 0,
          });
        }
        await supabaseAdmin.from("inventory_returns").delete().eq("id", delRetId);
      }

      // Handle updated & new return items
      let retIdx = 0;
      for (const ret of returnsList) {
        retIdx++;
        if (ret.id && !ret.isNew && !String(ret.id).startsWith("new-")) {
          const { data: oldRet } = await supabaseAdmin
            .from("inventory_returns")
            .select("product_id, quantity, return_type, reason")
            .eq("id", ret.id)
            .maybeSingle();
          if (!oldRet) continue;

          const newType = ret.returnType || ret.return_type || "Exchange";
          const newQty = Number(ret.quantity) || 0;
          if (newQty !== (Number(oldRet.quantity) || 0)) {
            itemChanges.push({
              type: "return_changed",
              productId: oldRet.product_id,
              returnId: ret.id,
              price: Number(ret.price) || 0,
              productName: ret.productName || "Unknown",
              sku: ret.sku || "",
              unit: ret.unit || "",
              returnType: newType,
              oldQty: Number(oldRet.quantity) || 0,
              newQty,
              oldFree: 0,
              newFree: 0,
            });
          }
          const price = Number(ret.price);
          let reason: string = oldRet.reason || "";
          if (Number.isFinite(price) && price >= 0) {
            reason = /\[PRICE:[\d.]+\]/.test(reason)
              ? reason.replace(/\[PRICE:[\d.]+\]/, `[PRICE:${price}]`)
              : `${reason} [PRICE:${price}]`.trim();
          }

          await supabaseAdmin
            .from("inventory_returns")
            .update({ quantity: newQty, return_type: newType, reason })
            .eq("id", ret.id);

          // Move stock: undo the old return's effect, apply the new one
          const oldQty = Number(oldRet.quantity) || 0;
          const oldGood = oldRet.return_type === "Good";
          const newGood = newType === "Good";
          const goodDiff = (newGood ? newQty : 0) - (oldGood ? oldQty : 0);
          const damagedDiff = (newGood ? 0 : newQty) - (oldGood ? 0 : oldQty);
          if (goodDiff !== 0 || damagedDiff !== 0) {
            const { data: prod } = await supabaseAdmin
              .from("products")
              .select("stock_quantity, damaged_quantity")
              .eq("id", oldRet.product_id)
              .single();
            if (prod) {
              await supabaseAdmin
                .from("products")
                .update({
                  stock_quantity: Math.max(0, (prod.stock_quantity || 0) + goodDiff),
                  damaged_quantity: Math.max(0, (prod.damaged_quantity || 0) + damagedDiff),
                })
                .eq("id", oldRet.product_id);
            }
          }
        } else if (ret.productId && ret.quantity > 0) {
          const { data: inv } = await supabaseAdmin
            .from("invoices")
            .select("id, invoice_no")
            .eq("order_id", id)
            .maybeSingle();

          const invNo = inv?.invoice_no;
          const priceTag =
            Number.isFinite(Number(ret.price)) && Number(ret.price) > 0 ? ` [PRICE:${Number(ret.price)}]` : "";
          const reasonText = invNo
            ? `[${invNo}] [ORD-${id}] Order return${priceTag}`
            : `[ORD-${id}] Order return${priceTag}`;

          const returnNumber = `RET-${Date.now().toString().slice(-6)}-${retIdx}`;

          const { error: insertErr } = await supabaseAdmin.from("inventory_returns").insert({
            return_number: returnNumber,
            product_id: ret.productId,
            location_id: targetLocationId,
            business_id: currentOrder.business_id || null,
            quantity: Number(ret.quantity),
            return_type: ret.returnType || ret.return_type || "Exchange",
            customer_id: currentOrder.customer_id,
            reason: reasonText,
            status: "Completed",
            created_at: new Date().toISOString(),
          });

          if (insertErr) {
            console.error("Failed to insert inventory_returns item:", insertErr);
            throw new Error(`Failed to save return item: ${insertErr.message}`);
          }

          // Adjust Stock: Increase Good Stock for 'Good' returns & Increase Damaged Stock for Damage/Exchange returns
          const returnType = ret.returnType || ret.return_type || "Exchange";
          const isGoodReturn = returnType === "Good";
          const isDamageReturn = returnType !== "Good";
          const { data: prod } = await supabaseAdmin
            .from("products")
            .select("stock_quantity, damaged_quantity")
            .eq("id", ret.productId)
            .single();

          if (prod) {
            await supabaseAdmin
              .from("products")
              .update({
                stock_quantity: isGoodReturn
                  ? (prod.stock_quantity || 0) + Number(ret.quantity)
                  : (prod.stock_quantity || 0),
                damaged_quantity: isDamageReturn
                  ? (prod.damaged_quantity || 0) + Number(ret.quantity)
                  : (prod.damaged_quantity || 0),
              })
              .eq("id", ret.productId);
          }
        }
      }

      // 2. Delete removed items → restore global + location stock
      for (const deletedId of deletedItemIds) {
        const { data: deletedItem } = await supabaseAdmin
          .from("order_items")
          .select("product_id, quantity, free_quantity, unit_price, total_price, discount_percent, products(name, sku, unit_of_measure)")
          .eq("id", deletedId)
          .single();

        if (deletedItem) {
          const p: any = Array.isArray(deletedItem.products) ? deletedItem.products[0] : deletedItem.products;
          itemChanges.push({
            type: "removed",
            productId: deletedItem.product_id,
            orderItemId: deletedId,
            oldTotal: Number(deletedItem.total_price) || 0,
            oldDiscount: lineDiscountPercent(deletedItem),
            newDiscount: 0,
            productName: p?.name || "Unknown",
            sku: p?.sku || "",
            unit: p?.unit_of_measure || "",
            price: Number(deletedItem.unit_price) || 0,
            oldQty: Number(deletedItem.quantity) || 0,
            newQty: 0,
            oldFree: Number(deletedItem.free_quantity) || 0,
            newFree: 0,
          });
          const restoreQty =
            deletedItem.quantity + (deletedItem.free_quantity || 0);
          await restoreStock(deletedItem.product_id, restoreQty, locationIds);
          await supabaseAdmin
            .from("order_items")
            .delete()
            .eq("id", deletedId);
        }
      }

      // 3. Update existing items → adjust stock by diff
      // One query for all current rows (was one query per item, even unchanged ones)
      const updIds = items.map((it: any) => it.id).filter(Boolean);
      const oldItemsById = new Map<string, any>();
      if (updIds.length > 0) {
        const { data: oldRows } = await supabaseAdmin
          .from("order_items")
          .select("id, product_id, quantity, free_quantity, unit_price, total_price, discount_percent, discount_amount")
          .in("id", updIds);
        (oldRows || []).forEach((r: any) => oldItemsById.set(r.id, r));
      }
      const near = (a: unknown, b: unknown) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;

      for (const updItem of items) {
        const oldItem = oldItemsById.get(updItem.id);

        if (oldItem) {
          // Nothing changed on this line: no stock move, no write
          if (
            near(oldItem.quantity, updItem.qty) &&
            near(oldItem.free_quantity, updItem.free) &&
            near(oldItem.unit_price, updItem.price) &&
            near(oldItem.total_price, updItem.total) &&
            near(oldItem.discount_percent, updItem.discountPercent) &&
            near(oldItem.discount_amount, updItem.discountAmount)
          ) {
            continue;
          }
          const oldDiscount = lineDiscountPercent(oldItem);
          const newDiscount = Number(updItem.discountPercent) || 0;
          if (
            Number(oldItem.quantity) !== Number(updItem.qty) ||
            Number(oldItem.free_quantity || 0) !== Number(updItem.free || 0) ||
            Math.abs(oldDiscount - newDiscount) > 0.01 ||
            !near(oldItem.unit_price, updItem.price)
          ) {
            itemChanges.push({
              type: "changed",
              productId: oldItem.product_id,
              orderItemId: updItem.id,
              oldTotal: Number(oldItem.total_price) || 0,
              oldDiscount,
              newDiscount,
              productName: updItem.name || "Unknown",
              sku: updItem.sku || "",
              unit: updItem.unit || "",
              price: Number(updItem.price) || 0,
              oldPrice: Number(oldItem.unit_price) || 0,
              oldQty: Number(oldItem.quantity) || 0,
              newQty: Number(updItem.qty) || 0,
              oldFree: Number(oldItem.free_quantity) || 0,
              newFree: Number(updItem.free) || 0,
            });
          }
          const oldQty = oldItem.quantity + (oldItem.free_quantity || 0);
          const newQty = Number(updItem.qty) + Number(updItem.free || 0);
          const diff = newQty - oldQty; // positive = more stock needed, negative = stock freed

          if (diff > 0) {
            await deductStock(oldItem.product_id, diff, locationIds);
          } else if (diff < 0) {
            await restoreStock(oldItem.product_id, Math.abs(diff), locationIds);
          }

          await supabaseAdmin
            .from("order_items")
            .update({
              quantity: updItem.qty,
              free_quantity: updItem.free || 0,
              unit_price: updItem.price,
              total_price: updItem.total,
              discount_percent: updItem.discountPercent || 0,
              discount_amount: updItem.discountAmount || 0,
            })
            .eq("id", updItem.id);
        }
      }

      // 4. Insert new items → deduct global + location stock
      for (const ni of newItems) {
        const { data: inserted } = await supabaseAdmin
          .from("order_items")
          .insert({
            order_id: id,
            product_id: ni.productId,
            quantity: ni.qty,
            free_quantity: ni.free || 0,
            unit_price: ni.price,
            total_price: ni.total,
            discount_percent: ni.discountPercent || 0,
            discount_amount: ni.discountAmount || 0,
          })
          .select("id")
          .single();

        await deductStock(ni.productId, ni.qty + (ni.free || 0), locationIds);

        const { data: prod } = await supabaseAdmin
          .from("products")
          .select("name, sku, unit_of_measure")
          .eq("id", ni.productId)
          .maybeSingle();
        itemChanges.push({
          type: "added",
          productId: ni.productId,
          orderItemId: inserted?.id || null,
          productName: prod?.name || ni.name || "Unknown",
          sku: prod?.sku || ni.sku || "",
          unit: prod?.unit_of_measure || ni.unit || "",
          price: Number(ni.price) || 0,
          oldTotal: 0,
          oldDiscount: 0,
          newDiscount: Number(ni.discountPercent) || 0,
          oldQty: 0,
          newQty: Number(ni.qty) || 0,
          oldFree: 0,
          newFree: Number(ni.free) || 0,
        });
      }

      // 5. Update order total + date
      await supabaseAdmin
        .from("orders")
        .update({
          total_amount: totalAmount,
          ...(orderDate ? { order_date: orderDate } : {}),
        })
        .eq("id", id);

      // 6. Update invoice total
      await supabaseAdmin
        .from("invoices")
        .update({ total_amount: totalAmount })
        .eq("order_id", id);

      // 7. Update customer outstanding balance
      const totalDiff = totalAmount - currentOrder.total_amount;
      if (totalDiff !== 0) {
        const { data: customer } = await supabaseAdmin
          .from("customers")
          .select("outstanding_balance")
          .eq("id", currentOrder.customer_id)
          .single();

        if (customer) {
          await supabaseAdmin
            .from("customers")
            .update({
              outstanding_balance: customer.outstanding_balance + totalDiff,
            })
            .eq("id", currentOrder.customer_id);
        }
      }

      // 8. Log the item changes against the invoice.
      // A restore (from the Changed / Removed Items table) is not logged as a
      // new change: the original entry is marked restored instead.
      const restoreOf = body.restoreOf as { historyId: string; index: number } | undefined;
      if (restoreOf?.historyId) {
        const { data: h } = await supabaseAdmin
          .from("invoice_history")
          .select("previous_data")
          .eq("id", restoreOf.historyId)
          .maybeSingle();
        const list = h?.previous_data?.item_changes;
        if (Array.isArray(list) && list[restoreOf.index]) {
          list[restoreOf.index] = {
            ...list[restoreOf.index],
            restoredAt: new Date().toISOString(),
            restoredBy: userId || null,
          };
          await supabaseAdmin
            .from("invoice_history")
            .update({ previous_data: { ...h!.previous_data, item_changes: list } })
            .eq("id", restoreOf.historyId);
        }
      } else if (itemChanges.length > 0) {
        const { data: inv } = await supabaseAdmin
          .from("invoices")
          .select("id")
          .eq("order_id", id)
          .maybeSingle();
        if (inv) {
          const { error: histErr } = await supabaseAdmin.from("invoice_history").insert({
            invoice_id: inv.id,
            previous_data: {
              total_amount: currentOrder.total_amount,
              new_total: totalAmount,
              item_changes: itemChanges,
            },
            changed_by: userId || null,
            change_reason: `Order items edited (${itemChanges.length} change${itemChanges.length > 1 ? "s" : ""})`,
            changed_at: new Date().toISOString(),
          });
          if (histErr) console.error("Failed to log item changes:", histErr);
        }
      }

      return NextResponse.json({
        message: "Order items and stock updated successfully",
      });
    }

    // --- SCENARIO 3: REQUEST INVOICE/ORDER CANCELLATION ---
    if (action === "request_cancel") {
      if (!userId) {
        return NextResponse.json({ error: "Unauthorized: userId is required" }, { status: 401 });
      }
      if (!reason) {
        return NextResponse.json({ error: "Reason is required to request cancellation" }, { status: 400 });
      }

      // Fetch the order status and notes
      const { data: order, error: orderError } = await supabaseAdmin
        .from("orders")
        .select("status, notes")
        .eq("id", id)
        .single();

      if (orderError || !order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }

      if (!["Processing", "Checking", "Loading"].includes(order.status)) {
        return NextResponse.json(
          { error: `Cancellation can only be requested during Processing, Checking, or Loading. Current status is: ${order.status}` },
          { status: 400 }
        );
      }

      if (order.notes?.includes("[CANCEL_REQUEST:")) {
        return NextResponse.json({ error: "A cancellation request is already pending for this order" }, { status: 400 });
      }

      // Format notes with the cancel request prefix
      const currentNotes = order.notes || "";
      const cleanNotes = currentNotes.includes("[CANCEL_REQUEST:")
        ? currentNotes.replace(/\[CANCEL_REQUEST:\s*.*?\]\s*/g, "").trim()
        : currentNotes.trim();
      const newNotes = `[CANCEL_REQUEST: ${reason}]${cleanNotes ? "\n" + cleanNotes : ""}`;

      // Update the order notes
      const { error: updateError } = await supabaseAdmin
        .from("orders")
        .update({ notes: newNotes })
        .eq("id", id);

      if (updateError) throw updateError;

      // Find the associated invoice to log history
      const { data: invoice } = await supabaseAdmin
        .from("invoices")
        .select("id")
        .eq("order_id", id)
        .single();

      if (invoice) {
        await supabaseAdmin.from("invoice_history").insert({
          invoice_id: invoice.id,
          previous_data: {
            status: order.status,
            notes: order.notes,
          },
          changed_by: userId,
          change_reason: `Cancel requested: ${reason}`,
          changed_at: new Date().toISOString(),
        });
      }

      return NextResponse.json({ message: "Cancellation requested successfully" });
    }

    // --- SCENARIO 4: REJECT CANCELLATION REQUEST ---
    if (action === "reject_cancel_request") {
      if (!userId) {
        return NextResponse.json({ error: "Unauthorized: userId is required" }, { status: 401 });
      }

      // Fetch the order
      const { data: order, error: orderError } = await supabaseAdmin
        .from("orders")
        .select("status, notes")
        .eq("id", id)
        .single();

      if (orderError || !order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }

      if (!order.notes?.includes("[CANCEL_REQUEST:")) {
        return NextResponse.json({ error: "No pending cancellation request found for this order" }, { status: 400 });
      }

      // Strip the cancel request prefix
      const cleanNotes = order.notes.replace(/\[CANCEL_REQUEST:\s*.*?\]\s*/g, "").trim();

      // Update order notes
      const { error: updateError } = await supabaseAdmin
        .from("orders")
        .update({ notes: cleanNotes || null })
        .eq("id", id);

      if (updateError) throw updateError;

      // Log to invoice history
      const { data: invoice } = await supabaseAdmin
        .from("invoices")
        .select("id")
        .eq("order_id", id)
        .single();

      if (invoice) {
        await supabaseAdmin.from("invoice_history").insert({
          invoice_id: invoice.id,
          previous_data: {
            status: order.status,
            notes: order.notes,
          },
          changed_by: userId,
          change_reason: "Cancel request rejected by Admin",
          changed_at: new Date().toISOString(),
        });
      }

      return NextResponse.json({ message: "Cancellation request rejected successfully" });
    }

    // --- SCENARIO 2: STATUS UPDATE (APPROVE/REJECT/CANCEL) ---
    if (status) {
      const { data: currentOrder, error: fetchError } = await supabaseAdmin
        .from("orders")
        .select("status, sales_rep_id, customer_id")
        .eq("id", id)
        .single();

      if (fetchError) throw fetchError;

      // Log status transition to invoice_history
      if (currentOrder && currentOrder.status !== status) {
        const { data: invoice } = await supabaseAdmin
          .from("invoices")
          .select("id")
          .eq("order_id", id)
          .single();

        if (invoice) {
          const cookieStore = await cookies();
          const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
              cookies: {
                getAll() {
                  return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                  cookiesToSet.forEach(({ name, value, options }) =>
                    cookieStore.set(name, value, options)
                  );
                },
              },
            }
          );
          const { data: { user } } = await supabase.auth.getUser();
          const activeUserId = user?.id || userId || null;

          await supabaseAdmin.from("invoice_history").insert({
            invoice_id: invoice.id,
            previous_data: {
              status: currentOrder.status,
              new_status: status,
            },
            changed_by: activeUserId,
            change_reason: reason || `Status changed from ${currentOrder.status} to ${status}`,
            changed_at: new Date().toISOString(),
          });
        }
      }

      if ((status === "Cancelled" || status === "Rejected") && currentOrder.status !== "Cancelled" && currentOrder.status !== "Rejected") {
        await supabaseAdmin.from("order_item_serials").delete().eq("order_id", id);

        const locationIds = await getRepLocationIds(currentOrder.sales_rep_id);

        const { data: orderItems, error: itemsError } = await supabaseAdmin
          .from("order_items")
          .select("product_id, quantity, free_quantity")
          .eq("order_id", id);

        if (itemsError) throw itemsError;

        if (orderItems) {
          for (const item of orderItems) {
            const restoreQty =
              (Number(item.quantity) || 0) + (Number(item.free_quantity) || 0);
            await restoreStock(item.product_id, restoreQty, locationIds);
          }
        }

        // Reverse Returns attached to this order
        const { data: invData } = await supabaseAdmin
          .from("invoices")
          .select("invoice_no")
          .eq("order_id", id)
          .maybeSingle();

        const invNo = invData?.invoice_no || "";
        // Only returns tagged with THIS order / bill. (Matching on customer_id
        // here used to delete the customer's returns on all their other bills.)
        const orConditions = [
          `reason.ilike.%ORD-${id}%`,
          // "CHD-4508]" matches [CHD-4508] and [INV:CHD-4508] but not CHD-45080
          invNo ? `reason.ilike.%${invNo}]%` : null,
        ].filter(Boolean).join(",");

        const { data: returnItems } = await supabaseAdmin
          .from("inventory_returns")
          .select("id, product_id, quantity, return_type")
          .or(orConditions);

        if (returnItems && returnItems.length > 0) {
          for (const ret of returnItems) {
            const qty = Number(ret.quantity) || 0;
            if (qty <= 0 || !ret.product_id) continue;

            const isDamage = ret.return_type !== "Good";
            const { data: prod } = await supabaseAdmin
              .from("products")
              .select("stock_quantity, damaged_quantity")
              .eq("id", ret.product_id)
              .single();

            if (prod) {
              await supabaseAdmin
                .from("products")
                .update({
                  stock_quantity: (prod.stock_quantity || 0) + qty,
                  damaged_quantity: isDamage
                    ? Math.max(0, (prod.damaged_quantity || 0) - qty)
                    : (prod.damaged_quantity || 0),
                })
                .eq("id", ret.product_id);
            }

            if (locationIds.length > 0) {
              const { data: locStocks } = await supabaseAdmin
                .from("product_stocks")
                .select("id, quantity, damaged_quantity")
                .eq("product_id", ret.product_id)
                .in("location_id", locationIds);

              if (locStocks && locStocks.length > 0) {
                await supabaseAdmin
                  .from("product_stocks")
                  .update({
                    quantity: (locStocks[0].quantity || 0) + qty,
                    damaged_quantity: isDamage
                      ? Math.max(0, (locStocks[0].damaged_quantity || 0) - qty)
                      : (locStocks[0].damaged_quantity || 0),
                  })
                  .eq("id", locStocks[0].id);
              }
            }

            await supabaseAdmin.from("inventory_returns").delete().eq("id", ret.id);
          }
        }
      }

      const updatePayload: Record<string, any> = { status };
      if (status === "Pending") updatePayload.load_id = null;

      const { error } = await supabaseAdmin
        .from("orders")
        .update(updatePayload)
        .eq("id", id);

      if (error) throw error;

      // Trigger inter-branch bill when an order is marked Delivered
      if (status === "Delivered") {
        try {
          const { data: ord } = await supabaseAdmin
            .from("orders")
            .select("business_id")
            .eq("id", id)
            .single();

          if (ord && CHAMPIKA_BUSINESS_IDS.includes(ord.business_id)) {
            const { data: orderItems } = await supabaseAdmin
              .from("order_items")
              .select("product_id")
              .eq("order_id", id);

            const returnProductIds = (body.returnsList || []).map((r: any) => r.productId).filter(Boolean);
            const productIds = [...new Set([...(orderItems || []).map((i: any) => i.product_id), ...returnProductIds])];
            await triggerAgencyBillsForInvoice(ord.business_id, productIds);
          }
        } catch (err) {
          console.error("Inter-branch billing failed (non-critical):", err);
        }
      }

      return NextResponse.json({ message: "Order updated successfully" });
    }

    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  } catch (error: any) {
    console.error("Order update error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

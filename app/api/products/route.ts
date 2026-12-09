import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { z } from "zod";
import { BUSINESS_IDS } from "@/app/config/business-constants";

const productSchema = z.object({
  sku: z.string().optional(),
  companyCode: z.string().optional(),
  name: z.string().min(2, "Name required"),
  category: z.string().min(1, "Category required"),
  subCategory: z.string().optional(),
  brand: z.string().optional(),
  subBrand: z.string().optional(),
  modelType: z.string().optional(),
  subModel: z.string().optional(),
  productFamily: z.string().optional(),
  sizeSpec: z.string().optional(),
  supplier: z.string().min(1, "Supplier required"),
  stock: z.number().min(0),
  minStock: z.number().min(0),
  mrp: z.number().min(0),
  sellingPrice: z.number().min(0),
  costPrice: z.number().min(0),
  images: z.array(z.string()).optional(),
  unitOfMeasure: z.string().optional(),
  isActive: z.boolean().optional(),
  retailOnly: z.boolean().optional(),
  trackSerial: z.boolean().optional(),
  retailPrice: z.number().min(0).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const onlyActive =
      searchParams.get("active") === "true" ||
      searchParams.get("is_active") === "true";
    // fields=invoice: only the columns invoice screens need (much smaller and faster)
    const invoiceFields = searchParams.get("fields") === "invoice";
    // fields=search: only the text that product pickers search on (lib/product-search-meta.ts)
    const searchFields = searchParams.get("fields") === "search";

    const selectCols = searchFields
      ? `sku, name, category, sub_category, supplier_name, brand, product_family, company_code`
      : invoiceFields
      ? `
          id, sku, name, selling_price, mrp, stock_quantity,
          unit_of_measure, supplier_name, retail_only, retail_price, sub_category, created_at,
          product_stocks ( quantity )
        `
      : `
          *,
          product_stocks (
            quantity,
            damaged_quantity
          ),
          product_suppliers (
            supplier_name
          )
        `;

    const pageSize = 1000;
    const fetchPage = async (page: number) => {
      let query = supabaseAdmin
        .from("products")
        .select(selectCols)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (onlyActive) {
        query = query.eq("is_active", true);
      }

      const { data: pageData, error } = await query;
      if (error) throw error;
      return (pageData || []) as any[];
    };

    // Load pages a few at a time in parallel instead of one after another
    const data: any[] = [];
    const PARALLEL_PAGES = 3;
    for (let start = 0; ; start += PARALLEL_PAGES) {
      const pages = await Promise.all(
        Array.from({ length: PARALLEL_PAGES }, (_, i) => fetchPage(start + i)),
      );
      let done = false;
      for (const pageData of pages) {
        data.push(...pageData);
        if (pageData.length < pageSize) { done = true; break; }
      }
      if (done) break;
    }

    if (searchFields) {
      // compact rows: [sku, name, "category sub supplier brand family code"]
      return NextResponse.json(
        data.map((p) => [
          p.sku || "",
          p.name || "",
          [p.category, p.sub_category, p.supplier_name, p.brand, p.product_family, p.company_code]
            .filter(Boolean)
            .join(" "),
        ]),
      );
    }

    if (invoiceFields) {
      return NextResponse.json(
        data.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          supplier: p.supplier_name,
          subCategory: p.sub_category,
          stock:
            p.product_stocks && p.product_stocks.length > 0
              ? p.product_stocks.reduce((sum: number, s: any) => sum + (Number(s.quantity) || 0), 0)
              : p.stock_quantity || 0,
          mrp: p.mrp || 0,
          sellingPrice: p.selling_price || 0,
          retailPrice: p.retail_price ?? null,
          unitOfMeasure: p.unit_of_measure || "Pcs",
          retailOnly: p.retail_only ?? false,
        })),
      );
    }

    const mapped = data.map((p) => {
      const realStock =
        p.product_stocks && p.product_stocks.length > 0
          ? p.product_stocks.reduce(
              (sum: number, s: any) => sum + (Number(s.quantity) || 0),
              0,
            )
          : p.stock_quantity || 0;

      return {
        id: p.id,
        sku: p.sku,
        companyCode: p.company_code || "",
        name: p.name,
        category: p.category,
        subCategory: p.sub_category,
        brand: p.brand,
        subBrand: p.sub_brand,
        modelType: p.model_type,
        subModel: p.sub_model,
        productFamily: p.product_family || "",
        sizeSpec: p.size_spec,
        supplier: p.supplier_name,
        secondarySuppliers: p.product_suppliers ? p.product_suppliers.map((ps: any) => ps.supplier_name) : [],
        stock: realStock,
        minStock: p.min_stock_level || 0,
        mrp: p.mrp || 0,
        sellingPrice: p.selling_price || 0,
        costPrice: p.cost_price || 0,
        actualCostPrice: p.actual_cost_price ?? null,
        unitOfMeasure: p.unit_of_measure || "Pcs",
        images: p.images || [],
        commissionType: p.commission_type || "percentage",
        commissionValue: p.commission_value || 0,
        isActive: p.is_active ?? true,
        retailOnly: p.retail_only ?? false,
        trackSerial: p.track_serial ?? false,
        retailPrice: p.retail_price ?? null,
        discountPercent:
          p.mrp > 0 ? ((p.mrp - (p.selling_price || 0)) / p.mrp) * 100 : 0,
        totalValue: realStock * (p.selling_price || 0),
        totalCost: realStock * (p.cost_price || 0),
        profitMargin:
          (p.selling_price || 0) > 0
            ? (((p.selling_price || 0) - (p.cost_price || 0)) /
                (p.selling_price || 0)) *
              100
            : 0,
      };
    });

    return NextResponse.json(mapped);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const val = productSchema.parse(body);

    // Check for Duplicate Product Name
    const { data: existingName } = await supabaseAdmin
      .from("products")
      .select("id")
      .ilike("name", val.name.trim())
      .maybeSingle();

    if (existingName) {
      return NextResponse.json(
        { error: "A product with this name already exists." },
        { status: 400 },
      );
    }

    // Check selling price is greater than cost price
    if (val.sellingPrice !== undefined && val.costPrice !== undefined) {
      if (val.sellingPrice <= val.costPrice) {
        return NextResponse.json(
          { error: "Selling price must be greater than cost price." },
          { status: 400 },
        );
      }
    }

    // Check for Duplicate Company Code (only if provided — same name is allowed, but code must be unique)
    if (val.companyCode && val.companyCode.trim() !== "") {
      const { data: existingCode } = await supabaseAdmin
        .from("products")
        .select("id")
        .eq("company_code", val.companyCode.trim())
        .maybeSingle();

      if (existingCode) {
        return NextResponse.json(
          { error: "This Company Code is already in use." },
          { status: 400 },
        );
      }
    }

    let sku = val.sku;

    // Auto-Generate SKU if not provided
    if (!sku) {
      const prefix = (val.supplier || "XX").substring(0, 2).toUpperCase();
      const { data: existingSkus } = await supabaseAdmin
        .from("products")
        .select("sku")
        .ilike("sku", `${prefix}-%`);

      let maxNum = 0;
      if (existingSkus && existingSkus.length > 0) {
        existingSkus.forEach((item) => {
          if (item.sku) {
            const parts = item.sku.split("-");
            const numPart = parseInt(parts[parts.length - 1], 10);
            if (!isNaN(numPart) && numPart > maxNum) {
              maxNum = numPart;
            }
          }
        });
      }
      sku = `${prefix}-${(maxNum + 1).toString().padStart(4, "0")}`;
    }

    // Fetch Commission Rules
    const { data: rules } = await supabaseAdmin
      .from("commission_rules")
      .select("category, rate")
      .eq("supplier_name", val.supplier);

    let commissionRate = 0;
    if (rules && rules.length > 0) {
      const specificRule = rules.find((r) => r.category === val.category);
      const generalRule = rules.find((r) => r.category === "ALL");
      if (specificRule) {
        commissionRate = specificRule.rate;
      } else if (generalRule) {
        commissionRate = generalRule.rate;
      }
    }

    // Insert Product
    const { data: product, error: productError } = await supabaseAdmin
      .from("products")
      .insert({
        sku: sku,
        company_code: val.companyCode || null,
        name: val.name.trim(),
        category: val.category,
        sub_category: val.subCategory,
        brand: val.brand,
        sub_brand: val.subBrand,
        model_type: val.modelType,
        sub_model: val.subModel,
        product_family: val.productFamily || null,
        size_spec: val.sizeSpec,
        supplier_name: val.supplier,
        stock_quantity: val.stock,
        min_stock_level: val.minStock,
        mrp: val.mrp,
        selling_price: val.sellingPrice,
        cost_price: val.costPrice,
        images: val.images || [],
        unit_of_measure: val.unitOfMeasure || "Pcs",
        commission_type: "percentage",
        commission_value: commissionRate,
        is_active: val.isActive ?? true,
        retail_only: val.retailOnly ?? false,
        retail_price: val.retailPrice || null,
      })
      .select()
      .single();

    if (productError) throw productError;

    // Saved separately so new products still save before add_serial_numbers.sql is run
    if (val.trackSerial) {
      const { error: serialErr } = await supabaseAdmin
        .from("products")
        .update({ track_serial: true })
        .eq("id", product.id);
      if (serialErr) console.warn("track_serial not saved:", serialErr.message);
    }

    // Create Initial Stock Entry in Main Warehouse
    // Create Initial Stock Entry (support custom target location or resolve via userId)
    let targetLocationId = body.locationId || null;
    const requestUserId = body.userId || null;

    if (!targetLocationId && requestUserId) {
      const { data: assignments, error: assignError } = await supabaseAdmin
        .from("location_assignments")
        .select("location_id")
        .eq("user_id", requestUserId);

      if (!assignError && assignments && assignments.length > 0) {
        targetLocationId = assignments[0].location_id;
      }
    }

    // Fetch all relevant locations to initialize stock records
    const { data: allLocations } = await supabaseAdmin
      .from("locations")
      .select("id, business_id");

    const supplier = (val.supplier || "").toLowerCase();
    const isOrange = supplier.includes("orange");
    const isWireman = supplier.includes("wireman");
    const isSierra = supplier.includes("sierra");

    const primaryLocationId = targetLocationId || allLocations?.find((l) => l.business_id === null)?.id;

    if (allLocations && allLocations.length > 0) {
      const stockRows: any[] = [];

      for (const loc of allLocations) {
        const bId = loc.business_id;
        // Rules for matching locations:
        // Main Warehouse (null), Distribution, and Retail get all products.
        // Agencies only get their own matching products.
        const isAgency =
          bId === BUSINESS_IDS.ORANGE_AGENCY ||
          bId === BUSINESS_IDS.WIREMAN_AGENCY ||
          bId === BUSINESS_IDS.SIERRA_AGENCY;

        let shouldInclude = false;
        if (!bId || bId === BUSINESS_IDS.CHAMPIKA_DISTRIBUTION || bId === BUSINESS_IDS.CHAMPIKA_RETAIL) {
          shouldInclude = true;
        } else if (bId === BUSINESS_IDS.ORANGE_AGENCY && isOrange) {
          shouldInclude = true;
        } else if (bId === BUSINESS_IDS.WIREMAN_AGENCY && isWireman) {
          shouldInclude = true;
        } else if (bId === BUSINESS_IDS.SIERRA_AGENCY && isSierra) {
          shouldInclude = true;
        } else if (!isAgency) {
          shouldInclude = true;
        }

        if (shouldInclude) {
          const isPrimary = loc.id === primaryLocationId;
          stockRows.push({
            product_id: product.id,
            location_id: loc.id,
            quantity: isPrimary ? val.stock : 0,
            damaged_quantity: 0,
          });
        }
      }

      if (stockRows.length > 0) {
        await supabaseAdmin
          .from("product_stocks")
          .upsert(stockRows, { onConflict: "location_id,product_id" });
      }
    }

    return NextResponse.json(
      { message: "Product created", data: product },
      { status: 201 },
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

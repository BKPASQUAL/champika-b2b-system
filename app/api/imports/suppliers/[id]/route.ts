import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { importsRoute, must, supplierRow, supplierSchema } from "@/lib/import-server";
import { clearProfitCache } from "@/lib/import-profit";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    const v = supplierSchema.parse(await request.json());
    must(await supabaseAdmin.from("import_suppliers").update(supplierRow(v)).eq("id", (await params).id));
    clearProfitCache();
  });
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  return importsRoute(async () => {
    must(await supabaseAdmin.from("import_suppliers").delete().eq("id", (await params).id));
  });
}

import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { importsRoute, must } from "@/lib/import-server";

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return importsRoute(async () => {
    must(await supabaseAdmin.from("import_supplier_payments").delete().eq("id", (await params).id));
  });
}

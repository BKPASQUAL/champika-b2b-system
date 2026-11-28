import { NextRequest, NextResponse } from "next/server";
import { getOpenReturnedCheques } from "@/lib/returned-cheques";

// GET /api/payments/returned-cheques?customerId=...&businessId=...
// Returned cheques the customer still has to pay back (cheque amount + bank fee).
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get("customerId");
    const businessId = searchParams.get("businessId");
    if (!customerId) return NextResponse.json({ error: "customerId is required" }, { status: 400 });
    const data = await getOpenReturnedCheques(customerId, businessId);
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("GET /api/payments/returned-cheques error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

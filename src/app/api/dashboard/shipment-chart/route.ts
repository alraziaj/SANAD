import { NextResponse } from "next/server";
import { getShipmentChart } from "@/backend/actions/dashboard-actions";

export async function GET() {
  try {
    const data = await getShipmentChart();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: error instanceof Error && error.message === "Unauthorized" ? 401 : 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getRecentActivity } from "@/backend/actions/dashboard-actions";

export async function GET() {
  try {
    const activity = await getRecentActivity();
    return NextResponse.json({ success: true, data: activity });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: error instanceof Error && error.message === "Unauthorized" ? 401 : 500 }
    );
  }
}

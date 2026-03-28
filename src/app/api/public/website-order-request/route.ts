import { createWebsiteOrderRequestFromPayload } from "@/backend/website-order-request-core";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "طلب غير صالح" }, { status: 400 });
  }

  const r = await createWebsiteOrderRequestFromPayload(body);
  if (!r.success) {
    return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  }
  revalidatePath("/dashboard/orders");
  return NextResponse.json({ success: true });
}

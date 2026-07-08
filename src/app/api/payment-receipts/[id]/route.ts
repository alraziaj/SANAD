import { NextRequest, NextResponse } from "next/server";
import { updatePaymentReceipt } from "@/backend/actions/payment-receipt-actions";
import type { PaymentMethod } from "@/backend/actions/payment-receipt-actions";

type Params = { params: Promise<{ id: string }> };

type PatchBody = {
  paymentMethod?: PaymentMethod;
  paymentDate?: string;
  notes?: string | null;
};

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json()) as PatchBody;
    const result = await updatePaymentReceipt(id, body);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: error instanceof Error && error.message === "Unauthorized" ? 401 : 500 },
    );
  }
}

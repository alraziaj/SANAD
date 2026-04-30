import { NextRequest, NextResponse } from "next/server";
import { createPaymentReceipt, getPaymentReceipts } from "@/backend/actions/payment-receipt-actions";
import type { PaymentMethod } from "@/backend/actions/payment-receipt-actions";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const result = await getPaymentReceipts(id);
    return NextResponse.json(result, { status: result.success ? 200 : 404 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: error instanceof Error && error.message === "Unauthorized" ? 401 : 500 },
    );
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json()) as {
      amount: number;
      paymentMethod: PaymentMethod;
      transactionRef?: string;
      paymentDate: string;
      notes?: string;
    };
    const result = await createPaymentReceipt(id, body);
    return NextResponse.json(result, { status: result.success ? 201 : 400 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: error instanceof Error && error.message === "Unauthorized" ? 401 : 500 },
    );
  }
}

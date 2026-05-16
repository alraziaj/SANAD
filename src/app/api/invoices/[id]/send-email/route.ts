import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { buildEmailHtml, escapeHtml } from "@/backend/email/email-template";

const payloadSchema = z.object({
  to: z.string().email(),
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(300),
  message: z.string().min(1).max(10000),
});

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


export async function POST(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const { id } = await context.params;

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId: ownerId, deletedAt: null },
      select: {
        id: true,
        invoiceNumber: true,
        clientId: true,
        client: { select: { id: true, email: true } },
      },
    });
    if (!invoice) {
      return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const parsed = payloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid fields" }, { status: 400 });
    }

    const { to, subject, message } = parsed.data;

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.error("[invoice-send] RESEND_API_KEY is not set");
      return NextResponse.json(
        { success: false, error: "Email service not configured" },
        { status: 500 },
      );
    }

    const from = "AL Tamayoz <info@tamayozline.com>";

    const html = buildEmailHtml(
      `فاتورة ${escapeHtml(invoice.invoiceNumber)}`,
      `Invoice ${escapeHtml(invoice.invoiceNumber)}`,
      message,
    );

    const resend = new Resend(apiKey);

    try {
      console.log("[invoice-send] sending via Resend:", { from, to, invoice: invoice.invoiceNumber });
      const result = await resend.emails.send({
        from,
        to: [to],
        subject,
        text: message,
        html,
      });

      if (result.error) {
        console.error("[invoice-send] Resend error:", result.error);
        return NextResponse.json(
          { success: false, error: "Failed to send email", detail: result.error },
          { status: 502 },
        );
      }

      const currentClientEmail = invoice.client.email?.trim() ?? "";
      if (currentClientEmail !== to) {
        try {
          await prisma.client.update({
            where: { id: invoice.clientId },
            data: { email: to },
          });
        } catch (err) {
          console.error("[invoice-send] failed to persist client email", err);
        }
      }

      return NextResponse.json({ success: true, id: result.data?.id ?? null });
    } catch (err) {
      const e = err as { message?: string; name?: string };
      console.error("[invoice-send] unexpected Resend error:", { name: e.name, message: e.message });
      return NextResponse.json(
        { success: false, error: "Failed to send email", detail: e.message },
        { status: 502 },
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[invoice-send] failed", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

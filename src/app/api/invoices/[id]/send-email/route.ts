import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";

const payloadSchema = z.object({
  to: z.string().email(),
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(300),
  message: z.string().min(1).max(10000),
});

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Render a plain-text message as HTML paragraphs, each with `dir="auto"` so
 * mail clients (Gmail, etc.) apply the bidi algorithm per paragraph — Arabic
 * paragraphs become RTL/right-aligned, English ones LTR/left-aligned.
 */
function renderBidiParagraphs(message: string): string {
  return message
    .split(/\n{2,}/)
    .map((para) => {
      const lines = para
        .split(/\n/)
        .map((line) => escapeHtml(line))
        .join("<br />");
      return `<p dir="auto" style="margin:0 0 12px;font-size:14px;line-height:1.65;unicode-bidi:plaintext">${lines}</p>`;
    })
    .join("");
}

export async function POST(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const { id } = await context.params;

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId: ownerId },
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

    const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#1a202c">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
      <tr>
        <td style="background:#0f3a5f;padding:18px 24px;color:#ffffff">
          <h1 style="margin:0;font-size:16px;font-weight:bold">Invoice ${escapeHtml(invoice.invoiceNumber)}</h1>
          <p style="margin:4px 0 0;font-size:12px;opacity:0.85">tamayozline.com</p>
        </td>
      </tr>
      <tr>
        <td style="padding:24px">
          ${renderBidiParagraphs(message)}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;background:#f9fafb;color:#9ca3af;font-size:12px;text-align:center">
          Sent automatically from tamayozline.com
        </td>
      </tr>
    </table>
  </body>
</html>`;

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

import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { QuotePdfTemplate } from "@/backend/pdf/quote-template";
import { PDFDocument } from "pdf-lib";
import { QuoteStatus } from "@/generated/prisma/enums";
import React from "react";
import { buildEmailHtml, escapeHtml } from "@/backend/email/email-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  quoteIds: z.array(z.string().min(1)).min(1).max(100),
  to: z.string().email(),
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(300),
  message: z.string().min(1).max(10000),
});


export async function POST(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid fields" }, { status: 400 });
    }

    const { quoteIds, to, name, subject, message } = parsed.data;

    const quotes = await prisma.quote.findMany({
      where: { id: { in: quoteIds }, userId: ownerId, deletedAt: null },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { issueDate: "asc" },
    });

    if (quotes.length === 0) {
      return NextResponse.json({ success: false, error: "No quotes found" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();

    const pdfBuffers: Uint8Array[] = [];
    for (const quote of quotes) {
      const isConfirmed =
        quote.status === QuoteStatus.ACCEPTED || quote.status === QuoteStatus.CONVERTED;
      const draft = !isConfirmed;

      const buf = await renderToBuffer(
        React.createElement(QuotePdfTemplate, {
          quote,
          settings,
          draft,
        }) as React.ReactElement<React.ComponentProps<typeof Document>>,
      );
      pdfBuffers.push(new Uint8Array(buf));
    }

    const merged = await PDFDocument.create();
    for (const buf of pdfBuffers) {
      const src = await PDFDocument.load(buf);
      const pages = await merged.copyPages(src, src.getPageIndices());
      for (const page of pages) merged.addPage(page);
    }
    const mergedBytes = await merged.save();

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ success: false, error: "Email service not configured" }, { status: 500 });
    }

    const clientName = quotes[0]?.client?.name ?? "";
    const safeName = clientName.replace(/[^\w\u0600-\u06FF\s-]/g, "").trim().slice(0, 40) || "quotes";

    const html = buildEmailHtml(
      `كشف عروض الأسعار — ${escapeHtml(name)}`,
      `Quotation Statement — ${escapeHtml(name)}`,
      message,
    );

    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from: "AL Tamayoz <info@tamayozline.com>",
      to: [to],
      subject,
      text: message,
      html,
      attachments: [
        {
          filename: `${safeName}_quotes.pdf`,
          content: Buffer.from(mergedBytes),
        },
      ],
    });

    if (result.error) {
      return NextResponse.json({ success: false, error: "Failed to send email", detail: result.error }, { status: 502 });
    }

    return NextResponse.json({ success: true, id: result.data?.id ?? null });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[quotes/bulk-send-email] failed", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

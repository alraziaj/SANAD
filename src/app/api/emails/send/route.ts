import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { buildEmailHtml, fillPlaceholders } from "@/backend/email/email-template";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const recipientSchema = z.object({
  clientId: z.string().optional().nullable(),
  name: z.string().max(200).default(""),
  email: z.string().regex(EMAIL_RE, "بريد غير صالح"),
  phone: z.string().max(60).optional().nullable(),
  company: z.string().max(200).optional().nullable(),
  language: z.enum(["AR", "EN"]).default("AR"),
});

const payloadSchema = z
  .object({
    subjectAr: z.string().max(300).default(""),
    subjectEn: z.string().max(300).default(""),
    bodyAr: z.string().max(20000).default(""),
    bodyEn: z.string().max(20000).default(""),
    recipients: z.array(recipientSchema).min(1, "اختر مستلماً واحداً على الأقل").max(500),
  })
  .refine(
    (d) => (d.subjectAr.trim() && d.bodyAr.trim()) || (d.subjectEn.trim() && d.bodyEn.trim()),
    { message: "أضف نسخة عربية أو إنجليزية كاملة على الأقل.", path: ["subjectAr"] },
  );

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const parsed = payloadSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid fields" },
        { status: 400 },
      );
    }

    const { subjectAr, subjectEn, bodyAr, bodyEn, recipients } = parsed.data;

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.error("[emails-send] RESEND_API_KEY is not set");
      return NextResponse.json({ success: false, error: "Email service not configured" }, { status: 500 });
    }

    const from = process.env.RESEND_FROM?.trim() || "AL Tamayoz <info@tamayozline.com>";
    const resend = new Resend(apiKey);

    // Per-language resolved content; fall back to the other language if a version is empty.
    function resolve(language: "AR" | "EN") {
      const arOk = subjectAr.trim() && bodyAr.trim();
      const enOk = subjectEn.trim() && bodyEn.trim();
      const useAr = language === "AR" ? arOk || !enOk : !enOk && arOk;
      return useAr
        ? { lang: "AR" as const, subject: subjectAr, body: bodyAr }
        : { lang: "EN" as const, subject: subjectEn, body: bodyEn };
    }

    const results: { email: string; name: string; sent: boolean; error?: string }[] = [];

    for (const r of recipients) {
      const { lang, subject: subjectTpl, body: bodyTpl } = resolve(r.language);
      const values = { name: r.name, email: r.email, phone: r.phone, company: r.company };
      const subject = fillPlaceholders(subjectTpl, values).trim() || (lang === "AR" ? "رسالة" : "Message");
      const body = fillPlaceholders(bodyTpl, values);

      const html = buildEmailHtml(
        lang === "AR" ? subject : "",
        lang === "EN" ? subject : "",
        body,
      );

      try {
        const result = await resend.emails.send({
          from,
          to: [r.email],
          subject,
          text: body,
          html,
        });
        if (result.error) {
          console.error("[emails-send] Resend error:", result.error, r.email);
          results.push({ email: r.email, name: r.name, sent: false, error: "فشل الإرسال" });
          continue;
        }
        results.push({ email: r.email, name: r.name, sent: true });

        // Persist the address back onto the client if it changed / was empty.
        if (r.clientId) {
          try {
            const client = await prisma.client.findFirst({
              where: { id: r.clientId },
              select: { email: true },
            });
            if (client && (client.email?.trim() ?? "") !== r.email) {
              await prisma.client.update({ where: { id: r.clientId }, data: { email: r.email } });
            }
          } catch (err) {
            console.error("[emails-send] failed to persist client email", err);
          }
        }
      } catch (err) {
        const e = err as { message?: string };
        console.error("[emails-send] unexpected Resend error:", e.message, r.email);
        results.push({ email: r.email, name: r.name, sent: false, error: "فشل الإرسال" });
      }
    }

    const sent = results.filter((x) => x.sent).length;
    void ownerId; // owner already authorized above; recipients are author-provided.
    return NextResponse.json({ success: true, sent, total: results.length, results });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[emails-send] failed", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

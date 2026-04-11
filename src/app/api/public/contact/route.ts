import { NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";

const payloadSchema = z.object({
  name: z.string().min(2).max(200),
  email: z.string().email().max(200),
  message: z.string().min(10).max(5000),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid fields" }, { status: 400 });
  }

  const { name, email, message } = parsed.data;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "Tamayoz Website <onboarding@resend.dev>";
  const to = process.env.CONTACT_TO_EMAIL;

  if (!apiKey || !to) {
    console.error("[contact] RESEND_API_KEY or CONTACT_TO_EMAIL is not set");
    return NextResponse.json(
      { success: false, error: "Email service not configured" },
      { status: 500 },
    );
  }

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const subject = `New contact form message from ${name}`;

  const text = [
    "You received a new message from the Tamayoz website contact form.",
    "",
    `Name:    ${name}`,
    `Email:   ${email}`,
    "",
    "Message:",
    message,
    "",
    "--",
    "Sent automatically from tamayozline.com",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#1a202c">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
      <tr>
        <td style="background:#0f3a5f;padding:20px 24px;color:#ffffff">
          <h1 style="margin:0;font-size:18px;font-weight:bold">New Contact Form Message</h1>
          <p style="margin:4px 0 0;font-size:13px;opacity:0.85">tamayozline.com</p>
        </td>
      </tr>
      <tr>
        <td style="padding:24px">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.6">
            <tr>
              <td style="padding:6px 0;color:#6b7280;width:80px">Name</td>
              <td style="padding:6px 0;font-weight:600">${escapeHtml(name)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#6b7280">Email</td>
              <td style="padding:6px 0">
                <a href="mailto:${escapeHtml(email)}" style="color:#0f3a5f;text-decoration:none">${escapeHtml(email)}</a>
              </td>
            </tr>
          </table>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0" />
          <p style="margin:0 0 8px;color:#6b7280;font-size:13px;text-transform:uppercase;letter-spacing:0.04em">Message</p>
          <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:14px;white-space:pre-wrap;font-size:14px;line-height:1.55">${escapeHtml(message)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;background:#f9fafb;color:#9ca3af;font-size:12px;text-align:center">
          Sent automatically from the Tamayoz website contact form.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const resend = new Resend(apiKey);

  try {
    console.log("[contact] sending via Resend:", { from, to });
    const result = await resend.emails.send({
      from,
      to: [to],
      replyTo: email,
      subject,
      text,
      html,
    });

    if (result.error) {
      console.error("[contact] Resend error:", result.error);
      return NextResponse.json(
        { success: false, error: "Failed to send email", detail: result.error },
        { status: 502 },
      );
    }

    console.log("[contact] Resend success:", { id: result.data?.id });
  } catch (err) {
    const e = err as { message?: string; name?: string };
    console.error("[contact] unexpected error:", { name: e.name, message: e.message });
    return NextResponse.json(
      { success: false, error: "Failed to send email", detail: e.message },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true });
}

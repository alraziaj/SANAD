/**
 * Shared HTML email template builder for Al Tamayoz Line.
 * Used by all outbound email routes.
 */

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Render plain-text message as HTML paragraphs with per-paragraph bidi so
 * Arabic lines are RTL and English lines are LTR inside the same email.
 */
export function renderBidiParagraphs(message: string): string {
  return message
    .split(/\n{2,}/)
    .map((para) => {
      const lines = para
        .split(/\n/)
        .map((line) => escapeHtml(line))
        .join("<br />");
      return `<p dir="auto" style="margin:0 0 14px;font-size:14px;line-height:1.7;unicode-bidi:plaintext;color:#1a202c">${lines}</p>`;
    })
    .join("");
}

/** Placeholder tokens supported in template bodies/subjects. */
export const EMAIL_PLACEHOLDERS = ["name", "email", "phone", "company"] as const;
export type EmailPlaceholder = (typeof EMAIL_PLACEHOLDERS)[number];

/**
 * Replace `{{name}}`, `{{email}}`, `{{phone}}`, `{{company}}` (any surrounding
 * whitespace allowed, e.g. `{{ name }}`) with the recipient's values. Unknown
 * tokens are left untouched; missing values resolve to an empty string.
 */
export function fillPlaceholders(
  text: string,
  values: Partial<Record<EmailPlaceholder, string | null | undefined>>,
): string {
  return text.replace(/\{\{\s*(name|email|phone|company)\s*\}\}/g, (_match, key: EmailPlaceholder) => {
    const v = values[key];
    return v == null ? "" : String(v);
  });
}

/** Brand palette — keep in sync with globals.css */
const BRAND_BLUE      = "#0058ab"; // --ikea-blue
const BRAND_BLUE_DARK = "#003f7a"; // --ikea-blue-dark
const BRAND_YELLOW    = "#fbd914"; // --ikea-yellow
const LOGO_URL        = "https://tamayozline.com/al-tamayoz-logo.png";
const COMPANY_AR      = "مؤسسة التميز لاين";
const COMPANY_EN      = "Al Tamayoz Line Est.";
const WEBSITE         = "tamayozline.com";
const EMAIL_FROM      = "info@tamayozline.com";

/**
 * Build a full branded HTML email.
 *
 * @param headingAr  Arabic heading shown in the blue header band
 * @param headingEn  English heading shown in the blue header band
 * @param body       Plain-text message body (rendered as bidi paragraphs)
 */
export function buildEmailHtml(
  headingAr: string,
  headingEn: string,
  body: string,
): string {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif">

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
         style="background:#f5f5f5;padding:32px 16px">
    <tr>
      <td align="center">

        <!-- Card -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
               style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;
                      border:1px solid #dfdfdf;
                      box-shadow:0 4px 20px rgba(0,63,122,0.10)">

          <!-- ─── Yellow top stripe ─── -->
          <tr>
            <td style="background:${BRAND_YELLOW};height:7px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- ─── Logo section (white bg — logo renders in natural colors, no CSS filter) ─── -->
          <tr>
            <td style="background:#ffffff;padding:22px 28px 18px;text-align:center;
                       border-bottom:1px solid #dfdfdf">
              <img src="${LOGO_URL}"
                   alt="${COMPANY_EN}"
                   width="110"
                   style="display:inline-block;max-width:110px;height:auto" />
              <p style="margin:8px 0 0;font-size:17px;font-weight:bold;
                         color:${BRAND_BLUE};letter-spacing:0.3px">
                ${escapeHtml(COMPANY_AR)}
              </p>
              <p style="margin:2px 0 0;font-size:12px;color:#555555;letter-spacing:0.4px">
                ${escapeHtml(COMPANY_EN)}
              </p>
            </td>
          </tr>

          <!-- ─── Blue heading band ─── -->
          <tr>
            <td style="background:${BRAND_BLUE};padding:16px 28px;text-align:center">
              <p style="margin:0;font-size:16px;font-weight:bold;color:#ffffff">
                ${escapeHtml(headingAr)}
              </p>
              <p style="margin:5px 0 0;font-size:12px;color:rgba(255,255,255,0.78)">
                ${escapeHtml(headingEn)}
              </p>
            </td>
          </tr>

          <!-- ─── Yellow micro-stripe below blue band ─── -->
          <tr>
            <td style="background:${BRAND_YELLOW};height:3px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- ─── Body ─── -->
          <tr>
            <td style="padding:28px 28px 20px">
              ${renderBidiParagraphs(body)}
            </td>
          </tr>

          <!-- ─── Divider ─── -->
          <tr>
            <td style="padding:0 28px">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-top:1px solid #dfdfdf;font-size:0;height:1px">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ─── Footer ─── -->
          <tr>
            <td style="padding:16px 28px 20px;text-align:center">
              <p style="margin:0;font-size:12px;color:#555555">
                ${escapeHtml(COMPANY_AR)} &nbsp;·&nbsp; ${escapeHtml(COMPANY_EN)}
              </p>
              <p style="margin:5px 0 0;font-size:11px">
                <a href="https://${WEBSITE}" style="color:${BRAND_BLUE};text-decoration:none">${WEBSITE}</a>
                &nbsp;·&nbsp;
                <a href="mailto:${EMAIL_FROM}" style="color:${BRAND_BLUE};text-decoration:none">${EMAIL_FROM}</a>
              </p>
            </td>
          </tr>

          <!-- ─── Dark blue bottom stripe ─── -->
          <tr>
            <td style="background:${BRAND_BLUE_DARK};height:5px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

        </table>
        <!-- /Card -->

      </td>
    </tr>
  </table>

</body>
</html>`;
}

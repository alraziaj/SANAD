export type ShipmentNotificationData = {
  id: string;
  fullName: string;
  whatsapp: string;
  email?: string | null;
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  cargoCategory: string;
  cargoDescription: string;
  shipmentScope: string;
  imageStorageKeys?: string[];
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "https://tamayozline.com"
  );
}

export function buildShipmentEmailHtml(data: ShipmentNotificationData): string {
  const e = escapeHtml;

  const issuedDate = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const viewUrl = `${resolveSiteUrl().replace(/\/$/, "")}/o/${encodeURIComponent(data.id)}`;
  const imageCount = data.imageStorageKeys?.length ?? 0;

  const metaLabel = `font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#6b7280;letter-spacing:1px;text-transform:uppercase;margin:0`;
  const metaValue = `font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#003f7a;font-weight:bold;margin:6px 0 0`;

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <!-- Force light theme on dark-mode phone email clients -->
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light" />
  <style>
    :root { color-scheme: light only; supported-color-schemes: light; }

    /* Apple Mail, iOS Mail, Outlook for Mac respect prefers-color-scheme. */
    @media (prefers-color-scheme: dark) {
      body, body * {
        background-color: inherit !important;
        color: inherit !important;
      }
      /* Light-theme baseline (kept light even in dark mode) */
      .email-bg { background:#f5f5f5 !important; }
      .email-card { background:#ffffff !important; }
      .email-blue { background:#0058ab !important; color:#ffffff !important; }
      .email-light-blue { background:#e6f0fa !important; }
      .email-text-dark { color:#1a2a3a !important; }
      .email-text-blue { color:#0058ab !important; }
      .email-text-bluedark { color:#003f7a !important; }
      .email-text-grey { color:#6b7280 !important; }
      .email-text-white { color:#ffffff !important; }

      /* Dark-mode brand swaps: no yellow, white logo, white button. */
      .email-stripe-yellow { background:#ffffff !important; }
      .email-btn-cta {
        background:#ffffff !important;
        color:#003f7a !important;
        border-color:#ffffff !important;
      }
      .email-btn-cta svg { stroke:#003f7a !important; }
      .email-logo-img { filter: brightness(0) invert(1) !important; }
    }

    /* Gmail (web + mobile) — dark mode injects [data-ogsc]/[data-ogsb] attributes. */
    [data-ogsc] .email-bg { background:#f5f5f5 !important; }
    [data-ogsc] .email-card { background:#ffffff !important; }
    [data-ogsc] .email-blue { background:#0058ab !important; color:#ffffff !important; }
    [data-ogsc] .email-light-blue { background:#e6f0fa !important; }
    [data-ogsc] .email-text-dark { color:#1a2a3a !important; }
    [data-ogsc] .email-text-blue { color:#0058ab !important; }
    [data-ogsc] .email-text-bluedark { color:#003f7a !important; }
    [data-ogsc] .email-text-grey { color:#6b7280 !important; }
    [data-ogsc] .email-text-white { color:#ffffff !important; }
    [data-ogsc] .email-stripe-yellow { background:#ffffff !important; }
    [data-ogsc] .email-btn-cta {
      background:#ffffff !important;
      color:#003f7a !important;
      border-color:#ffffff !important;
    }
    [data-ogsc] .email-btn-cta svg { stroke:#003f7a !important; }
    [data-ogsc] .email-logo-img { filter: brightness(0) invert(1) !important; }
  </style>
</head>
<body class="email-bg email-text-dark" style="margin:0;padding:0;background:#f5f5f5;color:#1a2a3a;font-family:Arial,Helvetica,sans-serif">

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
         class="email-bg"
         style="background:#f5f5f5;padding:28px 14px">
    <tr>
      <td align="center">

        <!-- Card -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
               class="email-card"
               style="max-width:720px;background:#ffffff;border-radius:14px;overflow:hidden;
                      border:1px solid #dfdfdf;
                      box-shadow:0 4px 20px rgba(0,63,122,0.10)">

          <!-- Yellow top stripe -->
          <tr>
            <td class="email-yellow email-stripe-yellow" style="background:#fbd914;height:7px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- Logo section -->
          <tr>
            <td class="email-card" style="background:#ffffff;padding:22px 32px;text-align:center;border-bottom:1px solid #dfdfdf">
              <img src="https://tamayozline.com/al-tamayoz-logo.png"
                   alt="Al Tamayoz Line Est."
                   width="110"
                   class="email-logo-img"
                   style="display:inline-block;max-width:110px;height:auto" />
            </td>
          </tr>

          <!-- Blue heading band -->
          <tr>
            <td class="email-blue" style="background:#0058ab;padding:18px 32px;text-align:center">
              <p class="email-text-white" style="margin:0;font-size:16px;font-weight:bold;color:#ffffff;white-space:nowrap">
                طلب جديد &nbsp;·&nbsp; New Order
              </p>
            </td>
          </tr>

          <!-- Yellow micro-stripe -->
          <tr>
            <td class="email-yellow email-stripe-yellow" style="background:#fbd914;height:3px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- Meta row: DATE / STATUS — each in a light-blue rounded box -->
          <tr>
            <td class="email-card" style="padding:22px 32px 18px;background:#ffffff">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="50%" style="vertical-align:top;padding-right:6px">
                    <table role="presentation" width="100%" cellpadding="14" cellspacing="0"
                           class="email-light-blue"
                           style="background:#e6f0fa;border-radius:16px;border:1px solid rgba(0,88,171,0.10)">
                      <tr>
                        <td style="text-align:center">
                          <p class="email-text-bluedark" style="${metaLabel};color:#003f7a">REQUEST DATE</p>
                          <p class="email-text-bluedark" style="${metaLabel};font-size:9px;color:#003f7a">تاريخ الطلب</p>
                          <p class="email-text-bluedark" style="${metaValue}">${e(issuedDate)}</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td width="50%" style="vertical-align:top;padding-left:6px">
                    <table role="presentation" width="100%" cellpadding="14" cellspacing="0"
                           class="email-light-blue"
                           style="background:#e6f0fa;border-radius:16px;border:1px solid rgba(0,88,171,0.10)">
                      <tr>
                        <td style="text-align:center">
                          <p class="email-text-bluedark" style="${metaLabel};color:#003f7a">STATUS</p>
                          <p class="email-text-bluedark" style="${metaLabel};font-size:9px;color:#003f7a">الحالة</p>
                          <p class="email-text-blue" style="${metaValue};color:#0058ab">NEW &nbsp;·&nbsp; جديد</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Eye button (real link, works in every email client including Gmail) -->
          <tr>
            <td class="email-card" style="padding:30px 32px 24px;background:#ffffff;text-align:center">
              <a href="${e(viewUrl)}"
                 target="_blank"
                 class="email-yellow email-text-bluedark email-btn-cta"
                 style="display:inline-block;background:#fbd914;color:#003f7a;text-decoration:none;
                        font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;
                        padding:9px 22px;border-radius:999px;letter-spacing:0.8px;text-transform:uppercase;
                        box-shadow:0 2px 6px rgba(0,63,122,0.18);border:2px solid #003f7a">
                <span style="vertical-align:middle;display:inline-block;line-height:1">
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#003f7a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </span>
                &nbsp; عرض الطلب &nbsp;·&nbsp; VIEW ORDER
              </a>
            </td>
          </tr>

          <!-- Dark blue bottom stripe -->
          <tr>
            <td style="background:#003f7a;height:5px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>`;
}

import { LocaleProvider } from "@/i18n/locale-context";
import type { Locale } from "@/i18n/types";
import { defaultLocale, locales } from "@/i18n/types";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Readex_Pro } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { DashboardToaster } from "@/components/dashboard/dashboard-toaster";

const jakartaLatin = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-noto-latin",
  display: "swap",
  adjustFontFallback: true,
});

const readexArabic = Readex_Pro({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-arabic",
  display: "swap",
  adjustFontFallback: true,
});

/** Absolute base for social link previews (WhatsApp, etc.) — required so og:image resolves to a full URL. */
const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.BETTER_AUTH_URL ??
  "http://localhost:2000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Tamayoz",
  description:
    "Integrated logistics: freight, warehousing, shipment tracking, and customs clearance.",
  openGraph: {
    title: "Tamayoz",
    description:
      "Integrated logistics: freight, warehousing, shipment tracking, and customs clearance.",
    siteName: "Tamayoz",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tamayoz",
    description:
      "Integrated logistics: freight, warehousing, shipment tracking, and customs clearance.",
  },
  other: {
    "apple-mobile-web-app-status-bar-style": "black-translucent",
  },
};

/** Full-bleed under iOS status bar; theme matches public hero / brand blue (not pure black). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0058ab",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const raw = cookieStore.get("locale")?.value;
  const locale: Locale =
    raw && locales.includes(raw as Locale) ? (raw as Locale) : defaultLocale;
  const rtl = locale === "ar";

  return (
    <html
      lang={locale}
      dir={rtl ? "rtl" : "ltr"}
      className={`${jakartaLatin.variable} ${readexArabic.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col font-sans">
        <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
        {/* Dashboard modals portal here so `position:fixed` overlays stack above the app (body flex + overflow can confuse siblings). */}
        <div id="dashboard-modal-root" />
        {/* After modal root so fixed toasts stack above fullscreen overlays; z-index in globals.css */}
        <DashboardToaster />
      </body>
    </html>
  );
}

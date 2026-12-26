import { LocaleProvider } from "@/i18n/locale-context";
import type { Locale } from "@/i18n/types";
import { defaultLocale, locales } from "@/i18n/types";
import type { Metadata, Viewport } from "next";
import { Inter, Lalezar } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { DashboardToaster } from "@/components/dashboard/dashboard-toaster";

/** Stands in for SF Pro on devices that do not have it. SF Pro itself may only be used on Apple devices. */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/** IBM Plex Sans Arabic, limited to Arabic letters so Latin text falls through to SF Pro. */
const plexArabic = localFont({
  src: [
    { path: "./fonts/plex-arabic-400.woff2", weight: "400" },
    { path: "./fonts/plex-arabic-500.woff2", weight: "500" },
    { path: "./fonts/plex-arabic-600.woff2", weight: "600" },
    { path: "./fonts/plex-arabic-700.woff2", weight: "700" },
  ],
  variable: "--font-plex-arabic",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC",
    },
  ],
});

const lalezar = Lalezar({
  subsets: ["arabic", "latin"],
  weight: "400",
  variable: "--font-lalezar",
  display: "swap",
});

/** Absolute base for social link previews (WhatsApp, etc.) — required so og:image resolves to a full URL. */
const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.BETTER_AUTH_URL ??
  "http://localhost:2000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SANAD",
    template: "%s | SANAD",
  },
  applicationName: "SANAD",
  description:
    "SANAD — a business management platform. One place to run sales, inventory, shipping, and documents.",
  icons: {
    icon: [
      { url: "/sanad-logo.png", type: "image/png", sizes: "any" },
      { url: "/favicon.png", type: "image/png" },
    ],
    apple: [{ url: "/sanad-logo.png", type: "image/png" }],
    shortcut: ["/sanad-logo.png"],
  },
  openGraph: {
    title: "SANAD",
    description:
      "A business management platform — one place to run sales, inventory, shipping, and documents.",
    siteName: "SANAD",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SANAD",
    description:
      "A business management platform — one place to run sales, inventory, shipping, and documents.",
  },
  other: {
    "apple-mobile-web-app-status-bar-style": "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#EFFFDF",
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
      className={`${inter.variable} ${plexArabic.variable} ${lalezar.variable} h-full antialiased`}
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

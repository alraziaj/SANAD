import type { Metadata } from "next";
import { LandingPage } from "@/components/public/landing-page";
import { dictionaries } from "@/i18n/dictionaries";
import { getLocaleFromCookies } from "@/i18n/get-locale";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocaleFromCookies();
  const m = dictionaries[locale];
  return {
    title: {
      absolute: locale === "ar" ? "سند" : "SANAD",
    },
    description: m.meta.defaultDescription,
    icons: {
      icon: [{ url: "/sanad-logo.png", type: "image/png" }],
      apple: [{ url: "/sanad-logo.png", type: "image/png" }],
    },
  };
}

export default function HomePage() {
  return <LandingPage />;
}

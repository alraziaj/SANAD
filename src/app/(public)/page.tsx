import type { Metadata } from "next";
import { LandingPage } from "@/components/public/landing-page";
import { dictionaries } from "@/i18n/dictionaries";
import { getLocaleFromCookies } from "@/i18n/get-locale";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocaleFromCookies();
  const m = dictionaries[locale];
  return {
    title: locale === "ar" ? "التميز" : "Tamayoz",
    description: m.meta.defaultDescription,
  };
}

export default function HomePage() {
  return <LandingPage />;
}

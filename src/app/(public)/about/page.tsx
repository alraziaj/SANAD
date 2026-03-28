import { AboutPageBody } from "@/components/public/about-page-body";
import { dictionaries } from "@/i18n/dictionaries";
import { getLocaleFromCookies } from "@/i18n/get-locale";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocaleFromCookies();
  const m = dictionaries[locale];
  return {
    title: m.pages.about.title,
    description: m.pages.about.metaDescription,
  };
}

export default function AboutPage() {
  return <AboutPageBody />;
}

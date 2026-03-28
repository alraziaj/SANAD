import { ServicesPageBody } from "@/components/public/services-page-body";
import { dictionaries } from "@/i18n/dictionaries";
import { getLocaleFromCookies } from "@/i18n/get-locale";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocaleFromCookies();
  const m = dictionaries[locale];
  return {
    title: m.pages.services.title,
    description: m.pages.services.metaDescription,
  };
}

export default function ServicesPage() {
  return <ServicesPageBody />;
}

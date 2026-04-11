import { WebsiteOrderRequestForm } from "@/components/public/website-order-request-form";
import { dictionaries } from "@/i18n/dictionaries";
import { getLocaleFromCookies } from "@/i18n/get-locale";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocaleFromCookies();
  const m = dictionaries[locale];
  return {
    title: m.pages.orderRequest.title,
    description: m.pages.orderRequest.metaDescription,
  };
}

export default function OrderRequestPage() {
  return <WebsiteOrderRequestForm />;
}

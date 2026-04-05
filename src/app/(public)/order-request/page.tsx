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
  return (
    <div className="min-h-[calc(100vh-8rem)] bg-gray-100 py-6 md:py-8">
      <div className="mx-auto flex max-w-7xl justify-center px-4">
        <WebsiteOrderRequestForm />
      </div>
    </div>
  );
}

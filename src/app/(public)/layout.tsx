import { LocaleProvider } from "@/i18n/locale-context";
import type { Locale } from "@/i18n/types";
import { defaultLocale, locales } from "@/i18n/types";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { PublicRouteLoader } from "@/components/layout/public-route-loader";
import { cookies } from "next/headers";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const raw = cookieStore.get("locale")?.value;
  const locale: Locale =
    raw && locales.includes(raw as Locale) ? (raw as Locale) : defaultLocale;
  return (
    <LocaleProvider initialLocale={locale}>
      <PublicRouteLoader />
      <PublicNavbar />
      <main className="flex flex-1 flex-col">{children}</main>
      <PublicFooter />
    </LocaleProvider>
  );
}

import { cookies } from "next/headers";
import { defaultLocale, locales, type Locale } from "./types";

export async function getLocaleFromCookies(): Promise<Locale> {
  const store = await cookies();
  const raw = store.get("locale")?.value;
  return raw && locales.includes(raw as Locale) ? (raw as Locale) : defaultLocale;
}

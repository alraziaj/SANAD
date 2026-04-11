import { z } from "zod";

export function isGoogleMapsUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    const protocol = u.protocol.toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (host === "maps.app.goo.gl" || host === "goo.gl" || host === "g.co") return true;
    if (host === "www.google.com" || host === "google.com") {
      return u.pathname.startsWith("/maps");
    }
    if (host.startsWith("maps.google.")) return true;
    if (host.endsWith(".google.com") && u.pathname.includes("/maps")) return true;
    return false;
  } catch {
    return false;
  }
}

export const storeSchema = z.object({
  name: z.string().trim().min(1, "أدخل اسم المستودع.").max(120),
  country: z.string().trim().min(1, "اختر الدولة من القائمة المعتمدة."),
  city: z.string().trim().min(1, "أدخل المدينة."),
  googleMapsUrl: z
    .string()
    .trim()
    .min(1, "أدخل رابط خرائط Google.")
    .refine((s) => {
      try {
        new URL(s);
        return true;
      } catch {
        return false;
      }
    }, "أدخل رابطًا صالحًا (يبدأ بـ https://).")
    .refine(isGoogleMapsUrl, "يجب أن يكون الرابط من Google Maps (maps.google.com أو رابط قصير من goo.gl)."),
  notes: z.string().trim().optional(),
});

export type StoreFormInput = z.infer<typeof storeSchema>;

import type { Viewport } from "next";
import { PDF_BRAND_PRIMARY } from "@/frontend/constants/pdf-brand-colors";

/** نموذج الطلب كتطبيق ملء الشاشة — نفس ألوان هوية فواتير PDF (أزرق / أصفر). */
export const viewport: Viewport = {
  themeColor: PDF_BRAND_PRIMARY,
};

export default function OrderRequestLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[500] flex flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain bg-gradient-to-b from-[#214083] via-[#1a3468] to-[#152a52] text-white supports-[padding:max(0px)]:pt-[max(0.75rem,env(safe-area-inset-top)))] supports-[padding:max(0px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}

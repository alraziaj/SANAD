"use client";

import { useLocale } from "@/i18n/locale-context";
import { MessageCircle } from "lucide-react";
import Link from "next/link";

/** زر عائم يفتح صفحة نموذج الطلب الكاملة (تمرير الصفحة بدل نافذة مقطوعة). */
export function LandingOrderChatForm() {
  const { messages: m } = useLocale();
  const label = m.pages.orderRequest.heading;

  return (
    <div className="fixed bottom-6 start-6 z-50">
      <Link
        href="/order-request"
        className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-orange text-brand-dark shadow-lg ring-4 ring-white/90 transition-transform hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-orange/60"
        aria-label={label}
      >
        <MessageCircle className="h-8 w-8" strokeWidth={2.25} aria-hidden />
      </Link>
    </div>
  );
}

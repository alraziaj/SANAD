"use client";

import { ContactForm } from "@/components/public/contact-form";
import { useLocale } from "@/i18n/locale-context";

export function ContactPageBody() {
  const { messages: m, locale } = useLocale();
  const p = m.pages.contact;

  return (
    <div className="bg-gradient-to-b from-gray-50 to-white pb-16 pt-24">
      <div className="mx-auto max-w-3xl px-4">
        <h1 className="mb-4 text-center text-4xl font-bold text-brand-dark">{p.title}</h1>
        <div className="mx-auto mb-6 max-w-sm rounded-2xl border-2 border-brand-dark bg-brand-dark px-4 py-3 text-center text-sm font-bold text-white shadow-sm sm:mb-10 sm:max-w-none sm:p-6 sm:text-lg">
          <p className="mb-1 sm:mb-0 sm:inline">{p.intro}</p>
          <span dir="ltr" className="block text-xs font-semibold leading-relaxed sm:inline sm:text-lg">
            +966 538658447 / +973 33800854 / +973 33300736 / +201099644500
          </span>
        </div>
        <ContactForm key={locale} />
      </div>
    </div>
  );
}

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
        <p className="mb-10 text-center text-lg text-gray-700">
          {p.intro} <span dir="ltr">0090XXXXXXXXXX</span>
        </p>
        <ContactForm key={locale} />
      </div>
    </div>
  );
}

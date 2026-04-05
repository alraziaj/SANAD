"use client";

import { useLocale } from "@/i18n/locale-context";
import Link from "next/link";

export function ServicesPageBody() {
  const { messages: m } = useLocale();
  const p = m.pages.services;

  return (
    <div className="bg-gray-50 pb-16 pt-24">
      <div className="mx-auto max-w-5xl px-4">
        <h1 className="mb-4 text-center text-4xl font-bold text-brand-dark">{p.title}</h1>
        <p className="mx-auto mb-12 max-w-2xl text-center text-lg text-gray-700">{p.intro}</p>
        <div className="grid gap-6 sm:grid-cols-2">
          {p.items.map((s) => (
            <div
              key={s.title}
              className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <h2 className="mb-3 text-xl font-semibold text-brand-dark">{s.title}</h2>
              <p className="leading-relaxed text-gray-600">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 text-center">
          <Link
            href="/contact"
            className="inline-block rounded-xl bg-brand-orange px-8 py-3 font-semibold text-brand-dark transition-colors hover:bg-brand-orange-hover"
          >
            {p.cta}
          </Link>
        </div>
      </div>
    </div>
  );
}

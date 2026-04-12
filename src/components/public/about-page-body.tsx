"use client";

import { useLocale } from "@/i18n/locale-context";
import Link from "next/link";

export function AboutPageBody() {
  const { messages: m } = useLocale();
  const p = m.pages.about;

  return (
    <div className="bg-white pb-16 pt-24">
      <div className="mx-auto max-w-3xl px-4">
        <h1 className="mb-6 text-4xl font-bold text-brand-dark">{p.title}</h1>
        <p className="mb-4 text-lg leading-relaxed text-gray-700">{p.p1}</p>
        <p className="mb-4 text-lg leading-relaxed text-gray-700">{p.p2}</p>
        <div className="mt-10 flex flex-wrap gap-4">
          <Link
            href="/services"
            className="btn-crystal-pill btn-crystal-pill--blue px-6 py-3 font-semibold"
          >
            {p.services}
          </Link>
          <Link
            href="/contact"
            className="btn-crystal-pill btn-crystal-pill--outline-brand px-6 py-3 font-semibold"
          >
            {p.contact}
          </Link>
        </div>
      </div>
    </div>
  );
}

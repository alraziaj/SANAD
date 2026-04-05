"use client";

import { LanguageSwitcher } from "@/components/layout/language-switcher";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-1 items-center justify-center bg-gradient-to-br from-[#f5f5f5] to-white px-4 py-16">
      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher variant="solid" />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-gray-200/80 bg-white p-8 shadow-xl">{children}</div>
    </div>
  );
}

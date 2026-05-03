"use client";

import { Toaster } from "sonner";

/** إشعارات لوحة التحكم: أعلى يمين الشاشة (مناسب للواجهة العربية). */
export function DashboardToaster() {
  return (
    <Toaster
      position="top-center"
      richColors
      closeButton
      dir="rtl"
      style={{ zIndex: 2147483647 }}
      toastOptions={{
        classNames: {
          toast: "font-sans text-sm !max-w-[calc(100vw-2rem)]",
        },
      }}
    />
  );
}

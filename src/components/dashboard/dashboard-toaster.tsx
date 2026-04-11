"use client";

import { Toaster } from "sonner";

/** إشعارات لوحة التحكم: أعلى يمين الشاشة (مناسب للواجهة العربية). */
export function DashboardToaster() {
  return (
    <Toaster
      position="top-right"
      richColors
      closeButton
      dir="rtl"
      toastOptions={{
        classNames: {
          toast: "font-sans text-sm",
        },
      }}
    />
  );
}

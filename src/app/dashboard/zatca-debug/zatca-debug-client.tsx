"use client";

import { useState } from "react";
import { ZatcaWizardDialog } from "@/components/dashboard/zatca-wizard-dialog";

export function ZatcaDebugClient() {
  const [open, setOpen] = useState(true);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900">ZATCA Wizard — Debug Page</h1>
        <p className="mt-1 text-sm text-gray-600">
          صفحة معزولة لاختبار نافذة متطلبات هيئة الزكاة. اضغط الزر أدناه لفتحها.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800"
          >
            فتح نافذة ZATCA
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50"
          >
            إغلاق
          </button>
        </div>

        <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
          ⚠️ صفحة تصحيح فقط — تستخدم بيانات وهمية (demo) ولا تتصل بقاعدة البيانات.
          <br />
          البيانات الافتراضية: 4 فواتير مبيعات، 3 فواتير شراء، سندَيْ قبض. غيّر الفترة لـ من 2026-01-01 إلى 2026-04-30 لرؤية كل البيانات.
        </div>
      </div>

      <ZatcaWizardDialog
        open={open}
        onClose={() => setOpen(false)}
        availableCurrencies={["SAR", "USD", "EUR", "AED"]}
        demo
      />
    </div>
  );
}

"use client";

import { resetAllDashboardData } from "@/backend/actions/reset-dashboard-actions";
import {
  DASHBOARD_RESET_CONFIRMATION_PHRASE,
  normalizeDashboardResetPhrase,
} from "@/frontend/settings/dashboard-reset";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const EXPECTED_PHRASE_NORMALIZED = normalizeDashboardResetPhrase(DASHBOARD_RESET_CONFIRMATION_PHRASE);

type Props = {
  onResetSuccess: () => void;
};

export function SettingsResetSection({ onResetSuccess }: Props) {
  const router = useRouter();
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const matches = normalizeDashboardResetPhrase(phrase) === EXPECTED_PHRASE_NORMALIZED;

  async function handleReset() {
    if (!matches || busy) return;
    setMessage(null);
    setBusy(true);
    try {
      const r = await resetAllDashboardData(phrase);
      if (!r.success) {
        setMessage({ kind: "err", text: r.error });
        return;
      }
      setPhrase("");
      setMessage({ kind: "ok", text: "تم حذف بيانات لوحة التحكم وإعادة ضبط الإعدادات المرتبطة." });
      onResetSuccess();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="relative max-w-xl rounded-xl border border-red-200 bg-red-50/40 p-5 shadow-sm">
      {busy ? (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-[inherit] bg-white/90 px-4 text-center backdrop-blur-[2px]"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <Loader2 className="h-10 w-10 shrink-0 animate-spin text-red-600" strokeWidth={2.25} aria-hidden />
          <p className="text-sm font-semibold text-gray-900">جاري حذف البيانات…</p>
          <p className="max-w-xs text-xs text-gray-600">قد يستغرق الأمر بضع ثوانٍ، لا تغلق الصفحة.</p>
        </div>
      ) : null}

      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700">
          <AlertTriangle className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-red-950">إعادة ضبط لوحة التحكم</h2>
          <p className="mt-2 text-sm text-red-900/90">
            سيتم حذف <strong>كل</strong> الفواتير وعروض الأسعار والشحنات والرحلات والمركبات في النظام، و<strong>
              جميع العملاء
            </strong>{" "}
            بما فيهم من لديهم بيانات سابقة (بعد إزالة السجلات المرتبطة)، وإفراغ <strong>الدول المعتمدة</strong>{" "}
            وإعادة أرقام التسلسل إلى البداية. لا يمكن التراجع.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-red-200/80 bg-white/80 p-4">
        <p className="text-sm font-medium text-gray-900">
          للمتابعة، اكتب بالضبط (نسخاً ولصقاً أو يدوياً) العبارة التالية:
        </p>
        <p
          className="mt-2 select-all rounded-md bg-gray-100 px-3 py-2 font-mono text-sm text-gray-900"
          dir="rtl"
        >
          {DASHBOARD_RESET_CONFIRMATION_PHRASE}
        </p>
        <label className="mt-4 block text-sm font-medium text-gray-700" htmlFor="reset-confirm-input">
          تأكيد الكتابة
        </label>
        <input
          id="reset-confirm-input"
          type="text"
          value={phrase}
          disabled={busy}
          onChange={(e) => {
            setPhrase(e.target.value);
            setMessage(null);
          }}
          autoComplete="off"
          dir="rtl"
          className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:opacity-80"
          placeholder={DASHBOARD_RESET_CONFIRMATION_PHRASE}
        />
      </div>

      <div className="mt-5">
        <button
          type="button"
          disabled={!matches || busy}
          onClick={() => void handleReset()}
          aria-busy={busy}
          className={[
            "min-h-[48px] w-full rounded-lg border-2 px-5 py-3 text-sm font-bold shadow-md transition-[background-color,color,box-shadow,transform] sm:w-auto sm:min-w-[14rem]",
            "inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
            busy
              ? "cursor-wait border-red-800 bg-red-700 text-white focus-visible:ring-red-600"
              : matches
                ? "cursor-pointer border-red-800 bg-red-600 text-white hover:bg-red-700 active:scale-[0.99] focus-visible:ring-red-600"
                : "cursor-not-allowed border-stone-400 bg-stone-200 text-stone-900 hover:bg-stone-200 focus-visible:ring-stone-500",
          ].join(" ")}
        >
          {busy ? (
            <>
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-white" strokeWidth={2.5} aria-hidden />
              <span>جاري الحذف…</span>
            </>
          ) : (
            "حذف كل البيانات نهائياً"
          )}
        </button>
        {!matches && phrase.length > 0 ? (
          <p className="mt-2 text-xs text-amber-800">
            النص لا يطابق العبارة المطلوبة حرفياً. انسخ العبارة من المربع الرمادي أعلاه أو تحقق من المسافات.
          </p>
        ) : null}
      </div>

      {message ? (
        <p
          className={`mt-4 text-sm ${message.kind === "ok" ? "text-emerald-800" : "text-red-700"}`}
          role={message.kind === "err" ? "alert" : undefined}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}

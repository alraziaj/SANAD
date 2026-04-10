"use client";

import { rejectWebsiteOrderRequest } from "@/backend/actions/website-order-request-actions";
import type { WebsiteOrderRequest } from "@/generated/prisma/browser";
import { ClientType } from "@/generated/prisma/enums";
import { formatDate } from "@/frontend/format";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

const KIND_AR: Record<ClientType, string> = {
  [ClientType.COMPANY]: "شركة",
  [ClientType.INDIVIDUAL]: "شخص",
  [ClientType.GOVERNMENT]: "جهة حكومية",
  [ClientType.ORGANIZATION]: "مؤسسة",
};

type Props = {
  initial: WebsiteOrderRequest[];
  operatingCountries: string[];
};

export function OrdersRequestsClient({ initial, operatingCountries }: Props) {
  const router = useRouter();
  const allowed = useMemo(() => new Set(operatingCountries), [operatingCountries]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>("");

  const filtered = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return initial;
    return initial.filter((row) => row.fromCountry.trim() === c || row.toCountry.trim() === c);
  }, [countryFilter, initial]);

  if (filtered.length === 0) {
    return (
      <>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="text-sm font-medium text-gray-700">الدولة</label>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
          >
            <option value="">الكل</option>
            {operatingCountries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <p className="mt-6 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
          لا توجد طلبات جديدة في الانتظار.
        </p>
      </>
    );
  }

  async function onReject(id: string) {
    if (!window.confirm("رفض هذا الطلب؟ لن يظهر في قائمة الطلبات الجديدة.")) return;
    setBusyId(id);
    try {
      const r = await rejectWebsiteOrderRequest(id);
      if (!r.success) {
        alert(r.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium text-gray-700">الدولة</label>
        <select
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
        >
          <option value="">الكل</option>
          {operatingCountries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Mobile: cards. Desktop: table. */}
      <div className="mt-6 md:hidden">
        <div className="-mx-3 px-3">
          <div className="overflow-x-auto overscroll-x-contain touch-pan-x snap-x snap-mandatory">
            <div className="flex gap-3 pb-2">
            {filtered.map((row) => {
              const countriesOk =
                allowed.size > 0 &&
                allowed.has(row.fromCountry.trim()) &&
                allowed.has(row.toCountry.trim());
              const busy = busyId === row.id;
              const route = `${row.fromCity}, ${row.fromCountry} ← ${row.toCity}, ${row.toCountry}`;
              const dims = [
                row.weightKg != null ? `${row.weightKg} kg` : "—",
                row.pieceCount ?? "—",
                row.totalVolume ?? "—",
              ].join(" · ");
              return (
                <article
                  key={row.id}
                  className="w-[min(92vw,26rem)] shrink-0 snap-start select-none rounded-2xl border border-gray-200 bg-white p-4 shadow-sm touch-pan-x"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-gray-500">التاريخ</p>
                      <p className="text-sm font-semibold text-gray-900">{formatDate(row.createdAt)}</p>
                      <p className="mt-1 truncate text-base font-bold text-brand-dark">{row.fullName}</p>
                      <p className="mt-0.5 text-xs text-gray-600">{KIND_AR[row.clientKind]}</p>
                    </div>
                    <div className="shrink-0 text-xs text-gray-500" dir="ltr">
                      {row.whatsapp}
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-gray-50 px-3 py-2">
                    <p className="text-[11px] text-gray-500">الشحنة</p>
                    <p className="mt-0.5 line-clamp-3 text-sm text-gray-900">{row.cargoDescription}</p>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-xl bg-gray-50 px-3 py-2" dir="ltr" lang="en">
                      <p className="text-[11px] text-gray-500" dir="rtl" lang="ar">
                        وزن / قطع / حجم
                      </p>
                      <p className="font-semibold text-gray-900">{dims}</p>
                    </div>
                    <div className="rounded-xl bg-gray-50 px-3 py-2">
                      <p className="text-[11px] text-gray-500">استلام</p>
                      <p className="font-semibold text-gray-900">{formatDate(row.pickupDate)}</p>
                    </div>
                  </div>

                  <div className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-2">
                    <p className="text-[11px] text-gray-500">من ← إلى</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">{route}</p>
                    {!countriesOk && allowed.size > 0 ? (
                      <p className="mt-1 text-[11px] text-amber-700">⚠ الدول غير ضمن القائمة المعتمدة في الإعدادات</p>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {countriesOk ? (
                      <Link
                        href={`/dashboard/quotations?fromOrder=${encodeURIComponent(row.id)}`}
                        title="فتح عرض سعر جديد مع تعبئة مبدئية من الطلب"
                        className="inline-flex flex-1 items-center justify-center rounded-xl bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:bg-brand-accent"
                      >
                        قبول → عرض سعر
                      </Link>
                    ) : (
                      <span
                        title={
                          allowed.size === 0
                            ? "أضف دولاً معتمدة من الإعدادات أولاً"
                            : "دول الطلب يجب أن تكون ضمن القائمة المعتمدة في الإعدادات"
                        }
                        className="inline-flex flex-1 cursor-not-allowed items-center justify-center rounded-xl bg-gray-200 px-3 py-2 text-sm font-semibold text-gray-500"
                      >
                        قبول → عرض سعر
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onReject(row.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                      رفض
                    </button>
                  </div>
                </article>
              );
            })}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 hidden overflow-x-auto overscroll-x-contain touch-pan-x rounded-xl border border-gray-200 bg-white shadow-sm md:block">
        <table className="w-max min-w-[80rem] divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">التاريخ</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">الاسم</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">واتساب</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">البريد</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">النوع</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">الشحنة</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">وزن / قطع / حجم</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">استلام</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">من ← إلى</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">إجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {filtered.map((row) => {
            const countriesOk =
              allowed.size > 0 &&
              allowed.has(row.fromCountry.trim()) &&
              allowed.has(row.toCountry.trim());
            const busy = busyId === row.id;
            return (
              <tr key={row.id} className="align-top hover:bg-gray-50/80">
                <td className="whitespace-nowrap px-3 py-3 text-gray-600">{formatDate(row.createdAt)}</td>
                <td className="max-w-[8rem] px-3 py-3 font-medium text-gray-900">{row.fullName}</td>
                <td className="whitespace-nowrap px-3 py-3" dir="ltr">
                  {row.whatsapp}
                </td>
                <td className="max-w-[10rem] truncate px-3 py-3 text-gray-700" dir="ltr" title={row.email ?? ""}>
                  {row.email ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-gray-800">{KIND_AR[row.clientKind]}</td>
                <td className="max-w-xs px-3 py-3 text-gray-800">{row.cargoDescription}</td>
                <td className="whitespace-nowrap px-3 py-3 text-gray-700" dir="ltr">
                  {[row.weightKg != null ? `${row.weightKg} kg` : "—", row.pieceCount ?? "—", row.totalVolume ?? "—"].join(
                    " · ",
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-gray-700">{formatDate(row.pickupDate)}</td>
                <td className="max-w-[14rem] px-3 py-3 text-xs leading-snug text-gray-800">
                  {row.fromCity}, {row.fromCountry} ← {row.toCity}, {row.toCountry}
                  {!countriesOk && allowed.size > 0 ? (
                    <span className="mt-1 block text-amber-700">⚠ الدول غير ضمن القائمة المعتمدة في الإعدادات</span>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-3 py-3">
                  <div className="flex flex-col gap-1.5">
                    {countriesOk ? (
                      <Link
                        href={`/dashboard/quotations?fromOrder=${encodeURIComponent(row.id)}`}
                        title="فتح عرض سعر جديد مع تعبئة مبدئية من الطلب"
                        className="inline-flex items-center justify-center rounded-lg bg-brand-dark px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-accent"
                      >
                        قبول → عرض سعر
                      </Link>
                    ) : (
                      <span
                        title={
                          allowed.size === 0
                            ? "أضف دولاً معتمدة من الإعدادات أولاً"
                            : "دول الطلب يجب أن تكون ضمن القائمة المعتمدة في الإعدادات"
                        }
                        className="inline-flex cursor-not-allowed items-center justify-center rounded-lg bg-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-500"
                      >
                        قبول → عرض سعر
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onReject(row.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                      رفض
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}

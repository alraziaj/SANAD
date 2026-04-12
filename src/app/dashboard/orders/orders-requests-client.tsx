"use client";

import { rejectWebsiteOrderRequest } from "@/backend/actions/website-order-request-actions";
import type { WebsiteOrderRequest } from "@/generated/prisma/browser";
import { ClientType } from "@/generated/prisma/enums";
import {
  WEBSITE_ORDER_CARGO_CATEGORY_LABELS,
  type WebsiteOrderCargoCategoryKey,
} from "@/frontend/validations/website-order-request";
import {
  DashboardActionsMenu,
  type DashboardActionMenuItem,
} from "@/components/dashboard/dashboard-actions-menu";
import { formatDate } from "@/frontend/format";
import { ClipboardList, Images, Loader2, MessageCircle, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const KIND_AR: Record<ClientType, string> = {
  [ClientType.COMPANY]: "شركة",
  [ClientType.INDIVIDUAL]: "شخص",
  [ClientType.GOVERNMENT]: "جهة حكومية",
  [ClientType.ORGANIZATION]: "مؤسسة",
};

const SCOPE_BI: Record<string, string> = {
  LOCAL: "Local | محلي",
  INTERNATIONAL: "International | دولي",
};

function cargoCategoryLabel(key: string) {
  return WEBSITE_ORDER_CARGO_CATEGORY_LABELS[key as WebsiteOrderCargoCategoryKey] ?? key;
}

const actionIcon = "h-4 w-4 shrink-0 text-gray-600";

/** رابط واتساب للعميل (أرقام محلية سعودية شائعة + صيغة دولية). */
function whatsappChatUrl(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 10 && d.startsWith("05")) {
    d = `966${d.slice(1)}`;
  } else if (d.length === 9 && d.startsWith("5")) {
    d = `966${d}`;
  }
  if (d.length < 8) return null;
  return `https://wa.me/${d}`;
}

function orderRequestMenuItems(p: {
  countriesOk: boolean;
  busy: boolean;
  imageCount: number;
  onAcceptQuote: () => void;
  onMessage: () => void;
  onViewImages: () => void;
  onReject: () => void;
  whatsapp: string;
}): DashboardActionMenuItem[] {
  const wa = whatsappChatUrl(p.whatsapp);
  return [
    {
      id: "quote",
      label: "قبول ← عرض سعر",
      icon: <ClipboardList className={actionIcon} strokeWidth={2.25} aria-hidden />,
      onClick: p.onAcceptQuote,
      disabled: !p.countriesOk,
    },
    {
      id: "message",
      label: "مراسلة العميل",
      icon: <MessageCircle className={actionIcon} strokeWidth={2.25} aria-hidden />,
      onClick: p.onMessage,
      disabled: !wa,
    },
    {
      id: "images",
      label: p.imageCount > 0 ? `عرض الصور (${p.imageCount})` : "عرض الصور",
      icon: <Images className={actionIcon} strokeWidth={2.25} aria-hidden />,
      onClick: p.onViewImages,
      disabled: p.imageCount === 0,
    },
    {
      id: "reject",
      label: "رفض",
      icon: p.busy ? (
        <Loader2 className={`${actionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
      ) : (
        <XCircle className={actionIcon} strokeWidth={2.25} aria-hidden />
      ),
      onClick: p.onReject,
      disabled: p.busy,
      danger: true,
    },
  ];
}

type Props = {
  initial: WebsiteOrderRequest[];
  operatingCountries: string[];
};

export function OrdersRequestsClient({ initial, operatingCountries }: Props) {
  const router = useRouter();
  const allowed = useMemo(() => new Set(operatingCountries), [operatingCountries]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>("");
  const [imageViewer, setImageViewer] = useState<null | { orderId: string; keys: string[] }>(null);

  useEffect(() => {
    if (!imageViewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setImageViewer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [imageViewer]);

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
        <div className="space-y-3">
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
                  className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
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

                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-gray-50 px-2 py-1.5">
                      <p className="text-gray-500">Scope | النطاق</p>
                      <p className="font-medium text-gray-900">{SCOPE_BI[row.shipmentScope] ?? row.shipmentScope}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-2 py-1.5">
                      <p className="text-gray-500">Type | النوع</p>
                      <p className="font-medium text-gray-900 line-clamp-2">
                        {cargoCategoryLabel(row.cargoCategory)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-gray-50 px-3 py-2">
                    <p className="text-[11px] text-gray-500">Shipment | الشحنة</p>
                    <p className="mt-0.5 line-clamp-3 text-sm text-gray-900">{row.cargoDescription}</p>
                  </div>

                  {row.shipmentScope === "INTERNATIONAL" && (row.itemOrigin || row.declaredPrice) ? (
                    <div className="mt-2 rounded-xl border border-gray-100 bg-white px-3 py-2 text-xs">
                      <p className="text-[11px] text-gray-500">Origin / Price | المنشأ / القيمة</p>
                      <p className="mt-0.5 text-gray-800" dir="ltr">
                        {(row.itemOrigin ?? "").trim() || "—"}
                        {row.declaredPrice ? ` · ${row.declaredPrice}` : ""}
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-white px-3 py-2">
                    <p className="text-[11px] text-gray-500">الصور</p>
                    {row.imageStorageKeys.length === 0 ? (
                      <span className="text-sm text-gray-400">—</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setImageViewer({ orderId: row.id, keys: [...row.imageStorageKeys] })
                        }
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-dark hover:underline"
                      >
                        <Images className="h-4 w-4 shrink-0" aria-hidden />
                        {row.imageStorageKeys.length}
                      </button>
                    )}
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
                      <p className="font-semibold text-gray-900">
                        {row.pickupDate ? formatDate(row.pickupDate) : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-2">
                    <p className="text-[11px] text-gray-500">من ← إلى</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">{route}</p>
                    {!countriesOk && allowed.size > 0 ? (
                      <p className="mt-1 text-[11px] text-amber-700">⚠ الدول غير ضمن القائمة المعتمدة في الإعدادات</p>
                    ) : null}
                  </div>

                  <div className="mt-3 flex justify-end">
                    <DashboardActionsMenu
                      items={orderRequestMenuItems({
                        countriesOk,
                        busy,
                        imageCount: row.imageStorageKeys.length,
                        whatsapp: row.whatsapp,
                        onAcceptQuote: () =>
                          router.push(
                            `/dashboard/quotations?fromOrder=${encodeURIComponent(row.id)}`,
                          ),
                        onMessage: () => {
                          const u = whatsappChatUrl(row.whatsapp);
                          if (u) window.open(u, "_blank", "noopener,noreferrer");
                        },
                        onViewImages: () =>
                          setImageViewer({ orderId: row.id, keys: [...row.imageStorageKeys] }),
                        onReject: () => void onReject(row.id),
                      })}
                    />
                  </div>
                </article>
              );
            })}
        </div>
      </div>

      <div className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">التاريخ</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">الاسم</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">واتساب</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">البريد</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">النوع</th>
            <th className="px-2 py-3 text-start font-semibold text-gray-700">Scope</th>
            <th className="px-2 py-3 text-start font-semibold text-gray-700">Category</th>
            <th className="px-3 py-3 text-start font-semibold text-gray-700">الشحنة</th>
            <th className="w-[5.5rem] px-2 py-3 text-center font-semibold text-gray-700">الصور</th>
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
                <td className="max-w-[6rem] px-2 py-3 text-[11px] leading-tight text-gray-800">
                  {SCOPE_BI[row.shipmentScope] ?? row.shipmentScope}
                </td>
                <td className="max-w-[8rem] px-2 py-3 text-[11px] leading-tight text-gray-800">
                  {cargoCategoryLabel(row.cargoCategory)}
                </td>
                <td className="max-w-xs px-3 py-3 text-gray-800">
                  <div className="line-clamp-2">{row.cargoDescription}</div>
                  {row.shipmentScope === "INTERNATIONAL" && (row.itemOrigin || row.declaredPrice) ? (
                    <div className="mt-1 text-[11px] text-gray-500" dir="ltr">
                      {(row.itemOrigin ?? "").trim() || "—"}
                      {row.declaredPrice ? ` · ${row.declaredPrice}` : ""}
                    </div>
                  ) : null}
                </td>
                <td className="px-2 py-3 text-center align-middle">
                  {row.imageStorageKeys.length === 0 ? (
                    <span className="text-gray-400">—</span>
                  ) : (
                    <button
                      type="button"
                      title="عرض الصور المرفقة"
                      onClick={() =>
                        setImageViewer({ orderId: row.id, keys: [...row.imageStorageKeys] })
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-gray-100 px-2 py-1 text-xs font-semibold text-brand-dark ring-1 ring-gray-200/80 hover:bg-gray-200"
                    >
                      <Images className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {row.imageStorageKeys.length}
                    </button>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-gray-700" dir="ltr">
                  {[row.weightKg != null ? `${row.weightKg} kg` : "—", row.pieceCount ?? "—", row.totalVolume ?? "—"].join(
                    " · ",
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-gray-700">
                  {row.pickupDate ? formatDate(row.pickupDate) : "—"}
                </td>
                <td className="max-w-[14rem] px-3 py-3 text-xs leading-snug text-gray-800">
                  {row.fromCity}, {row.fromCountry} ← {row.toCity}, {row.toCountry}
                  {!countriesOk && allowed.size > 0 ? (
                    <span className="mt-1 block text-amber-700">⚠ الدول غير ضمن القائمة المعتمدة في الإعدادات</span>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-2 py-3">
                  <DashboardActionsMenu
                    items={orderRequestMenuItems({
                      countriesOk,
                      busy,
                      imageCount: row.imageStorageKeys.length,
                      whatsapp: row.whatsapp,
                      onAcceptQuote: () =>
                        router.push(
                          `/dashboard/quotations?fromOrder=${encodeURIComponent(row.id)}`,
                        ),
                      onMessage: () => {
                        const u = whatsappChatUrl(row.whatsapp);
                        if (u) window.open(u, "_blank", "noopener,noreferrer");
                      },
                      onViewImages: () =>
                        setImageViewer({ orderId: row.id, keys: [...row.imageStorageKeys] }),
                      onReject: () => void onReject(row.id),
                    })}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>

      {imageViewer ? (
        <div
          className="fixed inset-0 z-[220] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="صور الطلب"
          onClick={() => setImageViewer(null)}
        >
          <div
            className="flex max-h-[min(90vh,48rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
              <p className="text-sm font-semibold text-gray-900">صور الطلب</p>
              <button
                type="button"
                onClick={() => setImageViewer(null)}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
              >
                إغلاق
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="flex flex-col gap-4">
                {imageViewer.keys.map((key) => (
                  <img
                    key={key}
                    src={`/api/dashboard/website-order-requests/${encodeURIComponent(imageViewer.orderId)}/image?key=${encodeURIComponent(key)}`}
                    alt=""
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 object-contain"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

"use client";

import { assignInvoiceToTrip } from "@/backend/actions/invoice-actions";
import { createShipmentTrip } from "@/backend/actions/shipment-trip-actions";
import type { Client, Invoice, ShipmentTrip, Vehicle } from "@/generated/prisma/browser";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { formatDate } from "@/frontend/format";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus, Truck, X } from "lucide-react";

export type InvoiceLogisticsRow = Invoice & {
  client: Client;
  trip: (ShipmentTrip & { vehicle: Vehicle }) | null;
};

export type TripListRow = ShipmentTrip & {
  vehicle: Vehicle;
  _count: { shipments: number; invoices: number };
};

type Props = {
  initialInvoices: InvoiceLogisticsRow[];
  initialTrips: TripListRow[];
  initialVehicles: Vehicle[];
  operatingCountries: string[];
};

function parseVehicleCountries(json: unknown): string[] {
  if (!Array.isArray(json)) return [];
  return json.filter((x): x is string => typeof x === "string");
}

/** حالة الدفع للعرض في جدول اللوجستيات (ثلاث حالات فقط). */
function invoicePaymentStatusAr(status: string): string {
  if (status === InvoiceStatus.PAID) return "مدفوع";
  if (status === InvoiceStatus.PARTIALLY_PAID) return "مدفوع جزئيا";
  return "غير مدفوع";
}

/** يطابق الخادم: دولة المنطلق والوجهة فقط (بدون مدن). */
function tripRouteMatchesInvoice(
  trip: { fromCountry: string; toCountry: string },
  inv: { fromCountry: string; toCountry: string },
): boolean {
  return trip.fromCountry === inv.fromCountry && trip.toCountry === inv.toCountry;
}

function formatTripRouteSegment(country: string, city: string | null | undefined): string {
  const c = city?.trim();
  return c ? `${country} · ${c}` : country;
}

/** صيغة عربية: من المصدر إلى الوجهة (بدل السهم). */
function formatRouteFromToPhrase(
  fromCountry: string,
  fromCity: string | null | undefined,
  toCountry: string,
  toCity: string | null | undefined,
): string {
  const from = formatTripRouteSegment(fromCountry || "—", fromCity);
  const to = formatTripRouteSegment(toCountry || "—", toCity);
  return `من ${from} إلى ${to}`;
}

/** تسمية خيار الرحلة في القائمة: الناقل + المسار + الرقم والتاريخ. */
function formatTripSelectLabel(t: TripListRow): string {
  const route = formatRouteFromToPhrase(t.fromCountry, t.fromCity, t.toCountry, t.toCity);
  return `${t.vehicle.driverName} — ${route} — ${t.tripNumber} (${formatDate(t.tripDate)})`;
}

function formatVehicleSelectLabel(v: Vehicle): string {
  const countries = parseVehicleCountries(v.countries);
  const cov = countries.length ? countries.join("، ") : "—";
  return `${v.driverName} — ${v.vehicleType} (${v.plate}) — يغطي: ${cov}`;
}

function tripOptionsForInvoice(trips: TripListRow[], inv: InvoiceLogisticsRow): TripListRow[] {
  const matching = trips.filter((t) => tripRouteMatchesInvoice(t, inv));
  if (inv.tripId) {
    const cur = trips.find((x) => x.id === inv.tripId);
    if (cur && !matching.some((m) => m.id === cur.id)) {
      return [cur, ...matching];
    }
  }
  return matching;
}

export function ShipmentsPageClient({
  initialInvoices,
  initialTrips,
  initialVehicles,
  operatingCountries,
}: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [assigningInvoiceId, setAssigningInvoiceId] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>("");

  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [fromCountry, setFromCountry] = useState("");
  const [fromCity, setFromCity] = useState("");
  const [toCountry, setToCountry] = useState("");
  const [toCity, setToCity] = useState("");
  const [tripDate, setTripDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vehicleId, setVehicleId] = useState("");
  const [tripNotes, setTripNotes] = useState("");
  const [creatingTrip, setCreatingTrip] = useState(false);

  const eligibleVehicles = useMemo(() => {
    if (!fromCountry || !toCountry) return [];
    return initialVehicles.filter((v) => {
      const c = parseVehicleCountries(v.countries);
      return c.includes(fromCountry) && c.includes(toCountry);
    });
  }, [initialVehicles, fromCountry, toCountry]);

  const filteredInvoices = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return initialInvoices;
    return initialInvoices.filter(
      (inv) => (inv.fromCountry ?? "").trim() === c || (inv.toCountry ?? "").trim() === c,
    );
  }, [countryFilter, initialInvoices]);

  const filteredTrips = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return initialTrips;
    return initialTrips.filter((t) => t.fromCountry.trim() === c || t.toCountry.trim() === c);
  }, [countryFilter, initialTrips]);

  function openTripModal() {
    setMsg(null);
    setFromCountry("");
    setFromCity("");
    setToCountry("");
    setToCity("");
    setTripDate(new Date().toISOString().slice(0, 10));
    setVehicleId("");
    setTripNotes("");
    setTripModalOpen(true);
  }

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setCreatingTrip(true);
    setMsg(null);
    try {
      const r = await createShipmentTrip({
        fromCountry,
        fromCity,
        toCountry,
        toCity,
        tripDate,
        vehicleId,
        notes: tripNotes.trim() || null,
      });
      if (!r.success) {
        setMsg({ kind: "err", text: r.error });
        return;
      }
      setMsg({ kind: "ok", text: "تم إنشاء رحلة الشحن." });
      setTripModalOpen(false);
      router.refresh();
    } finally {
      setCreatingTrip(false);
    }
  }

  async function handleAssignInvoice(invoiceId: string, tripId: string) {
    setAssigningInvoiceId(invoiceId);
    setMsg(null);
    try {
      const r = await assignInvoiceToTrip({ invoiceId, tripId: tripId === "" ? null : tripId });
      if (!r.success) {
        setMsg({ kind: "err", text: r.error });
        return;
      }
      router.refresh();
    } finally {
      setAssigningInvoiceId(null);
    }
  }

  return (
    <div dir="rtl" lang="ar" className="flex min-h-[70vh] flex-col gap-0">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark">الشحنات</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openTripModal}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent"
            >
              <Plus className="h-4 w-4" aria-hidden />
              إضافة رحلة شحن
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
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
      </div>

      {/* فواتير + تعيين رحلة */}
      <section className="mt-6 flex min-h-0 flex-1 flex-col border-b border-gray-200 pb-6">
        <h2 className="text-base font-semibold text-brand-dark">الفواتير وتعيين الرحلة</h2>
        {/* Mobile: cards. Desktop: table. */}
        <div className="mt-3 md:hidden">
          {filteredInvoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
              لا توجد فواتير.
            </div>
          ) : (
            <div className="-mx-3 px-3">
              <div className="overflow-x-auto overscroll-x-contain touch-pan-x snap-x snap-mandatory">
                <div className="flex gap-3 pb-2">
                {filteredInvoices.map((inv) => {
                  const options = tripOptionsForInvoice(filteredTrips, inv);
                  const routeReady = Boolean(inv.fromCountry?.trim() && inv.toCountry?.trim());
                  const assignedTrip: TripListRow | undefined =
                    inv.trip
                      ? { ...inv.trip, _count: { shipments: 0, invoices: 0 } }
                      : (inv.tripId ? filteredTrips.find((x) => x.id === inv.tripId) : undefined);
                  const selectTitle =
                    assignedTrip != null
                      ? formatTripSelectLabel(assignedTrip)
                      : !routeReady
                        ? "حدد دولة المنطلق والوجهة في الفاتورة أولاً"
                        : "اختر رحلة — التفاصيل الكاملة تظهر في القائمة";
                  return (
                    <article
                      key={inv.id}
                      className="w-[min(92vw,26rem)] shrink-0 snap-start select-none rounded-2xl border border-gray-200 bg-white p-4 shadow-sm touch-pan-x"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500">رقم الفاتورة</p>
                          <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                            {inv.invoiceNumber}
                          </p>
                          <p className="mt-1 truncate text-sm text-gray-800">{inv.client.name}</p>
                        </div>
                        <span className="inline-flex shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800">
                          {invoicePaymentStatusAr(inv.status)}
                        </span>
                      </div>

                      <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                        <p className="text-[11px] text-gray-500">المسار</p>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">
                          {formatRouteFromToPhrase(inv.fromCountry, inv.fromCity, inv.toCountry, inv.toCity)}
                        </p>
                        {!routeReady ? (
                          <p className="mt-1 text-[11px] text-amber-800">أكمل مسار الفاتورة في تعديل الفاتورة.</p>
                        ) : null}
                      </div>

                      <div className="mt-3">
                        <label className="block text-[11px] font-medium text-gray-600">تعيين رحلة</label>
                        <div className="relative mt-1">
                          <select
                            aria-label="تعيين رحلة"
                            title={selectTitle}
                            value={inv.tripId ?? ""}
                            disabled={assigningInvoiceId === inv.id || !routeReady}
                            onChange={(e) => void handleAssignInvoice(inv.id, e.target.value)}
                            className="h-11 w-full appearance-none rounded-xl border border-gray-300 bg-white px-3 pe-10 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:bg-gray-100 disabled:text-gray-500"
                          >
                            <option value="">بدون رحلة</option>
                            {options.map((t) => (
                              <option key={t.id} value={t.id}>
                                {formatTripSelectLabel(t)}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
                        </div>
                        {routeReady && options.length === 0 && !inv.tripId ? (
                          <p className="mt-1 text-[11px] text-gray-500">
                            لا رحلة بنفس دولة المنطلق والوجهة — أنشئ رحلة من «إضافة رحلة شحن».
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-3 rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">انطلاق الرحلة</p>
                        <p className="font-semibold text-gray-900" dir="ltr" lang="en">
                          {assignedTrip ? formatDate(assignedTrip.tripDate) : "—"}
                        </p>
                      </div>
                    </article>
                  );
                })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 hidden max-h-[min(28rem,55vh)] overflow-x-auto overflow-y-auto overscroll-x-contain touch-pan-x rounded-xl border border-gray-200 bg-white shadow-sm md:block">
          <table className="w-max min-w-[70rem] divide-y divide-gray-200 text-sm">
            <thead className="sticky top-0 z-[1] bg-gray-50 shadow-sm">
              <tr>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">رقم الفاتورة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">العميل</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">من المصدر إلى الوجهة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">حالة الدفع</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">تعيين رحلة</th>
                <th className="whitespace-nowrap px-3 py-2 text-start font-semibold text-gray-700">انطلاق الرحلة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-gray-500">
                    لا توجد فواتير.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const options = tripOptionsForInvoice(filteredTrips, inv);
                  const routeReady = Boolean(inv.fromCountry?.trim() && inv.toCountry?.trim());
                  const assignedTrip: TripListRow | undefined =
                    inv.trip
                      ? { ...inv.trip, _count: { shipments: 0, invoices: 0 } }
                      : (inv.tripId ? filteredTrips.find((x) => x.id === inv.tripId) : undefined);
                  const selectTitle =
                    assignedTrip != null
                      ? formatTripSelectLabel(assignedTrip)
                      : !routeReady
                        ? "حدد دولة المنطلق والوجهة في الفاتورة أولاً"
                        : "اختر رحلة — التفاصيل الكاملة تظهر في القائمة";
                  return (
                    <tr key={inv.id} className="hover:bg-gray-50/80">
                      <td className="px-3 py-2 font-medium text-brand-dark" dir="ltr" lang="en">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-3 py-2 text-gray-900">{inv.client.name}</td>
                      <td className="max-w-[20rem] px-3 py-2 text-xs text-gray-600">
                        {formatRouteFromToPhrase(inv.fromCountry, inv.fromCity, inv.toCountry, inv.toCity)}
                      </td>
                      <td className="px-3 py-2 text-xs font-medium text-gray-800">
                        {invoicePaymentStatusAr(inv.status)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="relative w-full max-w-[12rem] min-w-[8rem]">
                          {/*
                            Select أولاً (أسفل): نص القيمة المختارة شفاف حتى لا يظهر مع الطبقة الظاهرة.
                            الطبقة الظاهرة فوق (pointer-events-none): رقم الرحلة فقط أو «بدون رحلة» مرة واحدة.
                          */}
                          <select
                            aria-label="تعيين رحلة"
                            title={selectTitle}
                            value={inv.tripId ?? ""}
                            disabled={assigningInvoiceId === inv.id || !routeReady}
                            onChange={(e) => void handleAssignInvoice(inv.id, e.target.value)}
                            className="absolute inset-0 z-10 h-full min-h-[2.25rem] w-full cursor-pointer appearance-none bg-transparent text-transparent caret-transparent disabled:cursor-not-allowed"
                          >
                            <option value="" className="text-gray-900">
                              بدون رحلة
                            </option>
                            {options.map((t) => (
                              <option key={t.id} value={t.id} className="text-gray-900">
                                {formatTripSelectLabel(t)}
                              </option>
                            ))}
                          </select>
                          <div
                            className={`pointer-events-none relative z-20 flex min-h-[2.25rem] items-center truncate rounded-lg border px-2 py-1.5 pe-8 text-sm shadow-sm ${
                              assigningInvoiceId === inv.id || !routeReady
                                ? "border-gray-200 bg-gray-100 text-gray-500"
                                : "border-gray-300 bg-white text-gray-900"
                            }`}
                            dir="ltr"
                          >
                            {assigningInvoiceId === inv.id ? (
                              <span className="text-gray-400">…</span>
                            ) : inv.tripId ? (
                              assignedTrip ? (
                                <span className="truncate font-medium text-brand-dark">
                                  {assignedTrip.tripNumber}
                                </span>
                              ) : (
                                <span className="text-amber-700" title="الرحلة غير ظاهرة في القائمة">
                                  —
                                </span>
                              )
                            ) : (
                              <span className="truncate text-gray-500">بدون رحلة</span>
                            )}
                            <ChevronDown
                              className="pointer-events-none absolute end-2 top-1/2 h-4 w-4 shrink-0 -translate-y-1/2 text-gray-500"
                              aria-hidden
                            />
                          </div>
                        </div>
                        {!routeReady ? (
                          <p className="mt-1 text-[11px] text-amber-800">أكمل مسار الفاتورة في تعديل الفاتورة.</p>
                        ) : options.length === 0 && !inv.tripId ? (
                          <p className="mt-1 text-[11px] text-gray-500">
                            لا رحلة بنفس دولة المنطلق والوجهة — أنشئ رحلة من «إضافة رحلة شحن».
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-sm text-gray-700" dir="ltr">
                        {assignedTrip ? formatDate(assignedTrip.tripDate) : "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* رحلات الشحن */}
      <section className="mt-6 flex flex-1 flex-col gap-4 pb-10">
        <h2 className="text-base font-semibold text-brand-dark">رحلات الشحن</h2>
        <div className="md:hidden">
          {filteredTrips.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
              لا توجد رحلات بعد. استخدم «إضافة رحلة شحن».
            </div>
          ) : (
            <div className="-mx-3 px-3">
              <div className="overflow-x-auto overscroll-x-contain touch-pan-x snap-x snap-mandatory">
                <div className="flex gap-3 pb-2">
                {filteredTrips.map((t) => (
                  <article
                    key={t.id}
                    className="w-[min(92vw,26rem)] shrink-0 snap-start select-none rounded-2xl border border-gray-200 bg-white p-4 shadow-sm touch-pan-x"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">رقم الرحلة</p>
                        <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                          {t.tripNumber}
                        </p>
                        <p className="mt-1 text-sm text-gray-800">{t.vehicle.driverName}</p>
                        <p className="text-xs text-gray-500" dir="ltr" lang="en">
                          {t.vehicle.plate}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800">
                        {t._count.invoices}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">من</p>
                        <p className="font-semibold text-gray-900">{formatTripRouteSegment(t.fromCountry, t.fromCity)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">إلى</p>
                        <p className="font-semibold text-gray-900">{formatTripRouteSegment(t.toCountry, t.toCity)}</p>
                      </div>
                    </div>
                    <div className="mt-2 rounded-xl bg-gray-50 px-3 py-2">
                      <p className="text-[11px] text-gray-500">التاريخ</p>
                      <p className="font-semibold text-gray-900">{formatDate(t.tripDate)}</p>
                    </div>
                  </article>
                ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="hidden overflow-x-auto overscroll-x-contain touch-pan-x rounded-xl border border-gray-200 bg-white shadow-sm md:block">
          <table className="w-max min-w-[52rem] divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">رقم الرحلة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">من</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">إلى</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">التاريخ</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">الناقل</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700" title="الفواتير المعيّنة للرحلة">
                  شحنات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-gray-500">
                    لا توجد رحلات بعد. استخدم «إضافة رحلة شحن».
                  </td>
                </tr>
              ) : (
                filteredTrips.map((t) => (
                  <tr key={t.id} className="align-top hover:bg-gray-50/80">
                    <td className="px-3 py-2 font-medium text-brand-dark" dir="ltr">
                      {t.tripNumber}
                    </td>
                    <td className="px-3 py-2 text-gray-800">
                      {formatTripRouteSegment(t.fromCountry, t.fromCity)}
                    </td>
                    <td className="px-3 py-2 text-gray-800">
                      {formatTripRouteSegment(t.toCountry, t.toCity)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{formatDate(t.tripDate)}</td>
                    <td className="px-3 py-2 text-gray-800">
                      <div className="font-medium">{t.vehicle.driverName}</div>
                      <div className="text-xs text-gray-500">{t.vehicle.plate}</div>
                    </td>
                    <td className="px-3 py-2 text-gray-600">{t._count.invoices}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {msg ? (
          <p
            className={`text-sm ${msg.kind === "ok" ? "text-emerald-700" : "text-red-600"}`}
            role={msg.kind === "err" ? "alert" : undefined}
          >
            {msg.text}
          </p>
        ) : null}
      </section>

      {/* مودال: إضافة رحلة */}
      {tripModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="إغلاق"
            onClick={() => setTripModalOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-brand-dark/10 p-2 text-brand-dark">
                  <Truck className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-brand-dark">إضافة رحلة شحن</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTripModalOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateTrip(e)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700">من — الدولة</label>
                  <select
                    required
                    value={fromCountry}
                    onChange={(e) => {
                      setFromCountry(e.target.value);
                      setVehicleId("");
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="">— اختر —</option>
                    {operatingCountries.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">من — المدينة (اختياري)</label>
                  <input
                    value={fromCity}
                    onChange={(e) => setFromCity(e.target.value)}
                    placeholder="يمكن تركها فارغة"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">إلى — الدولة</label>
                  <select
                    required
                    value={toCountry}
                    onChange={(e) => {
                      setToCountry(e.target.value);
                      setVehicleId("");
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="">— اختر —</option>
                    {operatingCountries.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">إلى — المدينة (اختياري)</label>
                  <input
                    value={toCity}
                    onChange={(e) => setToCity(e.target.value)}
                    placeholder="يمكن تركها فارغة"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700">تاريخ الرحلة</label>
                  <input
                    required
                    type="date"
                    value={tripDate}
                    onChange={(e) => setTripDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">المركبة / الناقل</label>
                  <select
                    required
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    disabled={!fromCountry || !toCountry || eligibleVehicles.length === 0}
                  >
                    <option value="">
                      {!fromCountry || !toCountry
                        ? "اختر دولة المنطلق والوجهة أولاً"
                        : eligibleVehicles.length === 0
                          ? "لا مركبة تغطي هذين البلدين"
                          : "— اختر مركبة —"}
                    </option>
                    {eligibleVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {formatVehicleSelectLabel(v)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">ملاحظات (اختياري)</label>
                <input
                  value={tripNotes}
                  onChange={(e) => setTripNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setTripModalOpen(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={creatingTrip || eligibleVehicles.length === 0}
                  className="rounded-lg bg-brand-dark px-5 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                >
                  {creatingTrip ? "جاري الإنشاء…" : "إنشاء الرحلة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

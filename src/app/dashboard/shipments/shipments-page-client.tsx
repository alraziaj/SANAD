"use client";

import { assignInvoiceToTrip, updateInvoiceLogisticsRoute } from "@/backend/actions/invoice-actions";
import { assignInvoiceToStore } from "@/backend/actions/store-actions";
import {
  continueInvoiceShipment,
  createShipmentTrip,
  updateShipmentTripStatus,
} from "@/backend/actions/shipment-trip-actions";
import type { Client, Invoice, ShipmentTrip, Vehicle } from "@/generated/prisma/browser";
import { InvoiceStatus, ShipmentTripStatus } from "@/generated/prisma/enums";
import { formatDate, formatDateTime } from "@/frontend/format";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import {
  Ban,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CornerDownRight,
  MapPin,
  Plus,
  Truck,
  Warehouse,
  X,
} from "lucide-react";

function tripEncodeWarehouse(id: string) {
  return `w:${id}`;
}
function tripEncodeCountry(country: string) {
  return `c:${country}`;
}

function tripParseSel(sel: string): { kind: "warehouse"; id: string } | { kind: "country"; country: string } | null {
  if (!sel) return null;
  if (sel.startsWith("w:")) return { kind: "warehouse", id: sel.slice(2) };
  if (sel.startsWith("c:")) return { kind: "country", country: sel.slice(2) };
  return null;
}

export type InvoiceLogisticsRow = Invoice & {
  client: Client;
  trip: (ShipmentTrip & { vehicle: Vehicle }) | null;
};

export type TripListRow = ShipmentTrip & {
  vehicle: Vehicle;
  _count: { shipments: number; invoices: number };
};

type WarehouseOption = { id: string; name: string; country: string; city: string };

function endpointSelFromCountryCity(
  country: string,
  city: string | null | undefined,
  ws: WarehouseOption[],
): string {
  const c = (country ?? "").trim();
  if (!c) return "";
  const ct = (city ?? "").trim();
  const w = ws.find((x) => x.country.trim() === c && (x.city ?? "").trim() === ct);
  if (w) return tripEncodeWarehouse(w.id);
  return tripEncodeCountry(c);
}

type Props = {
  initialInvoices: InvoiceLogisticsRow[];
  initialTrips: TripListRow[];
  initialVehicles: Vehicle[];
  operatingCountries: string[];
  /** مستودعات ضمن الدول المعتمدة — لتعبئة من/إلى الرحلة */
  warehouses: WarehouseOption[];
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
  const assignable = (s: string) => s === ShipmentTripStatus.SCHEDULED || s === ShipmentTripStatus.POSTPONED;
  const matching = trips.filter((t) => tripRouteMatchesInvoice(t, inv) && assignable(t.status));
  if (inv.tripId) {
    const cur = trips.find((x) => x.id === inv.tripId);
    if (cur && !matching.some((m) => m.id === cur.id)) {
      return [cur, ...matching];
    }
  }
  return matching;
}

function localDateYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** فلتر واجهة الشحنات: قادمة، اليوم، وصلت، ملغية (القيمة الفارغة = الكل). */
function matchesTripSegmentFilter(
  t: { status: string; tripDate: Date },
  segment: string,
): boolean {
  if (!segment) return true;
  const ymd = localDateYmd(new Date(t.tripDate));
  const todayYmd = localDateYmd(new Date());
  const activeForDate =
    t.status === ShipmentTripStatus.SCHEDULED || t.status === ShipmentTripStatus.POSTPONED;
  switch (segment) {
    case "upcoming":
      return activeForDate && ymd > todayYmd;
    case "today":
      return activeForDate && ymd === todayYmd;
    case "arrived":
      return t.status === ShipmentTripStatus.ARRIVED;
    case "cancelled":
      return t.status === ShipmentTripStatus.CANCELLED;
    default:
      return true;
  }
}

function tripStatusLabelAr(status: string): string {
  switch (status) {
    case ShipmentTripStatus.SCHEDULED:
      return "مجدولة";
    case ShipmentTripStatus.ARRIVED:
      return "وصلت";
    case ShipmentTripStatus.CANCELLED:
      return "ملغية";
    case ShipmentTripStatus.POSTPONED:
      return "تأجلت";
    default:
      return status;
  }
}

function tripStatusBadgeClass(status: string): string {
  switch (status) {
    case ShipmentTripStatus.ARRIVED:
      return "bg-emerald-100 text-emerald-900";
    case ShipmentTripStatus.CANCELLED:
      return "bg-red-100 text-red-900";
    case ShipmentTripStatus.POSTPONED:
      return "bg-amber-100 text-amber-900";
    default:
      return "bg-slate-100 text-slate-800";
  }
}

/** ملاحظات تلقائية من السجل + ملاحظة المستخدم (notes) إن وُجدت. */
function tripTableNotesAr(t: TripListRow): string {
  const lines: string[] = [];
  if (t.previousTripDateBeforePostpone && t.lastPostponedAt) {
    lines.push(
      `تأجيل: كان الموعد السابق ${formatDateTime(t.previousTripDateBeforePostpone)} (وقت تسجيل التأجيل: ${formatDateTime(t.lastPostponedAt)}).`,
    );
  } else if (t.previousTripDateBeforePostpone) {
    lines.push(`تأجيل: كان الموعد السابق ${formatDateTime(t.previousTripDateBeforePostpone)}.`);
  }
  if (t.arrivedAt) {
    lines.push(`تم الوصول بتاريخ ووقت ${formatDateTime(t.arrivedAt)}.`);
  }
  if (t.cancelledAt) {
    lines.push(`تم الإلغاء بتاريخ ووقت ${formatDateTime(t.cancelledAt)}.`);
  }
  const user = t.notes?.trim();
  if (user) {
    lines.push(user);
  }
  if (lines.length === 0) return "—";
  return lines.join("\n");
}

function logisticsLegStatusAr(
  inv: InvoiceLogisticsRow,
  trips: TripListRow[],
): { label: string; className: string } {
  const assigned =
    inv.trip != null ? inv.trip : inv.tripId ? trips.find((x) => x.id === inv.tripId) : undefined;
  if (!assigned) {
    return { label: "بدون رحلة", className: "bg-slate-100 text-slate-800 ring-slate-200/80" };
  }
  switch (assigned.status) {
    case ShipmentTripStatus.ARRIVED:
      return { label: "وصلت", className: "bg-emerald-100 text-emerald-900 ring-emerald-200/80" };
    case ShipmentTripStatus.CANCELLED:
      return { label: "ملغية", className: "bg-red-100 text-red-900 ring-red-200/80" };
    case ShipmentTripStatus.POSTPONED:
      return { label: "مؤجلة", className: "bg-amber-100 text-amber-900 ring-amber-200/80" };
    default:
      return { label: "قيد الشحن", className: "bg-sky-100 text-sky-900 ring-sky-200/80" };
  }
}

export function ShipmentsPageClient({
  initialInvoices,
  initialTrips,
  initialVehicles,
  operatingCountries,
  warehouses,
}: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [assigningInvoiceId, setAssigningInvoiceId] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>("");
  /** الكل = فارغ */
  const [tripSegmentFilter, setTripSegmentFilter] = useState<string>("");
  /** الكل = فارغ؛ مشحونة = مع رحلة، غير مشحونة = بدون رحلة */
  const [invoiceShippedFilter, setInvoiceShippedFilter] = useState<string>("");
  /** الكل = فارغ (كلا الجدولين)؛ invoices | trips */
  const [tablesViewFilter, setTablesViewFilter] = useState<string>("");

  const [tripModalOpen, setTripModalOpen] = useState(false);
  /** فارغ | معرّف مستودع | يدوي */
  const [fromSel, setFromSel] = useState("");
  const [toSel, setToSel] = useState("");
  const [fromCountry, setFromCountry] = useState("");
  const [fromCity, setFromCity] = useState("");
  const [toCountry, setToCountry] = useState("");
  const [toCity, setToCity] = useState("");
  const [tripDate, setTripDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vehicleId, setVehicleId] = useState("");
  const [tripNotes, setTripNotes] = useState("");
  const [creatingTrip, setCreatingTrip] = useState(false);
  const [updatingTripId, setUpdatingTripId] = useState<string | null>(null);
  const [postponeTarget, setPostponeTarget] = useState<TripListRow | null>(null);
  const [postponeDate, setPostponeDate] = useState("");

  const [tripModalMode, setTripModalMode] = useState<"create" | "continuation">("create");
  const [continuationInvoiceId, setContinuationInvoiceId] = useState<string | null>(null);

  const [routeEditOpen, setRouteEditOpen] = useState(false);
  const [routeEditTarget, setRouteEditTarget] = useState<InvoiceLogisticsRow | null>(null);
  const [reFromSel, setReFromSel] = useState("");
  const [reToSel, setReToSel] = useState("");
  const [reFromCountry, setReFromCountry] = useState("");
  const [reFromCity, setReFromCity] = useState("");
  const [reToCountry, setReToCountry] = useState("");
  const [reToCity, setReToCity] = useState("");
  const [reSaving, setReSaving] = useState(false);

  const [storeLinkOpen, setStoreLinkOpen] = useState(false);
  const [storeLinkTarget, setStoreLinkTarget] = useState<InvoiceLogisticsRow | null>(null);
  const [storeLinkStoreId, setStoreLinkStoreId] = useState("");
  const [storeLinkSaving, setStoreLinkSaving] = useState(false);

  const eligibleVehicles = useMemo(() => {
    if (!fromCountry || !toCountry) return [];
    return initialVehicles.filter((v) => {
      const c = parseVehicleCountries(v.countries);
      return c.includes(fromCountry) && c.includes(toCountry);
    });
  }, [initialVehicles, fromCountry, toCountry]);

  /** مستودعات ضمن الدول المعتمدة فقط (تطابق منطق إنشاء المستودع) */
  const warehouseOptions = useMemo(() => {
    if (operatingCountries.length === 0) return warehouses;
    const allowed = new Set(operatingCountries);
    return warehouses.filter((w) => allowed.has(w.country.trim()));
  }, [warehouses, operatingCountries]);

  /** مستودعات + دول معتمدة في قائمة واحدة (قيمة: w: أو c:) */
  const tripEndpointChoices = useMemo(() => {
    const rows: { value: string; label: string }[] = [];
    const wh = [...warehouseOptions].sort((a, b) => a.name.localeCompare(b.name, "ar"));
    for (const w of wh) {
      rows.push({ value: tripEncodeWarehouse(w.id), label: `${w.name} — ${w.country}` });
    }
    const countries = [...new Set(operatingCountries)].sort((a, b) => a.localeCompare(b, "ar"));
    for (const c of countries) {
      if (c.trim()) rows.push({ value: tripEncodeCountry(c), label: c });
    }
    return rows;
  }, [warehouseOptions, operatingCountries]);

  const tripsForCountry = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return initialTrips;
    return initialTrips.filter((t) => t.fromCountry.trim() === c || t.toCountry.trim() === c);
  }, [countryFilter, initialTrips]);

  const invoicesForCountry = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return initialInvoices;
    return initialInvoices.filter(
      (inv) => (inv.fromCountry ?? "").trim() === c || (inv.toCountry ?? "").trim() === c,
    );
  }, [countryFilter, initialInvoices]);

  const tripsDisplayed = useMemo(() => {
    if (!tripSegmentFilter) return tripsForCountry;
    return tripsForCountry.filter((t) => matchesTripSegmentFilter(t, tripSegmentFilter));
  }, [tripsForCountry, tripSegmentFilter]);

  const invoicesDisplayed = useMemo(() => {
    let list = invoicesForCountry;
    if (tripSegmentFilter) {
      list = list.filter((inv) => {
        if (!inv.tripId) return false;
        const trip =
          inv.trip != null
            ? { ...inv.trip, _count: { shipments: 0, invoices: 0 } as TripListRow["_count"] }
            : tripsForCountry.find((x) => x.id === inv.tripId);
        return trip ? matchesTripSegmentFilter(trip, tripSegmentFilter) : false;
      });
    }
    if (invoiceShippedFilter === "shipped") {
      list = list.filter((inv) => inv.tripId != null);
    } else if (invoiceShippedFilter === "not_shipped") {
      list = list.filter((inv) => inv.tripId == null);
    }
    return list;
  }, [invoicesForCountry, tripSegmentFilter, invoiceShippedFilter, tripsForCountry]);

  function closeTripModal() {
    setTripModalOpen(false);
    setTripModalMode("create");
    setContinuationInvoiceId(null);
  }

  function openTripModal() {
    setMsg(null);
    setTripModalMode("create");
    setContinuationInvoiceId(null);
    setFromSel("");
    setToSel("");
    setFromCountry("");
    setFromCity("");
    setToCountry("");
    setToCity("");
    setTripDate(new Date().toISOString().slice(0, 10));
    setVehicleId("");
    setTripNotes("");
    setTripModalOpen(true);
  }

  function applyFromSelection(sel: string) {
    setFromSel(sel);
    setVehicleId("");
    if (!sel) {
      setFromCountry("");
      setFromCity("");
      return;
    }
    const p = tripParseSel(sel);
    if (!p) {
      setFromCountry("");
      setFromCity("");
      return;
    }
    if (p.kind === "warehouse") {
      const w = warehouses.find((x) => x.id === p.id);
      if (w) {
        setFromCountry(w.country);
        setFromCity(w.city);
      }
      return;
    }
    setFromCountry(p.country);
    setFromCity("");
  }

  function applyToSelection(sel: string) {
    setToSel(sel);
    setVehicleId("");
    if (!sel) {
      setToCountry("");
      setToCity("");
      return;
    }
    const p = tripParseSel(sel);
    if (!p) {
      setToCountry("");
      setToCity("");
      return;
    }
    if (p.kind === "warehouse") {
      const w = warehouses.find((x) => x.id === p.id);
      if (w) {
        setToCountry(w.country);
        setToCity(w.city);
      }
      return;
    }
    setToCountry(p.country);
    setToCity("");
  }

  function openContinuationModal(inv: InvoiceLogisticsRow) {
    setMsg(null);
    setTripModalMode("continuation");
    setContinuationInvoiceId(inv.id);
    const fs = endpointSelFromCountryCity(inv.toCountry, inv.toCity, warehouseOptions);
    applyFromSelection(fs);
    setToSel("");
    setToCountry("");
    setToCity("");
    setTripDate(new Date().toISOString().slice(0, 10));
    setVehicleId("");
    setTripNotes("");
    setTripModalOpen(true);
  }

  function reApplyFrom(sel: string) {
    setReFromSel(sel);
    if (!sel) {
      setReFromCountry("");
      setReFromCity("");
      return;
    }
    const p = tripParseSel(sel);
    if (!p) {
      setReFromCountry("");
      setReFromCity("");
      return;
    }
    if (p.kind === "warehouse") {
      const w = warehouses.find((x) => x.id === p.id);
      if (w) {
        setReFromCountry(w.country);
        setReFromCity(w.city);
      }
      return;
    }
    setReFromCountry(p.country);
    setReFromCity("");
  }

  function reApplyTo(sel: string) {
    setReToSel(sel);
    if (!sel) {
      setReToCountry("");
      setReToCity("");
      return;
    }
    const p = tripParseSel(sel);
    if (!p) {
      setReToCountry("");
      setReToCity("");
      return;
    }
    if (p.kind === "warehouse") {
      const w = warehouses.find((x) => x.id === p.id);
      if (w) {
        setReToCountry(w.country);
        setReToCity(w.city);
      }
      return;
    }
    setReToCountry(p.country);
    setReToCity("");
  }

  function openStoreLinkModal(inv: InvoiceLogisticsRow) {
    setMsg(null);
    setStoreLinkTarget(inv);
    setStoreLinkStoreId(inv.storeId ?? "");
    setStoreLinkOpen(true);
  }

  async function handleStoreLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!storeLinkTarget || !storeLinkStoreId.trim()) {
      setMsg({ kind: "err", text: "اختر المستودع." });
      return;
    }
    setStoreLinkSaving(true);
    setMsg(null);
    try {
      const r = await assignInvoiceToStore({
        invoiceId: storeLinkTarget.id,
        storeId: storeLinkStoreId.trim(),
      });
      if (!r.success) {
        setMsg({ kind: "err", text: r.error });
        return;
      }
      setStoreLinkOpen(false);
      setStoreLinkTarget(null);
      setMsg({ kind: "ok", text: "تم ربط الفاتورة بالمستودع." });
      router.refresh();
    } finally {
      setStoreLinkSaving(false);
    }
  }

  function openRouteEditModal(inv: InvoiceLogisticsRow) {
    setMsg(null);
    setRouteEditTarget(inv);
    const fs = endpointSelFromCountryCity(inv.fromCountry, inv.fromCity, warehouseOptions);
    const ts = endpointSelFromCountryCity(inv.toCountry, inv.toCity, warehouseOptions);
    reApplyFrom(fs);
    reApplyTo(ts);
    setRouteEditOpen(true);
  }

  async function handleRouteEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!routeEditTarget) return;
    setReSaving(true);
    setMsg(null);
    try {
      const r = await updateInvoiceLogisticsRoute({
        invoiceId: routeEditTarget.id,
        fromCountry: reFromCountry,
        fromCity: reFromCity,
        toCountry: reToCountry,
        toCity: reToCity,
      });
      if (!r.success) {
        setMsg({ kind: "err", text: r.error });
        return;
      }
      setMsg({ kind: "ok", text: "تم تحديث مسار الفاتورة." });
      setRouteEditOpen(false);
      setRouteEditTarget(null);
      router.refresh();
    } finally {
      setReSaving(false);
    }
  }

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setCreatingTrip(true);
    setMsg(null);
    try {
      if (tripModalMode === "continuation" && continuationInvoiceId) {
        const r = await continueInvoiceShipment({
          invoiceId: continuationInvoiceId,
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
        setMsg({ kind: "ok", text: "تم إنشاء رحلة المواصلة وتعيين الفاتورة." });
        closeTripModal();
        router.refresh();
        return;
      }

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
      closeTripModal();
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

  async function handleTripStatus(
    tripId: string,
    status: (typeof ShipmentTripStatus)[keyof typeof ShipmentTripStatus],
  ) {
    setUpdatingTripId(tripId);
    setMsg(null);
    try {
      const r = await updateShipmentTripStatus({ tripId, status });
      if (!r.success) {
        setMsg({ kind: "err", text: r.error });
        return;
      }
      router.refresh();
    } finally {
      setUpdatingTripId(null);
    }
  }

  function openPostponeModal(t: TripListRow) {
    setMsg(null);
    setPostponeTarget(t);
    setPostponeDate(localDateYmd(new Date(t.tripDate)));
  }

  async function handlePostponeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!postponeTarget) return;
    const d = postponeDate.trim();
    if (!d) {
      setMsg({ kind: "err", text: "حدد تاريخ الوصول الجديد." });
      return;
    }
    setUpdatingTripId(postponeTarget.id);
    setMsg(null);
    try {
      const r = await updateShipmentTripStatus({
        tripId: postponeTarget.id,
        status: ShipmentTripStatus.POSTPONED,
        newTripDate: d,
      });
      if (!r.success) {
        setMsg({ kind: "err", text: r.error });
        return;
      }
      setPostponeTarget(null);
      router.refresh();
    } finally {
      setUpdatingTripId(null);
    }
  }

  return (
    <div dir="rtl" lang="ar" className="flex min-h-[70vh] flex-col gap-0">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-0 lg:backdrop-blur-0">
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

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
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
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm font-medium text-gray-700">الرحلات</label>
            <select
              value={tripSegmentFilter}
              onChange={(e) => setTripSegmentFilter(e.target.value)}
              className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            >
              <option value="">الكل</option>
              <option value="upcoming">قادمة</option>
              <option value="today">اليوم</option>
              <option value="arrived">وصلت</option>
              <option value="cancelled">ملغية</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm font-medium text-gray-700">الفواتير</label>
            <select
              value={invoiceShippedFilter}
              onChange={(e) => setInvoiceShippedFilter(e.target.value)}
              className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            >
              <option value="">الكل</option>
              <option value="shipped">مشحونة</option>
              <option value="not_shipped">غير مشحونة</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm font-medium text-gray-700">العرض</label>
            <select
              value={tablesViewFilter}
              onChange={(e) => setTablesViewFilter(e.target.value)}
              className="h-10 min-w-[12rem] rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            >
              <option value="">الكل (الجدولان)</option>
              <option value="invoices">الفواتير وتعيين الرحلة فقط</option>
              <option value="trips">رحلات الشحن فقط</option>
            </select>
          </div>
        </div>
      </div>

      {/* فواتير + تعيين رحلة */}
      {tablesViewFilter !== "trips" ? (
      <section
        className={`mt-6 flex min-h-0 flex-1 flex-col ${
          tablesViewFilter === "invoices"
            ? "pb-10"
            : "border-b border-gray-200 pb-6"
        }`}
      >
        <h2 className="text-base font-semibold text-brand-dark">الفواتير وتعيين الرحلة</h2>
        {/* Mobile: cards. Desktop: table. */}
        <div className="mt-3 lg:hidden">
          {invoicesDisplayed.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
              لا توجد فواتير.
            </div>
          ) : (
            <div className="space-y-3">
              {invoicesDisplayed.map((inv) => {
                  const options = tripOptionsForInvoice(tripsForCountry, inv);
                  const routeReady = Boolean(inv.fromCountry?.trim() && inv.toCountry?.trim());
                  const assignedTrip: TripListRow | undefined =
                    inv.trip
                      ? { ...inv.trip, _count: { shipments: 0, invoices: 0 } }
                      : (inv.tripId ? tripsForCountry.find((x) => x.id === inv.tripId) : undefined);
                  const tripLocked = assignedTrip?.status === ShipmentTripStatus.ARRIVED;
                  const hasActiveTrip =
                    assignedTrip &&
                    (assignedTrip.status === ShipmentTripStatus.SCHEDULED ||
                      assignedTrip.status === ShipmentTripStatus.POSTPONED);
                  const canContinue = routeReady && !hasActiveTrip;
                  const canEditRoute = !tripLocked;
                  const shipBadge = logisticsLegStatusAr(inv, tripsForCountry);
                  const selectTitle = tripLocked
                    ? "الشحنة وصلت — لا يمكن تغيير تعيين الرحلة"
                    : assignedTrip != null
                      ? formatTripSelectLabel(assignedTrip)
                      : !routeReady
                        ? "حدد دولة المنطلق والوجهة أولاً أو من «إضافة/تعديل مسار»"
                        : "اختر رحلة — التفاصيل الكاملة تظهر في القائمة";
                  return (
                    <article
                      key={inv.id}
                      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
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

                      <div className="mt-2">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${shipBadge.className}`}
                        >
                          الشحنة: {shipBadge.label}
                        </span>
                      </div>

                      <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                        <p className="text-[11px] text-gray-500">المسار</p>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">
                          {formatRouteFromToPhrase(inv.fromCountry, inv.fromCity, inv.toCountry, inv.toCity)}
                        </p>
                        {!routeReady ? (
                          <p className="mt-1 text-[11px] text-amber-800">
                            أكمل المسار من «إضافة/تعديل مسار» في الإجراءات.
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-3">
                        <label className="block text-[11px] font-medium text-gray-600">تعيين رحلة</label>
                        <div className="relative mt-1 min-h-[2.75rem] w-full">
                          <select
                            aria-label="تعيين رحلة"
                            title={selectTitle}
                            value={inv.tripId ?? ""}
                            disabled={assigningInvoiceId === inv.id || !routeReady || tripLocked}
                            onChange={(e) => void handleAssignInvoice(inv.id, e.target.value)}
                            className="absolute inset-0 z-10 h-full min-h-[2.75rem] w-full cursor-pointer appearance-none bg-transparent text-transparent caret-transparent disabled:cursor-not-allowed"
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
                            className={`pointer-events-none relative z-20 flex min-h-[2.75rem] items-center truncate rounded-xl border px-3 pe-10 text-sm shadow-sm ${
                              assigningInvoiceId === inv.id || !routeReady || tripLocked
                                ? "border-gray-200 bg-gray-100 text-gray-500"
                                : "border-gray-300 bg-white text-gray-900"
                            }`}
                            dir="ltr"
                          >
                            {assigningInvoiceId === inv.id ? (
                              <span className="text-gray-400">…</span>
                            ) : inv.tripId ? (
                              assignedTrip ? (
                                <span className="truncate font-medium text-brand-dark">{assignedTrip.tripNumber}</span>
                              ) : (
                                <span className="text-amber-700" title="الرحلة غير ظاهرة في القائمة">
                                  —
                                </span>
                              )
                            ) : (
                              <span className="truncate text-gray-500">بدون رحلة</span>
                            )}
                            <ChevronDown
                              className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 shrink-0 -translate-y-1/2 text-gray-500"
                              aria-hidden
                            />
                          </div>
                        </div>
                        {tripLocked ? (
                          <p className="mt-1 text-[11px] text-emerald-900/90">
                            الشحنة وصلت ضمن هذه الرحلة — لا يمكن تغيير التعيين. لمواصلة النقل بعد التخزين استخدم
                            «إضافة رحلة مواصلة».
                          </p>
                        ) : null}
                        {routeReady && options.length === 0 && !inv.tripId ? (
                          <p className="mt-1 text-[11px] text-gray-500">
                            لا رحلة بنفس دولة المنطلق والوجهة — أنشئ رحلة من «إضافة رحلة شحن».
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-3 flex justify-end border-t border-gray-100 pt-3">
                        <DashboardActionsMenu
                          triggerTitle="إجراءات الفاتورة"
                          items={[
                            {
                              id: "route",
                              label: "إضافة/تعديل مسار",
                              icon: <MapPin className="h-4 w-4 text-brand-dark" aria-hidden />,
                              onClick: () => openRouteEditModal(inv),
                              disabled: !canEditRoute,
                            },
                            {
                              id: "continue",
                              label: "إضافة رحلة مواصلة",
                              icon: <CornerDownRight className="h-4 w-4 text-brand-dark" aria-hidden />,
                              onClick: () => openContinuationModal(inv),
                              disabled: !canContinue,
                            },
                            {
                              id: "store",
                              label: "ربط بمستودع",
                              icon: <Warehouse className="h-4 w-4 text-brand-dark" aria-hidden />,
                              onClick: () => openStoreLinkModal(inv),
                              disabled: warehouseOptions.length === 0,
                            },
                          ]}
                        />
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
          )}
        </div>

        <div className="mt-3 hidden max-h-[min(28rem,55vh)] w-full min-w-0 overflow-x-hidden overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-sm lg:block">
          <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
            <thead className="sticky top-0 z-30 bg-gray-50 shadow-sm">
              <tr>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">رقم الفاتورة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">العميل</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">من المصدر إلى الوجهة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">حالة الدفع</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">الشحنة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">تعيين رحلة</th>
                <th className="whitespace-nowrap px-3 py-2 text-start font-semibold text-gray-700">انطلاق الرحلة</th>
                <th className="min-w-0 px-2 py-2 text-start text-xs font-semibold text-gray-700">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invoicesDisplayed.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-gray-500">
                    لا توجد فواتير.
                  </td>
                </tr>
              ) : (
                invoicesDisplayed.map((inv) => {
                  const options = tripOptionsForInvoice(tripsForCountry, inv);
                  const routeReady = Boolean(inv.fromCountry?.trim() && inv.toCountry?.trim());
                  const assignedTrip: TripListRow | undefined =
                    inv.trip
                      ? { ...inv.trip, _count: { shipments: 0, invoices: 0 } }
                      : (inv.tripId ? tripsForCountry.find((x) => x.id === inv.tripId) : undefined);
                  const tripLocked = assignedTrip?.status === ShipmentTripStatus.ARRIVED;
                  const hasActiveTrip =
                    assignedTrip &&
                    (assignedTrip.status === ShipmentTripStatus.SCHEDULED ||
                      assignedTrip.status === ShipmentTripStatus.POSTPONED);
                  const canContinue = routeReady && !hasActiveTrip;
                  const canEditRoute = !tripLocked;
                  const shipBadge = logisticsLegStatusAr(inv, tripsForCountry);
                  const selectTitle = tripLocked
                    ? "الشحنة وصلت — لا يمكن تغيير تعيين الرحلة"
                    : assignedTrip != null
                      ? formatTripSelectLabel(assignedTrip)
                      : !routeReady
                        ? "حدد دولة المنطلق والوجهة أولاً أو من «إضافة/تعديل مسار»"
                        : "اختر رحلة — التفاصيل الكاملة تظهر في القائمة";
                  return (
                    <tr key={inv.id} className="hover:bg-gray-50/80">
                      <td className="px-3 py-2 font-medium text-brand-dark" dir="ltr" lang="en">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-3 py-2 text-gray-900">{inv.client.name}</td>
                      <td className="min-w-0 px-3 py-2 text-xs break-words text-gray-600">
                        {formatRouteFromToPhrase(inv.fromCountry, inv.fromCity, inv.toCountry, inv.toCity)}
                      </td>
                      <td className="px-3 py-2 text-xs font-medium text-gray-800">
                        {invoicePaymentStatusAr(inv.status)}
                      </td>
                      <td className="px-3 py-2 align-top">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${shipBadge.className}`}
                        >
                          {shipBadge.label}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="relative min-w-0 w-full max-w-full">
                          {/*
                            Select أولاً (أسفل): نص القيمة المختارة شفاف حتى لا يظهر مع الطبقة الظاهرة.
                            الطبقة الظاهرة فوق (pointer-events-none): رقم الرحلة فقط أو «بدون رحلة» مرة واحدة.
                          */}
                          <select
                            aria-label="تعيين رحلة"
                            title={selectTitle}
                            value={inv.tripId ?? ""}
                            disabled={assigningInvoiceId === inv.id || !routeReady || tripLocked}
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
                              assigningInvoiceId === inv.id || !routeReady || tripLocked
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
                          <p className="mt-1 text-[11px] text-amber-800">أكمل المسار من «إضافة/تعديل مسار».</p>
                        ) : tripLocked ? (
                          <p className="mt-1 text-[11px] text-emerald-900/90">وصلت — لا يمكن تغيير التعيين.</p>
                        ) : options.length === 0 && !inv.tripId ? (
                          <p className="mt-1 text-[11px] text-gray-500">
                            لا رحلة بنفس دولة المنطلق والوجهة — أنشئ رحلة من «إضافة رحلة شحن».
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-sm text-gray-700" dir="ltr">
                        {assignedTrip ? formatDate(assignedTrip.tripDate) : "—"}
                      </td>
                      <td className="min-w-0 px-2 py-2 align-top">
                        <DashboardActionsMenu
                          triggerTitle="إجراءات الفاتورة"
                          items={[
                            {
                              id: "route",
                              label: "إضافة/تعديل مسار",
                              icon: <MapPin className="h-4 w-4 text-brand-dark" aria-hidden />,
                              onClick: () => openRouteEditModal(inv),
                              disabled: !canEditRoute,
                            },
                            {
                              id: "continue",
                              label: "إضافة رحلة مواصلة",
                              icon: <CornerDownRight className="h-4 w-4 text-brand-dark" aria-hidden />,
                              onClick: () => openContinuationModal(inv),
                              disabled: !canContinue,
                            },
                            {
                              id: "store",
                              label: "ربط بمستودع",
                              icon: <Warehouse className="h-4 w-4 text-brand-dark" aria-hidden />,
                              onClick: () => openStoreLinkModal(inv),
                              disabled: warehouseOptions.length === 0,
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      ) : null}

      {/* رحلات الشحن */}
      {tablesViewFilter !== "invoices" ? (
      <section className="mt-6 flex flex-1 flex-col gap-4 pb-10">
        <h2 className="text-base font-semibold text-brand-dark">رحلات الشحن</h2>
        <div className="lg:hidden">
          {tripsDisplayed.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
              لا توجد رحلات بعد. استخدم «إضافة رحلة شحن».
            </div>
          ) : (
            <div className="space-y-3">
              {tripsDisplayed.map((t) => (
                  <article
                    key={t.id}
                    className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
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
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tripStatusBadgeClass(t.status)}`}
                        >
                          {tripStatusLabelAr(t.status)}
                        </span>
                        <span
                          className="inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                          title="فواتير معيّنة"
                        >
                          {t._count.invoices}
                        </span>
                      </div>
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

                    <div className="mt-2 rounded-xl border border-dashed border-gray-200 bg-gray-50/90 px-3 py-2">
                      <p className="text-[11px] text-gray-500">ملاحظات</p>
                      <p className="mt-0.5 whitespace-pre-line text-xs leading-snug text-gray-800">
                        {tripTableNotesAr(t)}
                      </p>
                    </div>

                    <div className="mt-3 flex justify-start border-t border-gray-100 pt-3">
                      <DashboardActionsMenu
                        triggerTitle="إجراءات الرحلة"
                        items={[
                          {
                            id: "arrived",
                            label: "وصلت",
                            icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />,
                            onClick: () => void handleTripStatus(t.id, ShipmentTripStatus.ARRIVED),
                            disabled: updatingTripId === t.id,
                          },
                          {
                            id: "cancel",
                            label: "ملغية",
                            icon: <Ban className="h-4 w-4 text-red-600" aria-hidden />,
                            onClick: () => void handleTripStatus(t.id, ShipmentTripStatus.CANCELLED),
                            disabled: updatingTripId === t.id,
                            danger: true,
                          },
                          {
                            id: "postpone",
                            label: "تأجلت",
                            icon: <CalendarDays className="h-4 w-4 text-amber-700" aria-hidden />,
                            onClick: () => openPostponeModal(t),
                            disabled: updatingTripId === t.id,
                          },
                        ]}
                      />
                    </div>
                  </article>
                ))}
            </div>
          )}
        </div>

        <div className="hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block">
          <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">رقم الرحلة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">من</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">إلى</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">التاريخ</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">الناقل</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700">الحالة</th>
                <th className="px-3 py-2 text-start font-semibold text-gray-700" title="الفواتير المعيّنة للرحلة">
                  شحنات
                </th>
                <th className="min-w-0 px-2 py-2 text-start text-xs font-semibold text-gray-700">
                  ملاحظات
                </th>
                <th className="min-w-0 px-2 py-2 text-start text-xs font-semibold text-gray-700">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tripsDisplayed.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-gray-500">
                    لا توجد رحلات بعد. استخدم «إضافة رحلة شحن».
                  </td>
                </tr>
              ) : (
                tripsDisplayed.map((t) => (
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
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tripStatusBadgeClass(t.status)}`}
                      >
                        {tripStatusLabelAr(t.status)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-gray-600">{t._count.invoices}</td>
                    <td className="min-w-0 px-2 py-2 text-xs leading-snug break-words text-gray-800 whitespace-pre-line">
                      {tripTableNotesAr(t)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-start">
                        <DashboardActionsMenu
                          triggerTitle="إجراءات الرحلة"
                          items={[
                            {
                              id: "arrived",
                              label: "وصلت",
                              icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />,
                              onClick: () => void handleTripStatus(t.id, ShipmentTripStatus.ARRIVED),
                              disabled: updatingTripId === t.id,
                            },
                            {
                              id: "cancel",
                              label: "ملغية",
                              icon: <Ban className="h-4 w-4 text-red-600" aria-hidden />,
                              onClick: () => void handleTripStatus(t.id, ShipmentTripStatus.CANCELLED),
                              disabled: updatingTripId === t.id,
                              danger: true,
                            },
                            {
                              id: "postpone",
                              label: "تأجلت",
                              icon: <CalendarDays className="h-4 w-4 text-amber-700" aria-hidden />,
                              onClick: () => openPostponeModal(t),
                              disabled: updatingTripId === t.id,
                            },
                          ]}
                        />
                      </div>
                    </td>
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
      ) : null}

      {/* مودال: إضافة/تعديل مسار الفاتورة */}
      {routeEditOpen && routeEditTarget ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="إغلاق"
            onClick={() => {
              setRouteEditOpen(false);
              setRouteEditTarget(null);
            }}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-brand-dark/10 p-2 text-brand-dark">
                  <MapPin className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-brand-dark">إضافة/تعديل مسار</h3>
                  <p className="mt-0.5 text-sm text-gray-600" dir="ltr" lang="en">
                    {routeEditTarget.invoiceNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRouteEditOpen(false);
                  setRouteEditTarget(null);
                }}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRouteEditSubmit(e)} className="mt-5 space-y-4">
              {tripEndpointChoices.length === 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  لا توجد دول معتمدة في الإعدادات.
                </p>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-brand-dark">من</p>
                    <select
                      required
                      value={reFromSel}
                      onChange={(e) => reApplyFrom(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="">— اختر —</option>
                      {tripEndpointChoices.map((o) => (
                        <option key={`re-from-${o.value}`} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {tripParseSel(reFromSel)?.kind === "warehouse" ? (
                      <div>
                        <p className="mb-1 text-xs font-medium text-gray-600">المدينة</p>
                        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">
                          {reFromCity.trim() || "—"}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-brand-dark">إلى</p>
                    <select
                      required
                      value={reToSel}
                      onChange={(e) => reApplyTo(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="">— اختر —</option>
                      {tripEndpointChoices.map((o) => (
                        <option key={`re-to-${o.value}`} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {tripParseSel(reToSel)?.kind === "warehouse" ? (
                      <div>
                        <p className="mb-1 text-xs font-medium text-gray-600">المدينة</p>
                        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">
                          {reToCity.trim() || "—"}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setRouteEditOpen(false);
                    setRouteEditTarget(null);
                  }}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={reSaving || tripEndpointChoices.length === 0}
                  className="rounded-lg bg-brand-dark px-5 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                >
                  {reSaving ? "جاري الحفظ…" : "حفظ المسار"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* مودال: إضافة رحلة */}
      {tripModalOpen ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="إغلاق"
            onClick={() => closeTripModal()}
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
                  <h3 className="text-lg font-semibold text-brand-dark">
                    {tripModalMode === "continuation" ? "إضافة رحلة مواصلة" : "إضافة رحلة شحن"}
                  </h3>
                  {tripModalMode === "continuation" ? (
                    <p className="mt-1 text-sm text-gray-600">
                      الانطلاق من موضع البضاعة الحالي (وجهة الفاتورة) إلى الوجهة التالية — مثال: بعد التخزين
                      المؤقت.
                    </p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeTripModal()}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateTrip(e)} className="mt-5 space-y-4">
              {tripEndpointChoices.length === 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  لا توجد دول معتمدة في الإعدادات. أضف دول التشغيل ثم مستودعاتاً إن رغبت.
                </p>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-brand-dark">من</p>
                    <select
                      required
                      value={fromSel}
                      disabled={tripModalMode === "continuation"}
                      onChange={(e) => applyFromSelection(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-gray-100"
                    >
                      <option value="">— اختر —</option>
                      {tripEndpointChoices.map((o) => (
                        <option key={`from-${o.value}`} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {tripParseSel(fromSel)?.kind === "warehouse" ? (
                      <div>
                        <p className="mb-1 text-xs font-medium text-gray-600">المدينة</p>
                        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">
                          {fromCity.trim() || "—"}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-brand-dark">إلى</p>
                    <select
                      required
                      value={toSel}
                      onChange={(e) => applyToSelection(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="">— اختر —</option>
                      {tripEndpointChoices.map((o) => (
                        <option key={`to-${o.value}`} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {tripParseSel(toSel)?.kind === "warehouse" ? (
                      <div>
                        <p className="mb-1 text-xs font-medium text-gray-600">المدينة</p>
                        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">
                          {toCity.trim() || "—"}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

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
                        ? "حدّد من وإلى أولاً"
                        : eligibleVehicles.length === 0
                          ? "لا مركبة تخدم هذا المسار"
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
                  onClick={() => closeTripModal()}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={
                    creatingTrip ||
                    tripEndpointChoices.length === 0 ||
                    eligibleVehicles.length === 0
                  }
                  className="rounded-lg bg-brand-dark px-5 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                >
                  {creatingTrip
                    ? "جاري الإنشاء…"
                    : tripModalMode === "continuation"
                      ? "إنشاء المواصلة وتعيين الفاتورة"
                      : "إنشاء الرحلة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {postponeTarget ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="إغلاق"
            onClick={() => setPostponeTarget(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-amber-500/15 p-2 text-amber-800">
                  <Calendar className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-brand-dark">تأجيل الرحلة</h3>
                  <p className="mt-0.5 text-sm text-gray-600" dir="ltr" lang="en">
                    {postponeTarget.tripNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPostponeTarget(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handlePostponeSubmit(e)} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">تاريخ الوصول الجديد</label>
                <input
                  required
                  type="date"
                  value={postponeDate}
                  onChange={(e) => setPostponeDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  dir="ltr"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setPostponeTarget(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={updatingTripId === postponeTarget.id}
                  className="rounded-lg bg-brand-dark px-5 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                >
                  {updatingTripId === postponeTarget.id ? "جاري الحفظ…" : "تأكيد التأجيل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {storeLinkOpen && storeLinkTarget ? (
        <div className="fixed inset-0 z-[2147483646] flex items-center justify-center p-4" dir="rtl" lang="ar">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/55"
            aria-label="إغلاق"
            onClick={() => setStoreLinkOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-brand-dark">ربط فاتورة بمستودع</h2>
              <button
                type="button"
                onClick={() => setStoreLinkOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-sm text-gray-600">
              الفاتورة: <span className="font-semibold" dir="ltr">{storeLinkTarget.invoiceNumber}</span>
            </p>
            <form onSubmit={(e) => void handleStoreLinkSubmit(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">المستودع</label>
                <select
                  value={storeLinkStoreId}
                  onChange={(e) => setStoreLinkStoreId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                >
                  <option value="">— اختر المستودع —</option>
                  {warehouseOptions.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.country} — {w.city})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStoreLinkOpen(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={storeLinkSaving}
                  className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {storeLinkSaving ? "جاري الربط…" : "ربط"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { getDashboardStats, type DashboardStatsPayload } from "@/backend/actions/stats-actions";
import { formatDate, formatDecimal, formatNumber } from "@/frontend/format";
import type { StatsPeriodPreset } from "@/frontend/stats/dashboard-stats-range";
import { CurrencyAmount } from "@/components/ui/currency-amount";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatsExcelExportDialog } from "@/components/dashboard/stats-excel-export-dialog";
import {
  Banknote,
  CalendarRange,
  ClipboardList,
  FileDown,
  Globe2,
  Loader2,
  MapPin,
  Package,
  Percent,
  RefreshCw,
  Truck,
  Warehouse,
  Users,
  XCircle,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  type LucideProps,
} from "lucide-react";
import { useCallback, useState } from "react";

const PRESETS: { id: StatsPeriodPreset; label: string }[] = [
  { id: "day", label: "يوم" },
  { id: "week", label: "أسبوع" },
  { id: "month", label: "شهر" },
  { id: "year", label: "سنة" },
  { id: "custom", label: "مخصص" },
];

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  accentClass,
}: {
  icon: React.ComponentType<LucideProps>;
  label: string;
  value: React.ReactNode;
  sub?: string;
  accentClass: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-gray-200/90 bg-white p-3 shadow-sm ring-1 ring-black/[0.03] transition-shadow hover:shadow-md">
      <div
        className={`pointer-events-none absolute -start-6 -top-8 size-24 rounded-full opacity-[0.15] ${accentClass}`}
        aria-hidden
      />
      <div className="relative flex items-start gap-2.5">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/10 ${accentClass}`}
        >
          <Icon className="size-4 text-white drop-shadow-sm" strokeWidth={2.25} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
          <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-gray-900">{value}</p>
          {sub ? <p className="mt-0.5 text-[11px] text-gray-500">{sub}</p> : null}
        </div>
      </div>
    </div>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value?: number; name?: string; color?: string; payload?: { label?: string } }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gray-200 bg-white/95 px-2.5 py-2 text-xs shadow-lg backdrop-blur-sm">
      <p className="font-semibold text-gray-800">{label ?? payload[0]?.payload?.label}</p>
      {payload.map((p, i) => (
        <p key={i} className="tabular-nums text-gray-600">
          {p.name}: {formatNumber(Number(p.value ?? 0))}
        </p>
      ))}
    </div>
  );
}

type Props = {
  initial: DashboardStatsPayload;
};

export function StatsPageClient({ initial }: Props) {
  const [data, setData] = useState<DashboardStatsPayload>(initial);
  const [preset, setPreset] = useState<StatsPeriodPreset>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState<string>(initial.currencyFilter || "ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exportDialogOpen, setExportDialogOpen] = useState(false);

  const rangeLabel = `${formatDate(data.range.startIso)} – ${formatDate(data.range.endIso)}`;

  const fetchStats = useCallback(
    async (p: StatsPeriodPreset, from?: string, to?: string, cur?: string) => {
      setLoading(true);
      setError("");
      try {
        const r = await getDashboardStats({
          preset: p,
          from: p === "custom" ? from : undefined,
          to: p === "custom" ? to : undefined,
          currency: cur ?? currencyFilter,
        });
        if (!r.success) {
          setError(r.error);
          return;
        }
        setData(r.data);
        setCurrencyFilter(r.data.currencyFilter);
      } finally {
        setLoading(false);
      }
    },
    [currencyFilter],
  );

  function onPresetClick(p: StatsPeriodPreset) {
    setPreset(p);
    if (p !== "custom") {
      void fetchStats(p, undefined, undefined, currencyFilter);
    }
  }

  function onApplyCustom() {
    void fetchStats("custom", customFrom, customTo, currencyFilter);
  }

  function onCurrencyChange(v: string) {
    setCurrencyFilter(v);
    void fetchStats(preset, customFrom, customTo, v);
  }

  const quotePieData = data.chartQuotesByStatus.map((x) => ({
    name: x.label,
    value: x.value,
    fill: x.fill,
  }));

  const revenueBars = data.chartRevenueTrend.map((b) => ({
    ...b,
    labelShort: b.label,
  }));

  return (
    <div dir="rtl" lang="ar" className="space-y-4 pb-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">الإحصائيات</h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
            <CalendarRange className="size-3.5 shrink-0 opacity-70" aria-hidden />
            <span>{rangeLabel}</span>
            <span className="text-gray-400">·</span>
            <span className="font-english text-[11px]">{data.displayCurrency}</span>
            <span className="text-gray-400">
              {currencyFilter === "ALL" ? "للإيرادات (محوّلة للعملة الأساسية)" : "للإيرادات (حسب العملة المحددة)"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={currencyFilter}
            onChange={(e) => onCurrencyChange(e.target.value)}
            disabled={loading}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            title="فلتر العملة"
          >
            <option value="ALL">الكل (حسب الإعدادات)</option>
            {data.availableCurrencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {PRESETS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => onPresetClick(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                preset === id
                  ? "bg-brand-dark text-white shadow-sm"
                  : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void fetchStats(preset, customFrom, customTo, currencyFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            title="تحديث"
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden />
            )}
            تحديث
          </button>
          <button
            type="button"
            onClick={() => setExportDialogOpen(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-light/40 bg-brand-light/10 px-2.5 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light/20 disabled:opacity-50"
            title="تصدير تقرير Excel"
          >
            <FileDown className="size-3.5 shrink-0" aria-hidden />
            تصدير Excel
          </button>
        </div>
      </div>

      {preset === "custom" ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-gray-300 bg-white/80 px-4 py-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-gray-600">من</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm font-english"
              dir="ltr"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-gray-600">إلى</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm font-english"
              dir="ltr"
            />
          </div>
          <button
            type="button"
            onClick={onApplyCustom}
            disabled={loading}
            className="rounded-lg bg-brand-light px-4 py-2 text-xs font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
          >
            تطبيق
          </button>
        </div>
      ) : null}

      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {currencyFilter === "ALL" && data.missingRates.length > 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
          لم يتم احتساب عملات:{" "}
          <span className="font-english font-semibold">{data.missingRates.join(", ")}</span>. أضف أسعار الصرف من{" "}
          <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
            الإعدادات ← إعدادات الإحصائيات
          </a>
          .
        </p>
      ) : null}

      {/* KPI grid — dense */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <KpiCard
          icon={ClipboardList}
          label="طلبات الموقع"
          value={formatNumber(data.websiteOrdersCount)}
          accentClass="bg-sky-500"
        />
        <KpiCard
          icon={Users}
          label="عملاء جدد"
          value={formatNumber(data.newClientsCount)}
          sub={`إجمالي السجل: ${formatNumber(data.totalClientsCount)}`}
          accentClass="bg-violet-500"
        />
        <KpiCard
          icon={Truck}
          label="المركبات"
          value={formatNumber(data.vehiclesCount)}
          accentClass="bg-amber-500"
        />
        <KpiCard
          icon={Globe2}
          label="دول معتمدة"
          value={formatNumber(data.operatingCountriesCount)}
          sub={`نشطة في المسارات: ${formatNumber(data.activeRouteCountriesCount)}`}
          accentClass="bg-teal-500"
        />
        <KpiCard
          icon={Package}
          label="الشحنات"
          value={formatNumber(data.shipmentsCount)}
          accentClass="bg-orange-500"
        />
        <KpiCard
          icon={MapPin}
          label="رحلات"
          value={formatNumber(data.tripsCount)}
          accentClass="bg-cyan-600"
        />
        <KpiCard
          icon={Warehouse}
          label="المستودعات"
          value={formatNumber(data.storesCount)}
          accentClass="bg-stone-500"
        />
      </div>

      {/* Income + payment strip */}
      <div className="grid gap-2.5 lg:grid-cols-12 lg:items-stretch">
        <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-brand-dark/5 via-white to-brand-light/10 p-4 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2 text-brand-dark">
            <Banknote className="size-5 shrink-0" strokeWidth={2} aria-hidden />
            <h2 className="text-sm font-bold">الإيرادات (الفواتير)</h2>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            فواتير غير مؤرشفة بتاريخ الإصدار ضمن الفترة — العملة:{" "}
            <span className="font-english font-semibold">{data.displayCurrency}</span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-medium text-gray-500">إجمالي الفواتير</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
                <CurrencyAmount amount={data.invoiceTotal} currency={data.displayCurrency} />
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-gray-500">المحصّل</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700">
                <CurrencyAmount amount={data.invoicePaid} currency={data.displayCurrency} />
              </p>
            </div>
          </div>
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-gray-600">
              <span className="inline-flex items-center gap-1">
                <Percent className="size-3" aria-hidden />
                تقدّم التحصيل
              </span>
              <span className="tabular-nums font-bold text-brand-dark">
                {formatDecimal(data.paymentProgressPercent, 1)}٪
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-gradient-to-l from-brand-light to-emerald-500 transition-all duration-500"
                style={{ width: `${Math.min(100, data.paymentProgressPercent)}%` }}
              />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-gray-500">
            عدد الفواتير في الفترة:{" "}
            <span className="font-semibold text-gray-800">{formatNumber(data.invoicesCount)}</span>
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm lg:col-span-7">
          <div className="mb-2 flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-brand-dark" strokeWidth={2} aria-hidden />
            <h2 className="text-sm font-bold text-brand-dark">عروض الأسعار في الفترة</h2>
            <span className="ms-auto rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-700">
              {formatNumber(data.quotesTotalInPeriod)} إجمالي
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-slate-100">
              <Clock3 className="size-4 shrink-0 text-slate-600" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-slate-600">قيد الانتظار</p>
                <p className="text-base font-bold tabular-nums text-slate-900">{formatNumber(data.quotesPending)}</p>
                <p className="text-[9px] text-slate-500">مسودة + مرسل</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-2 ring-1 ring-emerald-100">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-700" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-emerald-800">مقبولة</p>
                <p className="text-base font-bold tabular-nums text-emerald-900">
                  {formatNumber(data.quotesAccepted)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-red-50 px-2.5 py-2 ring-1 ring-red-100">
              <XCircle className="size-4 shrink-0 text-red-700" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-red-800">مرفوضة</p>
                <p className="text-base font-bold tabular-nums text-red-900">
                  {formatNumber(data.quotesRejected)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-sky-50 px-2.5 py-2 ring-1 ring-sky-100">
              <FileSpreadsheet className="size-4 shrink-0 text-sky-700" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-sky-800">محوّلة</p>
                <p className="text-base font-bold tabular-nums text-sky-900">
                  {formatNumber(data.quotesConverted)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-orange-50 px-2.5 py-2 ring-1 ring-orange-100">
              <CalendarRange className="size-4 shrink-0 text-orange-700" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-orange-800">منتهية</p>
                <p className="text-base font-bold tabular-nums text-orange-900">
                  {formatNumber(data.quotesExpired)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-2 ring-1 ring-gray-100">
              <ClipboardList className="size-4 shrink-0 text-gray-600" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-gray-700">مسودات</p>
                <p className="text-base font-bold tabular-nums text-gray-900">{formatNumber(data.quotesDraft)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-2 ring-1 ring-gray-100">
              <RefreshCw className="size-4 shrink-0 text-gray-600" aria-hidden />
              <div>
                <p className="text-[10px] font-medium text-gray-700">مرسلة</p>
                <p className="text-base font-bold tabular-nums text-gray-900">{formatNumber(data.quotesSent)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          <h3 className="mb-1 text-xs font-bold text-gray-800">توزيع حالات عرض السعر</h3>
          <p className="mb-2 text-[10px] text-gray-500">حسب تاريخ الإنشاء ضمن الفترة</p>
          <div className="h-[220px] w-full min-h-[200px]">
            {quotePieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-400">لا عروض في هذه الفترة</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                  <Pie
                    data={quotePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {quotePieData.map((_, i) => (
                      <Cell key={i} fill={quotePieData[i]?.fill ?? "#94a3b8"} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          {quotePieData.length > 0 ? (
            <ul className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-gray-600">
              {quotePieData.map((s) => (
                <li key={s.name} className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm" style={{ background: s.fill }} />
                  {s.name}: {formatNumber(s.value)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          <h3 className="mb-1 text-xs font-bold text-gray-800">إجمالي الفاتورة والمحصّل</h3>
          <p className="mb-2 text-[10px] text-gray-500">حسب تاريخ إصدار الفاتورة — {data.displayCurrency}</p>
          <div className="h-[220px] w-full min-h-[200px]">
            {revenueBars.every((b) => b.total === 0 && b.paid === 0) ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-400">
                لا فواتير بهذه العملة في الفترة
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueBars} margin={{ top: 28, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis
                    dataKey="labelShort"
                    tick={{ fontSize: 9, fill: "#6b7280" }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 9, fill: "#6b7280" }}
                    axisLine={false}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(0, 88, 171, 0.06)" }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="rounded-lg border border-gray-200 bg-white/95 px-2.5 py-2 text-xs shadow-lg backdrop-blur-sm">
                          <p className="font-semibold text-gray-800">{label}</p>
                          {payload.map((p, i) => (
                            <p key={i} className="tabular-nums text-gray-600">
                              {p.name}:{" "}
                              <CurrencyAmount amount={Number(p.value ?? 0)} currency={data.displayCurrency} />
                            </p>
                          ))}
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} verticalAlign="top" align="center" />
                  <Bar dataKey="total" name="إجمالي" fill="rgba(0, 88, 171, 0.85)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paid" name="محصّل" fill="rgba(34, 197, 94, 0.9)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <StatsExcelExportDialog
        open={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
        availableCurrencies={data.availableCurrencies}
        defaultCurrency={currencyFilter}
        defaultPreset={preset}
        defaultCustomFrom={customFrom}
        defaultCustomTo={customTo}
      />
    </div>
  );
}

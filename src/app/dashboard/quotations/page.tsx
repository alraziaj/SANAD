<<<<<<< HEAD
import { getClients } from "@/backend/actions/client-actions";
import { getQuotes } from "@/backend/actions/quote-actions";
import { getSettings } from "@/backend/actions/settings-actions";
import { prepareQuoteDraftFromWebsiteOrder } from "@/backend/actions/website-order-request-actions";
=======
import { ensureGeneralClient, getClientOptions } from "@/backend/actions/client-actions";
import { getQuotes } from "@/backend/actions/quote-actions";
import { getSettings } from "@/backend/actions/settings-actions";
import { prepareQuoteDraftFromWebsiteOrder } from "@/backend/actions/website-order-request-actions";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
>>>>>>> refs/remotes/origin/main
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import type { QuotePrefillFromWebsiteOrder } from "@/frontend/types/quote-from-order";
import { QuotationsPageClient } from "./quotations-page-client";

type PageProps = {
  searchParams?: Promise<{ fromOrder?: string }>;
};

<<<<<<< HEAD
=======
function toFiniteNumber(value: unknown, fallback = 0) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? parseFloat(value)
        : parseFloat(String(value));
  return Number.isFinite(n) ? n : fallback;
}

>>>>>>> refs/remotes/origin/main
export default async function DashboardQuotationsPage({ searchParams }: PageProps) {
  const sp = searchParams ? await searchParams : {};
  const fromOrderRaw = sp.fromOrder;
  const fromOrderId = typeof fromOrderRaw === "string" && fromOrderRaw.trim() ? fromOrderRaw.trim() : undefined;

<<<<<<< HEAD
  const [quotesRes, clientsRes, settingsRes] = await Promise.all([
    getQuotes({ limit: 200 }),
    getClients({ limit: 500 }),
    getSettings(),
  ]);

  if (!quotesRes.success || !clientsRes.success || !settingsRes.success) {
=======
  const [general, quotesRes, clientsRes, settingsRes] = await Promise.all([
    ensureGeneralClient(),
    getQuotes({ limit: 200 }),
    getClientOptions({ limit: 500 }),
    getSettings(),
  ]);

  if (!general.success || !quotesRes.success || !clientsRes.success || !settingsRes.success) {
>>>>>>> refs/remotes/origin/main
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">عروض الأسعار</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.</p>
      </div>
    );
  }

  const operatingCountries = parseOperatingCountries(settingsRes.data.operatingCountries);
<<<<<<< HEAD
=======
  const defaultCurrency = normalizeQuoteCurrencyCode(settingsRes.data.defaultCurrency);
  const defaultTaxRate = toFiniteNumber(settingsRes.data.defaultTaxRate, 0);
>>>>>>> refs/remotes/origin/main

  let quotePrefillFromOrder: QuotePrefillFromWebsiteOrder | null = null;
  let prefillError: string | null = null;

  if (fromOrderId) {
    const prep = await prepareQuoteDraftFromWebsiteOrder(fromOrderId);
    if (prep.success) quotePrefillFromOrder = prep.data;
    else prefillError = prep.error;
  }

  return (
    <div>
      {prefillError ? (
        <div
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          role="alert"
        >
          <strong className="font-semibold">تعذر تجهيز العرض من الطلب:</strong> {prefillError}
        </div>
      ) : null}
      <QuotationsPageClient
        initialQuotes={quotesRes.data.data}
<<<<<<< HEAD
        clients={clientsRes.data.data}
        operatingCountries={operatingCountries}
=======
        clients={clientsRes.data}
        generalClientId={general.data.id}
        operatingCountries={operatingCountries}
        defaultCurrency={defaultCurrency}
        defaultTaxRate={defaultTaxRate}
>>>>>>> refs/remotes/origin/main
        quotePrefillFromOrder={quotePrefillFromOrder}
      />
    </div>
  );
}

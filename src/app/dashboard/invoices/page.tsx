import { ensureGeneralClient, getClientOptions } from "@/backend/actions/client-actions";
import { getInvoices } from "@/backend/actions/invoice-actions";
import { getStores } from "@/backend/actions/store-actions";
import { getSettings } from "@/backend/actions/settings-actions";
import { getSession, requirePermissionOrRedirect } from "@/backend/auth-utils";
import { canEditConfirmedInvoiceBody } from "@/backend/confirmed-invoice-edit-privilege";
import { resolveEmployeeCurrencies, parseCountryCurrencyMap } from "@/backend/employee-currency-filter";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { InvoicesPageClient } from "./invoices-page-client";

function toFiniteNumber(value: unknown, fallback = 0) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? parseFloat(value)
        : parseFloat(String(value));
  return Number.isFinite(n) ? n : fallback;
}

export default async function DashboardInvoicesPage() {
  const access = await requirePermissionOrRedirect("invoices");
  const session = await getSession();
  const privilegedConfirmedEdit = canEditConfirmedInvoiceBody(session?.user?.email);
  const [general, invRes, clientsRes, settingsRes, storesRes] = await Promise.all([
    ensureGeneralClient(),
    // Default to showing all invoices so newly created manual invoices don't "disappear" after refresh.
    getInvoices({ limit: 500 }),
    getClientOptions({ limit: 500 }),
    getSettings(),
    getStores(),
  ]);

  if (!general.success || !invRes.success || !clientsRes.success || !settingsRes.success || !storesRes.success) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">الفواتير</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.</p>
      </div>
    );
  }

  const operatingCountries = parseOperatingCountries(settingsRes.data.operatingCountries);
  const defaultCurrency = normalizeQuoteCurrencyCode(settingsRes.data.defaultCurrency);
  const defaultTaxRate = toFiniteNumber(settingsRes.data.defaultTaxRate, 0);
  const taxRatesByCurrency =
    ((settingsRes.data as unknown as { taxRatesByCurrency?: unknown }).taxRatesByCurrency as Record<string, unknown> | undefined) ??
    {};
  const internationalWeightRequired = Boolean(
    (settingsRes.data as unknown as { internationalWeightRequired?: unknown }).internationalWeightRequired ?? true,
  );
  const internationalWeightUnitRaw =
    (settingsRes.data as unknown as { internationalWeightUnit?: unknown }).internationalWeightUnit;
  const internationalWeightUnit =
    typeof internationalWeightUnitRaw === "string" && internationalWeightUnitRaw.trim()
      ? internationalWeightUnitRaw.trim()
      : "kg";

  const countryCurrencyMap = parseCountryCurrencyMap(settingsRes.data);
  const employeeCurrencies = resolveEmployeeCurrencies(access, countryCurrencyMap);

  const warehouses = storesRes.data.map((s) => ({
    id: s.id,
    name: s.name,
    country: s.country,
    city: s.city,
  }));

  return (
    <InvoicesPageClient
      initialInvoices={invRes.data.data}
      initialListScope="all"
      clients={clientsRes.data}
      generalClientId={general.data.id}
      operatingCountries={operatingCountries}
      defaultCurrency={defaultCurrency}
      defaultTaxRate={defaultTaxRate}
      taxRatesByCurrency={taxRatesByCurrency}
      internationalWeightRequired={internationalWeightRequired}
      internationalWeightUnit={internationalWeightUnit}
      warehouses={warehouses}
      employeeCurrencies={employeeCurrencies}
      canEditConfirmedInvoiceBody={privilegedConfirmedEdit}
    />
  );
}

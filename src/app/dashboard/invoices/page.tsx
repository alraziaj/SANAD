<<<<<<< HEAD
import { getClients } from "@/backend/actions/client-actions";
import { getInvoices } from "@/backend/actions/invoice-actions";
import { getSettings } from "@/backend/actions/settings-actions";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { InvoicesPageClient } from "./invoices-page-client";

export default async function DashboardInvoicesPage() {
  const [invRes, clientsRes, settingsRes] = await Promise.all([
    getInvoices({ limit: 500, quoteConversionOnly: true }),
    getClients({ limit: 500 }),
    getSettings(),
  ]);

  if (!invRes.success || !clientsRes.success || !settingsRes.success) {
=======
import { ensureGeneralClient, getClientOptions } from "@/backend/actions/client-actions";
import { getInvoices } from "@/backend/actions/invoice-actions";
import { getSettings } from "@/backend/actions/settings-actions";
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
  const [general, invRes, clientsRes, settingsRes] = await Promise.all([
    ensureGeneralClient(),
    getInvoices({ limit: 500, quoteConversionOnly: true }),
    getClientOptions({ limit: 500 }),
    getSettings(),
  ]);

  if (!general.success || !invRes.success || !clientsRes.success || !settingsRes.success) {
>>>>>>> refs/remotes/origin/main
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">الفواتير</h1>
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

  return (
    <InvoicesPageClient
      initialInvoices={invRes.data.data}
      initialListScope="from_quote"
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
    />
  );
}

import { ensureGeneralClient, getClients } from "@/backend/actions/client-actions";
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
  const general = await ensureGeneralClient();
  const [invRes, clientsRes, settingsRes] = await Promise.all([
    getInvoices({ limit: 500, quoteConversionOnly: true }),
    getClients({ limit: 500 }),
    getSettings(),
  ]);

  if (!general.success || !invRes.success || !clientsRes.success || !settingsRes.success) {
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

  return (
    <InvoicesPageClient
      initialInvoices={invRes.data.data}
      initialListScope="from_quote"
      clients={clientsRes.data.data}
      generalClientId={general.data.id}
      operatingCountries={operatingCountries}
      defaultCurrency={defaultCurrency}
      defaultTaxRate={defaultTaxRate}
    />
  );
}

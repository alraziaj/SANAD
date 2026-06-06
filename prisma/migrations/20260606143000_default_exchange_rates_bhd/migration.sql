-- Align defaults: BHD base currency and 1 BHD = 10 SAR for new installs.
-- Existing rows keep stored values unless still on factory USD/{} defaults.
ALTER TABLE "CompanySettings" ALTER COLUMN "statsBaseCurrency" SET DEFAULT 'BHD';
ALTER TABLE "CompanySettings" ALTER COLUMN "currencyRates" SET DEFAULT '{"SAR":10}';

UPDATE "CompanySettings"
SET
  "statsBaseCurrency" = 'BHD',
  "currencyRates" = '{"SAR":10}'::jsonb
WHERE "statsBaseCurrency" = 'USD'
  AND ("currencyRates"::text = '{}' OR "currencyRates" IS NULL);

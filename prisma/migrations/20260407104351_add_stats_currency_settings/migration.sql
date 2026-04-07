-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "currencyRates" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "statsBaseCurrency" TEXT NOT NULL DEFAULT 'USD';

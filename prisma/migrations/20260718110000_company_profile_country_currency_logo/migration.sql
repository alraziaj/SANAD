-- AlterTable
ALTER TABLE "CompanyRegistrationRequest" ADD COLUMN IF NOT EXISTS "countryCode" TEXT NOT NULL DEFAULT 'SA';
ALTER TABLE "CompanyRegistrationRequest" ADD COLUMN IF NOT EXISTS "countryName" TEXT NOT NULL DEFAULT 'السعودية';
ALTER TABLE "CompanyRegistrationRequest" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'SAR';

-- AlterTable
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "countryCode" TEXT NOT NULL DEFAULT 'SA';
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "countryName" TEXT NOT NULL DEFAULT 'السعودية';
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'SAR';
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "logoStorageKey" TEXT;

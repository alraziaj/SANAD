-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "countryCurrencyMap" JSONB NOT NULL DEFAULT '{}';

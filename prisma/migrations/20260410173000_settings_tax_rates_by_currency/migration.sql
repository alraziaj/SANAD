-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "taxRatesByCurrency" JSONB NOT NULL DEFAULT '{}';


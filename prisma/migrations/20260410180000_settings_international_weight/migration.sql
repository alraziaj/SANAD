-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "internationalWeightRequired" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "internationalWeightUnit" TEXT NOT NULL DEFAULT 'kg';


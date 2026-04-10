-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "isInternational" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN "isInternational" BOOLEAN NOT NULL DEFAULT false;


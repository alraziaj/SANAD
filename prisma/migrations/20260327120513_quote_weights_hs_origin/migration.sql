-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "totalItemQuantity" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "totalWeight" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "QuoteItem" ADD COLUMN     "hsCode" TEXT,
ADD COLUMN     "origin" TEXT;

-- AlterTable Invoice: optional link to warehouse
ALTER TABLE "Invoice" ADD COLUMN "storeId" TEXT;

-- AlterTable Store: display name (backfill existing rows)
ALTER TABLE "Store" ADD COLUMN "name" TEXT NOT NULL DEFAULT 'مستودع';
ALTER TABLE "Store" ALTER COLUMN "name" DROP DEFAULT;

CREATE INDEX "Invoice_storeId_idx" ON "Invoice"("storeId");

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

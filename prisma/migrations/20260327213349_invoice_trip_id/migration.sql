-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "tripId" TEXT;

-- CreateIndex
CREATE INDEX "Invoice_tripId_idx" ON "Invoice"("tripId");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "ShipmentTrip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

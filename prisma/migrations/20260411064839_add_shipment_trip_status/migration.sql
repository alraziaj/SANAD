-- CreateEnum
CREATE TYPE "ShipmentTripStatus" AS ENUM ('SCHEDULED', 'ARRIVED', 'CANCELLED', 'POSTPONED');

-- AlterTable
ALTER TABLE "ShipmentTrip" ADD COLUMN     "status" "ShipmentTripStatus" NOT NULL DEFAULT 'SCHEDULED';

-- CreateIndex
CREATE INDEX "ShipmentTrip_status_idx" ON "ShipmentTrip"("status");

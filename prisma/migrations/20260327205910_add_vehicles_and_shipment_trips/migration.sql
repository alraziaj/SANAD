-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "nextTripNumber" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "tripPrefix" TEXT NOT NULL DEFAULT 'TRP';

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "tripId" TEXT;

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "driverName" TEXT NOT NULL,
    "vehicleType" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "countries" JSONB NOT NULL DEFAULT '[]',
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShipmentTrip" (
    "id" TEXT NOT NULL,
    "tripNumber" TEXT NOT NULL,
    "fromCountry" TEXT NOT NULL,
    "fromCity" TEXT NOT NULL,
    "toCountry" TEXT NOT NULL,
    "toCity" TEXT NOT NULL,
    "tripDate" TIMESTAMP(3) NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShipmentTrip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Vehicle_userId_idx" ON "Vehicle"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ShipmentTrip_tripNumber_key" ON "ShipmentTrip"("tripNumber");

-- CreateIndex
CREATE INDEX "ShipmentTrip_vehicleId_idx" ON "ShipmentTrip"("vehicleId");

-- CreateIndex
CREATE INDEX "ShipmentTrip_userId_idx" ON "ShipmentTrip"("userId");

-- CreateIndex
CREATE INDEX "ShipmentTrip_tripDate_idx" ON "ShipmentTrip"("tripDate");

-- CreateIndex
CREATE INDEX "Shipment_tripId_idx" ON "Shipment"("tripId");

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "ShipmentTrip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentTrip" ADD CONSTRAINT "ShipmentTrip_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentTrip" ADD CONSTRAINT "ShipmentTrip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

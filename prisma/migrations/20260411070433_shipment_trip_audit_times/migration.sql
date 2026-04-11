-- AlterTable
ALTER TABLE "ShipmentTrip" ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "lastPostponedAt" TIMESTAMP(3),
ADD COLUMN     "previousTripDateBeforePostpone" TIMESTAMP(3);

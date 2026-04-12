-- AlterTable
ALTER TABLE "WebsiteOrderRequest" ADD COLUMN     "cargoCategory" TEXT NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "cargoOtherDetail" TEXT,
ADD COLUMN     "declaredPrice" TEXT,
ADD COLUMN     "itemOrigin" TEXT,
ADD COLUMN     "shipmentScope" TEXT NOT NULL DEFAULT 'INTERNATIONAL';

-- AlterTable
ALTER TABLE "WebsiteOrderRequest" ADD COLUMN     "imageStorageKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "pickupDate" DROP NOT NULL;

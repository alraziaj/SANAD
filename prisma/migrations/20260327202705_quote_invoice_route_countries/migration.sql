-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "operatingCountries" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "fromCity" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "fromCountry" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "toCity" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "toCountry" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "fromCity" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "fromCountry" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "toCity" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "toCountry" TEXT NOT NULL DEFAULT '';

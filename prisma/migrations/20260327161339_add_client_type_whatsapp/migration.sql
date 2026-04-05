-- CreateEnum
CREATE TYPE "ClientType" AS ENUM ('COMPANY', 'INDIVIDUAL', 'GOVERNMENT', 'ORGANIZATION');

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "clientType" "ClientType" NOT NULL DEFAULT 'COMPANY',
ADD COLUMN     "whatsapp" TEXT;

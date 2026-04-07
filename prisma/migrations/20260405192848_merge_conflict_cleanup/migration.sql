-- CreateTable
CREATE TABLE "WebsiteOrderRequest" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "fullName" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "email" TEXT,
    "clientKind" "ClientType" NOT NULL,
    "cargoDescription" TEXT NOT NULL,
    "weightKg" DOUBLE PRECISION,
    "pieceCount" INTEGER,
    "totalVolume" TEXT,
    "pickupDate" TIMESTAMP(3) NOT NULL,
    "fromCountry" TEXT NOT NULL,
    "fromCity" TEXT NOT NULL,
    "toCountry" TEXT NOT NULL,
    "toCity" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteOrderRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WebsiteOrderRequest_createdAt_idx" ON "WebsiteOrderRequest"("createdAt");

-- CreateIndex
CREATE INDEX "WebsiteOrderRequest_status_idx" ON "WebsiteOrderRequest"("status");

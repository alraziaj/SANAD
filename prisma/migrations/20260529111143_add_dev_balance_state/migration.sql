-- CreateTable
CREATE TABLE "DevBalanceState" (
    "id" TEXT NOT NULL,
    "cards" JSONB NOT NULL DEFAULT '[]',
    "meta" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DevBalanceState_pkey" PRIMARY KEY ("id")
);

-- CreateEnum
CREATE TYPE "StoreMovementType" AS ENUM ('INVOICE_LINK', 'GOODS_RECEIPT');

-- CreateEnum
CREATE TYPE "StoreMovementStatus" AS ENUM ('LINKED', 'RECEIVED', 'DISBURSED');

-- CreateTable
CREATE TABLE "StoreMovement" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "type" "StoreMovementType" NOT NULL,
    "status" "StoreMovementStatus" NOT NULL,
    "clientName" TEXT NOT NULL,
    "movementDate" TIMESTAMP(3) NOT NULL,
    "linkedByUserId" TEXT,
    "keeperUserId" TEXT,
    "dispenserUserId" TEXT,
    "userId" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreMovementItem" (
    "id" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StoreMovementItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreMovement_storeId_idx" ON "StoreMovement"("storeId");

-- CreateIndex
CREATE INDEX "StoreMovement_invoiceId_idx" ON "StoreMovement"("invoiceId");

-- CreateIndex
CREATE INDEX "StoreMovement_userId_idx" ON "StoreMovement"("userId");

-- CreateIndex
CREATE INDEX "StoreMovement_movementDate_idx" ON "StoreMovement"("movementDate");

-- CreateIndex
CREATE INDEX "StoreMovement_status_idx" ON "StoreMovement"("status");

-- CreateIndex
CREATE INDEX "StoreMovement_keeperUserId_idx" ON "StoreMovement"("keeperUserId");

-- CreateIndex
CREATE INDEX "StoreMovement_dispenserUserId_idx" ON "StoreMovement"("dispenserUserId");

-- CreateIndex
CREATE INDEX "StoreMovementItem_movementId_idx" ON "StoreMovementItem"("movementId");

-- AddForeignKey
ALTER TABLE "StoreMovement" ADD CONSTRAINT "StoreMovement_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMovement" ADD CONSTRAINT "StoreMovement_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMovement" ADD CONSTRAINT "StoreMovement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMovement" ADD CONSTRAINT "StoreMovement_linkedByUserId_fkey" FOREIGN KEY ("linkedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMovement" ADD CONSTRAINT "StoreMovement_keeperUserId_fkey" FOREIGN KEY ("keeperUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMovement" ADD CONSTRAINT "StoreMovement_dispenserUserId_fkey" FOREIGN KEY ("dispenserUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMovementItem" ADD CONSTRAINT "StoreMovementItem_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "StoreMovement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

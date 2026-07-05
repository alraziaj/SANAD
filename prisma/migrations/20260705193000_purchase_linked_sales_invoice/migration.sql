-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN "linkedSalesInvoiceId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_linkedSalesInvoiceId_key" ON "Purchase"("linkedSalesInvoiceId");

-- CreateIndex
CREATE INDEX "Purchase_linkedSalesInvoiceId_idx" ON "Purchase"("linkedSalesInvoiceId");

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_linkedSalesInvoiceId_fkey" FOREIGN KEY ("linkedSalesInvoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

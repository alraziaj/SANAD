-- CreateTable
CREATE TABLE "InvoicePartialClaim" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "claimDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "invoiceTotal" DOUBLE PRECISION NOT NULL,
    "invoiceSubtotal" DOUBLE PRECISION NOT NULL,
    "invoiceTaxAmount" DOUBLE PRECISION NOT NULL,
    "taxRate" DOUBLE PRECISION NOT NULL,
    "claimSubtotal" DOUBLE PRECISION NOT NULL,
    "claimTaxAmount" DOUBLE PRECISION NOT NULL,
    "claimTotal" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoicePartialClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InvoicePartialClaim_invoiceId_idx" ON "InvoicePartialClaim"("invoiceId");

-- CreateIndex
CREATE INDEX "InvoicePartialClaim_clientId_idx" ON "InvoicePartialClaim"("clientId");

-- CreateIndex
CREATE INDEX "InvoicePartialClaim_userId_idx" ON "InvoicePartialClaim"("userId");

-- CreateIndex
CREATE INDEX "InvoicePartialClaim_claimDate_idx" ON "InvoicePartialClaim"("claimDate");

-- AddForeignKey
ALTER TABLE "InvoicePartialClaim" ADD CONSTRAINT "InvoicePartialClaim_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoicePartialClaim" ADD CONSTRAINT "InvoicePartialClaim_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoicePartialClaim" ADD CONSTRAINT "InvoicePartialClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

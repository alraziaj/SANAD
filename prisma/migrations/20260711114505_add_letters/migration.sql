-- CreateEnum
CREATE TYPE "LetterLanguage" AS ENUM ('AR', 'EN');

-- CreateTable
CREATE TABLE "Letter" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "language" "LetterLanguage" NOT NULL DEFAULT 'AR',
    "companyEntity" "InternalCompanyEntity" NOT NULL,
    "addressee" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "paragraph1" TEXT NOT NULL,
    "paragraph2" TEXT,
    "paragraph3" TEXT,
    "closing" TEXT,
    "includeSignature" BOOLEAN NOT NULL DEFAULT false,
    "signerName" TEXT,
    "signerPosition" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Letter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LetterAddresseeOption" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LetterAddresseeOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Letter_userId_createdAt_idx" ON "Letter"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LetterAddresseeOption_userId_idx" ON "LetterAddresseeOption"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LetterAddresseeOption_userId_value_key" ON "LetterAddresseeOption"("userId", "value");

-- AddForeignKey
ALTER TABLE "Letter" ADD CONSTRAINT "Letter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LetterAddresseeOption" ADD CONSTRAINT "LetterAddresseeOption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

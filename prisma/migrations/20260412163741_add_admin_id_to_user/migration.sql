-- AlterTable
ALTER TABLE "User" ADD COLUMN     "adminId" TEXT;

-- CreateIndex
CREATE INDEX "User_adminId_idx" ON "User"("adminId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

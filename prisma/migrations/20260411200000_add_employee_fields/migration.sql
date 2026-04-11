-- Add employee-management fields to the User table.
ALTER TABLE "User" ADD COLUMN "username"    TEXT;
ALTER TABLE "User" ADD COLUMN "position"    TEXT;
ALTER TABLE "User" ADD COLUMN "placeOfWork" TEXT;
ALTER TABLE "User" ADD COLUMN "permissions" TEXT NOT NULL DEFAULT '';

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

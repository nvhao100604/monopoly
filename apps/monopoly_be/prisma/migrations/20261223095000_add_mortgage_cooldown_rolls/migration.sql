-- AlterTable
ALTER TABLE "Player" ADD COLUMN "rollCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Property" ADD COLUMN "mortgagedAtRoll" INTEGER;

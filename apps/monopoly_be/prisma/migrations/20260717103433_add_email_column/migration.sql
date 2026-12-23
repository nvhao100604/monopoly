/*
  Warnings:

  - You are about to drop the column `passwordHash` on the `User` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[email]` on the table `User` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `email` to the `User` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "BoardState" ADD COLUMN     "endGameVotes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "pendingActionData" TEXT;

-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "doublesCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "getOutOfJailFreeCards" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'PLAYER';

-- AlterTable
ALTER TABLE "User" DROP COLUMN "passwordHash",
ADD COLUMN     "email" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "MatchHistory" (
    "id" TEXT NOT NULL,
    "gameSessionId" TEXT NOT NULL,
    "winnerId" TEXT NOT NULL,
    "winnerName" TEXT NOT NULL,
    "ranking" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchHistory_gameSessionId_key" ON "MatchHistory"("gameSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "GameSession_status_idx" ON "GameSession"("status");

-- CreateIndex
CREATE INDEX "Player_userId_idx" ON "Player"("userId");

-- CreateIndex
CREATE INDEX "Player_gameSessionId_isBankrupt_role_idx" ON "Player"("gameSessionId", "isBankrupt", "role");

-- CreateIndex
CREATE INDEX "Player_gameSessionId_turnOrder_idx" ON "Player"("gameSessionId", "turnOrder");

-- CreateIndex
CREATE INDEX "Property_ownerId_idx" ON "Property"("ownerId");

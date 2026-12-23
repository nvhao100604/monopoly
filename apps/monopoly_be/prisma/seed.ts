import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding database...');

  // 1. Tạo Users (dùng email thay vì passwordHash)
  const user1 = await prisma.user.upsert({
    where: { username: 'player1' },
    update: {},
    create: {
      email: 'player1@test.com',
      username: 'player1',
      wins: 0,
      losses: 0,
    },
  });

  const user2 = await prisma.user.upsert({
    where: { username: 'player2' },
    update: {},
    create: {
      email: 'player2@test.com',
      username: 'player2',
      wins: 0,
      losses: 0,
    },
  });

  const user3 = await prisma.user.upsert({
    where: { username: 'player3' },
    update: {},
    create: { email: 'player3@test.com', username: 'player3' },
  });

  const user4 = await prisma.user.upsert({
    where: { username: 'player4' },
    update: {},
    create: { email: 'player4@test.com', username: 'player4' },
  });

  // 2. Tạo GameSession (Cố định ID để frontend dễ test cứng nếu cần)
  const sessionId = 'test-session-123';
  const gameSession = await prisma.gameSession.upsert({
    where: { id: sessionId },
    update: {},
    create: {
      id: sessionId,
      status: 'PLAYING',
    },
  });

  const playerId1 = 'player-1-id';
  const playerId2 = 'player-2-id';
  const playerId3 = 'player-3-id';
  const playerId4 = 'player-4-id';

  // 3. Tạo BoardState
  await prisma.boardState.upsert({
    where: { gameSessionId: gameSession.id },
    update: { currentTurnId: playerId1 },
    create: {
      gameSessionId: gameSession.id,
      state: 'WAITING_ROLL',
      version: 1,
      currentTurnId: playerId1,
    },
  });

  // 4. Tạo Players trong GameSession
  await prisma.player.upsert({
    where: { id: playerId1 },
    update: {},
    create: { id: playerId1, userId: user1.id, gameSessionId: gameSession.id, position: 0, balance: 1500, turnOrder: 1 },
  });

  await prisma.player.upsert({
    where: { id: playerId2 },
    update: {},
    create: { id: playerId2, userId: user2.id, gameSessionId: gameSession.id, position: 0, balance: 1500, turnOrder: 2 },
  });

  await prisma.player.upsert({
    where: { id: playerId3 },
    update: {},
    create: { id: playerId3, userId: user3.id, gameSessionId: gameSession.id, position: 0, balance: 1500, turnOrder: 3 },
  });

  await prisma.player.upsert({
    where: { id: playerId4 },
    update: {},
    create: { id: playerId4, userId: user4.id, gameSessionId: gameSession.id, position: 0, balance: 1500, turnOrder: 4 },
  });

  console.log('Database seeding completed successfully!');
  console.log(`Test GameSession ID: ${gameSession.id}`);
  console.log(`Players: ${playerId1}, ${playerId2}, ${playerId3}, ${playerId4}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import { Test, TestingModule } from '@nestjs/testing';
import { RoomCleanupScheduler } from './room-cleanup.scheduler';
import { RoomService } from './room.service';
import { GameGateway } from '../game.gateway';

describe('RoomCleanupScheduler', () => {
  let scheduler: RoomCleanupScheduler;
  let roomService: {
    sweepAbandonedSessions: jest.Mock;
    kickStaleOfflinePlayers: jest.Mock;
  };
  let gameGateway: { broadcastPlayerLeft: jest.Mock };

  beforeEach(async () => {
    roomService = {
      sweepAbandonedSessions: jest.fn(),
      kickStaleOfflinePlayers: jest.fn(),
    };
    gameGateway = { broadcastPlayerLeft: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomCleanupScheduler,
        { provide: RoomService, useValue: roomService },
        { provide: GameGateway, useValue: gameGateway },
      ],
    }).compile();

    scheduler = module.get<RoomCleanupScheduler>(RoomCleanupScheduler);
  });

  it('gọi sweepAbandonedSessions của RoomService mỗi lần chạy', async () => {
    roomService.sweepAbandonedSessions.mockResolvedValue(2);

    await scheduler.sweepAbandonedRooms();

    expect(roomService.sweepAbandonedSessions).toHaveBeenCalledTimes(1);
  });

  it('không throw khi không có phòng nào bị xoá', async () => {
    roomService.sweepAbandonedSessions.mockResolvedValue(0);

    await expect(scheduler.sweepAbandonedRooms()).resolves.toBeUndefined();
  });

  it('kickOfflinePlayers gọi kickStaleOfflinePlayers và broadcastPlayerLeft cho từng người bị kick', async () => {
    const mockResult = {
      gameOver: false as const,
      removed: true,
      nextTurnId: 'p2',
    };
    roomService.kickStaleOfflinePlayers.mockResolvedValue([
      { sessionId: 'room-1', playerId: 'p1', result: mockResult },
    ]);

    await scheduler.kickOfflinePlayers();

    expect(roomService.kickStaleOfflinePlayers).toHaveBeenCalledTimes(1);
    expect(gameGateway.broadcastPlayerLeft).toHaveBeenCalledWith(
      'room-1',
      'p1',
      mockResult,
    );
  });
});

import { Test, TestingModule } from '@nestjs/testing';
import { RoomCleanupScheduler } from './room-cleanup.scheduler';
import { RoomService } from './room.service';

describe('RoomCleanupScheduler', () => {
  let scheduler: RoomCleanupScheduler;
  let roomService: { sweepAbandonedSessions: jest.Mock };

  beforeEach(async () => {
    roomService = { sweepAbandonedSessions: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomCleanupScheduler,
        { provide: RoomService, useValue: roomService },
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
});

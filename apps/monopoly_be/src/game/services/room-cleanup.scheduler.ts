import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RoomService } from './room.service';

/**
 * Định kỳ dọn các GameSession bị bỏ hoang (toàn bộ player OFFLINE quá lâu),
 * xem RoomService.sweepAbandonedSessions.
 */
@Injectable()
export class RoomCleanupScheduler {
  private readonly logger = new Logger(RoomCleanupScheduler.name);

  constructor(private readonly roomService: RoomService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sweepAbandonedRooms(): Promise<void> {
    const deletedCount = await this.roomService.sweepAbandonedSessions();
    if (deletedCount > 0) {
      this.logger.log(
        `Đã xoá ${deletedCount} phòng bỏ hoang (toàn bộ người chơi OFFLINE > 30 phút)`,
      );
    }
  }
}

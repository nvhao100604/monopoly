import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RoomService } from './room.service';
import { GameGateway } from '../game.gateway';

/**
 * Định kỳ dọn các GameSession bị bỏ hoang và kick người chơi OFFLINE > 10 phút
 * để tránh làm kẹt phòng hoặc kẹt vote hủy ván.
 */
@Injectable()
export class RoomCleanupScheduler {
  private readonly logger = new Logger(RoomCleanupScheduler.name);

  constructor(
    private readonly roomService: RoomService,
    private readonly gameGateway: GameGateway,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async kickOfflinePlayers(): Promise<void> {
    const kicked = await this.roomService.kickStaleOfflinePlayers();
    for (const item of kicked) {
      this.gameGateway.broadcastPlayerLeft(
        item.sessionId,
        item.playerId,
        item.result,
      );
    }
    if (kicked.length > 0) {
      this.logger.log(
        `Đã tự động kick ${kicked.length} người chơi OFFLINE > 10 phút`,
      );
    }
  }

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

import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RoomService } from './room.service';
import { GameGateway } from '../game.gateway';
import { RoomStateStore } from './room-state.store';
import { ChatService } from './chat.service';
import { InteractionService } from './interaction.service';

/**
 * Định kỳ dọn các GameSession bị bỏ hoang, giải phóng RAM phòng không hoạt động (Render Free 512MB)
 * và kick người chơi OFFLINE > 10 phút để tránh làm kẹt phòng hoặc kẹt vote hủy ván.
 */
@Injectable()
export class RoomCleanupScheduler {
  private readonly logger = new Logger(RoomCleanupScheduler.name);

  constructor(
    private readonly roomService: RoomService,
    private readonly gameGateway: GameGateway,
    @Optional() private readonly roomStateStore?: RoomStateStore,
    @Optional() private readonly chatService?: ChatService,
    @Optional() private readonly interactionService?: InteractionService,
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
    if (this.roomStateStore) {
      const evictedIds = await this.roomStateStore.sweepIdleRooms();
      for (const roomId of evictedIds) {
        this.chatService?.clearRoom(roomId);
        this.interactionService?.clearRoom(roomId);
      }
      if (evictedIds.length > 0) {
        this.logger.log(
          `[RAM GC] Đã giải phóng ${evictedIds.length} phòng không hoạt động khỏi RAM (còn ${this.roomStateStore.getActiveRoomCount()} phòng)`,
        );
      }
    }

    const deletedCount = await this.roomService.sweepAbandonedSessions();
    if (deletedCount > 0) {
      this.logger.log(
        `Đã xoá ${deletedCount} phòng bỏ hoang (toàn bộ người chơi OFFLINE > 30 phút)`,
      );
    }
  }
}

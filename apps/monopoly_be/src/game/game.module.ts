import { Module } from '@nestjs/common';
import { GameGateway } from './game.gateway';
import { GameController } from './game.controller';
import { GameEngineService } from './engine/game-engine.service';
import { RoomService } from './services/room.service';
import { TurnService } from './services/turn.service';
import { PropertyService } from './services/property.service';
import { ActionService } from './services/action.service';
import { WsThrottlerGuard } from './guards/ws-throttler.guard';
import { LatencyLoggingInterceptor } from './guards/latency-logging.interceptor';
import { RoomCleanupScheduler } from './services/room-cleanup.scheduler';
import { TransactionLedgerService } from './services/transaction-ledger.service';

@Module({
  controllers: [GameController],
  providers: [
    GameGateway,
    GameEngineService,
    RoomService,
    TurnService,
    PropertyService,
    ActionService,
    WsThrottlerGuard,
    LatencyLoggingInterceptor,
    RoomCleanupScheduler,
    TransactionLedgerService,
  ],
  exports: [RoomService, TurnService, PropertyService, ActionService],
})
export class GameModule {}

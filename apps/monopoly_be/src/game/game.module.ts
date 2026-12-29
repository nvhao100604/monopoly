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
import { ChatService } from './services/chat.service';
import { InteractionService } from './services/interaction.service';
import { RoomStateStore } from './services/room-state.store';
import { BuyoutService } from './services/buyout.service';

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
    ChatService,
    InteractionService,
    RoomStateStore,
    BuyoutService,
  ],
  exports: [
    RoomService,
    TurnService,
    PropertyService,
    ActionService,
    ChatService,
    InteractionService,
    RoomStateStore,
    BuyoutService,
  ],
})
export class GameModule {}

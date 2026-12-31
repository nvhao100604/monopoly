import { UseGuards, UseInterceptors, Optional } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RoomService, type BankruptcyResult } from './services/room.service';
import { TurnService } from './services/turn.service';
import { PropertyService } from './services/property.service';
import { ActionService } from './services/action.service';
import { ChatService } from './services/chat.service';
import {
  InteractionService,
  type TalismanStamp,
} from './services/interaction.service';
import {
  BuyoutService,
  type BuyoutRespondAction,
  type BuyoutTimeoutResult,
} from './services/buyout.service';
import { CardAction, GameCard } from './constants/board.constant';
import { WsThrottlerGuard } from './guards/ws-throttler.guard';
import { LatencyLoggingInterceptor } from './guards/latency-logging.interceptor';
import { corsOptions } from '../config/cors.config';

/** Helper: lấy message string từ unknown error */
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@UseGuards(WsThrottlerGuard)
@UseInterceptors(LatencyLoggingInterceptor)
@WebSocketGateway({
  cors: corsOptions,
  namespace: '/game',
})
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  // Map socket.id -> thông tin player đã xác thực từ DB khi JOIN_ROOM để tránh giả mạo tên/playerId
  private readonly socketPlayers = new Map<
    string,
    { gameSessionId: string; playerId: string; username: string; role: string }
  >();

  constructor(
    private readonly roomService: RoomService,
    private readonly turnService: TurnService,
    private readonly propertyService: PropertyService,
    private readonly actionService: ActionService,
    private readonly wsThrottlerGuard: WsThrottlerGuard,
    private readonly chatService: ChatService,
    private readonly interactionService: InteractionService,
    @Optional() private readonly buyoutService?: BuyoutService,
  ) {
    this.interactionService.registerActiveRoomChecker((sessionId) =>
      this.hasActiveSocketsInRoom(sessionId),
    );
  }

  private hasActiveSocketsInRoom(sessionId: string): boolean {
    if (!sessionId) return false;
    for (const info of this.socketPlayers.values()) {
      if (info.gameSessionId === sessionId) return true;
    }
    const serverLike = this.server as unknown as {
      adapter?: { rooms?: Map<string, Set<string>> };
      of?: (nsp: string) => { adapter?: { rooms?: Map<string, Set<string>> } };
    } | null;
    const roomSet =
      serverLike?.adapter?.rooms?.get(sessionId) ??
      serverLike?.of?.('/game')?.adapter?.rooms?.get(sessionId);
    return Boolean(roomSet && roomSet.size > 0);
  }

  private emitTalismanTriggered(
    sessionId: string,
    victimPlayerId: string,
    tilePosition: number,
    triggered: readonly TalismanStamp[],
    fallbackVictimName?: string,
  ): void {
    if (triggered.length === 0) return;
    let victimUsername = fallbackVictimName ?? '';
    if (!victimUsername) {
      for (const info of this.socketPlayers.values()) {
        if (
          info.gameSessionId === sessionId &&
          info.playerId === victimPlayerId
        ) {
          victimUsername = info.username;
          break;
        }
      }
    }
    const ownerUsernames = Array.from(
      new Set(triggered.map((t) => t.username)),
    );
    this.server.to(sessionId).emit('TALISMAN_TRIGGERED', {
      sessionId,
      tilePosition,
      victimPlayerId,
      victimUsername: victimUsername || 'Người chơi',
      ownerUsernames,
      talismanIds: triggered.map((t) => t.id),
    });
  }

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  async handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
    this.wsThrottlerGuard.clearClient(client.id);
    const bound = this.socketPlayers.get(client.id);
    this.socketPlayers.delete(client.id);
    if (bound) {
      client.volatile.to(bound.gameSessionId).emit('CHAT_TYPING', {
        playerId: bound.playerId,
        username: bound.username,
        isTyping: false,
      });

      // Nếu cùng người chơi này vẫn còn một tab/socket khác đang mở trong cùng phòng,
      // giữ nguyên trạng thái ONLINE và trỏ lại socketId DB về socket còn sống (không đánh dấu OFFLINE hay hủy đấu giá).
      let remainingSocketId: string | null = null;
      for (const [sockId, info] of this.socketPlayers.entries()) {
        if (
          info.gameSessionId === bound.gameSessionId &&
          info.playerId === bound.playerId
        ) {
          remainingSocketId = sockId;
          break;
        }
      }

      if (remainingSocketId) {
        await this.roomService
          .markPlayerOnline(bound.playerId, remainingSocketId)
          .catch(() => {});
        return;
      }
    }
    const offlineInfo = await this.roomService.markPlayerOffline(client.id);
    if (offlineInfo) {
      this.server.to(offlineInfo.gameSessionId).emit('PLAYER_STATUS_CHANGED', {
        playerId: offlineInfo.playerId,
        connectionStatus: 'OFFLINE',
        lastSeen: offlineInfo.lastSeen.toISOString(),
      });

      try {
        const cancelled =
          await this.actionService.cancelAuctionIfParticipantOffline(
            offlineInfo.gameSessionId,
            offlineInfo.playerId,
          );
        if (cancelled.auctionCancelled) {
          this.server.to(offlineInfo.gameSessionId).emit('AUCTION_ENDED', {
            auctionEnded: true,
            winnerId: null,
            finalPrice: 0,
            position: cancelled.position,
            nextTurnId: cancelled.nextTurnId,
            cancelledByOfflinePlayerId: cancelled.offlinePlayerId,
          });
          this.emitTurnEnded(offlineInfo.gameSessionId, {
            nextTurnId: cancelled.nextTurnId,
          });
        }
      } catch {
        // Không để lỗi phụ cản trở xử lý disconnect
      }
    }
  }

  @SubscribeMessage('JOIN_ROOM')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; role?: string },
  ) {
    try {
      const { gameSessionId, playerId, role = 'PLAYER' } = payload;
      // Socket join does not have username/userId natively yet so we rely on the REST API to actually create the player.
      // But if there's legacy socket join code, we might need a workaround. Wait, the REST API does joinRoom now.
      // If this is just to join the socket room:
      await client.join(gameSessionId);
      const onlineInfo = await this.roomService.markPlayerOnline(
        playerId,
        client.id,
      );
      if (onlineInfo) {
        this.socketPlayers.set(client.id, onlineInfo);
      }
      console.log(`Player ${playerId} joined room ${gameSessionId} as ${role}`);

      client.to(gameSessionId).emit('PLAYER_JOINED', {
        playerId,
        role,
        message: `Player ${playerId} has joined the game as ${role}`,
      });
      this.server.to(gameSessionId).emit('PLAYER_STATUS_CHANGED', {
        playerId,
        connectionStatus: 'ONLINE',
        lastSeen: new Date().toISOString(),
      });

      return { status: 'success', event: 'JOIN_ROOM', gameSessionId, role };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('ROLL_DICE')
  async handleRollDice(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;

      const activeTalismans =
        this.interactionService.getActiveTalismans(gameSessionId);

      const result = await this.turnService.rollAndMove(
        gameSessionId,
        playerId,
        activeTalismans,
      );
      this.interactionService.ensureCurrentTurn(gameSessionId, playerId);

      this.server.to(gameSessionId).emit('PLAYER_MOVED', {
        playerId,
        diceResult: result.dice,
        newPosition: result.player.position,
        naturalPosition: result.naturalPosition,
        passedGo: result.passedGo,
        landedCell: result.landedCell,
        balance: result.player.balance,
        nextTurnId: result.nextTurnId,
        propertyOwnerId: result.propertyOwnerId,
        propertyDetails: result.propertyDetails,
        rentPaid: result.rentPaid,
        rentReceiverId: result.rentReceiverId,
        chanceCard: result.chanceCard,
        communityChestCard: result.communityChestCard,
        jailTurns: result.player.jailTurns,
        rollCount: result.player.rollCount,
        forceStayInJail: result.forceStayInJail,
        wentToJailByDoubles: result.wentToJailByDoubles,
        rolledDoubleToGetOutOfJail: result.rolledDoubleToGetOutOfJail,
        isGoToJail: result.isGoToJail,
        needsUtilityRoll: result.needsUtilityRoll,
        utilityMultiplier: result.utilityMultiplier,
        cursedHit: result.cursedHit,
      });

      if (result.cursedHit && result.triggeredTalismans.length > 0) {
        const bound = this.socketPlayers.get(client.id);
        this.emitTalismanTriggered(
          gameSessionId,
          playerId,
          result.naturalPosition,
          result.triggeredTalismans,
          bound?.playerId === playerId ? bound.username : undefined,
        );
      }

      return { status: 'success', event: 'ROLL_DICE' };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      client.emit('ROLL_ERROR', msg);
      return { status: 'error', message: msg };
    }
  }

  @SubscribeMessage('ROLL_UTILITY')
  async handleRollUtility(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; position: number },
  ) {
    try {
      const { gameSessionId, playerId, position } = payload;
      const result = await this.propertyService.resolveUtilityRent(
        gameSessionId,
        playerId,
        position,
      );

      this.server.to(gameSessionId).emit('UTILITY_RENT_RESOLVED', {
        playerId,
        position,
        utilityDice: result.utilityDice,
        rentAmount: result.rentAmount,
        multiplier: result.multiplier,
        ownerId: result.ownerId,
        newBalance: result.newBalance,
        ownerNewBalance: result.ownerNewBalance,
      });

      return { status: 'success', event: 'ROLL_UTILITY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('PAY_RENT')
  async handlePayRent(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; position: number },
  ) {
    try {
      const { gameSessionId, playerId, position } = payload;
      const result = await this.propertyService.payRent(
        gameSessionId,
        playerId,
        position,
      );

      if (result.skipped) {
        this.emitTurnEnded(gameSessionId, {
          nextTurnId: result.nextTurnId,
        });
      } else {
        this.server.to(gameSessionId).emit('RENT_PAID', {
          payerId: playerId,
          ownerId: result.ownerId,
          rentAmount: result.rentAmount,
          payerNewBalance: result.payerNewBalance,
          ownerNewBalance: result.ownerNewBalance,
          nextTurnId: result.buyoutOffer ? null : result.nextTurnId,
          buyoutOffer: result.buyoutOffer ?? null,
        });
        if (result.buyoutOffer) {
          this.server
            .to(gameSessionId)
            .emit('BUYOUT_OFFER_AVAILABLE', result.buyoutOffer);
        }
      }

      return { status: 'success', event: 'PAY_RENT' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('BUY_PROPERTY')
  async handleBuyProperty(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId: string;
      playerId: string;
      position: number;
      nextTurnId?: string | null;
    },
  ) {
    try {
      const { gameSessionId, playerId, position, nextTurnId } = payload;

      const result = await this.propertyService.buyProperty(
        gameSessionId,
        playerId,
        position,
        nextTurnId,
      );

      this.server.to(gameSessionId).emit('PROPERTY_BOUGHT', {
        playerId,
        position,
        newBalance: result.player.balance,
      });

      if (result.turnEnded && result.nextTurnId) {
        if (result.transitionDelayMs > 0) {
          this.turnService.setTurnTransitionLock(
            gameSessionId,
            result.transitionDelayMs,
          );
        }
        this.emitTurnEnded(gameSessionId, {
          nextTurnId: result.nextTurnId,
          transitionDelayMs: result.transitionDelayMs,
        });
      }

      return {
        status: 'success',
        event: 'BUY_PROPERTY',
        turnEnded: result.turnEnded,
        nextTurnId: result.nextTurnId,
      };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('UPGRADE_PROPERTY')
  async handleUpgradeProperty(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId: string;
      playerId: string;
      position: number;
      nextTurnId?: string | null;
    },
  ) {
    try {
      const { gameSessionId, playerId, position, nextTurnId } = payload;

      const result = await this.propertyService.upgradeProperty(
        gameSessionId,
        playerId,
        position,
        nextTurnId,
      );

      this.server.to(gameSessionId).emit('PROPERTY_UPGRADED', {
        playerId,
        position,
        newBalance: result.player.balance,
        propertyDetails: {
          houses: result.property.houses,
          hotels: result.property.hotels,
        },
      });

      if (result.turnEnded && result.nextTurnId) {
        if (result.transitionDelayMs > 0) {
          this.turnService.setTurnTransitionLock(
            gameSessionId,
            result.transitionDelayMs,
          );
        }
        this.emitTurnEnded(gameSessionId, {
          nextTurnId: result.nextTurnId,
          transitionDelayMs: result.transitionDelayMs,
        });
      }

      return {
        status: 'success',
        event: 'UPGRADE_PROPERTY',
        turnEnded: result.turnEnded,
        nextTurnId: result.nextTurnId,
      };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('RESET_GAME')
  async handleResetGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string },
  ) {
    try {
      const { gameSessionId } = payload;
      await this.roomService.resetGame(gameSessionId);
      this.turnService.clearTurnTransitionLock(gameSessionId);
      this.buyoutService?.clearRoom(gameSessionId);
      this.chatService.clearRoom(gameSessionId);
      this.interactionService.clearRoom(gameSessionId);

      this.server.to(gameSessionId).emit('GAME_RESET');

      return { status: 'success', event: 'RESET_GAME' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('TOGGLE_READY')
  async handleToggleReady(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.roomService.togglePlayerReady(
        gameSessionId,
        playerId,
      );

      if (result.gameStarted) {
        const startDelayMs = 1200;
        this.turnService.setTurnTransitionLock(gameSessionId, startDelayMs);
        this.server.to(gameSessionId).emit('GAME_STARTED', {
          gameStatus: 'PLAYING',
          players: result.players,
          currentTurnId: result.currentTurnId,
          transitionDelayMs: startDelayMs,
        });
      } else {
        this.server.to(gameSessionId).emit('PLAYER_READY_UPDATED', {
          playerId: result.playerId,
          isReady: result.isReady,
          readyCount: result.readyCount,
          totalPlayers: result.totalPlayers,
        });
      }

      return { status: 'success', event: 'TOGGLE_READY', ...result };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  private emitBuyoutTimeout(
    gameSessionId: string,
    timeoutResult: BuyoutTimeoutResult,
  ) {
    this.server.to(gameSessionId).emit('BUYOUT_CANCELLED', {
      reason: 'TIMEOUT',
      tileId: timeoutResult.tileId,
      tileName: timeoutResult.tileName,
      buyerId: timeoutResult.buyerId,
      sellerId: timeoutResult.sellerId,
    });
    this.emitTurnEnded(gameSessionId, {
      nextTurnId: timeoutResult.nextTurnId,
      transitionDelayMs: timeoutResult.transitionDelayMs,
    });
  }

  @SubscribeMessage('INITIATE_BUYOUT')
  async handleInitiateBuyout(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      if (!this.buyoutService) {
        throw new Error('Dịch vụ mua lại đất chưa sẵn sàng');
      }
      const { gameSessionId, playerId } = payload;
      const result = await this.buyoutService.initiateBuyout(
        gameSessionId,
        playerId,
        (timeoutRes) => this.emitBuyoutTimeout(gameSessionId, timeoutRes),
      );
      this.server
        .to(gameSessionId)
        .emit('BUYOUT_NEGOTIATION_UPDATED', result.negotiation);
      return { status: 'success', event: 'INITIATE_BUYOUT', ...result };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('SKIP_BUYOUT')
  async handleSkipBuyout(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      if (!this.buyoutService) {
        throw new Error('Dịch vụ mua lại đất chưa sẵn sàng');
      }
      const { gameSessionId, playerId } = payload;
      const res = await this.buyoutService.skipBuyout(gameSessionId, playerId);
      this.server.to(gameSessionId).emit('BUYOUT_CANCELLED', {
        reason: 'SKIPPED',
        buyerId: playerId,
      });
      this.emitTurnEnded(gameSessionId, {
        nextTurnId: res.nextTurnId,
        transitionDelayMs: res.transitionDelayMs,
      });
      return { status: 'success', event: 'SKIP_BUYOUT' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('RESPOND_BUYOUT')
  async handleRespondBuyout(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId: string;
      playerId: string;
      action: BuyoutRespondAction;
      newPrice?: number;
    },
  ) {
    try {
      if (!this.buyoutService) {
        throw new Error('Dịch vụ mua lại đất chưa sẵn sàng');
      }
      const { gameSessionId, playerId, action, newPrice } = payload;
      const res = await this.buyoutService.respondBuyout(
        gameSessionId,
        playerId,
        action,
        newPrice,
        (timeoutRes) => this.emitBuyoutTimeout(gameSessionId, timeoutRes),
      );

      if (res.status === 'COUNTERED') {
        this.server
          .to(gameSessionId)
          .emit('BUYOUT_NEGOTIATION_UPDATED', res.negotiation);
      } else if (res.status === 'ACCEPTED') {
        this.server.to(gameSessionId).emit('BUYOUT_COMPLETED', res);
        this.emitTurnEnded(gameSessionId, {
          nextTurnId: res.nextTurnId,
          transitionDelayMs: res.transitionDelayMs,
        });
      } else {
        this.server.to(gameSessionId).emit('BUYOUT_CANCELLED', {
          reason: 'REJECTED',
          tileId: res.tileId,
          tileName: res.tileName,
          buyerId: res.buyerId,
          sellerId: res.sellerId,
          rejectedBy: res.rejectedBy,
        });
        this.emitTurnEnded(gameSessionId, {
          nextTurnId: res.nextTurnId,
          transitionDelayMs: res.transitionDelayMs,
        });
      }

      return {
        ...res,
        resultStatus: res.status,
        status: 'success',
        event: 'RESPOND_BUYOUT',
      };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('DELETE_ROOM')
  async handleDeleteRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string },
  ) {
    try {
      const { gameSessionId } = payload;
      await this.roomService.deleteRoom(gameSessionId);
      this.chatService.clearRoom(gameSessionId);
      this.interactionService.clearRoom(gameSessionId);
      this.server.to(gameSessionId).emit('ROOM_DELETED');
      return { status: 'success', event: 'DELETE_ROOM' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('APPLY_CARD_EFFECT')
  async handleApplyCardEffect(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; card: GameCard },
  ) {
    try {
      const { gameSessionId, playerId, card } = payload;
      const result = await this.actionService.applyCardEffectAction(
        gameSessionId,
        playerId,
        card,
      );

      this.server.to(gameSessionId).emit('PLAYER_MOVED', {
        playerId: result.playerId,
        balance: result.balance,
        updatedBalances: result.updatedBalances,
        newPosition: result.newPosition,
        naturalPosition: result.naturalPosition,
        passedGo: result.passedGo,
        isMoveBack: result.isMoveBack,
        isGoToJail: result.isGoToJail,
        jailTurns: result.jailTurns,
        getOutOfJailFreeCards: result.getOutOfJailFreeCards,
        propertyOwnerId: result.propertyOwnerId,
        propertyDetails: result.propertyDetails,
        rentPaid: result.rentPaid,
        rentReceiverId: result.rentReceiverId,
        utilityMultiplier: result.utilityMultiplier,
        needsUtilityRoll: result.needsUtilityRoll,
        landedCell: result.landedCell,
        nextTurnId: result.nextTurnId,
        chanceCard: result.chanceCard,
        communityChestCard: result.communityChestCard,
        diceResult: result.dice,
        isCardEffect: result.isCardEffect,
      });

      const isCardMovement =
        !result.isGoToJail &&
        typeof result.newPosition === 'number' &&
        (card?.action === CardAction.MOVE_TO ||
          card?.action === CardAction.MOVE_BY ||
          card?.action === CardAction.ADVANCE_TO_NEAREST_RAILROAD ||
          card?.action === CardAction.ADVANCE_TO_NEAREST_UTILITY);

      if (isCardMovement) {
        const triggered = this.interactionService.findTriggeredTalismans(
          gameSessionId,
          playerId,
          result.newPosition,
        );
        if (triggered.length > 0) {
          const bound = this.socketPlayers.get(client.id);
          this.emitTalismanTriggered(
            gameSessionId,
            playerId,
            result.newPosition,
            triggered,
            bound?.playerId === playerId ? bound.username : undefined,
          );
        }
      }

      return { status: 'success', event: 'APPLY_CARD_EFFECT' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  private emitTurnEnded(
    gameSessionId: string,
    payload: {
      nextTurnId: string | null;
      skippedOfflinePlayerId?: string;
      transitionDelayMs?: number;
    },
  ) {
    const talismansCleared = this.interactionService.advanceTurn(
      gameSessionId,
      payload.nextTurnId,
    );
    this.server.to(gameSessionId).emit('TURN_ENDED', {
      ...payload,
      talismansCleared,
    });
  }

  @SubscribeMessage('END_TURN')
  async handleEndTurn(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; nextTurnId: string; playerId?: string },
  ) {
    try {
      const { gameSessionId, nextTurnId } = payload;
      const bound = this.socketPlayers.get(client.id);
      const requesterPlayerId =
        bound?.gameSessionId === gameSessionId
          ? bound.playerId
          : payload.playerId;

      const res = await this.turnService.endTurn(
        gameSessionId,
        nextTurnId,
        requesterPlayerId,
      );
      if (res.changed) {
        this.emitTurnEnded(gameSessionId, {
          nextTurnId,
          transitionDelayMs: res.transitionDelayMs,
        });
      }
      return { status: 'success', event: 'END_TURN' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('PAY_JAIL_FINE')
  async handlePayJailFine(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const player = await this.actionService.payJailFine(
        gameSessionId,
        playerId,
      );

      this.server.to(gameSessionId).emit('JAIL_FINE_PAID', {
        playerId,
        newBalance: player.balance,
      });

      return { status: 'success', event: 'PAY_JAIL_FINE' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('USE_JAIL_CARD')
  async handleUseJailCard(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const player = await this.actionService.useJailCard(
        gameSessionId,
        playerId,
      );

      this.server.to(gameSessionId).emit('JAIL_CARD_USED', {
        playerId,
        getOutOfJailFreeCards: player.getOutOfJailFreeCards,
      });

      return { status: 'success', event: 'USE_JAIL_CARD' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('MORTGAGE_PROPERTY')
  async handleMortgageProperty(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; position: number },
  ) {
    try {
      const { gameSessionId, playerId, position } = payload;
      const result = await this.propertyService.mortgageProperty(
        gameSessionId,
        playerId,
        position,
      );

      this.server.to(gameSessionId).emit('PROPERTY_MORTGAGED', {
        playerId,
        position,
        newBalance: result.player.balance,
        mortgageValue: result.mortgageValue,
        mortgagedAtRoll: result.property.mortgagedAtRoll,
      });

      return { status: 'success', event: 'MORTGAGE_PROPERTY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('UNMORTGAGE_PROPERTY')
  async handleUnmortgageProperty(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; position: number },
  ) {
    try {
      const { gameSessionId, playerId, position } = payload;
      const result = await this.propertyService.unmortgageProperty(
        gameSessionId,
        playerId,
        position,
      );

      this.server.to(gameSessionId).emit('PROPERTY_UNMORTGAGED', {
        playerId,
        position,
        newBalance: result.player.balance,
      });

      return { status: 'success', event: 'UNMORTGAGE_PROPERTY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('FORCE_GO_TO_JAIL')
  async handleForceGoToJail(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.turnService.forceGoToJail(
        gameSessionId,
        playerId,
      );

      this.server.to(gameSessionId).emit('PLAYER_MOVED', {
        playerId,
        diceResult: null,
        newPosition: 10,
        naturalPosition: result.naturalPosition,
        passedGo: false,
        landedCell: result.landedCell,
        balance: result.player.balance,
        nextTurnId: result.nextTurnId,
        jailTurns: 1,
        forceStayInJail: false,
      });

      return { status: 'success', event: 'FORCE_GO_TO_JAIL' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('DECLINE_PROPERTY')
  async handleDeclineProperty(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId: string;
      position: number;
      nextTurnId: string;
      playerId?: string;
    },
  ) {
    try {
      const { gameSessionId, position, nextTurnId, playerId } = payload;
      const result = await this.actionService.startAuction(
        gameSessionId,
        position,
        nextTurnId,
        playerId,
      );
      if (result.auctionStarted) {
        this.server.to(gameSessionId).emit('AUCTION_STARTED', result);
      } else {
        this.emitTurnEnded(gameSessionId, { nextTurnId: result.nextTurnId });
      }
      return { status: 'success', event: 'DECLINE_PROPERTY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('PLACE_BID')
  async handlePlaceBid(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; amount: number },
  ) {
    try {
      const { gameSessionId, playerId, amount } = payload;
      const result = await this.actionService.placeBid(
        gameSessionId,
        playerId,
        amount,
      );
      if (result.auctionEnded) {
        this.server.to(gameSessionId).emit('AUCTION_ENDED', result);
        this.emitTurnEnded(gameSessionId, { nextTurnId: result.nextTurnId });
      } else {
        this.server.to(gameSessionId).emit('AUCTION_UPDATED', result);
      }
      return { status: 'success', event: 'PLACE_BID' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('PASS_BID')
  async handlePassBid(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.actionService.passBid(gameSessionId, playerId);
      if (result.auctionEnded) {
        this.server.to(gameSessionId).emit('AUCTION_ENDED', result);
        this.emitTurnEnded(gameSessionId, { nextTurnId: result.nextTurnId });
      } else {
        this.server.to(gameSessionId).emit('AUCTION_UPDATED', result);
      }
      return { status: 'success', event: 'PASS_BID' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('DECLARE_BANKRUPTCY')
  async handleDeclareBankruptcy(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.roomService.declareBankruptcy(
        gameSessionId,
        playerId,
      );

      this.server.to(gameSessionId).emit('PLAYER_BANKRUPT', { playerId });

      if (result.gameOver) {
        this.chatService.clearRoom(gameSessionId);
        this.interactionService.clearRoom(gameSessionId);
        this.server
          .to(gameSessionId)
          .emit('GAME_OVER', { ranking: result.ranking });
      } else if (result.nextTurnId) {
        this.emitTurnEnded(gameSessionId, { nextTurnId: result.nextTurnId });
      }
      return { status: 'success', event: 'DECLARE_BANKRUPTCY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  broadcastPlayerLeft(
    gameSessionId: string,
    playerId: string,
    result: BankruptcyResult,
  ): void {
    if (!this.server) return;

    this.server.to(gameSessionId).emit('PLAYER_LEFT', {
      playerId,
      removed: !result.gameOver && Boolean(result.removed),
      nextTurnId: result.gameOver ? null : (result.nextTurnId ?? null),
    });

    if (result.gameOver || !result.removed) {
      this.server.to(gameSessionId).emit('PLAYER_BANKRUPT', { playerId });
    }

    if (result.gameOver) {
      this.chatService.clearRoom(gameSessionId);
      this.interactionService.clearRoom(gameSessionId);
      this.server
        .to(gameSessionId)
        .emit('GAME_OVER', { ranking: result.ranking });
    } else if (result.nextTurnId) {
      this.emitTurnEnded(gameSessionId, { nextTurnId: result.nextTurnId });
    }
  }

  @SubscribeMessage('LEAVE_ROOM')
  async handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.roomService.leaveRoom(gameSessionId, playerId);
      this.broadcastPlayerLeft(gameSessionId, playerId, result);
      return { status: 'success', event: 'LEAVE_ROOM' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('SKIP_OFFLINE_TURN')
  async handleSkipOfflineTurn(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.roomService.skipOfflineTurn(
        gameSessionId,
        playerId,
      );

      this.emitTurnEnded(gameSessionId, {
        nextTurnId: result.nextTurnId,
        skippedOfflinePlayerId: result.skippedPlayerId,
      });

      return { status: 'success', event: 'SKIP_OFFLINE_TURN', ...result };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('VOTE_END_GAME')
  async handleVoteEndGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; playerId: string },
  ) {
    try {
      const { gameSessionId, playerId } = payload;
      const result = await this.roomService.voteEndGame(
        gameSessionId,
        playerId,
      );

      this.server.to(gameSessionId).emit('VOTE_END_UPDATED', {
        votes: result.votes,
        threshold: result.threshold,
        proposerId: playerId,
      });

      if (result.gameOver) {
        this.chatService.clearRoom(gameSessionId);
        this.interactionService.clearRoom(gameSessionId);
        this.server
          .to(gameSessionId)
          .emit('GAME_OVER', { ranking: result.ranking });
      }
      return { status: 'success', event: 'VOTE_END_GAME' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('DECLINE_END_GAME')
  async handleDeclineEndGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string },
  ) {
    try {
      const { gameSessionId } = payload;
      await this.roomService.cancelVoteEndGame(gameSessionId);

      this.server.to(gameSessionId).emit('VOTE_END_CANCELLED');
      return { status: 'success', event: 'DECLINE_END_GAME' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('GET_CHAT_HISTORY')
  handleGetChatHistory(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId?: string; sessionId?: string },
  ) {
    const bound = this.socketPlayers.get(client.id);
    const sessionId =
      bound?.gameSessionId ??
      payload?.sessionId ??
      payload?.gameSessionId ??
      '';
    return {
      ok: true,
      messages: this.chatService.getHistory(sessionId),
    };
  }

  @SubscribeMessage('SEND_CHAT')
  async handleSendChat(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId?: string;
      sessionId?: string;
      playerId?: string;
      username?: string;
      text: string;
    },
  ) {
    const bound = this.socketPlayers.get(client.id);
    const sessionId =
      bound?.gameSessionId ??
      payload?.sessionId ??
      payload?.gameSessionId ??
      '';
    const playerId = bound?.playerId ?? payload?.playerId ?? '';
    const username = bound?.username ?? payload?.username ?? 'Người chơi';
    const text = payload?.text ?? '';

    const participantsMap = new Map<string, string>();
    if (sessionId && text.includes('@')) {
      for (const info of this.socketPlayers.values()) {
        if (info.gameSessionId === sessionId) {
          participantsMap.set(info.playerId, info.username);
        }
      }
      try {
        const roomData = await this.roomService.getPlayersInSession(sessionId);
        for (const p of roomData.players) {
          if (p.id && p.user?.username) {
            participantsMap.set(p.id, p.user.username);
          }
        }
      } catch {
        // Fallback sang danh sách socket đang kết nối nếu truy vấn DB lỗi
      }
    }

    const participants = Array.from(participantsMap.entries()).map(
      ([id, name]) => ({
        playerId: id,
        username: name,
      }),
    );

    const result = this.chatService.addMessage({
      sessionId,
      playerId,
      username,
      text,
      participants,
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    this.server.to(sessionId).emit('CHAT_MESSAGE', result.message);
    client.volatile.to(sessionId).emit('CHAT_TYPING', {
      playerId,
      username,
      isTyping: false,
    });

    return { ok: true, id: result.message.id, message: result.message };
  }

  @SubscribeMessage('CHAT_TYPING')
  handleChatTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId?: string;
      sessionId?: string;
      playerId?: string;
      username?: string;
      isTyping: boolean;
    },
  ) {
    const bound = this.socketPlayers.get(client.id);
    const sessionId =
      bound?.gameSessionId ??
      payload?.sessionId ??
      payload?.gameSessionId ??
      '';
    const playerId = bound?.playerId ?? payload?.playerId ?? '';
    const username = bound?.username ?? payload?.username ?? 'Người chơi';

    if (!sessionId || !playerId) return;

    client.volatile.to(sessionId).emit('CHAT_TYPING', {
      playerId,
      username,
      isTyping: Boolean(payload?.isTyping),
    });
  }

  private async resolveRoomParticipantsMap(
    sessionId: string,
    mustIncludeIds: string[] = [],
  ): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (!sessionId) return map;

    for (const info of this.socketPlayers.values()) {
      if (info.gameSessionId === sessionId) {
        map.set(info.playerId, info.username);
      }
    }

    const missingAny = mustIncludeIds.some((id) => id && !map.has(id));
    if (map.size === 0 || missingAny) {
      try {
        const roomData = await this.roomService.getPlayersInSession(sessionId);
        for (const p of roomData.players) {
          if (p.id && p.user?.username) {
            map.set(p.id, p.user.username);
          }
        }
      } catch {
        // Fallback sang danh sách socketPlayers hiện có trong RAM
      }
    }

    return map;
  }

  @SubscribeMessage('GET_ACTIVE_TALISMANS')
  handleGetActiveTalismans(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId?: string; sessionId?: string },
  ) {
    const bound = this.socketPlayers.get(client.id);
    const sessionId =
      bound?.gameSessionId ??
      payload?.sessionId ??
      payload?.gameSessionId ??
      '';
    return {
      ok: true,
      talismans: this.interactionService.getActiveTalismans(sessionId),
      usedPlayerIds:
        this.interactionService.getUsedTalismanPlayerIds(sessionId),
    };
  }

  @SubscribeMessage('PLACE_TALISMAN')
  async handlePlaceTalisman(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId?: string;
      sessionId?: string;
      playerId?: string;
      username?: string;
      tilePosition: number;
    },
  ) {
    const bound = this.socketPlayers.get(client.id);
    const sessionId =
      bound?.gameSessionId ??
      payload?.sessionId ??
      payload?.gameSessionId ??
      '';
    const playerId = bound?.playerId ?? payload?.playerId ?? '';

    if (!sessionId || !playerId) {
      return { ok: false, error: 'Chưa xác thực người chơi trong phòng.' };
    }

    let username = bound?.username ?? payload?.username ?? 'Người chơi';
    let currentTurnId = this.interactionService.getCurrentTurnId(sessionId);

    if (!bound || !currentTurnId) {
      try {
        const sessionState =
          await this.roomService.getPlayersInSession(sessionId);
        if (sessionState.currentTurnId) {
          currentTurnId = sessionState.currentTurnId;
          this.interactionService.ensureCurrentTurn(sessionId, currentTurnId);
        }
        if (!bound) {
          const matchedPlayer = sessionState.players.find(
            (p) => p.id === playerId,
          );
          if (!matchedPlayer) {
            return { ok: false, error: 'Người chơi không thuộc phòng này.' };
          }
          username = matchedPlayer.user?.username ?? username;
        }
      } catch {
        if (!bound) {
          return { ok: false, error: 'Không thể xác thực thông tin phòng.' };
        }
      }
    }

    const result = this.interactionService.placeTalisman({
      sessionId,
      playerId,
      username,
      tilePosition: payload?.tilePosition,
      currentTurnId,
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    this.server.volatile.to(sessionId).emit('TALISMAN_PLACED', {
      id: result.talisman.id,
      playerId: result.talisman.playerId,
      username: result.talisman.username,
      tilePosition: result.talisman.tilePosition,
      angle: result.talisman.angle,
      expiresAt: result.talisman.expiresAt,
    });

    return { ok: true, talisman: result.talisman };
  }

  @SubscribeMessage('THROW_ITEM')
  async handleThrowItem(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId?: string;
      sessionId?: string;
      playerId?: string;
      fromUsername?: string;
      targetPlayerId: string;
      item: string;
    },
  ) {
    const bound = this.socketPlayers.get(client.id);
    const sessionId =
      bound?.gameSessionId ??
      payload?.sessionId ??
      payload?.gameSessionId ??
      '';
    const fromPlayerId = bound?.playerId ?? payload?.playerId ?? '';
    const targetPlayerId = payload?.targetPlayerId ?? '';

    if (!sessionId || !fromPlayerId || !targetPlayerId) {
      return { ok: false, error: 'Thiếu thông tin người ném hoặc mục tiêu.' };
    }

    const participants = await this.resolveRoomParticipantsMap(sessionId, [
      fromPlayerId,
      targetPlayerId,
    ]);
    const fromUsername =
      bound?.username ??
      participants.get(fromPlayerId) ??
      payload?.fromUsername ??
      'Người chơi';
    const targetUsername = participants.get(targetPlayerId) ?? 'Đối thủ';

    const result = this.interactionService.throwItem({
      sessionId,
      fromPlayerId,
      fromUsername,
      targetPlayerId,
      targetUsername,
      item: payload?.item,
      roomPlayerIds:
        participants.size > 0 ? new Set(participants.keys()) : undefined,
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    this.server.volatile.to(sessionId).emit('ITEM_THROWN', {
      id: result.event.id,
      fromPlayerId: result.event.fromPlayerId,
      fromUsername: result.event.fromUsername,
      targetPlayerId: result.event.targetPlayerId,
      targetUsername: result.event.targetUsername,
      item: result.event.item,
      createdAt: result.event.createdAt,
    });

    return { ok: true, id: result.event.id };
  }

  @SubscribeMessage('UPDATE_CHARACTER')
  async handleUpdateCharacter(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      gameSessionId?: string;
      sessionId?: string;
      playerId?: string;
      characterType: string;
    },
  ) {
    try {
      const bound = this.socketPlayers.get(client.id);
      const sessionId =
        bound?.gameSessionId ??
        payload?.gameSessionId ??
        payload?.sessionId ??
        '';
      const playerId = bound?.playerId ?? payload?.playerId ?? '';

      if (!sessionId || !playerId) {
        return {
          status: 'error',
          message: 'Thiếu thông tin phòng hoặc người chơi.',
        };
      }

      const result = await this.roomService.updateCharacterType(
        sessionId,
        playerId,
        payload?.characterType,
      );

      this.server.to(sessionId).emit('PLAYER_CHARACTER_UPDATED', {
        playerId: result.playerId,
        characterType: result.characterType,
      });

      return {
        status: 'success',
        event: 'UPDATE_CHARACTER',
        playerId: result.playerId,
        characterType: result.characterType,
      };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }
}

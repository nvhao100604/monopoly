import { UseGuards, UseInterceptors } from '@nestjs/common';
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
import { RoomService } from './services/room.service';
import { TurnService } from './services/turn.service';
import { PropertyService } from './services/property.service';
import { ActionService } from './services/action.service';
import { GameCard } from './constants/board.constant';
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

  constructor(
    private readonly roomService: RoomService,
    private readonly turnService: TurnService,
    private readonly propertyService: PropertyService,
    private readonly actionService: ActionService,
    private readonly wsThrottlerGuard: WsThrottlerGuard,
  ) {}

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  async handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
    this.wsThrottlerGuard.clearClient(client.id);
    const offlineInfo = await this.roomService.markPlayerOffline(client.id);
    if (offlineInfo) {
      this.server.to(offlineInfo.gameSessionId).emit('PLAYER_STATUS_CHANGED', {
        playerId: offlineInfo.playerId,
        connectionStatus: 'OFFLINE',
        lastSeen: offlineInfo.lastSeen.toISOString(),
      });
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
      await this.roomService.markPlayerOnline(playerId, client.id);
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

      const result = await this.turnService.rollAndMove(
        gameSessionId,
        playerId,
      );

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
        isGoToJail: result.isGoToJail,
        needsUtilityRoll: result.needsUtilityRoll,
        utilityMultiplier: result.utilityMultiplier,
      });

      return { status: 'success', event: 'ROLL_DICE' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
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
        this.server.to(gameSessionId).emit('TURN_ENDED', {
          nextTurnId: result.nextTurnId,
        });
      } else {
        this.server.to(gameSessionId).emit('RENT_PAID', {
          payerId: playerId,
          ownerId: result.ownerId,
          rentAmount: result.rentAmount,
          payerNewBalance: result.payerNewBalance,
          ownerNewBalance: result.ownerNewBalance,
          nextTurnId: result.nextTurnId,
        });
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
    payload: { gameSessionId: string; playerId: string; position: number },
  ) {
    try {
      const { gameSessionId, playerId, position } = payload;

      const result = await this.propertyService.buyProperty(
        gameSessionId,
        playerId,
        position,
      );

      this.server.to(gameSessionId).emit('PROPERTY_BOUGHT', {
        playerId,
        position,
        newBalance: result.player.balance,
      });

      return { status: 'success', event: 'BUY_PROPERTY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('UPGRADE_PROPERTY')
  async handleUpgradeProperty(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { gameSessionId: string; playerId: string; position: number },
  ) {
    try {
      const { gameSessionId, playerId, position } = payload;

      const result = await this.propertyService.upgradeProperty(
        gameSessionId,
        playerId,
        position,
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

      return { status: 'success', event: 'UPGRADE_PROPERTY' };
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

      this.server.to(gameSessionId).emit('GAME_RESET');

      return { status: 'success', event: 'RESET_GAME' };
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

      return { status: 'success', event: 'APPLY_CARD_EFFECT' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
    }
  }

  @SubscribeMessage('END_TURN')
  async handleEndTurn(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameSessionId: string; nextTurnId: string },
  ) {
    try {
      const { gameSessionId, nextTurnId } = payload;
      await this.turnService.endTurn(gameSessionId, nextTurnId);
      this.server.to(gameSessionId).emit('TURN_ENDED', { nextTurnId });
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
        this.server
          .to(gameSessionId)
          .emit('TURN_ENDED', { nextTurnId: result.nextTurnId });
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
        this.server
          .to(gameSessionId)
          .emit('TURN_ENDED', { nextTurnId: result.nextTurnId });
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
        this.server
          .to(gameSessionId)
          .emit('TURN_ENDED', { nextTurnId: result.nextTurnId });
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
        this.server
          .to(gameSessionId)
          .emit('GAME_OVER', { ranking: result.ranking });
      } else if (result.nextTurnId) {
        this.server
          .to(gameSessionId)
          .emit('TURN_ENDED', { nextTurnId: result.nextTurnId });
      }
      return { status: 'success', event: 'DECLARE_BANKRUPTCY' };
    } catch (error: unknown) {
      return { status: 'error', message: getErrorMessage(error) };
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

      this.server.to(gameSessionId).emit('PLAYER_LEFT', {
        playerId,
        removed: !result.gameOver && Boolean(result.removed),
        nextTurnId: result.gameOver ? null : (result.nextTurnId ?? null),
      });

      if (result.gameOver || !result.removed) {
        this.server.to(gameSessionId).emit('PLAYER_BANKRUPT', { playerId });
      }

      if (result.gameOver) {
        this.server
          .to(gameSessionId)
          .emit('GAME_OVER', { ranking: result.ranking });
      } else if (result.nextTurnId) {
        this.server
          .to(gameSessionId)
          .emit('TURN_ENDED', { nextTurnId: result.nextTurnId });
      }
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

      this.server.to(gameSessionId).emit('TURN_ENDED', {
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
}

import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BOARD_CELLS, CellType } from '../constants/board.constant';
import { TransactionLedgerService } from './transaction-ledger.service';
import { TurnService } from './turn.service';
import { RoomStateStore } from './room-state.store';

export const BUYOUT_MAX_ROUNDS = 5;
export const BUYOUT_RESPONSE_TIMEOUT_MS = 20_000;

export interface BuyoutOfferPayload {
  type: 'BUYOUT_OFFER';
  tileId: number;
  tileName: string;
  houses: number;
  buyerId: string;
  sellerId: string;
  sellerUsername: string;
  basePrice: number;
  buyerBalance: number;
  nextTurnId: string;
}

export interface ActiveNegotiation {
  tileId: number;
  tileName: string;
  houses: number;
  buyerId: string;
  buyerUsername: string;
  sellerId: string;
  sellerUsername: string;
  basePrice: number;
  currentOffer: number;
  proposerId: string;
  responderId: string;
  round: number;
  maxRounds: number;
  expiresAt: number;
  nextTurnId: string;
  buyerBalance: number;
}

export type BuyoutRespondAction = 'ACCEPT' | 'REJECT' | 'COUNTER';

export type BuyoutRespondResult =
  | {
      status: 'ACCEPTED';
      tileId: number;
      tileName: string;
      houses: number;
      buyerId: string;
      buyerUsername: string;
      sellerId: string;
      sellerUsername: string;
      finalPrice: number;
      buyerNewBalance: number;
      sellerNewBalance: number;
      nextTurnId: string;
      transitionDelayMs: number;
    }
  | {
      status: 'REJECTED';
      tileId: number;
      tileName: string;
      buyerId: string;
      sellerId: string;
      rejectedBy: string;
      nextTurnId: string;
      transitionDelayMs: number;
    }
  | {
      status: 'COUNTERED';
      negotiation: ActiveNegotiation;
    };

export interface BuyoutTimeoutResult {
  tileId: number;
  tileName: string;
  buyerId: string;
  sellerId: string;
  nextTurnId: string;
  transitionDelayMs: number;
}

/**
 * Công thức giá mua lại mặc định: 2 * (tile.price + tile.houses * tile.housePrice)
 */
export function calculateBaseBuyoutPrice(
  tilePrice: number,
  houses: number,
  housePrice: number,
): number {
  return 2 * (tilePrice + houses * housePrice);
}

@Injectable()
export class BuyoutService implements OnModuleDestroy {
  private readonly logger = new Logger(BuyoutService.name);
  private readonly negotiations = new Map<string, ActiveNegotiation>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly turnService: TurnService,
    private readonly ledger: TransactionLedgerService,
    @Optional() private readonly stateStore?: RoomStateStore,
  ) {}

  onModuleDestroy(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.negotiations.clear();
  }

  getActiveNegotiation(gameSessionId: string): ActiveNegotiation | null {
    return this.negotiations.get(gameSessionId) ?? null;
  }

  clearRoom(gameSessionId: string): void {
    this.clearTimer(gameSessionId);
    this.negotiations.delete(gameSessionId);
    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom) {
      hotRoom.activeNegotiation = null;
    }
  }

  private clearTimer(gameSessionId: string): void {
    const existing = this.timers.get(gameSessionId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(gameSessionId);
    }
  }

  private setNegotiationState(
    gameSessionId: string,
    negotiation: ActiveNegotiation | null,
  ): void {
    if (negotiation) {
      this.negotiations.set(gameSessionId, negotiation);
    } else {
      this.negotiations.delete(gameSessionId);
    }
    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom) {
      hotRoom.activeNegotiation = negotiation;
    }
  }

  private scheduleTimeout(
    gameSessionId: string,
    onTimeout?: (result: BuyoutTimeoutResult) => void,
    timeoutMs: number = BUYOUT_RESPONSE_TIMEOUT_MS,
  ): void {
    this.clearTimer(gameSessionId);
    const timer = setTimeout(() => {
      this.timers.delete(gameSessionId);
      void this.expireNegotiation(gameSessionId)
        .then((res) => {
          if (res && onTimeout) {
            onTimeout(res);
          }
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.error(
            `[Buyout] Lỗi tự động hủy thương lượng phòng ${gameSessionId}: ${msg}`,
          );
        });
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.timers.set(gameSessionId, timer);
  }

  /**
   * Người mua gửi đề nghị mua lại với giá khởi điểm `baseBuyoutPrice`.
   */
  async initiateBuyout(
    gameSessionId: string,
    buyerId: string,
    onTimeout?: (result: BuyoutTimeoutResult) => void,
  ): Promise<{ negotiation: ActiveNegotiation }> {
    const boardState = await this.prisma.boardState.findUnique({
      where: { gameSessionId },
    });

    if (
      !boardState ||
      boardState.state !== 'WAITING_BUYOUT_OFFER' ||
      boardState.currentTurnId !== buyerId ||
      !boardState.pendingActionData
    ) {
      throw new Error('Hiện không có đề nghị mua lại đất hợp lệ');
    }

    const offerData = JSON.parse(
      boardState.pendingActionData,
    ) as BuyoutOfferPayload;
    if (offerData.type !== 'BUYOUT_OFFER' || offerData.buyerId !== buyerId) {
      throw new Error('Dữ liệu đề nghị mua lại không hợp lệ');
    }

    const cell = BOARD_CELLS[offerData.tileId];
    if (!cell || cell.type !== CellType.PROPERTY) {
      throw new Error('Chỉ được mua lại ô đất màu thông thường');
    }

    const prop = await this.prisma.property.findUnique({
      where: {
        gameSessionId_position: { gameSessionId, position: offerData.tileId },
      },
    });
    if (
      !prop ||
      prop.ownerId !== offerData.sellerId ||
      prop.isMortgaged ||
      prop.hotels > 0
    ) {
      throw new Error(
        'Ô đất này không đủ điều kiện mua lại (đã có khách sạn hoặc đang thế chấp)',
      );
    }

    const buyer = await this.prisma.player.findUnique({
      where: { id: buyerId },
      include: { user: { select: { username: true } } },
    });
    const seller = await this.prisma.player.findUnique({
      where: { id: offerData.sellerId },
      include: { user: { select: { username: true } } },
    });
    if (!buyer || !seller || seller.isBankrupt) {
      throw new Error('Người chơi không hợp lệ để thương lượng');
    }

    const basePrice = calculateBaseBuyoutPrice(
      cell.price || 0,
      prop.houses,
      cell.housePrice || 50,
    );
    if (buyer.balance < basePrice) {
      throw new Error('Bạn không đủ tiền để đề nghị mua lại ô đất này');
    }

    const negotiation: ActiveNegotiation = {
      tileId: offerData.tileId,
      tileName: cell.name,
      houses: prop.houses,
      buyerId,
      buyerUsername: buyer.user?.username || 'Người mua',
      sellerId: seller.id,
      sellerUsername: seller.user?.username || 'Chủ đất',
      basePrice,
      currentOffer: basePrice,
      proposerId: buyerId,
      responderId: seller.id,
      round: 1,
      maxRounds: BUYOUT_MAX_ROUNDS,
      expiresAt: Date.now() + BUYOUT_RESPONSE_TIMEOUT_MS,
      nextTurnId: offerData.nextTurnId,
      buyerBalance: buyer.balance,
    };

    await this.prisma.boardState.update({
      where: { gameSessionId },
      data: {
        state: 'NEGOTIATING_BUYOUT',
        pendingActionData: JSON.stringify(negotiation),
      },
    });

    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom) {
      hotRoom.boardState.state = 'NEGOTIATING_BUYOUT';
      hotRoom.boardState.pendingActionData = JSON.stringify(negotiation);
      hotRoom.lastActivityAt = Date.now();
    }

    this.setNegotiationState(gameSessionId, negotiation);
    this.scheduleTimeout(gameSessionId, onTimeout);

    return { negotiation };
  }

  /**
   * Người mua bỏ qua quyền mua lại → kết thúc lượt (kích hoạt delay 1s).
   */
  async skipBuyout(
    gameSessionId: string,
    buyerId: string,
  ): Promise<{ nextTurnId: string; transitionDelayMs: number }> {
    const boardState = await this.prisma.boardState.findUnique({
      where: { gameSessionId },
    });

    if (
      !boardState ||
      boardState.state !== 'WAITING_BUYOUT_OFFER' ||
      boardState.currentTurnId !== buyerId ||
      !boardState.pendingActionData
    ) {
      throw new Error('Không thể bỏ qua mua lại ở trạng thái hiện tại');
    }

    const offerData = JSON.parse(
      boardState.pendingActionData,
    ) as BuyoutOfferPayload;
    const nextTurnId = offerData.nextTurnId || buyerId;

    this.clearRoom(gameSessionId);
    const endRes = await this.turnService.endTurn(
      gameSessionId,
      nextTurnId,
      buyerId,
      { bypassBuyoutLock: true },
    );

    return {
      nextTurnId,
      transitionDelayMs: endRes.transitionDelayMs,
    };
  }

  /**
   * Bên đang là `responderId` phản hồi: ACCEPT / REJECT / COUNTER.
   */
  async respondBuyout(
    gameSessionId: string,
    actorId: string,
    action: BuyoutRespondAction,
    newPrice?: number,
    onTimeout?: (result: BuyoutTimeoutResult) => void,
  ): Promise<BuyoutRespondResult> {
    const active = this.negotiations.get(gameSessionId);
    if (!active) {
      throw new Error('Không có phiên thương lượng nào đang diễn ra');
    }
    if (active.responderId !== actorId) {
      throw new Error('Không phải lượt phản hồi thương lượng của bạn');
    }

    this.clearTimer(gameSessionId);

    if (action === 'REJECT') {
      this.setNegotiationState(gameSessionId, null);
      const endRes = await this.turnService.endTurn(
        gameSessionId,
        active.nextTurnId,
        active.buyerId,
        { bypassBuyoutLock: true },
      );
      return {
        status: 'REJECTED',
        tileId: active.tileId,
        tileName: active.tileName,
        buyerId: active.buyerId,
        sellerId: active.sellerId,
        rejectedBy: actorId,
        nextTurnId: active.nextTurnId,
        transitionDelayMs: endRes.transitionDelayMs,
      };
    }

    if (action === 'COUNTER') {
      if (active.round >= active.maxRounds) {
        throw new Error(
          `Đã đạt giới hạn tối đa ${active.maxRounds} vòng trả giá — vui lòng Đồng ý hoặc Từ chối`,
        );
      }
      if (
        typeof newPrice !== 'number' ||
        !Number.isFinite(newPrice) ||
        !Number.isInteger(newPrice) ||
        newPrice <= 0
      ) {
        throw new Error('Mức giá đề nghị phải là số nguyên dương');
      }

      const buyer = await this.prisma.player.findUnique({
        where: { id: active.buyerId },
      });
      if (!buyer) {
        throw new Error('Người mua không hợp lệ');
      }
      if (actorId === active.buyerId && newPrice > buyer.balance) {
        throw new Error('Số tiền trả giá vượt quá số dư hiện có của bạn');
      }

      const nextNegotiation: ActiveNegotiation = {
        ...active,
        currentOffer: newPrice,
        proposerId: actorId,
        responderId: active.proposerId,
        round: active.round + 1,
        expiresAt: Date.now() + BUYOUT_RESPONSE_TIMEOUT_MS,
        buyerBalance: buyer.balance,
      };

      await this.prisma.boardState.update({
        where: { gameSessionId },
        data: {
          state: 'NEGOTIATING_BUYOUT',
          pendingActionData: JSON.stringify(nextNegotiation),
        },
      });

      const hotRoom = this.stateStore?.getRoom(gameSessionId);
      if (hotRoom) {
        hotRoom.boardState.pendingActionData = JSON.stringify(nextNegotiation);
        hotRoom.lastActivityAt = Date.now();
      }

      this.setNegotiationState(gameSessionId, nextNegotiation);
      this.scheduleTimeout(gameSessionId, onTimeout);

      return {
        status: 'COUNTERED',
        negotiation: nextNegotiation,
      };
    }

    // ACCEPT: chuyển tiền & chuyển chủ sở hữu (giữ nguyên số nhà)
    const txResult = await this.prisma.$transaction(async (tx) => {
      const buyer = await tx.player.findUnique({
        where: { id: active.buyerId },
      });
      const seller = await tx.player.findUnique({
        where: { id: active.sellerId },
      });
      const prop = await tx.property.findUnique({
        where: {
          gameSessionId_position: {
            gameSessionId,
            position: active.tileId,
          },
        },
      });

      if (!buyer || !seller || !prop || prop.ownerId !== active.sellerId) {
        throw new Error('Giao dịch mua lại không còn hợp lệ');
      }
      if (prop.isMortgaged || prop.hotels > 0) {
        throw new Error('Ô đất không đủ điều kiện chuyển nhượng');
      }
      if (buyer.balance < active.currentOffer) {
        throw new Error('Người mua không đủ số dư để thanh toán');
      }

      const updatedBuyer = await tx.player.update({
        where: { id: buyer.id },
        data: { balance: buyer.balance - active.currentOffer },
      });
      const updatedSeller = await tx.player.update({
        where: { id: seller.id },
        data: { balance: seller.balance + active.currentOffer },
      });
      await tx.property.update({
        where: { id: prop.id },
        data: { ownerId: buyer.id },
      });

      return {
        buyerNewBalance: updatedBuyer.balance,
        sellerNewBalance: updatedSeller.balance,
        houses: prop.houses,
      };
    });

    this.setNegotiationState(gameSessionId, null);

    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom) {
      const hotBuyer = hotRoom.players.get(active.buyerId);
      const hotSeller = hotRoom.players.get(active.sellerId);
      const hotProp = hotRoom.properties.get(active.tileId);
      if (hotBuyer) hotBuyer.balance = txResult.buyerNewBalance;
      if (hotSeller) hotSeller.balance = txResult.sellerNewBalance;
      if (hotProp) hotProp.ownerId = active.buyerId;
    }

    const endRes = await this.turnService.endTurn(
      gameSessionId,
      active.nextTurnId,
      active.buyerId,
      { bypassBuyoutLock: true },
    );

    void this.ledger.flush([
      {
        gameSessionId,
        fromPlayerId: active.buyerId,
        toPlayerId: active.sellerId,
        amount: active.currentOffer,
        reason: 'BUYOUT',
      },
    ]);

    return {
      status: 'ACCEPTED',
      tileId: active.tileId,
      tileName: active.tileName,
      houses: txResult.houses,
      buyerId: active.buyerId,
      buyerUsername: active.buyerUsername,
      sellerId: active.sellerId,
      sellerUsername: active.sellerUsername,
      finalPrice: active.currentOffer,
      buyerNewBalance: txResult.buyerNewBalance,
      sellerNewBalance: txResult.sellerNewBalance,
      nextTurnId: active.nextTurnId,
      transitionDelayMs: endRes.transitionDelayMs,
    };
  }

  /**
   * Tự động hủy thương lượng khi hết 20 giây không phản hồi và kết thúc lượt.
   */
  async expireNegotiation(
    gameSessionId: string,
  ): Promise<BuyoutTimeoutResult | null> {
    const active = this.negotiations.get(gameSessionId);
    if (!active) return null;

    this.clearTimer(gameSessionId);
    this.setNegotiationState(gameSessionId, null);

    const endRes = await this.turnService.endTurn(
      gameSessionId,
      active.nextTurnId,
      active.buyerId,
      { bypassBuyoutLock: true },
    );

    return {
      tileId: active.tileId,
      tileName: active.tileName,
      buyerId: active.buyerId,
      sellerId: active.sellerId,
      nextTurnId: active.nextTurnId,
      transitionDelayMs: endRes.transitionDelayMs,
    };
  }
}

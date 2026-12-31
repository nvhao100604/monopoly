import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GameEngineService } from '../engine/game-engine.service';
import { TransactionLedgerService } from './transaction-ledger.service';
import { TURN_TRANSITION_DELAY_MS } from './turn.service';
import {
  BOARD_CELLS,
  CellType,
  RAILROAD_RENTS,
  UTILITY_MULTIPLIER_1,
  UTILITY_MULTIPLIER_2,
} from '../constants/board.constant';

export const MORTGAGE_COOLDOWN_ROLLS = 2;

@Injectable()
export class PropertyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: GameEngineService,
    private readonly ledger: TransactionLedgerService,
  ) {}

  async buyProperty(
    gameSessionId: string,
    playerId: string,
    position: number,
    fallbackNextTurnId?: string | null,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player || player.gameSessionId !== gameSessionId) {
        throw new NotFoundException('Người chơi không hợp lệ');
      }

      const cell = BOARD_CELLS[position];
      if (
        !cell ||
        ![CellType.PROPERTY, CellType.RAILROAD, CellType.UTILITY].includes(
          cell.type,
        )
      ) {
        throw new Error('Ô này không thể mua');
      }

      if (!cell.price) {
        throw new Error('Ô này không có giá bán');
      }

      if (player.balance < cell.price) {
        throw new Error('Không đủ tiền để mua');
      }

      const existingProp = await tx.property.findUnique({
        where: { gameSessionId_position: { gameSessionId, position } },
      });
      if (existingProp) {
        throw new Error('Đất này đã có chủ');
      }

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: { balance: player.balance - cell.price },
      });

      const newProp = await tx.property.create({
        data: {
          gameSessionId,
          position,
          ownerId: playerId,
        },
      });

      // Chuyển luôn boardState sang WAITING_ROLL & gán nextTurnId ngay trong cùng transaction
      // để tránh thừa 1 vòng Socket/DB END_TURN và ngăn syncGameStateFromServer mở lại modal mua đất.
      let turnEnded = false;
      let nextTurnId: string | null = null;
      let transitionDelayMs = 0;

      const boardState = tx.boardState?.findUnique
        ? await tx.boardState.findUnique({ where: { gameSessionId } })
        : null;

      if (
        boardState &&
        boardState.state === 'WAITING_BUY' &&
        (!boardState.currentTurnId || boardState.currentTurnId === playerId)
      ) {
        let pendingNextTurnId: string | null = null;
        if (boardState.pendingActionData) {
          try {
            const parsed = JSON.parse(boardState.pendingActionData) as {
              nextTurnId?: string | null;
            };
            if (typeof parsed.nextTurnId === 'string' && parsed.nextTurnId) {
              pendingNextTurnId = parsed.nextTurnId;
            }
          } catch {
            // ignore malformed JSON
          }
        }

        const resolvedNextTurnId =
          pendingNextTurnId ?? fallbackNextTurnId ?? null;
        if (resolvedNextTurnId && tx.boardState?.update) {
          await tx.boardState.update({
            where: { gameSessionId },
            data: {
              currentTurnId: resolvedNextTurnId,
              state: 'WAITING_ROLL',
              pendingActionData: null,
            },
          });
          const isSwitchingPlayer =
            !boardState.currentTurnId ||
            boardState.currentTurnId !== resolvedNextTurnId;
          turnEnded = true;
          nextTurnId = resolvedNextTurnId;
          transitionDelayMs = isSwitchingPlayer ? TURN_TRANSITION_DELAY_MS : 0;
        }
      }

      return {
        player: updatedPlayer,
        property: newProp,
        auditPrice: cell.price,
        turnEnded,
        nextTurnId,
        transitionDelayMs,
      };
    });

    void this.ledger.flush([
      {
        gameSessionId,
        fromPlayerId: playerId,
        amount: result.auditPrice,
        reason: 'BUY_PROPERTY',
      },
    ]);

    return {
      player: result.player,
      property: result.property,
      turnEnded: result.turnEnded,
      nextTurnId: result.nextTurnId,
      transitionDelayMs: result.transitionDelayMs,
    };
  }

  async upgradeProperty(
    gameSessionId: string,
    playerId: string,
    position: number,
    fallbackNextTurnId?: string | null,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player || player.gameSessionId !== gameSessionId) {
        throw new NotFoundException('Người chơi không hợp lệ');
      }

      const cell = BOARD_CELLS[position];
      if (!cell || cell.type !== CellType.PROPERTY) {
        throw new Error('Chỉ có thể xây nhà trên ô Đất Thường');
      }

      const boardState = tx.boardState?.findUnique
        ? await tx.boardState.findUnique({ where: { gameSessionId } })
        : null;

      let pendingNextTurnId: string | null = null;
      if (boardState) {
        if (boardState.currentTurnId && boardState.currentTurnId !== playerId) {
          throw new Error('Không phải lượt của bạn');
        }
        if (boardState.state !== 'WAITING_UPGRADE') {
          throw new Error(
            'Chỉ có thể xây tối đa 1 nhà mỗi lần dừng chân tại ô đất của mình',
          );
        }
        if (boardState.pendingActionData) {
          try {
            const parsed = JSON.parse(boardState.pendingActionData) as {
              position?: number;
              nextTurnId?: string | null;
            };
            if (
              typeof parsed.position === 'number' &&
              parsed.position !== position
            ) {
              throw new Error('Bạn chỉ có thể xây nhà tại ô đất đang đứng');
            }
            if (typeof parsed.nextTurnId === 'string' && parsed.nextTurnId) {
              pendingNextTurnId = parsed.nextTurnId;
            }
          } catch (err) {
            if (
              err instanceof Error &&
              err.message === 'Bạn chỉ có thể xây nhà tại ô đất đang đứng'
            ) {
              throw err;
            }
          }
        }
      }

      const prop = await tx.property.findUnique({
        where: { gameSessionId_position: { gameSessionId, position } },
      });

      if (!prop || prop.ownerId !== playerId) {
        throw new Error('Bạn không sở hữu khu đất này');
      }

      if (prop.isMortgaged) {
        throw new Error('Không thể xây nhà trên khu đất đang thế chấp');
      }

      if (prop.hotels >= 1) {
        throw new Error('Khu đất này đã đạt cấp tối đa (Khách Sạn)');
      }

      const upgradeCost = cell.housePrice || 50;
      if (player.balance < upgradeCost) {
        throw new Error('Không đủ tiền để nâng cấp');
      }

      let newHouses = prop.houses;
      let newHotels = prop.hotels;

      if (prop.houses < 4) {
        newHouses += 1;
      } else {
        newHouses = 0;
        newHotels = 1;
      }

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: { balance: player.balance - upgradeCost },
      });

      const updatedProp = await tx.property.update({
        where: { id: prop.id },
        data: { houses: newHouses, hotels: newHotels },
      });

      // Chuyển luôn boardState sang WAITING_ROLL trong cùng transaction để chặn xây nhà liên tục
      let turnEnded = false;
      let nextTurnId: string | null = null;
      let transitionDelayMs = 0;

      if (boardState && tx.boardState?.update) {
        const resolvedNextTurnId =
          pendingNextTurnId ?? fallbackNextTurnId ?? null;
        if (resolvedNextTurnId) {
          await tx.boardState.update({
            where: { gameSessionId },
            data: {
              currentTurnId: resolvedNextTurnId,
              state: 'WAITING_ROLL',
              pendingActionData: null,
            },
          });
          const isSwitchingPlayer =
            !boardState.currentTurnId ||
            boardState.currentTurnId !== resolvedNextTurnId;
          turnEnded = true;
          nextTurnId = resolvedNextTurnId;
          transitionDelayMs = isSwitchingPlayer ? TURN_TRANSITION_DELAY_MS : 0;
        }
      }

      return {
        player: updatedPlayer,
        property: updatedProp,
        auditCost: upgradeCost,
        turnEnded,
        nextTurnId,
        transitionDelayMs,
      };
    });

    void this.ledger.flush([
      {
        gameSessionId,
        fromPlayerId: playerId,
        amount: result.auditCost,
        reason: 'UPGRADE_PROPERTY',
      },
    ]);

    return {
      player: result.player,
      property: result.property,
      turnEnded: result.turnEnded,
      nextTurnId: result.nextTurnId,
      transitionDelayMs: result.transitionDelayMs,
    };
  }

  async payRent(gameSessionId: string, playerId: string, position: number) {
    const result = await this.prisma.$transaction(async (tx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new NotFoundException('Người chơi không hợp lệ');

      const prop = await tx.property.findUnique({
        where: { gameSessionId_position: { gameSessionId, position } },
      });
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      let nextTurnId = boardState?.currentTurnId ?? null;
      if (boardState?.pendingActionData) {
        try {
          const actionData = JSON.parse(boardState.pendingActionData) as {
            nextTurnId?: string;
          };
          if (actionData.nextTurnId) nextTurnId = actionData.nextTurnId;
        } catch {
          // ignore
        }
      }

      const owner = prop?.ownerId
        ? await tx.player.findUnique({
            where: { id: prop.ownerId },
            include: { user: { select: { username: true } } },
          })
        : null;

      if (
        !prop ||
        !prop.ownerId ||
        prop.ownerId === playerId ||
        prop.isMortgaged ||
        !owner ||
        owner.isBankrupt
      ) {
        if (boardState && boardState.state !== 'WAITING_ROLL') {
          await tx.boardState.update({
            where: { gameSessionId },
            data: {
              currentTurnId: nextTurnId,
              state: 'WAITING_ROLL',
              pendingActionData: null,
            },
          });
        }
        return {
          rentAmount: 0,
          payerNewBalance: player.balance,
          ownerNewBalance: owner?.balance ?? 0,
          ownerId: prop?.ownerId ?? null,
          nextTurnId,
          skipped: true,
        };
      }

      const cell = BOARD_CELLS[position];
      if (cell.type === CellType.UTILITY) {
        throw new Error(
          'Ô Công Ty phải tung xúc xắc để tính tiền tô, không đóng tiền trực tiếp',
        );
      }
      let rentAmount = cell.baseRent || 0;

      if (cell.type === CellType.PROPERTY) {
        if (prop.hotels > 0) rentAmount = cell.rentHotel || 0;
        else if (prop.houses === 4) rentAmount = cell.rent4Houses || 0;
        else if (prop.houses === 3) rentAmount = cell.rent3Houses || 0;
        else if (prop.houses === 2) rentAmount = cell.rent2Houses || 0;
        else if (prop.houses === 1) rentAmount = cell.rent1House || 0;
      } else if (cell.type === CellType.RAILROAD) {
        const ownedRailroads = await tx.property.count({
          where: {
            gameSessionId,
            ownerId: prop.ownerId,
            position: { in: [5, 15, 25, 35] },
          },
        });
        rentAmount =
          RAILROAD_RENTS[Math.min(Math.max(ownedRailroads - 1, 0), 3)];
      }

      const updatedPayer = await tx.player.update({
        where: { id: playerId },
        data: { balance: player.balance - rentAmount },
      });

      await tx.player.update({
        where: { id: owner.id },
        data: { balance: owner.balance + rentAmount },
      });

      // Kiểm tra điều kiện được phép đề nghị mua lại đất:
      // Chỉ áp dụng cho ô đất màu (PROPERTY), không bị thế chấp, chưa xây khách sạn (hotels === 0)
      // và người mua còn đủ số dư cho giá mua lại mặc định = 2 * (price + houses * housePrice)
      const baseBuyoutPrice =
        cell.type === CellType.PROPERTY &&
        !prop.isMortgaged &&
        prop.hotels === 0
          ? 2 * ((cell.price || 0) + prop.houses * (cell.housePrice || 50))
          : 0;
      const canOfferBuyout =
        baseBuyoutPrice > 0 &&
        updatedPayer.balance >= baseBuyoutPrice &&
        nextTurnId !== null;

      const buyoutOffer = canOfferBuyout
        ? {
            type: 'BUYOUT_OFFER' as const,
            tileId: position,
            tileName: cell.name,
            houses: prop.houses,
            buyerId: playerId,
            sellerId: prop.ownerId,
            sellerUsername: owner.user?.username || 'Chủ đất',
            basePrice: baseBuyoutPrice,
            buyerBalance: updatedPayer.balance,
            nextTurnId: nextTurnId,
          }
        : null;

      if (buyoutOffer) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            currentTurnId: playerId,
            state: 'WAITING_BUYOUT_OFFER',
            pendingActionData: JSON.stringify(buyoutOffer),
          },
        });
      } else if (boardState && boardState.state !== 'WAITING_ROLL') {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            currentTurnId: nextTurnId,
            state: 'WAITING_ROLL',
            pendingActionData: null,
          },
        });
      }

      return {
        rentAmount,
        payerNewBalance: updatedPayer.balance,
        ownerNewBalance: owner.balance + rentAmount,
        ownerId: prop.ownerId,
        nextTurnId,
        skipped: false,
        buyoutOffer,
      };
    });

    if (!result.skipped && result.rentAmount > 0 && result.ownerId) {
      void this.ledger.flush([
        {
          gameSessionId,
          fromPlayerId: playerId,
          toPlayerId: result.ownerId,
          amount: result.rentAmount,
          reason: 'PAY_RENT',
        },
      ]);
    }

    return result;
  }

  async resolveUtilityRent(
    gameSessionId: string,
    playerId: string,
    position: number,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new NotFoundException('Người chơi không hợp lệ');

      const prop = await tx.property.findUnique({
        where: { gameSessionId_position: { gameSessionId, position } },
      });
      if (
        !prop ||
        !prop.ownerId ||
        prop.ownerId === playerId ||
        prop.isMortgaged
      ) {
        throw new Error('Ô này không cần tính tiền tô');
      }

      const utilityDice = this.engine.rollDice();

      // Ưu tiên hệ số multiplier đã được server lưu trong boardState.pendingActionData
      // (ví dụ thẻ Cơ Hội ADVANCE_TO_NEAREST_UTILITY ghi đè hệ số x10 dù chủ chỉ có 1 Công ty)
      let pendingMultiplier: number | null = null;
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (boardState?.pendingActionData) {
        try {
          const pending = JSON.parse(boardState.pendingActionData) as {
            type?: unknown;
            position?: unknown;
            multiplier?: unknown;
          };
          if (
            pending.type === 'UTILITY_ROLL' &&
            pending.position === position &&
            typeof pending.multiplier === 'number' &&
            pending.multiplier > 0
          ) {
            pendingMultiplier = pending.multiplier;
          }
        } catch {
          // ignore malformed pendingActionData and fallback to ownedUtilities count
        }
      }

      const ownedUtilities = await tx.property.count({
        where: {
          gameSessionId,
          ownerId: prop.ownerId,
          position: { in: [12, 28] },
        },
      });
      const defaultMultiplier =
        ownedUtilities === 2 ? UTILITY_MULTIPLIER_2 : UTILITY_MULTIPLIER_1;
      const multiplier = pendingMultiplier ?? defaultMultiplier;
      const rentAmount = utilityDice.total * multiplier;

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: { balance: player.balance - rentAmount },
      });

      const owner = await tx.player.findUnique({ where: { id: prop.ownerId } });
      if (owner) {
        await tx.player.update({
          where: { id: owner.id },
          data: { balance: owner.balance + rentAmount },
        });
      }

      return {
        utilityDice,
        rentAmount,
        multiplier,
        ownerId: prop.ownerId,
        newBalance: updatedPlayer.balance,
        ownerNewBalance: (owner?.balance ?? 0) + rentAmount,
      };
    });

    void this.ledger.flush([
      {
        gameSessionId,
        fromPlayerId: playerId,
        toPlayerId: result.ownerId,
        amount: result.rentAmount,
        reason: 'PAY_RENT',
      },
    ]);

    return result;
  }

  async getPlayerProperties(gameSessionId: string, playerId: string) {
    return this.prisma.property.findMany({
      where: { gameSessionId, ownerId: playerId },
      orderBy: { position: 'asc' },
    });
  }

  async mortgageProperty(
    gameSessionId: string,
    playerId: string,
    position: number,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const prop = await tx.property.findUnique({
        where: { gameSessionId_position: { gameSessionId, position } },
      });
      if (!prop || prop.ownerId !== playerId)
        throw new Error('Không sở hữu khu đất này');
      if (prop.isMortgaged) throw new Error('Khu đất đã bị thế chấp');

      const cell = BOARD_CELLS[position];
      const mortgageValue = Math.floor((cell.price || 0) / 2);

      const player = await tx.player.findUnique({ where: { id: playerId } });
      const mortgagedAtRoll = player!.rollCount ?? 0;
      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: { balance: player!.balance + mortgageValue },
      });

      await tx.property.update({
        where: { id: prop.id },
        data: { isMortgaged: true, mortgagedAtRoll, houses: 0, hotels: 0 },
      });

      return {
        player: updatedPlayer,
        property: {
          ...prop,
          isMortgaged: true,
          mortgagedAtRoll,
          houses: 0,
          hotels: 0,
        },
        mortgageValue,
      };
    });

    void this.ledger.flush([
      {
        gameSessionId,
        toPlayerId: playerId,
        amount: result.mortgageValue,
        reason: 'MORTGAGE',
      },
    ]);

    return result;
  }

  async unmortgageProperty(
    gameSessionId: string,
    playerId: string,
    position: number,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const prop = await tx.property.findUnique({
        where: { gameSessionId_position: { gameSessionId, position } },
      });
      if (!prop || prop.ownerId !== playerId)
        throw new Error('Không sở hữu khu đất này');
      if (!prop.isMortgaged) throw new Error('Khu đất chưa bị thế chấp');

      const cell = BOARD_CELLS[position];
      const mortgageValue = Math.floor((cell.price || 0) / 2);
      const unmortgageCost = Math.ceil((mortgageValue * 11) / 10);

      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (prop.mortgagedAtRoll !== null && prop.mortgagedAtRoll !== undefined) {
        const rollsSinceMortgage =
          (player!.rollCount ?? 0) - prop.mortgagedAtRoll;
        const remainingRolls = Math.max(
          0,
          MORTGAGE_COOLDOWN_ROLLS - rollsSinceMortgage,
        );
        if (remainingRolls > 0) {
          throw new Error(
            `Cần đổ xúc xắc thêm ${remainingRolls} lần nữa mới có thể chuộc đất`,
          );
        }
      }
      if (player!.balance < unmortgageCost)
        throw new Error('Không đủ tiền chuộc');

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: { balance: player!.balance - unmortgageCost },
      });

      await tx.property.update({
        where: { id: prop.id },
        data: { isMortgaged: false, mortgagedAtRoll: null },
      });

      return {
        player: updatedPlayer,
        property: { ...prop, isMortgaged: false, mortgagedAtRoll: null },
        auditCost: unmortgageCost,
      };
    });

    void this.ledger.flush([
      {
        gameSessionId,
        fromPlayerId: playerId,
        amount: result.auditCost,
        reason: 'UNMORTGAGE',
      },
    ]);

    return { player: result.player, property: result.property };
  }
}

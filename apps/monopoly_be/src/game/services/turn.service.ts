import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GameEngineService } from '../engine/game-engine.service';
import { TransactionLedgerService } from './transaction-ledger.service';
import { rollWeightedDice, type TalismanStamp } from './interaction.service';
import { RoomStateStore } from './room-state.store';
import {
  BOARD_CELLS,
  CellType,
  RAILROAD_RENTS,
  UTILITY_MULTIPLIER_1,
  UTILITY_MULTIPLIER_2,
  GameCard,
} from '../constants/board.constant';

export const TURN_TRANSITION_DELAY_MS = 1000;

@Injectable()
export class TurnService {
  private readonly turnLockUntil = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: GameEngineService,
    private readonly ledger: TransactionLedgerService,
    @Optional() private readonly stateStore?: RoomStateStore,
  ) {}

  setTurnTransitionLock(
    gameSessionId: string,
    delayMs: number = TURN_TRANSITION_DELAY_MS,
  ) {
    if (delayMs <= 0) return;
    this.turnLockUntil.set(gameSessionId, Date.now() + delayMs);
  }

  clearTurnTransitionLock(gameSessionId: string) {
    this.turnLockUntil.delete(gameSessionId);
  }

  getRemainingTurnLockMs(gameSessionId: string): number {
    const until = this.turnLockUntil.get(gameSessionId);
    if (!until) return 0;
    const remaining = until - Date.now();
    if (remaining <= 0) {
      this.turnLockUntil.delete(gameSessionId);
      return 0;
    }
    return remaining;
  }

  async rollAndMove(
    gameSessionId: string,
    playerId: string,
    activeTalismans: readonly TalismanStamp[] = [],
  ) {
    if (this.getRemainingTurnLockMs(gameSessionId) > 0) {
      throw new Error('Đang chuyển lượt, vui lòng chờ giây lát...');
    }

    const auditEntries: Prisma.TransactionCreateManyInput[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      const session = tx.gameSession?.findUnique
        ? await tx.gameSession.findUnique({
            where: { id: gameSessionId },
            select: { status: true },
          })
        : null;
      if (session && session.status === 'WAITING') {
        throw new Error(
          'Trận đấu chưa bắt đầu — hãy chờ tất cả người chơi bấm Sẵn sàng!',
        );
      }

      const player = await tx.player.findUnique({ where: { id: playerId } });

      if (!player || player.gameSessionId !== gameSessionId) {
        throw new NotFoundException('Người chơi không hợp lệ trong phiên này');
      }

      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });

      if (!boardState || boardState.currentTurnId !== playerId) {
        throw new Error('Không phải lượt của bạn');
      }
      if (
        boardState.state === 'WAITING_BUYOUT_OFFER' ||
        boardState.state === 'NEGOTIATING_BUYOUT'
      ) {
        throw new Error(
          'Đang trong quá trình thương lượng mua lại đất, chưa thể tung xúc xắc',
        );
      }
      if (boardState.state !== 'WAITING_ROLL') {
        throw new Error('Còn hành động đang chờ xử lý, chưa thể tung xúc xắc');
      }

      const dice =
        activeTalismans.length > 0 && player.jailTurns === 0
          ? rollWeightedDice(player.position, activeTalismans, playerId, {
              inJail: false,
            })
          : this.engine.rollDice();
      let currentJailTurns = player.jailTurns;
      let forceStayInJail = false;
      let newBalance = player.balance;
      let doublesCountUpdate = player.doublesCount;

      let rolledDoubleToGetOutOfJail = false;

      if (currentJailTurns > 0) {
        if (dice.isDouble) {
          currentJailTurns = 0;
          doublesCountUpdate = 0;
          rolledDoubleToGetOutOfJail = true;
        } else {
          if (currentJailTurns >= 3) {
            newBalance -= 50;
            auditEntries.push({
              gameSessionId,
              fromPlayerId: playerId,
              amount: 50,
              reason: 'JAIL_FINE_AUTO',
            });
            currentJailTurns = 0;
            doublesCountUpdate = 0;
            forceStayInJail = false;
          } else {
            currentJailTurns++;
            forceStayInJail = true;
            doublesCountUpdate = 0;
          }
        }
      } else {
        if (dice.isDouble) {
          doublesCountUpdate++;
        } else {
          doublesCountUpdate = 0;
        }
      }

      let newPosition = player.position;
      let passedGo = false;
      let landedCell = BOARD_CELLS[newPosition];
      let wentToJailByDoubles = false;

      if (doublesCountUpdate >= 3) {
        newPosition = 10;
        currentJailTurns = 1;
        doublesCountUpdate = 0;
        forceStayInJail = true;
        wentToJailByDoubles = true;
        passedGo = false;
        landedCell = BOARD_CELLS[10];
      } else if (!forceStayInJail && !rolledDoubleToGetOutOfJail) {
        const moveResult = this.engine.calculateNewPosition(
          player.position,
          dice.total,
        );
        newPosition = moveResult.newPosition;
        passedGo = moveResult.passedGo;
        landedCell = BOARD_CELLS[newPosition];
      }

      const naturalPosition = newPosition;

      if (passedGo && !forceStayInJail) {
        newBalance += 200;
        auditEntries.push({
          gameSessionId,
          toPlayerId: playerId,
          amount: 200,
          reason: 'PASS_GO',
        });
      }

      let propertyOwnerId: string | null = null;
      let rentPaid = 0;
      let rentReceiverId: string | null = null;
      let propertyDetails: {
        houses: number;
        hotels: number;
        isMortgaged: boolean;
        mortgagedAtRoll: number | null;
      } | null = null;

      let chanceCard: GameCard | null = null;
      let communityChestCard: GameCard | null = null;
      let jailTurnsUpdate = currentJailTurns;
      let utilityMultiplier: number | null = null;

      if (!forceStayInJail && !rolledDoubleToGetOutOfJail) {
        if (landedCell.type === CellType.GO_TO_JAIL) {
          newPosition = 10;
          jailTurnsUpdate = 1;
          passedGo = false;
        } else if (
          landedCell.type === CellType.INCOME_TAX ||
          landedCell.type === CellType.LUXURY_TAX
        ) {
          const taxAmount = landedCell.price || 0;
          newBalance -= taxAmount;
          auditEntries.push({
            gameSessionId,
            fromPlayerId: playerId,
            amount: taxAmount,
            reason:
              landedCell.type === CellType.INCOME_TAX
                ? 'INCOME_TAX'
                : 'LUXURY_TAX',
          });
        } else if (landedCell.type === CellType.CHANCE) {
          chanceCard = this.engine.drawChanceCard();
        } else if (landedCell.type === CellType.COMMUNITY_CHEST) {
          communityChestCard = this.engine.drawCommunityChestCard();
        } else if (
          [CellType.PROPERTY, CellType.RAILROAD, CellType.UTILITY].includes(
            landedCell.type,
          )
        ) {
          const prop = await tx.property.findUnique({
            where: {
              gameSessionId_position: { gameSessionId, position: newPosition },
            },
          });

          if (prop) {
            propertyOwnerId = prop.ownerId;
            propertyDetails = {
              houses: prop.houses,
              hotels: prop.hotels,
              isMortgaged: prop.isMortgaged,
              mortgagedAtRoll: prop.mortgagedAtRoll ?? null,
            };

            if (propertyOwnerId !== player.id && !prop.isMortgaged) {
              let rentToPay = landedCell.baseRent || 0;
              if (landedCell.type === CellType.PROPERTY) {
                if (prop.hotels > 0) rentToPay = landedCell.rentHotel || 0;
                else if (prop.houses === 4)
                  rentToPay = landedCell.rent4Houses || 0;
                else if (prop.houses === 3)
                  rentToPay = landedCell.rent3Houses || 0;
                else if (prop.houses === 2)
                  rentToPay = landedCell.rent2Houses || 0;
                else if (prop.houses === 1)
                  rentToPay = landedCell.rent1House || 0;
              } else if (landedCell.type === CellType.RAILROAD) {
                const ownedRailroads = await tx.property.count({
                  where: {
                    gameSessionId,
                    ownerId: propertyOwnerId,
                    position: { in: [5, 15, 25, 35] },
                  },
                });
                const rentIndex = Math.min(Math.max(ownedRailroads - 1, 0), 3);
                rentToPay = RAILROAD_RENTS[rentIndex];
              } else if (landedCell.type === CellType.UTILITY) {
                const ownedUtilities = await tx.property.count({
                  where: {
                    gameSessionId,
                    ownerId: propertyOwnerId,
                    position: { in: [12, 28] },
                  },
                });
                const multiplier =
                  ownedUtilities === 2
                    ? UTILITY_MULTIPLIER_2
                    : UTILITY_MULTIPLIER_1;
                utilityMultiplier = multiplier;
                rentToPay = 0;
              }

              if (rentToPay > 0 && propertyOwnerId !== null) {
                rentPaid = rentToPay;
                rentReceiverId = propertyOwnerId;
              }
            }
          }
        }
      }

      let nextTurnId = player.id;
      let state = 'WAITING_ROLL';
      let pendingActionData: string | null = null;

      if (!dice.isDouble || jailTurnsUpdate > 0) {
        const allPlayers = await tx.player.findMany({
          where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
          orderBy: { turnOrder: 'asc' },
        });
        const currentIndex = allPlayers.findIndex((p) => p.id === player.id);
        const nextIndex = (currentIndex + 1) % allPlayers.length;
        nextTurnId = allPlayers[nextIndex].id;
      }

      let needsAction = false;
      const isPropertyOrSpecialLand =
        !forceStayInJail && !rolledDoubleToGetOutOfJail;
      const isOwnableTile = [
        CellType.PROPERTY,
        CellType.RAILROAD,
        CellType.UTILITY,
      ].includes(landedCell.type);

      if (rentPaid > 0 && propertyOwnerId !== null) {
        state = 'WAITING_PAY';
        pendingActionData = JSON.stringify({
          type: 'PAY_RENT',
          position: newPosition,
          amount: rentPaid,
          ownerId: propertyOwnerId,
          nextTurnId,
        });
        needsAction = true;
      } else if (
        isPropertyOrSpecialLand &&
        propertyOwnerId === null &&
        landedCell.price &&
        landedCell.price > 0 &&
        isOwnableTile
      ) {
        state = 'WAITING_BUY';
        pendingActionData = JSON.stringify({
          type: 'BUY_PROPERTY',
          position: newPosition,
          price: landedCell.price,
          nextTurnId,
        });
        needsAction = true;
      } else if (
        isPropertyOrSpecialLand &&
        propertyOwnerId === player.id &&
        isOwnableTile
      ) {
        // Giữ lượt để người chơi xác nhận Xây nhà / Chuộc đất / Tiếp tục, tránh chuyển lượt sớm
        state = 'WAITING_UPGRADE';
        pendingActionData = JSON.stringify({
          type: 'UPGRADE_PROPERTY',
          position: newPosition,
          nextTurnId,
        });
        needsAction = true;
      } else if (
        isPropertyOrSpecialLand &&
        propertyOwnerId !== null &&
        propertyOwnerId !== player.id &&
        rentPaid === 0 &&
        utilityMultiplier === null &&
        isOwnableTile
      ) {
        // Ô đất đối thủ đang thế chấp (miễn tô) — giữ lượt đến khi người chơi đóng modal
        state = 'WAITING_MORTGAGED_ACK';
        pendingActionData = JSON.stringify({
          type: 'MORTGAGED_ACK',
          position: newPosition,
          nextTurnId,
        });
        needsAction = true;
      } else if (
        isPropertyOrSpecialLand &&
        (landedCell.type === CellType.INCOME_TAX ||
          landedCell.type === CellType.LUXURY_TAX)
      ) {
        // Ô Thuế — giữ lượt đến khi người chơi xác nhận popup nộp thuế
        state = 'WAITING_TAX_ACK';
        pendingActionData = JSON.stringify({
          type: 'TAX_ACK',
          position: newPosition,
          amount: landedCell.price || 0,
          nextTurnId,
        });
        needsAction = true;
      } else if (chanceCard || communityChestCard) {
        state = 'WAITING_CARD';
        pendingActionData = JSON.stringify({
          type: 'CARD',
          card: chanceCard || communityChestCard,
          nextTurnId,
        });
        needsAction = true;
      } else if (utilityMultiplier !== null) {
        state = 'WAITING_UTILITY_ROLL';
        pendingActionData = JSON.stringify({
          type: 'UTILITY_ROLL',
          multiplier: utilityMultiplier,
          position: newPosition,
          ownerId: propertyOwnerId,
          nextTurnId,
        });
        needsAction = true;
      }

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: {
          position: newPosition,
          balance: newBalance,
          jailTurns: jailTurnsUpdate,
          doublesCount: doublesCountUpdate,
          rollCount: (player.rollCount ?? 0) + 1,
        },
      });

      if (needsAction) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: { state, pendingActionData },
        });
      } else {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            currentTurnId: nextTurnId,
            state: 'WAITING_ROLL',
            pendingActionData: null,
          },
        });
        if (nextTurnId !== player.id) {
          this.setTurnTransitionLock(gameSessionId, TURN_TRANSITION_DELAY_MS);
        }
      }

      const triggeredTalismans =
        !forceStayInJail &&
        !rolledDoubleToGetOutOfJail &&
        !wentToJailByDoubles &&
        activeTalismans.length > 0
          ? activeTalismans.filter(
              (t) =>
                t.playerId !== playerId && t.tilePosition === naturalPosition,
            )
          : [];

      return {
        dice: {
          dice1: dice.dice1,
          dice2: dice.dice2,
          isDouble: dice.isDouble,
          total: dice.total,
        },
        passedGo,
        landedCell,
        player: updatedPlayer,
        nextTurnId,
        propertyOwnerId,
        propertyDetails,
        rentPaid,
        rentReceiverId,
        naturalPosition,
        chanceCard,
        communityChestCard,
        forceStayInJail,
        wentToJailByDoubles,
        rolledDoubleToGetOutOfJail,
        isGoToJail:
          wentToJailByDoubles ||
          (!forceStayInJail && landedCell.type === CellType.GO_TO_JAIL),
        utilityMultiplier,
        needsUtilityRoll: utilityMultiplier !== null,
        cursedHit: triggeredTalismans.length > 0,
        triggeredTalismans,
      };
    });

    void this.ledger.flush(auditEntries);

    return result;
  }

  async forceGoToJail(gameSessionId: string, playerId: string) {
    return this.prisma.$transaction(async (tx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new NotFoundException('Người chơi không hợp lệ');

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: {
          position: 10,
          jailTurns: 1,
          doublesCount: 0,
        },
      });

      const allPlayers = await tx.player.findMany({
        where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
        orderBy: { turnOrder: 'asc' },
      });
      const currentIndex = allPlayers.findIndex((p) => p.id === player.id);
      const nextIndex = (currentIndex + 1) % allPlayers.length;
      const nextTurnId = allPlayers[nextIndex].id;

      await tx.boardState.update({
        where: { gameSessionId },
        data: { currentTurnId: nextTurnId },
      });

      return {
        player: updatedPlayer,
        nextTurnId,
        landedCell: BOARD_CELLS[10],
        naturalPosition: player.position,
      };
    });
  }

  async endTurn(
    gameSessionId: string,
    nextTurnId: string,
    requesterPlayerId?: string,
    options?: { bypassBuyoutLock?: boolean },
  ): Promise<{ changed: boolean; transitionDelayMs: number }> {
    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom) {
      if (
        !options?.bypassBuyoutLock &&
        (hotRoom.boardState.state === 'WAITING_BUYOUT_OFFER' ||
          hotRoom.boardState.state === 'NEGOTIATING_BUYOUT')
      ) {
        return { changed: false, transitionDelayMs: 0 };
      }
      if (
        requesterPlayerId &&
        hotRoom.boardState.currentTurnId &&
        hotRoom.boardState.currentTurnId !== requesterPlayerId
      ) {
        return { changed: false, transitionDelayMs: 0 };
      }

      const isSwitchingPlayer =
        !hotRoom.boardState.currentTurnId ||
        hotRoom.boardState.currentTurnId !== nextTurnId;

      hotRoom.boardState.currentTurnId = nextTurnId;
      hotRoom.boardState.state = 'WAITING_ROLL';
      hotRoom.boardState.pendingActionData = null;

      const transitionDelayMs = isSwitchingPlayer
        ? TURN_TRANSITION_DELAY_MS
        : 0;
      if (transitionDelayMs > 0) {
        this.setTurnTransitionLock(gameSessionId, transitionDelayMs);
      }

      // Mốc kết thúc lượt: kích hoạt ghi nền ngay qua hàng đợi tuần tự (không chặn emit Socket.IO)
      this.stateStore?.markDirty(gameSessionId, {
        boardState: true,
        immediate: true,
      });

      return { changed: true, transitionDelayMs };
    }

    const boardState = this.prisma.boardState?.findUnique
      ? await this.prisma.boardState.findUnique({
          where: { gameSessionId },
        })
      : null;

    if (
      !options?.bypassBuyoutLock &&
      boardState &&
      (boardState.state === 'WAITING_BUYOUT_OFFER' ||
        boardState.state === 'NEGOTIATING_BUYOUT')
    ) {
      return { changed: false, transitionDelayMs: 0 };
    }

    if (
      requesterPlayerId &&
      boardState?.currentTurnId &&
      boardState.currentTurnId !== requesterPlayerId
    ) {
      return { changed: false, transitionDelayMs: 0 };
    }

    await this.prisma.boardState.update({
      where: { gameSessionId },
      data: {
        currentTurnId: nextTurnId,
        state: 'WAITING_ROLL',
        pendingActionData: null,
      },
    });

    const isSwitchingPlayer =
      !boardState?.currentTurnId || boardState.currentTurnId !== nextTurnId;
    const transitionDelayMs = isSwitchingPlayer ? TURN_TRANSITION_DELAY_MS : 0;
    if (transitionDelayMs > 0) {
      this.setTurnTransitionLock(gameSessionId, transitionDelayMs);
    }

    return { changed: true, transitionDelayMs };
  }
}

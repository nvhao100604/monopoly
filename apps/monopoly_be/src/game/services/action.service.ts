import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionLedgerService } from './transaction-ledger.service';
import {
  BOARD_CELLS,
  CellType,
  RAILROAD_RENTS,
  UTILITY_MULTIPLIER_1,
  UTILITY_MULTIPLIER_2,
  GameCard,
  CardAction,
} from '../constants/board.constant';

type PrismaTx = Prisma.TransactionClient;

interface AuctionData {
  type: string;
  position: number;
  minBid: number;
  highestBid: number;
  highestBidderId: string | null;
  activeBidders: string[];
  currentBidderIndex: number;
  nextTurnId: string;
}

export interface ApplyCardEffectResult {
  playerId: string;
  balance: number;
  newPosition: number;
  naturalPosition: number;
  passedGo: boolean;
  isMoveBack: boolean;
  isGoToJail: boolean;
  jailTurns: number;
  getOutOfJailFreeCards: number;
  propertyOwnerId: string | null;
  propertyDetails: {
    houses: number;
    hotels: number;
    isMortgaged: boolean;
  } | null;
  rentPaid: number;
  rentReceiverId: string | null;
  utilityMultiplier: number | null;
  needsUtilityRoll: boolean;
  landedCell: unknown;
  nextTurnId: string | null;
  chanceCard: GameCard | null;
  communityChestCard: GameCard | null;
  dice: null;
  isCardEffect: boolean;
  updatedBalances?: Array<{ playerId: string; balance: number }>;
}

export interface PlayerRecord {
  id: string;
  userId: string;
  gameSessionId: string;
  position: number;
  balance: number;
  jailTurns: number;
  getOutOfJailFreeCards: number;
  doublesCount: number;
  isBankrupt: boolean;
  turnOrder: number;
  role: string;
}

@Injectable()
export class ActionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: TransactionLedgerService,
  ) {}

  private async applyCardEffect(
    tx: PrismaTx,
    gameSessionId: string,
    playerId: string,
    card: GameCard,
    currentBalance: number,
    currentPosition: number,
    auditEntries: Prisma.TransactionCreateManyInput[],
  ) {
    let newBalance = currentBalance;
    let newPosition = currentPosition;
    let jailTurns: number | undefined = undefined;
    let passedGo = false;
    const updatedBalances: Array<{ playerId: string; balance: number }> = [];

    switch (card.action) {
      case CardAction.MONEY:
        newBalance += card.value || 0;
        auditEntries.push({
          gameSessionId,
          [card.value && card.value > 0 ? 'toPlayerId' : 'fromPlayerId']:
            playerId,
          amount: Math.abs(card.value || 0),
          reason: 'CARD_EFFECT',
        });
        break;
      case CardAction.MOVE_TO: {
        const targetPos = card.value || 0;
        if (targetPos < currentPosition && targetPos !== 10) {
          newBalance += 200;
          passedGo = true;
          auditEntries.push({
            gameSessionId,
            toPlayerId: playerId,
            amount: 200,
            reason: 'PASS_GO',
          });
        }
        newPosition = targetPos;
        break;
      }
      case CardAction.MOVE_BY: {
        const steps = card.value || 0;
        let nextPos = currentPosition + steps;
        if (nextPos >= 40) {
          nextPos = nextPos % 40;
          newBalance += 200;
          passedGo = true;
          auditEntries.push({
            gameSessionId,
            toPlayerId: playerId,
            amount: 200,
            reason: 'PASS_GO',
          });
        } else if (nextPos < 0) {
          nextPos = 40 + (nextPos % 40);
        }
        newPosition = nextPos;
        break;
      }
      case CardAction.GO_TO_JAIL:
        newPosition = 10;
        jailTurns = 1;
        break;
      case CardAction.PAY_ALL_PLAYERS: {
        const amount = card.value || 0;
        const players = await tx.player.findMany({
          where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
        });
        const others = (players as PlayerRecord[]).filter(
          (p) => p.id !== playerId,
        );
        const totalPay = amount * others.length;
        newBalance -= totalPay;
        for (const other of others) {
          const nextOtherBal = other.balance + amount;
          await tx.player.update({
            where: { id: other.id },
            data: { balance: nextOtherBal },
          });
          updatedBalances.push({ playerId: other.id, balance: nextOtherBal });
          auditEntries.push({
            gameSessionId,
            fromPlayerId: playerId,
            toPlayerId: other.id,
            amount,
            reason: 'CARD_EFFECT_PAY_ALL',
          });
        }
        break;
      }
      case CardAction.COLLECT_FROM_ALL_PLAYERS: {
        const amount = card.value || 0;
        const players = await tx.player.findMany({
          where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
        });
        const others = (players as PlayerRecord[]).filter(
          (p) => p.id !== playerId,
        );
        const totalCollect = amount * others.length;
        newBalance += totalCollect;
        for (const other of others) {
          const nextOtherBal = other.balance - amount;
          await tx.player.update({
            where: { id: other.id },
            data: { balance: nextOtherBal },
          });
          updatedBalances.push({ playerId: other.id, balance: nextOtherBal });
          auditEntries.push({
            gameSessionId,
            fromPlayerId: other.id,
            toPlayerId: playerId,
            amount,
            reason: 'CARD_EFFECT_COLLECT_ALL',
          });
        }
        break;
      }
      case CardAction.ADVANCE_TO_NEAREST_RAILROAD: {
        const railroads = [5, 15, 25, 35];
        let nextRR = railroads.find((pos) => pos > currentPosition);
        if (nextRR === undefined) {
          nextRR = railroads[0];
          newBalance += 200;
          passedGo = true;
          auditEntries.push({
            gameSessionId,
            toPlayerId: playerId,
            amount: 200,
            reason: 'PASS_GO',
          });
        }
        newPosition = nextRR;
        break;
      }
      case CardAction.ADVANCE_TO_NEAREST_UTILITY: {
        const utilities = [12, 28];
        let nextUtil = utilities.find((pos) => pos > currentPosition);
        if (nextUtil === undefined) {
          nextUtil = utilities[0];
          newBalance += 200;
          passedGo = true;
          auditEntries.push({
            gameSessionId,
            toPlayerId: playerId,
            amount: 200,
            reason: 'PASS_GO',
          });
        }
        newPosition = nextUtil;
        break;
      }
      case CardAction.GET_OUT_OF_JAIL_FREE: {
        await tx.player.update({
          where: { id: playerId },
          data: { getOutOfJailFreeCards: { increment: 1 } },
        });
        break;
      }
      case CardAction.REPAIR_PROPERTY: {
        const houseCost = card.houseCost ?? 25;
        const hotelCost = card.hotelCost ?? 100;
        const ownedProps = await tx.property.findMany({
          where: { gameSessionId, ownerId: playerId },
          select: { houses: true, hotels: true },
        });
        let totalHouses = 0;
        let totalHotels = 0;
        for (const prop of ownedProps) {
          totalHouses += prop.houses ?? 0;
          totalHotels += prop.hotels ?? 0;
        }
        const totalRepair = totalHouses * houseCost + totalHotels * hotelCost;
        if (totalRepair > 0) {
          newBalance -= totalRepair;
          auditEntries.push({
            gameSessionId,
            fromPlayerId: playerId,
            amount: totalRepair,
            reason: 'CARD_EFFECT_REPAIR',
          });
        }
        break;
      }
    }

    return { newBalance, newPosition, jailTurns, passedGo, updatedBalances };
  }

  async applyCardEffectAction(
    gameSessionId: string,
    playerId: string,
    card: GameCard,
  ): Promise<ApplyCardEffectResult> {
    const auditEntries: Prisma.TransactionCreateManyInput[] = [];

    const result = await this.prisma.$transaction(async (tx: PrismaTx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new NotFoundException('Player not found');

      const effect = await this.applyCardEffect(
        tx,
        gameSessionId,
        playerId,
        card,
        player.balance,
        player.position,
        auditEntries,
      );

      let newBalance = effect.newBalance;
      const newPosition = effect.newPosition;
      const jailTurnsUpdate =
        effect.jailTurns !== undefined ? effect.jailTurns : player.jailTurns;

      let propertyOwnerId: string | null = null;
      let propertyDetails: {
        houses: number;
        hotels: number;
        isMortgaged: boolean;
      } | null = null;
      let rentPaid = 0;
      let rentReceiverId: string | null = null;
      let utilityMultiplier: number | null = null;

      const landedCell = BOARD_CELLS[newPosition];
      const naturalPosition = newPosition;

      if (newPosition !== player.position && jailTurnsUpdate === 0) {
        if (
          landedCell.type === CellType.INCOME_TAX ||
          landedCell.type === CellType.LUXURY_TAX
        ) {
          const taxAmount = landedCell.price || 0;
          newBalance -= taxAmount;
          auditEntries.push({
            gameSessionId,
            fromPlayerId: playerId,
            amount: taxAmount,
            reason: 'TAX',
          });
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
                if (card.action === CardAction.ADVANCE_TO_NEAREST_RAILROAD) {
                  rentToPay *= 2;
                }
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
                utilityMultiplier =
                  card.action === CardAction.ADVANCE_TO_NEAREST_UTILITY
                    ? 10
                    : multiplier;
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

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: {
          position: newPosition,
          balance: newBalance,
          jailTurns: jailTurnsUpdate,
        },
      });

      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      let nextTurnId = player.id;
      if (boardState?.pendingActionData) {
        try {
          const actionData = JSON.parse(boardState.pendingActionData) as {
            nextTurnId?: string;
          };
          if (actionData.nextTurnId) nextTurnId = actionData.nextTurnId;
        } catch {
          // keep default nextTurnId
        }
      }

      let state = 'WAITING_ROLL';
      let pendingActionData: string | null = null;
      let needsAction = false;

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
        propertyOwnerId === null &&
        landedCell.price &&
        landedCell.price > 0 &&
        [CellType.PROPERTY, CellType.RAILROAD, CellType.UTILITY].includes(
          landedCell.type,
        )
      ) {
        state = 'WAITING_BUY';
        pendingActionData = JSON.stringify({
          type: 'BUY_PROPERTY',
          position: newPosition,
          price: landedCell.price,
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

      if (!needsAction) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            currentTurnId: nextTurnId,
            state: 'WAITING_ROLL',
            pendingActionData: null,
          },
        });
      } else {
        await tx.boardState.update({
          where: { gameSessionId },
          data: { state, pendingActionData },
        });
      }

      return {
        playerId,
        balance: newBalance,
        newPosition,
        naturalPosition,
        passedGo: effect.passedGo,
        isMoveBack: card.action === CardAction.MOVE_BY && (card.value || 0) < 0,
        isGoToJail: card.action === CardAction.GO_TO_JAIL,
        jailTurns: jailTurnsUpdate,
        getOutOfJailFreeCards: updatedPlayer.getOutOfJailFreeCards,
        propertyOwnerId,
        propertyDetails,
        rentPaid,
        rentReceiverId,
        utilityMultiplier,
        needsUtilityRoll: utilityMultiplier !== null,
        landedCell,
        nextTurnId,
        chanceCard: String(card.type) === 'CHANCE' ? card : null,
        communityChestCard:
          String(card.type) === 'COMMUNITY_CHEST' ? card : null,
        dice: null,
        isCardEffect: true,
        updatedBalances: effect.updatedBalances,
      };
    });

    void this.ledger.flush(auditEntries);

    return result;
  }

  async payJailFine(
    gameSessionId: string,
    playerId: string,
  ): Promise<PlayerRecord> {
    const updatedPlayer = await this.prisma.$transaction(
      async (tx: PrismaTx) => {
        const player = await tx.player.findUnique({ where: { id: playerId } });
        if (!player || player.jailTurns === 0)
          throw new Error('Người chơi không ở trong tù');
        if (player.balance < 50) throw new Error('Không đủ tiền trả phạt');

        return tx.player.update({
          where: { id: playerId },
          data: {
            balance: player.balance - 50,
            jailTurns: 0,
          },
        });
      },
    );

    void this.ledger.flush([
      {
        gameSessionId,
        fromPlayerId: playerId,
        amount: 50,
        reason: 'JAIL_FINE',
      },
    ]);

    return updatedPlayer;
  }

  async useJailCard(
    gameSessionId: string,
    playerId: string,
  ): Promise<PlayerRecord> {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player || player.jailTurns === 0)
        throw new Error('Người chơi không ở trong tù');
      if (player.getOutOfJailFreeCards <= 0)
        throw new Error('Không có thẻ Miễn Vào Tù');

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: {
          jailTurns: 0,
          getOutOfJailFreeCards: player.getOutOfJailFreeCards - 1,
        },
      });

      return updatedPlayer;
    });
  }

  async startAuction(
    gameSessionId: string,
    position: number,
    nextTurnId: string,
    declinedPlayerId?: string,
  ): Promise<
    | {
        auctionStarted: false;
        nextTurnId: string;
        reason: 'ALREADY_OWNED' | 'NO_BIDDERS';
      }
    | {
        auctionStarted: true;
        position: number;
        minBid: number;
        highestBid: number;
        highestBidderId: null;
        activeBidders: string[];
        currentBidderIndex: number;
        nextTurnId: string;
      }
  > {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const existingProp = await tx.property.findUnique({
        where: {
          gameSessionId_position: { gameSessionId, position },
        },
      });
      if (existingProp?.ownerId) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            state: 'WAITING_ROLL',
            currentTurnId: nextTurnId,
            pendingActionData: null,
          },
        });
        return {
          auctionStarted: false as const,
          nextTurnId,
          reason: 'ALREADY_OWNED' as const,
        };
      }

      const allPlayers = await tx.player.findMany({
        where: {
          gameSessionId,
          role: 'PLAYER',
          isBankrupt: false,
          jailTurns: 0,
          connectionStatus: 'ONLINE',
        },
        orderBy: { turnOrder: 'asc' },
      });

      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      const excludedPlayerId =
        declinedPlayerId ?? boardState?.currentTurnId ?? allPlayers[0]?.id;

      // Loại người chơi vừa từ chối mua, người đang ở tù (jailTurns > 0) và người đang OFFLINE
      const activeBidders = allPlayers
        .filter(
          (p) =>
            (p.jailTurns ?? 0) === 0 &&
            (p.connectionStatus ?? 'ONLINE') === 'ONLINE' &&
            p.id !== excludedPlayerId,
        )
        .map((p) => p.id);

      if (activeBidders.length === 0) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            state: 'WAITING_ROLL',
            currentTurnId: nextTurnId,
            pendingActionData: null,
          },
        });
        return {
          auctionStarted: false as const,
          nextTurnId,
          reason: 'NO_BIDDERS' as const,
        };
      }

      const currentBidderIndex = 0;
      const basePrice = BOARD_CELLS[position]?.price ?? 0;
      // Giá khởi điểm đấu giá tăng thêm +50% so với giá gốc để tránh mua hời mà không cần bước vào ô
      const minBid = Math.ceil((basePrice * 3) / 2);

      const pendingActionData = JSON.stringify({
        type: 'AUCTION',
        position,
        minBid,
        highestBid: 0,
        highestBidderId: null,
        activeBidders,
        currentBidderIndex,
        nextTurnId,
      } satisfies AuctionData);

      await tx.boardState.update({
        where: { gameSessionId },
        data: { state: 'WAITING_AUCTION', pendingActionData },
      });

      return {
        auctionStarted: true as const,
        position,
        minBid,
        highestBid: 0,
        highestBidderId: null,
        activeBidders,
        currentBidderIndex,
        nextTurnId,
      };
    });
  }

  /**
   * Hủy phiên đấu giá đang diễn ra nếu một người đang tham gia đấu giá bị OFFLINE,
   * khôi phục boardState về WAITING_ROLL với nextTurnId để tránh kẹt cả bàn.
   */
  async cancelAuctionIfParticipantOffline(
    gameSessionId: string,
    offlinePlayerId: string,
  ): Promise<
    | { auctionCancelled: false }
    | {
        auctionCancelled: true;
        position: number;
        nextTurnId: string;
        offlinePlayerId: string;
      }
  > {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (
        !boardState ||
        boardState.state !== 'WAITING_AUCTION' ||
        !boardState.pendingActionData
      ) {
        return { auctionCancelled: false as const };
      }

      let auctionData: AuctionData;
      try {
        auctionData = JSON.parse(boardState.pendingActionData) as AuctionData;
      } catch {
        return { auctionCancelled: false as const };
      }

      if (
        !Array.isArray(auctionData.activeBidders) ||
        !auctionData.activeBidders.includes(offlinePlayerId)
      ) {
        return { auctionCancelled: false as const };
      }

      await tx.boardState.update({
        where: { gameSessionId },
        data: {
          state: 'WAITING_ROLL',
          currentTurnId: auctionData.nextTurnId,
          pendingActionData: null,
        },
      });

      return {
        auctionCancelled: true as const,
        position: auctionData.position,
        nextTurnId: auctionData.nextTurnId,
        offlinePlayerId,
      };
    });
  }

  async placeBid(
    gameSessionId: string,
    playerId: string,
    amount: number,
  ): Promise<
    | {
        auctionEnded: true;
        winnerId: string;
        finalPrice: number;
        nextTurnId: string;
        position: number;
      }
    | (AuctionData & { auctionEnded: false })
  > {
    const auditEntries: Prisma.TransactionCreateManyInput[] = [];

    const result = await this.prisma.$transaction(async (tx: PrismaTx) => {
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (
        !boardState ||
        boardState.state !== 'WAITING_AUCTION' ||
        !boardState.pendingActionData
      ) {
        throw new Error('Not in auction state');
      }

      const auctionData = JSON.parse(
        boardState.pendingActionData,
      ) as AuctionData;
      const currentBidderId =
        auctionData.activeBidders[auctionData.currentBidderIndex];
      if (currentBidderId !== playerId) throw new Error('Not your turn to bid');

      if (auctionData.highestBidderId === null) {
        if (amount < auctionData.minBid) {
          throw new Error('Bid must be at least the property price');
        }
      } else if (amount <= auctionData.highestBid) {
        throw new Error('Bid must be higher than highest bid');
      }

      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new Error('Player not found');
      if (player.balance < amount) {
        throw new Error('INSUFFICIENT_FUNDS');
      }

      auctionData.highestBid = amount;
      auctionData.highestBidderId = playerId;

      if (auctionData.activeBidders.length === 1) {
        await tx.player.update({
          where: { id: playerId },
          data: { balance: player.balance - amount },
        });
        await tx.property.create({
          data: {
            gameSessionId,
            position: auctionData.position,
            ownerId: playerId,
          },
        });
        auditEntries.push({
          gameSessionId,
          fromPlayerId: playerId,
          amount,
          reason: 'BUY_PROPERTY_AUCTION',
        });
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            state: 'WAITING_ROLL',
            currentTurnId: auctionData.nextTurnId,
            pendingActionData: null,
          },
        });
        return {
          auctionEnded: true as const,
          winnerId: playerId,
          finalPrice: amount,
          nextTurnId: auctionData.nextTurnId,
          position: auctionData.position,
        };
      }

      auctionData.currentBidderIndex =
        (auctionData.currentBidderIndex + 1) % auctionData.activeBidders.length;

      const newPendingActionData = JSON.stringify(auctionData);
      await tx.boardState.update({
        where: { gameSessionId },
        data: { pendingActionData: newPendingActionData },
      });

      return { ...auctionData, auctionEnded: false as const };
    });

    void this.ledger.flush(auditEntries);

    return result;
  }

  async passBid(
    gameSessionId: string,
    playerId: string,
  ): Promise<
    | {
        auctionEnded: true;
        winnerId: string | null;
        finalPrice: number;
        nextTurnId: string;
        position: number;
      }
    | (AuctionData & { auctionEnded: false })
  > {
    const auditEntries: Prisma.TransactionCreateManyInput[] = [];

    const result = await this.prisma.$transaction(async (tx: PrismaTx) => {
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (
        !boardState ||
        boardState.state !== 'WAITING_AUCTION' ||
        !boardState.pendingActionData
      ) {
        throw new Error('Not in auction state');
      }

      const auctionData = JSON.parse(
        boardState.pendingActionData,
      ) as AuctionData;
      const currentBidderId =
        auctionData.activeBidders[auctionData.currentBidderIndex];
      if (currentBidderId !== playerId)
        throw new Error('Not your turn to pass');

      auctionData.activeBidders.splice(auctionData.currentBidderIndex, 1);

      if (auctionData.activeBidders.length > 0) {
        auctionData.currentBidderIndex =
          auctionData.currentBidderIndex % auctionData.activeBidders.length;
      }

      let auctionEnded = false;

      if (
        auctionData.activeBidders.length === 1 &&
        auctionData.highestBidderId !== null
      ) {
        auctionEnded = true;
        const winnerId = auctionData.activeBidders[0];
        const winner = await tx.player.findUnique({ where: { id: winnerId } });
        if (winner) {
          await tx.player.update({
            where: { id: winnerId },
            data: { balance: winner.balance - auctionData.highestBid },
          });
          await tx.property.create({
            data: {
              gameSessionId,
              position: auctionData.position,
              ownerId: winnerId,
            },
          });
          auditEntries.push({
            gameSessionId,
            fromPlayerId: winnerId,
            amount: auctionData.highestBid,
            reason: 'BUY_PROPERTY_AUCTION',
          });
        }
      } else if (auctionData.activeBidders.length === 0) {
        auctionEnded = true;
      }

      if (auctionEnded) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            state: 'WAITING_ROLL',
            currentTurnId: auctionData.nextTurnId,
            pendingActionData: null,
          },
        });
        return {
          auctionEnded: true as const,
          winnerId: auctionData.highestBidderId,
          finalPrice: auctionData.highestBid,
          nextTurnId: auctionData.nextTurnId,
          position: auctionData.position,
        };
      } else {
        const newPendingActionData = JSON.stringify(auctionData);
        await tx.boardState.update({
          where: { gameSessionId },
          data: { pendingActionData: newPendingActionData },
        });
        return { auctionEnded: false as const, ...auctionData };
      }
    });

    void this.ledger.flush(auditEntries);

    return result;
  }
}

import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RoomStateStore } from './room-state.store';

type PrismaTx = Prisma.TransactionClient;

export interface RankingEntry {
  userId: string;
  username: string;
  playerId: string;
  isBankrupt: boolean;
  totalAssets: number;
  rank?: number;
}

export type CharacterType = 'male' | 'female' | 'y';

export const VALID_CHARACTER_TYPES: readonly CharacterType[] = [
  'male',
  'female',
  'y',
];

export function normalizeCharacterType(value?: string | null): CharacterType {
  if (value === 'female' || value === 'y' || value === 'male') {
    return value;
  }
  return 'male';
}

export function shuffleTurnOrder<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export const OFFLINE_TURN_SKIP_MS = 60_000;
export const OFFLINE_AUTO_KICK_MS = 10 * 60 * 1000;

export type BankruptcyResult =
  | { gameOver: true; ranking: RankingEntry[]; nextTurnId?: null }
  | {
      gameOver: false;
      bankruptPlayerId?: string;
      removed?: boolean;
      nextTurnId?: string | null;
    };

export type VoteEndGameResult =
  | {
      gameOver: true;
      ranking: RankingEntry[];
      votes: string[];
      threshold: number;
    }
  | {
      gameOver: false;
      votes: string[];
      threshold: number;
    };

@Injectable()
export class RoomService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly stateStore?: RoomStateStore,
  ) {}

  async joinRoom(
    username: string,
    roomId?: string,
    userId?: string,
    role: string = 'PLAYER',
    characterType?: string,
  ) {
    const normalizedChar = normalizeCharacterType(characterType);
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      if (!userId) {
        throw new NotFoundException('Bạn cần đăng nhập để vào phòng');
      }

      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) {
        throw new NotFoundException('Tài khoản không tồn tại');
      }

      let session: { id: string; status: string } | null = null;
      if (roomId) {
        session = await tx.gameSession.findUnique({ where: { id: roomId } });
        if (!session) {
          this.stateStore?.assertCanCreateRoom(roomId);
          session = await tx.gameSession.create({
            data: { id: roomId, status: 'WAITING' },
          });
        }
      } else {
        session = await tx.gameSession.findFirst({
          where: {
            status: 'WAITING',
            NOT: {
              boardState: {
                is: { state: 'GAME_OVER' },
              },
            },
            OR: [
              { players: { some: { userId: user.id } } },
              {
                players: {
                  some: {
                    role: 'PLAYER',
                    isBankrupt: false,
                    connectionStatus: 'ONLINE',
                  },
                },
              },
            ],
          },
        });
        if (!session) {
          this.stateStore?.assertCanCreateRoom();
          session = await tx.gameSession.create({
            data: { status: 'WAITING' },
          });
        }
      }

      let boardState = await tx.boardState.findUnique({
        where: { gameSessionId: session.id },
      });
      if (!boardState) {
        boardState = await tx.boardState.create({
          data: {
            gameSessionId: session.id,
            state: 'WAITING_ROLL',
            version: 1,
            currentTurnId: null,
          },
        });
      }

      let player = await tx.player.findFirst({
        where: { userId: user.id, gameSessionId: session.id },
      });

      if (!player) {
        const existingPlayersCount = await tx.player.count({
          where: { gameSessionId: session.id, role: 'PLAYER' },
        });
        if (role === 'PLAYER' && existingPlayersCount >= 8) {
          throw new Error(
            'Phòng đã đầy người chơi (Tối đa 8 người). Vui lòng tham gia dưới tư cách Khán giả.',
          );
        }

        player = await tx.player.create({
          data: {
            userId: user.id,
            gameSessionId: session.id,
            position: 0,
            balance: 1500,
            turnOrder: role === 'PLAYER' ? existingPlayersCount + 1 : 999,
            role: role,
            characterType: normalizedChar,
            isReady: false,
          },
        });

        // Chỉ tự gán currentTurnId khi phòng đã ở trạng thái PLAYING; khi WAITING phải chờ tất cả bấm Sẵn sàng & trộn lượt
        if (session.status === 'PLAYING') {
          if (role === 'PLAYER' && existingPlayersCount === 0) {
            await tx.boardState.update({
              where: { gameSessionId: session.id },
              data: { currentTurnId: player.id },
            });
          } else if (role === 'PLAYER' && boardState.currentTurnId) {
            const currentTurnHolder = await tx.player.findUnique({
              where: { id: boardState.currentTurnId },
            });
            const hasAnyRoll =
              (await tx.player.count({
                where: { gameSessionId: session.id, rollCount: { gt: 0 } },
              })) > 0;
            if (
              (!currentTurnHolder ||
                currentTurnHolder.connectionStatus === 'OFFLINE' ||
                currentTurnHolder.isBankrupt) &&
              !hasAnyRoll
            ) {
              await tx.boardState.update({
                where: { gameSessionId: session.id },
                data: {
                  currentTurnId: player.id,
                  state: 'WAITING_ROLL',
                  pendingActionData: null,
                },
              });
            }
          }
        }
      } else if (characterType) {
        const hasAnyRoll =
          (await tx.player.count({
            where: { gameSessionId: session.id, rollCount: { gt: 0 } },
          })) > 0;
        if (!hasAnyRoll && player.characterType !== normalizedChar) {
          player = await tx.player.update({
            where: { id: player.id },
            data: { characterType: normalizedChar },
          });
        }
      }

      const joinedCharType = normalizeCharacterType(player.characterType);

      const hotRoom = this.stateStore?.getRoom(session.id);
      if (hotRoom) {
        const existingHot = hotRoom.players.get(player.id);
        if (existingHot) {
          existingHot.username = user.username;
          existingHot.characterType = joinedCharType;
          existingHot.role = player.role;
        } else {
          hotRoom.players.set(player.id, {
            id: player.id,
            userId: user.id,
            username: user.username,
            gameSessionId: session.id,
            socketId: player.socketId ?? null,
            connectionStatus: player.connectionStatus ?? 'ONLINE',
            lastSeen:
              player.lastSeen instanceof Date ? player.lastSeen : new Date(),
            position: player.position ?? 0,
            balance: player.balance ?? 1500,
            isBankrupt: Boolean(player.isBankrupt),
            role: player.role,
            characterType: joinedCharType,
            isReady: Boolean(player.isReady),
            jailTurns: player.jailTurns ?? 0,
            doublesCount: player.doublesCount ?? 0,
            rollCount: player.rollCount ?? 0,
            getOutOfJailFreeCards: player.getOutOfJailFreeCards ?? 0,
            turnOrder: player.turnOrder ?? 999,
          });
        }
        hotRoom.lastActivityAt = Date.now();
      }

      return {
        sessionId: session.id,
        playerId: player.id,
        username: user.username,
        userId: user.id,
        role: player.role,
        characterType: joinedCharType,
      };
    });
  }

  /**
   * Đổi kiểu nhân vật (`male` | `female` | `y`) trong phòng chờ khi trận đấu chưa bắt đầu (chưa có lượt đổ nào).
   */
  async updateCharacterType(
    gameSessionId: string,
    playerId: string,
    characterType: string,
  ): Promise<{ playerId: string; characterType: CharacterType }> {
    const normalized = normalizeCharacterType(characterType);
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
    });
    if (!player || player.gameSessionId !== gameSessionId) {
      throw new NotFoundException('Người chơi không hợp lệ trong phòng này');
    }

    const hasAnyRoll =
      (await this.prisma.player.count({
        where: { gameSessionId, rollCount: { gt: 0 } },
      })) > 0;
    if (hasAnyRoll) {
      throw new Error('Không thể đổi nhân vật sau khi trận đấu đã bắt đầu');
    }

    const updated = await this.prisma.player.update({
      where: { id: playerId },
      data: { characterType: normalized },
    });

    return {
      playerId: updated.id,
      characterType: normalizeCharacterType(updated.characterType),
    };
  }

  /**
   * Đảo trạng thái Sẵn sàng (isReady) trước khi trận bắt đầu.
   * Khi phòng có >= 2 người chơi (role === 'PLAYER') và 100% đều Sẵn sàng:
   * trộn ngẫu nhiên thứ tự lượt (turnOrder = 1..N), chuyển GameSession sang PLAYING và gán lượt đầu cho người số 1.
   */
  async togglePlayerReady(gameSessionId: string, playerId: string) {
    // Hot-path trên RAM: TOGGLE_READY ở sảnh chờ không ghi xuống Neon DB;
    // chỉ đồng bộ nền khi đủ >= 2 người & 100% sẵn sàng chuyển sang PLAYING.
    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom) {
      if (hotRoom.status !== 'WAITING') {
        throw new Error(
          'Trận đấu đã bắt đầu, không thể đổi trạng thái Sẵn sàng',
        );
      }
      const hotPlayer = hotRoom.players.get(playerId);
      if (!hotPlayer || hotPlayer.role !== 'PLAYER' || hotPlayer.isBankrupt) {
        throw new NotFoundException('Người chơi không hợp lệ trong phòng này');
      }

      hotPlayer.isReady = !hotPlayer.isReady;
      hotRoom.lastActivityAt = Date.now();

      const activePlayers = Array.from(hotRoom.players.values())
        .filter((p) => p.role === 'PLAYER' && !p.isBankrupt)
        .sort((a, b) => a.turnOrder - b.turnOrder);
      const readyCount = activePlayers.filter((p) => p.isReady).length;
      const totalPlayers = activePlayers.length;

      if (totalPlayers >= 2 && readyCount === totalPlayers) {
        const shuffled = shuffleTurnOrder(activePlayers);
        const dirtyPlayerIds: string[] = [];
        for (let i = 0; i < shuffled.length; i++) {
          shuffled[i].turnOrder = i + 1;
          dirtyPlayerIds.push(shuffled[i].id);
        }

        const firstTurnId = shuffled[0].id;
        hotRoom.status = 'PLAYING';
        hotRoom.boardState.currentTurnId = firstTurnId;
        hotRoom.boardState.state = 'WAITING_ROLL';
        hotRoom.boardState.pendingActionData = null;

        this.stateStore?.markDirty(gameSessionId, {
          playerIds: dirtyPlayerIds,
          boardState: true,
          sessionStatus: true,
          immediate: true,
        });

        const payload = this.stateStore?.toGameStatePayload(hotRoom);
        return {
          gameStarted: true as const,
          gameStatus: 'PLAYING' as const,
          players: payload?.players ?? [],
          currentTurnId: firstTurnId,
          readyCount,
          totalPlayers,
        };
      }

      return {
        gameStarted: false as const,
        gameStatus: 'WAITING' as const,
        playerId,
        isReady: hotPlayer.isReady,
        readyCount,
        totalPlayers,
      };
    }

    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const session = await tx.gameSession.findUnique({
        where: { id: gameSessionId },
      });
      if (!session) {
        throw new NotFoundException('Phòng không tồn tại');
      }
      if (session.status !== 'WAITING') {
        throw new Error(
          'Trận đấu đã bắt đầu, không thể đổi trạng thái Sẵn sàng',
        );
      }

      const player = await tx.player.findUnique({
        where: { id: playerId },
      });
      if (
        !player ||
        player.gameSessionId !== gameSessionId ||
        player.role !== 'PLAYER' ||
        player.isBankrupt
      ) {
        throw new NotFoundException('Người chơi không hợp lệ trong phòng này');
      }

      const nextReady = !player.isReady;
      await tx.player.update({
        where: { id: playerId },
        data: { isReady: nextReady },
      });

      const activePlayers = await tx.player.findMany({
        where: { gameSessionId, role: 'PLAYER', isBankrupt: false },
        orderBy: { turnOrder: 'asc' },
      });

      const readyCount = activePlayers.filter((p) =>
        p.id === playerId ? nextReady : Boolean(p.isReady),
      ).length;
      const totalPlayers = activePlayers.length;

      if (totalPlayers >= 2 && readyCount === totalPlayers) {
        const shuffled = shuffleTurnOrder(activePlayers);
        for (let i = 0; i < shuffled.length; i++) {
          await tx.player.update({
            where: { id: shuffled[i].id },
            data: { turnOrder: i + 1 },
          });
        }

        const firstTurnId = shuffled[0].id;

        await tx.gameSession.update({
          where: { id: gameSessionId },
          data: { status: 'PLAYING' },
        });
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            currentTurnId: firstTurnId,
            state: 'WAITING_ROLL',
            pendingActionData: null,
          },
        });

        const updatedPlayers = await tx.player.findMany({
          where: { gameSessionId },
          include: {
            properties: true,
            user: { select: { username: true } },
          },
          orderBy: { turnOrder: 'asc' },
        });

        return {
          gameStarted: true as const,
          gameStatus: 'PLAYING' as const,
          players: updatedPlayers,
          currentTurnId: firstTurnId,
          readyCount,
          totalPlayers,
        };
      }

      return {
        gameStarted: false as const,
        gameStatus: 'WAITING' as const,
        playerId,
        isReady: nextReady,
        readyCount,
        totalPlayers,
      };
    });
  }

  /**
   * Tìm phòng đang hoạt động gần nhất của user (chưa phá sản, ván chưa GAME_OVER/FINISHED).
   * Dùng khi user mở tab mới hoặc vào lại /lobby để tự động đưa về đúng phòng đang chơi.
   */
  async getActiveRoom(userId: string): Promise<{
    sessionId: string;
    playerId: string;
    role: string;
  } | null> {
    if (!userId) return null;
    const activePlayer = await this.prisma.player.findFirst({
      where: {
        userId,
        isBankrupt: false,
        gameSession: {
          status: { not: 'FINISHED' },
          boardState: {
            is: {
              state: { not: 'GAME_OVER' },
            },
          },
        },
      },
      orderBy: { lastSeen: 'desc' },
      select: {
        id: true,
        gameSessionId: true,
        role: true,
      },
    });
    if (!activePlayer) return null;
    return {
      sessionId: activePlayer.gameSessionId,
      playerId: activePlayer.id,
      role: activePlayer.role,
    };
  }

  /**
   * Tự động rời toàn bộ các phòng khác mà user đang tham gia (đảm bảo 1 user chỉ ở tối đa 1 phòng tại 1 thời điểm).
   */
  async leaveOtherActiveRooms(
    userId: string,
    targetSessionId: string,
  ): Promise<
    Array<{ sessionId: string; playerId: string; result: BankruptcyResult }>
  > {
    if (!userId || !targetSessionId) return [];
    const otherMemberships =
      (await this.prisma.player.findMany({
        where: {
          userId,
          gameSessionId: { not: targetSessionId },
          isBankrupt: false,
          gameSession: {
            status: { not: 'FINISHED' },
          },
        },
        select: { id: true, gameSessionId: true },
      })) ?? [];

    const leftRooms: Array<{
      sessionId: string;
      playerId: string;
      result: BankruptcyResult;
    }> = [];

    for (const membership of otherMemberships) {
      const result = await this.leaveRoom(
        membership.gameSessionId,
        membership.id,
      );
      leftRooms.push({
        sessionId: membership.gameSessionId,
        playerId: membership.id,
        result,
      });
    }

    return leftRooms;
  }

  async getPlayersInSession(gameSessionId: string) {
    const players = await this.prisma.player.findMany({
      where: { gameSessionId },
      include: {
        user: { select: { username: true } },
        properties: true,
      },
      orderBy: { turnOrder: 'asc' },
    });

    const boardState = await this.prisma.boardState.findUnique({
      where: { gameSessionId },
    });
    const session = await this.prisma.gameSession.findUnique({
      where: { id: gameSessionId },
      select: { status: true },
    });

    return {
      players,
      currentTurnId: boardState?.currentTurnId || null,
      gameStatus: session?.status ?? 'WAITING',
    };
  }

  async getGameState(gameSessionId: string) {
    const hotRoom = this.stateStore?.getRoom(gameSessionId);
    if (hotRoom && hotRoom.boardState.state !== 'GAME_OVER') {
      const payload = this.stateStore!.toGameStatePayload(hotRoom);
      return {
        ...payload,
        matchHistory: null,
      };
    }

    const boardState = await this.prisma.boardState.findUnique({
      where: { gameSessionId },
    });
    const session = await this.prisma.gameSession.findUnique({
      where: { id: gameSessionId },
      select: { status: true },
    });
    const players = await this.prisma.player.findMany({
      where: { gameSessionId },
      include: {
        properties: true,
        user: { select: { username: true } },
      },
      orderBy: { turnOrder: 'asc' },
    });

    let matchHistory: unknown = null;
    if (boardState?.state === 'GAME_OVER') {
      matchHistory = await this.prisma.matchHistory.findUnique({
        where: { gameSessionId },
      });
    }

    return {
      boardState,
      players,
      matchHistory,
      gameStatus: session?.status ?? 'WAITING',
    };
  }

  async deleteRoom(gameSessionId: string) {
    this.stateStore?.evictRoom(gameSessionId);
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      await tx.property.deleteMany({ where: { gameSessionId } });
      await tx.transaction.deleteMany({ where: { gameSessionId } });
      await tx.boardState.deleteMany({ where: { gameSessionId } });
      await tx.player.deleteMany({ where: { gameSessionId } });
      await tx.gameSession.deleteMany({ where: { id: gameSessionId } });
      return { success: true };
    });
  }

  async resetGame(gameSessionId: string) {
    this.stateStore?.evictRoom(gameSessionId);
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      await tx.property.deleteMany({ where: { gameSessionId } });
      await tx.transaction.deleteMany({ where: { gameSessionId } });

      await tx.player.updateMany({
        where: { gameSessionId },
        data: {
          position: 0,
          balance: 1500,
          rollCount: 0,
          jailTurns: 0,
          doublesCount: 0,
          isBankrupt: false,
          isReady: false,
        },
      });

      await tx.gameSession.update({
        where: { id: gameSessionId },
        data: { status: 'WAITING' },
      });

      await tx.boardState.update({
        where: { gameSessionId },
        data: {
          currentTurnId: null,
          state: 'WAITING_ROLL',
          pendingActionData: null,
          endGameVotes: [],
        },
      });
    });
  }

  async calculateLeaderboard(
    tx: PrismaTx,
    gameSessionId: string,
  ): Promise<RankingEntry[]> {
    const players = await tx.player.findMany({
      where: { gameSessionId, role: 'PLAYER' },
      include: { user: true, properties: true },
    });

    const ranking: RankingEntry[] = players.map((p) => {
      let totalAssets = p.balance;
      if (!p.isBankrupt) {
        p.properties.forEach((prop) => {
          totalAssets += 100;
          totalAssets += prop.houses * 50;
          totalAssets += prop.hotels * 250;
        });
      }
      return {
        userId: p.userId,
        username: p.user.username,
        playerId: p.id,
        isBankrupt: p.isBankrupt,
        totalAssets: p.isBankrupt ? -1 : totalAssets,
      };
    });

    ranking.sort((a, b) => b.totalAssets - a.totalAssets);

    ranking.forEach((r, index) => {
      r.rank = index + 1;
    });

    return ranking;
  }

  /**
   * Chọn người chơi kế tiếp theo vòng turnOrder sau currentTurnOrder
   * (ưu tiên người đang ONLINE theo thứ tự xoay vòng, fallback về người đầu tiên còn lại).
   */
  private pickNextPlayerAfterOrder(
    remainingPlayers: Array<{
      id: string;
      turnOrder: number;
      connectionStatus: string;
    }>,
    currentTurnOrder: number,
  ): string | null {
    if (remainingPlayers.length === 0) return null;
    const ordered =
      typeof currentTurnOrder === 'number'
        ? [
            ...remainingPlayers.filter((p) => p.turnOrder > currentTurnOrder),
            ...remainingPlayers.filter((p) => p.turnOrder <= currentTurnOrder),
          ]
        : remainingPlayers;
    const nextOnline = ordered.find((p) => p.connectionStatus === 'ONLINE');
    return nextOnline?.id ?? ordered[0]?.id ?? null;
  }

  async declareBankruptcy(
    gameSessionId: string,
    playerId: string,
  ): Promise<BankruptcyResult> {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const bankruptPlayer = await tx.player.update({
        where: { id: playerId },
        data: { isBankrupt: true },
      });

      await tx.property.deleteMany({
        where: { ownerId: playerId },
      });

      const activePlayers = await tx.player.count({
        where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
      });

      if (activePlayers <= 1) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: { state: 'GAME_OVER' },
        });
        await tx.gameSession.update({
          where: { id: gameSessionId },
          data: { status: 'FINISHED' },
        });

        const ranking = await this.calculateLeaderboard(tx, gameSessionId);
        const winner = ranking.find((r) => r.rank === 1);

        const existingHistory = await tx.matchHistory.findUnique({
          where: { gameSessionId },
        });
        if (!existingHistory) {
          await tx.matchHistory.create({
            data: {
              gameSessionId,
              winnerId: winner?.userId || 'unknown',
              winnerName: winner?.username || 'unknown',
              ranking: JSON.stringify(ranking),
            },
          });

          const winnerUserId = winner?.userId;
          const loserUserIds = ranking
            .filter((r) => r.userId !== winnerUserId)
            .map((r) => r.userId);

          if (winnerUserId) {
            await tx.user.update({
              where: { id: winnerUserId },
              data: { wins: { increment: 1 } },
            });
          }
          if (loserUserIds.length > 0) {
            await tx.user.updateMany({
              where: { id: { in: loserUserIds } },
              data: { losses: { increment: 1 } },
            });
          }
        }

        return { gameOver: true as const, ranking };
      }

      let nextTurnId: string | null = null;
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (boardState?.currentTurnId === playerId) {
        const remainingPlayers = await tx.player.findMany({
          where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
          orderBy: { turnOrder: 'asc' },
        });
        nextTurnId = this.pickNextPlayerAfterOrder(
          remainingPlayers,
          bankruptPlayer.turnOrder,
        );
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
        gameOver: false as const,
        bankruptPlayerId: playerId,
        nextTurnId,
      };
    });
  }

  async leaveRoom(
    gameSessionId: string,
    playerId: string,
  ): Promise<BankruptcyResult> {
    const precheck = await this.prisma.$transaction(async (tx: PrismaTx) => {
      const player = await tx.player.findUnique({
        where: { id: playerId },
        include: { properties: { select: { id: true } } },
      });
      if (!player || player.gameSessionId !== gameSessionId) {
        return { shouldDeclareBankruptcy: false as const, nextTurnId: null };
      }

      const hasAnyRoll =
        (await tx.player.count({
          where: { gameSessionId, rollCount: { gt: 0 } },
        })) > 0;

      const canRemoveCleanly =
        player.role === 'SPECTATOR' ||
        (!hasAnyRoll && player.properties.length === 0);

      if (!canRemoveCleanly) {
        return { shouldDeclareBankruptcy: true as const, nextTurnId: null };
      }

      await tx.player.delete({ where: { id: playerId } });

      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      let nextTurnId: string | null = boardState?.currentTurnId ?? null;

      if (boardState?.currentTurnId === playerId) {
        const remainingPlayers = await tx.player.findMany({
          where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
          orderBy: { turnOrder: 'asc' },
        });
        nextTurnId = this.pickNextPlayerAfterOrder(
          remainingPlayers,
          player.turnOrder,
        );
        await tx.boardState.update({
          where: { gameSessionId },
          data: {
            currentTurnId: nextTurnId,
            state: 'WAITING_ROLL',
            pendingActionData: null,
          },
        });
      }

      return { shouldDeclareBankruptcy: false as const, nextTurnId };
    });

    if (precheck.shouldDeclareBankruptcy) {
      return this.declareBankruptcy(gameSessionId, playerId);
    }

    return {
      gameOver: false as const,
      removed: true,
      nextTurnId: precheck.nextTurnId,
    };
  }

  async skipOfflineTurn(gameSessionId: string, requesterPlayerId: string) {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const requester = await tx.player.findUnique({
        where: { id: requesterPlayerId },
      });
      if (
        !requester ||
        requester.gameSessionId !== gameSessionId ||
        requester.role !== 'PLAYER' ||
        requester.isBankrupt
      ) {
        throw new Error('Bạn không có quyền bỏ qua lượt trong phòng này');
      }

      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (!boardState || !boardState.currentTurnId) {
        throw new Error('Không tìm thấy lượt hiện tại');
      }

      const currentPlayer = await tx.player.findUnique({
        where: { id: boardState.currentTurnId },
      });
      if (!currentPlayer) {
        throw new Error('Không tìm thấy người chơi đang giữ lượt');
      }

      if (currentPlayer.connectionStatus !== 'OFFLINE') {
        throw new Error('Người chơi đang trực tuyến, không thể bỏ qua lượt');
      }

      const offlineMs = Date.now() - new Date(currentPlayer.lastSeen).getTime();
      if (offlineMs < OFFLINE_TURN_SKIP_MS) {
        const remainingSec = Math.ceil(
          (OFFLINE_TURN_SKIP_MS - offlineMs) / 1000,
        );
        throw new Error(
          `Cần chờ thêm ${remainingSec} giây nữa mới có thể bỏ qua lượt`,
        );
      }

      const activePlayers = await tx.player.findMany({
        where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
        orderBy: { turnOrder: 'asc' },
      });

      const currentIndex = activePlayers.findIndex(
        (p) => p.id === currentPlayer.id,
      );
      const orderedAfter =
        currentIndex >= 0
          ? [
              ...activePlayers.slice(currentIndex + 1),
              ...activePlayers.slice(0, currentIndex),
            ]
          : activePlayers.filter((p) => p.id !== currentPlayer.id);

      const nextOnline = orderedAfter.find(
        (p) => p.connectionStatus === 'ONLINE',
      );
      const nextPlayer = nextOnline ?? orderedAfter[0];
      if (!nextPlayer) {
        throw new Error('Không có người chơi nào khác để chuyển lượt');
      }

      await tx.boardState.update({
        where: { gameSessionId },
        data: {
          currentTurnId: nextPlayer.id,
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });

      return {
        skippedPlayerId: currentPlayer.id,
        nextTurnId: nextPlayer.id,
      };
    });
  }

  async voteEndGame(
    gameSessionId: string,
    playerId: string,
  ): Promise<VoteEndGameResult> {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      const boardState = await tx.boardState.findUnique({
        where: { gameSessionId },
      });
      if (!boardState) throw new Error('BoardState not found');

      const activePlayers = await tx.player.count({
        where: { gameSessionId, isBankrupt: false, role: 'PLAYER' },
      });

      if (!boardState.endGameVotes.includes(playerId)) {
        boardState.endGameVotes.push(playerId);
        await tx.boardState.update({
          where: { gameSessionId },
          data: { endGameVotes: boardState.endGameVotes },
        });
      }

      const threshold = Math.ceil(activePlayers * 0.75);
      if (boardState.endGameVotes.length >= threshold) {
        await tx.boardState.update({
          where: { gameSessionId },
          data: { state: 'GAME_OVER' },
        });
        await tx.gameSession.update({
          where: { id: gameSessionId },
          data: { status: 'FINISHED' },
        });

        const ranking = await this.calculateLeaderboard(tx, gameSessionId);
        const winner = ranking.find((r) => r.rank === 1);

        const existingHistory = await tx.matchHistory.findUnique({
          where: { gameSessionId },
        });
        if (!existingHistory) {
          await tx.matchHistory.create({
            data: {
              gameSessionId,
              winnerId: winner?.userId || 'unknown',
              winnerName: winner?.username || 'unknown',
              ranking: JSON.stringify(ranking),
            },
          });

          const winnerUserId = winner?.userId;
          const loserUserIds = ranking
            .filter((r) => r.userId !== winnerUserId)
            .map((r) => r.userId);

          if (winnerUserId) {
            await tx.user.update({
              where: { id: winnerUserId },
              data: { wins: { increment: 1 } },
            });
          }
          if (loserUserIds.length > 0) {
            await tx.user.updateMany({
              where: { id: { in: loserUserIds } },
              data: { losses: { increment: 1 } },
            });
          }
        }

        return {
          gameOver: true as const,
          ranking,
          votes: boardState.endGameVotes,
          threshold,
        };
      }

      return {
        gameOver: false as const,
        votes: boardState.endGameVotes,
        threshold,
      };
    });
  }

  async cancelVoteEndGame(gameSessionId: string) {
    return this.prisma.$transaction(async (tx: PrismaTx) => {
      await tx.boardState.update({
        where: { gameSessionId },
        data: { endGameVotes: [] },
      });
      return { success: true };
    });
  }

  /**
   * Đánh dấu 1 player ONLINE và gắn socketId hiện tại — gọi khi client emit JOIN_ROOM.
   */
  async markPlayerOnline(
    playerId: string,
    socketId: string,
  ): Promise<{
    playerId: string;
    gameSessionId: string;
    username: string;
    role: string;
  } | null> {
    const updated = await this.prisma.player.update({
      where: { id: playerId },
      data: {
        socketId,
        connectionStatus: 'ONLINE',
        lastSeen: new Date(),
      },
      include: {
        user: { select: { username: true } },
      },
    });
    if (!updated) return null;
    const latestUsername = updated.user?.username ?? 'Người chơi';
    const hotRoom = this.stateStore?.getRoom(updated.gameSessionId);
    const hotPlayer = hotRoom?.players.get(updated.id);
    if (hotPlayer) {
      hotPlayer.username = latestUsername;
      hotPlayer.socketId = socketId;
      hotPlayer.connectionStatus = 'ONLINE';
      hotPlayer.lastSeen = new Date();
    }
    return {
      playerId: updated.id,
      gameSessionId: updated.gameSessionId,
      username: latestUsername,
      role: updated.role,
    };
  }

  /**
   * Đánh dấu player gắn với socketId này là OFFLINE — gọi khi socket disconnect.
   * Dùng updateMany (không throw) vì socketId có thể không khớp player nào
   * (ví dụ socket chưa từng JOIN_ROOM).
   */
  async markPlayerOffline(socketId: string): Promise<{
    gameSessionId: string;
    playerId: string;
    lastSeen: Date;
  } | null> {
    const now = new Date();
    const existing = this.prisma.player.findFirst
      ? await this.prisma.player.findFirst({
          where: { socketId },
          select: { id: true, gameSessionId: true },
        })
      : null;

    await this.prisma.player.updateMany({
      where: { socketId },
      data: {
        connectionStatus: 'OFFLINE',
        lastSeen: now,
      },
    });

    if (!existing) return null;
    return {
      gameSessionId: existing.gameSessionId,
      playerId: existing.id,
      lastSeen: now,
    };
  }

  /**
   * Tự động kick các player OFFLINE quá ngưỡng (mặc định 10 phút) khỏi các phòng chưa kết thúc
   * để tránh làm kẹt lượt hoặc kẹt điều kiện vote hủy ván.
   */
  async kickStaleOfflinePlayers(
    staleAfterMs: number = OFFLINE_AUTO_KICK_MS,
  ): Promise<
    Array<{ sessionId: string; playerId: string; result: BankruptcyResult }>
  > {
    const threshold = new Date(Date.now() - staleAfterMs);

    const stalePlayers = await this.prisma.player.findMany({
      where: {
        connectionStatus: 'OFFLINE',
        isBankrupt: false,
        lastSeen: { lt: threshold },
        gameSession: {
          status: { not: 'FINISHED' },
          boardState: {
            is: {
              state: { not: 'GAME_OVER' },
            },
          },
        },
      },
      select: { id: true, gameSessionId: true },
    });

    const kicked: Array<{
      sessionId: string;
      playerId: string;
      result: BankruptcyResult;
    }> = [];

    for (const p of stalePlayers) {
      try {
        const result = await this.leaveRoom(p.gameSessionId, p.id);
        kicked.push({
          sessionId: p.gameSessionId,
          playerId: p.id,
          result,
        });
      } catch {
        // Phòng có thể vừa kết thúc hoặc bị xóa giữa chừng
      }
    }

    return kicked;
  }

  /**
   * Tự động xoá các GameSession đã bị bỏ hoang: toàn bộ player đều OFFLINE
   * và lastSeen cũ hơn ngưỡng truyền vào. Trả về số phòng đã xoá.
   */
  async sweepAbandonedSessions(
    staleAfterMs: number = 30 * 60 * 1000,
  ): Promise<number> {
    const threshold = new Date(Date.now() - staleAfterMs);

    const sessions = await this.prisma.gameSession.findMany({
      where: {
        players: { some: {} },
        NOT: {
          players: {
            some: {
              OR: [
                { connectionStatus: 'ONLINE' },
                { lastSeen: { gte: threshold } },
              ],
            },
          },
        },
      },
      select: { id: true },
    });

    for (const session of sessions) {
      await this.deleteRoom(session.id);
    }

    return sessions.length;
  }
}

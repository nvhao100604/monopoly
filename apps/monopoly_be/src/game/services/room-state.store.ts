import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const DEFAULT_MAX_ACTIVE_ROOMS = 25;
export const WRITE_BEHIND_DEBOUNCE_MS = 1500;
export const WAITING_ROOM_IDLE_MS = 15 * 60 * 1000;
export const PLAYING_ROOM_IDLE_MS = 20 * 60 * 1000;
export const MAX_ROOM_EVENT_LOGS = 50;

export interface HotPropertyState {
  position: number;
  ownerId: string | null;
  isMortgaged: boolean;
  mortgagedAtRoll: number | null;
  houses: number;
  hotels: number;
}

export interface HotPlayerState {
  id: string;
  userId: string;
  username: string;
  gameSessionId: string;
  socketId: string | null;
  connectionStatus: string;
  lastSeen: Date;
  position: number;
  balance: number;
  isBankrupt: boolean;
  role: string;
  characterType: string;
  isReady: boolean;
  jailTurns: number;
  doublesCount: number;
  rollCount: number;
  getOutOfJailFreeCards: number;
  turnOrder: number;
}

export interface HotBoardState {
  gameSessionId: string;
  currentTurnId: string | null;
  state: string;
  pendingActionData: string | null;
  version: number;
  endGameVotes: string[];
}

export interface RoomEventLogEntry {
  id: string;
  message: string;
  timestamp: number;
}

export interface HotRoomState {
  sessionId: string;
  status: string;
  boardState: HotBoardState;
  players: Map<string, HotPlayerState>;
  properties: Map<number, HotPropertyState>;
  eventLogs: RoomEventLogEntry[];
  activeNegotiation?: unknown;
  isDirty: boolean;
  dirtyPlayers: Set<string>;
  dirtyProperties: Set<number>;
  deletedProperties: Set<number>;
  dirtyBoardState: boolean;
  dirtySessionStatus: boolean;
  lastActivityAt: number;
  createdAt: number;
}

export interface MarkDirtyOptions {
  playerIds?: string[];
  propertyPositions?: number[];
  deletedPropertyPositions?: number[];
  boardState?: boolean;
  sessionStatus?: boolean;
  immediate?: boolean;
}

@Injectable()
export class RoomStateStore implements OnModuleDestroy {
  private readonly logger = new Logger(RoomStateStore.name);
  private readonly rooms = new Map<string, HotRoomState>();
  private readonly debounceTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly flushQueues = new Map<string, Promise<void>>();
  private readonly maxActiveRooms: number;

  constructor(private readonly prisma: PrismaService) {
    const parsed = Number.parseInt(process.env.MAX_ACTIVE_ROOMS ?? '', 10);
    this.maxActiveRooms =
      Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_ACTIVE_ROOMS;
  }

  onModuleDestroy(): void {
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
  }

  getMaxActiveRooms(): number {
    return this.maxActiveRooms;
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(sessionId: string): HotRoomState | undefined {
    return this.rooms.get(sessionId);
  }

  touchRoom(sessionId: string): void {
    const room = this.rooms.get(sessionId);
    if (room) {
      room.lastActivityAt = Date.now();
    }
  }

  /**
   * Kiểm tra giới hạn cứng số phòng hoạt động đồng thời trên RAM (bảo vệ gói Render Free 512MB).
   */
  assertCanCreateRoom(sessionId?: string): void {
    if (sessionId && this.rooms.has(sessionId)) {
      return;
    }
    if (this.rooms.size >= this.maxActiveRooms) {
      throw new Error(
        `Máy chủ đang đầy phòng hoạt động (tối đa ${this.maxActiveRooms} phòng). Vui lòng thử lại sau ít phút!`,
      );
    }
  }

  /**
   * Nạp phòng từ Neon DB vào RAM nếu chưa có trong hot cache.
   */
  async getOrLoadRoom(sessionId: string): Promise<HotRoomState | null> {
    const cached = this.rooms.get(sessionId);
    if (cached) {
      cached.lastActivityAt = Date.now();
      return cached;
    }

    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: {
        boardState: true,
        players: {
          include: {
            user: { select: { username: true } },
            properties: true,
          },
          orderBy: { turnOrder: 'asc' },
        },
        properties: true,
      },
    });

    if (!session) return null;
    return this.hydrateFromDbRecord(session);
  }

  hydrateFromDbRecord(session: {
    id: string;
    status: string;
    boardState: {
      gameSessionId: string;
      currentTurnId: string | null;
      state: string;
      pendingActionData: string | null;
      version: number;
      endGameVotes: string[];
    } | null;
    players: Array<{
      id: string;
      userId: string;
      gameSessionId: string;
      socketId: string | null;
      connectionStatus: string;
      lastSeen: Date;
      position: number;
      balance: number;
      isBankrupt: boolean;
      role: string;
      characterType: string;
      isReady?: boolean;
      jailTurns: number;
      doublesCount: number;
      rollCount: number;
      getOutOfJailFreeCards: number;
      turnOrder: number;
      user?: { username: string } | null;
    }>;
    properties?: Array<{
      position: number;
      ownerId: string | null;
      isMortgaged: boolean;
      mortgagedAtRoll: number | null;
      houses: number;
      hotels: number;
    }>;
  }): HotRoomState {
    const existing = this.rooms.get(session.id);
    if (!existing) {
      this.assertCanCreateRoom(session.id);
    }

    const now = Date.now();
    const playersMap = new Map<string, HotPlayerState>();
    for (const p of session.players) {
      playersMap.set(p.id, {
        id: p.id,
        userId: p.userId,
        username: p.user?.username ?? 'Unknown',
        gameSessionId: p.gameSessionId,
        socketId: p.socketId,
        connectionStatus: p.connectionStatus,
        lastSeen: p.lastSeen instanceof Date ? p.lastSeen : new Date(now),
        position: p.position,
        balance: p.balance,
        isBankrupt: p.isBankrupt,
        role: p.role,
        characterType: p.characterType,
        isReady: Boolean(p.isReady),
        jailTurns: p.jailTurns,
        doublesCount: p.doublesCount,
        rollCount: p.rollCount,
        getOutOfJailFreeCards: p.getOutOfJailFreeCards,
        turnOrder: p.turnOrder,
      });
    }

    const propertiesMap = new Map<number, HotPropertyState>();
    for (const prop of session.properties ?? []) {
      propertiesMap.set(prop.position, {
        position: prop.position,
        ownerId: prop.ownerId,
        isMortgaged: prop.isMortgaged,
        mortgagedAtRoll: prop.mortgagedAtRoll ?? null,
        houses: prop.houses,
        hotels: prop.hotels,
      });
    }

    const room: HotRoomState = {
      sessionId: session.id,
      status: session.status,
      boardState: session.boardState
        ? {
            gameSessionId: session.boardState.gameSessionId,
            currentTurnId: session.boardState.currentTurnId,
            state: session.boardState.state,
            pendingActionData: session.boardState.pendingActionData,
            version: session.boardState.version,
            endGameVotes: [...(session.boardState.endGameVotes ?? [])],
          }
        : {
            gameSessionId: session.id,
            currentTurnId: null,
            state: 'WAITING_ROLL',
            pendingActionData: null,
            version: 1,
            endGameVotes: [],
          },
      players: playersMap,
      properties: propertiesMap,
      eventLogs: existing?.eventLogs ?? [],
      activeNegotiation: existing?.activeNegotiation ?? null,
      isDirty: false,
      dirtyPlayers: new Set(),
      dirtyProperties: new Set(),
      deletedProperties: new Set(),
      dirtyBoardState: false,
      dirtySessionStatus: false,
      lastActivityAt: now,
      createdAt: existing?.createdAt ?? now,
    };

    this.rooms.set(session.id, room);
    return room;
  }

  /**
   * Ghi log sự kiện trận đấu trên RAM, giữ tối đa MAX_ROOM_EVENT_LOGS (50 mục gần nhất).
   */
  appendEventLog(sessionId: string, message: string): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    room.lastActivityAt = Date.now();
    room.eventLogs.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      timestamp: Date.now(),
    });
    if (room.eventLogs.length > MAX_ROOM_EVENT_LOGS) {
      room.eventLogs.splice(0, room.eventLogs.length - MAX_ROOM_EVENT_LOGS);
    }
  }

  /**
   * Đánh dấu phòng có thay đổi cần đồng bộ xuống Neon DB.
   * - `immediate = false` (mặc định): gom ghi (coalescing) với debounce 1.5s.
   * - `immediate = true`: hủy debounce và kích hoạt ghi nền ngay lập tức qua hàng đợi tuần tự.
   */
  markDirty(sessionId: string, options: MarkDirtyOptions = {}): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;

    room.isDirty = true;
    room.lastActivityAt = Date.now();

    if (options.playerIds) {
      for (const pid of options.playerIds) room.dirtyPlayers.add(pid);
    }
    if (options.propertyPositions) {
      for (const pos of options.propertyPositions) {
        room.deletedProperties.delete(pos);
        room.dirtyProperties.add(pos);
      }
    }
    if (options.deletedPropertyPositions) {
      for (const pos of options.deletedPropertyPositions) {
        room.dirtyProperties.delete(pos);
        room.deletedProperties.add(pos);
      }
    }
    if (options.boardState) room.dirtyBoardState = true;
    if (options.sessionStatus) room.dirtySessionStatus = true;

    if (options.immediate) {
      this.scheduleImmediateFlush(sessionId);
    } else {
      this.scheduleDebouncedFlush(sessionId);
    }
  }

  scheduleDebouncedFlush(
    sessionId: string,
    delayMs: number = WRITE_BEHIND_DEBOUNCE_MS,
  ): void {
    const existing = this.debounceTimers.get(sessionId);
    if (existing) {
      clearTimeout(existing);
    }
    const timer = setTimeout(() => {
      this.debounceTimers.delete(sessionId);
      void this.flushRoomToDb(sessionId);
    }, delayMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.debounceTimers.set(sessionId, timer);
  }

  scheduleImmediateFlush(sessionId: string): void {
    const existing = this.debounceTimers.get(sessionId);
    if (existing) {
      clearTimeout(existing);
      this.debounceTimers.delete(sessionId);
    }
    void this.flushRoomToDb(sessionId);
  }

  /**
   * Hàng đợi Promise tuần tự theo từng `roomId`: đảm bảo tại một thời điểm
   * chỉ có tối đa 1 tiến trình ghi Neon DB cho cùng một phòng, tránh race condition.
   */
  flushRoomToDb(sessionId: string): Promise<void> {
    const prev = this.flushQueues.get(sessionId) ?? Promise.resolve();
    const next = prev
      .then(() => this.executeFlush(sessionId))
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `[WriteBehind] Lỗi ghi nền phòng ${sessionId}: ${msg}`,
        );
      });

    this.flushQueues.set(sessionId, next);
    void next.finally(() => {
      if (this.flushQueues.get(sessionId) === next) {
        this.flushQueues.delete(sessionId);
      }
    });

    return next;
  }

  private async executeFlush(sessionId: string): Promise<void> {
    const room = this.rooms.get(sessionId);
    if (!room || !room.isDirty) return;

    // Chụp snapshot danh sách dirty trước khi await DB để các thao tác mới đến trong lúc flush
    // sẽ tự đánh dấu isDirty = true lại và được ghi ở lượt tiếp theo.
    const dirtyPlayerIds = Array.from(room.dirtyPlayers);
    const dirtyPropertyPositions = Array.from(room.dirtyProperties);
    const deletedPropertyPositions = Array.from(room.deletedProperties);
    const shouldFlushBoard = room.dirtyBoardState;
    const shouldFlushSession = room.dirtySessionStatus;

    room.isDirty = false;
    room.dirtyPlayers.clear();
    room.dirtyProperties.clear();
    room.deletedProperties.clear();
    room.dirtyBoardState = false;
    room.dirtySessionStatus = false;

    const ops: Prisma.PrismaPromise<unknown>[] = [];

    if (shouldFlushSession) {
      ops.push(
        this.prisma.gameSession.update({
          where: { id: sessionId },
          data: { status: room.status },
        }),
      );
    }

    if (shouldFlushBoard) {
      ops.push(
        this.prisma.boardState.update({
          where: { gameSessionId: sessionId },
          data: {
            currentTurnId: room.boardState.currentTurnId,
            state: room.boardState.state,
            pendingActionData: room.boardState.pendingActionData,
            endGameVotes: room.boardState.endGameVotes,
          },
        }),
      );
    }

    for (const pid of dirtyPlayerIds) {
      const p = room.players.get(pid);
      if (!p) continue;
      ops.push(
        this.prisma.player.update({
          where: { id: p.id },
          data: {
            position: p.position,
            balance: p.balance,
            isBankrupt: p.isBankrupt,
            characterType: p.characterType,
            isReady: p.isReady,
            jailTurns: p.jailTurns,
            doublesCount: p.doublesCount,
            rollCount: p.rollCount,
            getOutOfJailFreeCards: p.getOutOfJailFreeCards,
            turnOrder: p.turnOrder,
            connectionStatus: p.connectionStatus,
            socketId: p.socketId,
            lastSeen: p.lastSeen,
          },
        }),
      );
    }

    for (const pos of dirtyPropertyPositions) {
      const prop = room.properties.get(pos);
      if (!prop) continue;
      ops.push(
        this.prisma.property.upsert({
          where: {
            gameSessionId_position: { gameSessionId: sessionId, position: pos },
          },
          update: {
            ownerId: prop.ownerId,
            isMortgaged: prop.isMortgaged,
            mortgagedAtRoll: prop.mortgagedAtRoll,
            houses: prop.houses,
            hotels: prop.hotels,
          },
          create: {
            gameSessionId: sessionId,
            position: pos,
            ownerId: prop.ownerId,
            isMortgaged: prop.isMortgaged,
            mortgagedAtRoll: prop.mortgagedAtRoll,
            houses: prop.houses,
            hotels: prop.hotels,
          },
        }),
      );
    }

    if (deletedPropertyPositions.length > 0) {
      ops.push(
        this.prisma.property.deleteMany({
          where: {
            gameSessionId: sessionId,
            position: { in: deletedPropertyPositions },
          },
        }),
      );
    }

    if (ops.length === 0) return;

    await this.prisma.$transaction(ops);
  }

  /**
   * Trả về định dạng giống Prisma `getGameState` trực tiếp từ RAM (O(1), không chạm DB).
   */
  toGameStatePayload(room: HotRoomState) {
    const players = Array.from(room.players.values())
      .sort((a, b) => a.turnOrder - b.turnOrder)
      .map((p) => {
        const ownedProps = Array.from(room.properties.values()).filter(
          (pr) => pr.ownerId === p.id,
        );
        return {
          ...p,
          user: { username: p.username },
          properties: ownedProps,
        };
      });

    return {
      boardState: { ...room.boardState },
      players,
      gameStatus: room.status,
    };
  }

  evictRoom(sessionId: string): void {
    const timer = this.debounceTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.debounceTimers.delete(sessionId);
    }
    this.rooms.delete(sessionId);
    this.flushQueues.delete(sessionId);
  }

  /**
   * Dọn rác định kỳ trên RAM:
   * - Phòng WAITING quá 15 phút không bắt đầu → giải phóng khỏi RAM.
   * - Phòng PLAYING/FINISHED không có tương tác hoặc không còn ai ONLINE quá 20 phút → flush lần cuối (nếu dirty) rồi xóa khỏi RAM.
   */
  async sweepIdleRooms(now: number = Date.now()): Promise<string[]> {
    const evicted: string[] = [];

    for (const [sessionId, room] of Array.from(this.rooms.entries())) {
      const idleMs = now - room.lastActivityAt;
      const hasOnlinePlayer = Array.from(room.players.values()).some(
        (p) => p.connectionStatus === 'ONLINE',
      );

      const isStaleWaiting =
        room.status === 'WAITING' && idleMs > WAITING_ROOM_IDLE_MS;
      const isStalePlaying =
        room.status !== 'WAITING' &&
        (idleMs > PLAYING_ROOM_IDLE_MS ||
          (!hasOnlinePlayer && idleMs > PLAYING_ROOM_IDLE_MS));

      if (!isStaleWaiting && !isStalePlaying) continue;

      if (room.isDirty) {
        await this.flushRoomToDb(sessionId);
      }
      this.evictRoom(sessionId);
      evicted.push(sessionId);
    }

    return evicted;
  }
}

import { PrismaService } from '../../prisma/prisma.service';
import {
  MAX_ROOM_EVENT_LOGS,
  PLAYING_ROOM_IDLE_MS,
  RoomStateStore,
  WAITING_ROOM_IDLE_MS,
} from './room-state.store';

function createMockPrisma() {
  return {
    $transaction: jest.fn((ops: unknown[]) => Promise.resolve(ops)),
    gameSession: {
      findUnique: jest.fn(),
      update: jest.fn((args: unknown) => ({ op: 'gameSession.update', args })),
    },
    boardState: {
      update: jest.fn((args: unknown) => ({ op: 'boardState.update', args })),
    },
    player: {
      update: jest.fn((args: unknown) => ({ op: 'player.update', args })),
    },
    property: {
      upsert: jest.fn((args: unknown) => ({ op: 'property.upsert', args })),
      deleteMany: jest.fn((args: unknown) => ({
        op: 'property.deleteMany',
        args,
      })),
    },
  };
}

function seedRoom(
  store: RoomStateStore,
  sessionId: string,
  status: string = 'WAITING',
) {
  return store.hydrateFromDbRecord({
    id: sessionId,
    status,
    boardState: {
      gameSessionId: sessionId,
      currentTurnId: status === 'PLAYING' ? 'p1' : null,
      state: 'WAITING_ROLL',
      pendingActionData: null,
      version: 1,
      endGameVotes: [],
    },
    players: [
      {
        id: 'p1',
        userId: 'u1',
        gameSessionId: sessionId,
        socketId: 's1',
        connectionStatus: 'ONLINE',
        lastSeen: new Date(),
        position: 0,
        balance: 1500,
        isBankrupt: false,
        role: 'PLAYER',
        characterType: 'male',
        isReady: false,
        jailTurns: 0,
        doublesCount: 0,
        rollCount: 0,
        getOutOfJailFreeCards: 0,
        turnOrder: 1,
        user: { username: 'alice' },
      },
    ],
    properties: [],
  });
}

describe('RoomStateStore', () => {
  const originalMaxRooms = process.env.MAX_ACTIVE_ROOMS;

  afterEach(() => {
    jest.useRealTimers();
    if (originalMaxRooms === undefined) {
      delete process.env.MAX_ACTIVE_ROOMS;
    } else {
      process.env.MAX_ACTIVE_ROOMS = originalMaxRooms;
    }
  });

  it('gom nhiều thao tác liên tiếp trong cửa sổ debounce 1.5s thành 1 lần ghi $transaction duy nhất', async () => {
    jest.useFakeTimers();
    const prisma = createMockPrisma();
    const store = new RoomStateStore(prisma as unknown as PrismaService);
    const room = seedRoom(store, 'room-1', 'PLAYING');

    room.players.get('p1')!.balance = 1400;
    store.markDirty('room-1', { playerIds: ['p1'] });

    room.players.get('p1')!.balance = 1300;
    room.properties.set(3, {
      position: 3,
      ownerId: 'p1',
      isMortgaged: false,
      mortgagedAtRoll: null,
      houses: 1,
      hotels: 0,
    });
    store.markDirty('room-1', {
      playerIds: ['p1'],
      propertyPositions: [3],
      boardState: true,
    });

    expect(prisma.$transaction).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1500);
    await Promise.resolve();
    await Promise.resolve();

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const [batchedOps] = prisma.$transaction.mock.calls[0];
    expect(batchedOps).toHaveLength(3); // boardState + player + property
    expect(room.isDirty).toBe(false);

    store.onModuleDestroy();
  });

  it('chạy hàng đợi flush tuần tự theo từng roomId — không ghi đè song song cùng 1 phòng', async () => {
    const prisma = createMockPrisma();
    const order: string[] = [];
    let releaseFirst!: () => void;

    prisma.$transaction
      .mockImplementationOnce(
        () =>
          new Promise<unknown[]>((resolve) => {
            order.push('start-1');
            releaseFirst = () => {
              order.push('end-1');
              resolve([]);
            };
          }),
      )
      .mockImplementationOnce(() => {
        order.push('start-2');
        order.push('end-2');
        return Promise.resolve([]);
      });

    const store = new RoomStateStore(prisma as unknown as PrismaService);
    const room = seedRoom(store, 'room-seq', 'PLAYING');

    room.isDirty = true;
    room.dirtyBoardState = true;
    const p1 = store.flushRoomToDb('room-seq');

    // Chờ microtask để flush 1 bắt đầu chạy (đang await $transaction)
    await Promise.resolve();
    expect(order).toEqual(['start-1']);

    // Trong lúc flush 1 đang chạy, đánh dấu dirty lại và gọi flush 2
    room.isDirty = true;
    room.dirtyBoardState = true;
    const p2 = store.flushRoomToDb('room-seq');

    await Promise.resolve();
    expect(order).toEqual(['start-1']);

    releaseFirst();
    await Promise.all([p1, p2]);

    expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2']);
    store.onModuleDestroy();
  });

  it('bắt lỗi ghi nền an toàn (không crash) khi Neon DB lỗi tạm thời', async () => {
    const prisma = createMockPrisma();
    prisma.$transaction.mockRejectedValueOnce(new Error('Neon timeout'));
    const store = new RoomStateStore(prisma as unknown as PrismaService);
    const room = seedRoom(store, 'room-err', 'PLAYING');

    room.isDirty = true;
    room.dirtyBoardState = true;

    await expect(store.flushRoomToDb('room-err')).resolves.toBeUndefined();
    store.onModuleDestroy();
  });

  it('chặn tạo phòng mới khi chạm ngưỡng MAX_ACTIVE_ROOMS', () => {
    process.env.MAX_ACTIVE_ROOMS = '2';
    const prisma = createMockPrisma();
    const store = new RoomStateStore(prisma as unknown as PrismaService);

    seedRoom(store, 'room-1');
    seedRoom(store, 'room-2');

    expect(() => store.assertCanCreateRoom('room-1')).not.toThrow();
    expect(() => store.assertCanCreateRoom('room-3')).toThrow(
      'Máy chủ đang đầy phòng hoạt động (tối đa 2 phòng)',
    );
    store.onModuleDestroy();
  });

  it('sweepIdleRooms dọn phòng WAITING > 15p và PLAYING > 20p (flush trước khi xóa), giữ lại phòng đang hoạt động', async () => {
    const prisma = createMockPrisma();
    const store = new RoomStateStore(prisma as unknown as PrismaService);
    const now = 10_000_000;

    const staleWaiting = seedRoom(store, 'waiting-old', 'WAITING');
    staleWaiting.lastActivityAt = now - WAITING_ROOM_IDLE_MS - 1000;

    const stalePlaying = seedRoom(store, 'playing-old', 'PLAYING');
    stalePlaying.lastActivityAt = now - PLAYING_ROOM_IDLE_MS - 1000;
    stalePlaying.isDirty = true;
    stalePlaying.dirtyBoardState = true;

    const activePlaying = seedRoom(store, 'playing-active', 'PLAYING');
    activePlaying.lastActivityAt = now - 60_000;

    const evicted = await store.sweepIdleRooms(now);

    expect(evicted).toEqual(['waiting-old', 'playing-old']);
    expect(store.getRoom('waiting-old')).toBeUndefined();
    expect(store.getRoom('playing-old')).toBeUndefined();
    expect(store.getRoom('playing-active')).toBeDefined();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    store.onModuleDestroy();
  });

  it('giới hạn nhật ký sự kiện trên RAM mỗi phòng tối đa 50 mục gần nhất', () => {
    const prisma = createMockPrisma();
    const store = new RoomStateStore(prisma as unknown as PrismaService);
    const room = seedRoom(store, 'room-logs', 'PLAYING');

    for (let i = 1; i <= 75; i++) {
      store.appendEventLog('room-logs', `Log #${i}`);
    }

    expect(room.eventLogs).toHaveLength(MAX_ROOM_EVENT_LOGS);
    expect(room.eventLogs[0].message).toBe('Log #26');
    expect(room.eventLogs[49].message).toBe('Log #75');
    store.onModuleDestroy();
  });
});

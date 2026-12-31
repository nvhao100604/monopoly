import { Test, TestingModule } from '@nestjs/testing';
import { RoomService } from './room.service';
import { RoomStateStore } from './room-state.store';
import { PrismaService } from '../../prisma/prisma.service';

describe('RoomService', () => {
  let service: RoomService;
  let prisma: {
    $transaction: jest.Mock;
    user: {
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    player: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
    };
    gameSession: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    property: { deleteMany: jest.Mock };
    transaction: { deleteMany: jest.Mock };
    matchHistory: { findUnique: jest.Mock; create: jest.Mock };
    boardState: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((fn: (tx: typeof prisma) => unknown) => fn(prisma)),
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      player: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      gameSession: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      property: { deleteMany: jest.fn() },
      transaction: { deleteMany: jest.fn() },
      matchHistory: { findUnique: jest.fn(), create: jest.fn() },
      boardState: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [RoomService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<RoomService>(RoomService);
  });

  describe('markPlayerOnline', () => {
    it('cập nhật socketId, connectionStatus ONLINE và lastSeen', async () => {
      prisma.player.update.mockResolvedValue({});

      await service.markPlayerOnline('player-1', 'socket-abc');

      expect(prisma.player.update).toHaveBeenCalledTimes(1);
      const [args] = prisma.player.update.mock.calls[0] as [
        {
          where: { id: string };
          data: { socketId: string; connectionStatus: string; lastSeen: Date };
        },
      ];
      expect(args.where).toEqual({ id: 'player-1' });
      expect(args.data.socketId).toBe('socket-abc');
      expect(args.data.connectionStatus).toBe('ONLINE');
      expect(args.data.lastSeen).toBeInstanceOf(Date);
    });
  });

  describe('markPlayerOffline', () => {
    it('cập nhật connectionStatus OFFLINE cho player khớp socketId', async () => {
      prisma.player.updateMany.mockResolvedValue({ count: 1 });

      await service.markPlayerOffline('socket-abc');

      expect(prisma.player.updateMany).toHaveBeenCalledTimes(1);
      const [args] = prisma.player.updateMany.mock.calls[0] as [
        {
          where: { socketId: string };
          data: { connectionStatus: string; lastSeen: Date };
        },
      ];
      expect(args.where).toEqual({ socketId: 'socket-abc' });
      expect(args.data.connectionStatus).toBe('OFFLINE');
      expect(args.data.lastSeen).toBeInstanceOf(Date);
    });
  });

  describe('sweepAbandonedSessions', () => {
    it('xoá các GameSession tìm được và trả về số lượng đã xoá', async () => {
      prisma.gameSession.findMany.mockResolvedValue([
        { id: 'session-1' },
        { id: 'session-2' },
      ]);
      prisma.property.deleteMany.mockResolvedValue({ count: 0 });
      prisma.transaction.deleteMany.mockResolvedValue({ count: 0 });
      prisma.boardState.deleteMany.mockResolvedValue({ count: 0 });
      const deleteRoomSpy = jest
        .spyOn(service, 'deleteRoom')
        .mockResolvedValue({ success: true });

      const deletedCount = await service.sweepAbandonedSessions();

      expect(deletedCount).toBe(2);
      expect(deleteRoomSpy).toHaveBeenCalledWith('session-1');
      expect(deleteRoomSpy).toHaveBeenCalledWith('session-2');
    });

    it('không xoá gì khi không có phòng bỏ hoang', async () => {
      prisma.gameSession.findMany.mockResolvedValue([]);
      const deleteRoomSpy = jest.spyOn(service, 'deleteRoom');

      const deletedCount = await service.sweepAbandonedSessions();

      expect(deletedCount).toBe(0);
      expect(deleteRoomSpy).not.toHaveBeenCalled();
    });

    it('dùng đúng ngưỡng thời gian truyền vào để lọc lastSeen', async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000_000);
      prisma.gameSession.findMany.mockResolvedValue([]);

      await service.sweepAbandonedSessions(10 * 60 * 1000);

      const [args] = prisma.gameSession.findMany.mock.calls[0] as [
        {
          where: {
            NOT: {
              players: { some: { OR: [unknown, { lastSeen: { gte: Date } }] } };
            };
          };
        },
      ];
      const thresholdUsed = args.where.NOT.players.some.OR[1].lastSeen.gte;
      expect(thresholdUsed.getTime()).toBe(1_000_000_000 - 10 * 60 * 1000);

      nowSpy.mockRestore();
    });
  });

  describe('joinRoom — tránh ghép phòng ma toàn người OFFLINE hoặc phòng đã endgame', () => {
    it('chỉ tìm phòng WAITING chưa GAME_OVER và đang có người chơi ONLINE (hoặc chính user đó)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        username: 'bob',
      });
      prisma.gameSession.findFirst.mockResolvedValue(null);
      prisma.gameSession.create.mockResolvedValue({
        id: 'new-session',
        status: 'WAITING',
      });
      prisma.boardState.findUnique.mockResolvedValue(null);
      prisma.boardState.create.mockResolvedValue({
        gameSessionId: 'new-session',
        currentTurnId: null,
      });
      prisma.player.findFirst.mockResolvedValue(null);
      prisma.player.count.mockResolvedValue(0);
      prisma.player.create.mockResolvedValue({ id: 'player-2' });
      prisma.boardState.update.mockResolvedValue({});

      const res = await service.joinRoom('bob', undefined, 'user-2', 'PLAYER');

      expect(prisma.gameSession.findFirst).toHaveBeenCalledWith({
        where: {
          status: 'WAITING',
          NOT: {
            boardState: {
              is: { state: 'GAME_OVER' },
            },
          },
          OR: [
            { players: { some: { userId: 'user-2' } } },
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
      expect(prisma.gameSession.create).toHaveBeenCalledWith({
        data: { status: 'WAITING' },
      });
      expect(res.sessionId).toBe('new-session');
    });
  });

  describe('leaveRoom — rời phòng trước khi ván bắt đầu', () => {
    it('xoá hẳn player và chuyển lượt sang người ONLINE kế tiếp mà không kết thúc game', async () => {
      prisma.player.findUnique.mockResolvedValue({
        id: 'player-1',
        gameSessionId: 'session-1',
        role: 'PLAYER',
        turnOrder: 1,
        properties: [],
      });
      prisma.player.count.mockResolvedValue(0); // chưa ai đổ xúc xắc
      prisma.player.delete.mockResolvedValue({ id: 'player-1' });
      prisma.boardState.findUnique.mockResolvedValue({
        gameSessionId: 'session-1',
        currentTurnId: 'player-1',
      });
      prisma.player.findMany.mockResolvedValue([
        { id: 'player-2', connectionStatus: 'ONLINE', turnOrder: 2 },
      ]);
      prisma.boardState.update.mockResolvedValue({});

      const result = await service.leaveRoom('session-1', 'player-1');

      expect(prisma.player.delete).toHaveBeenCalledWith({
        where: { id: 'player-1' },
      });
      expect(prisma.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId: 'session-1' },
        data: {
          currentTurnId: 'player-2',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
      expect(result).toEqual({
        gameOver: false,
        removed: true,
        nextTurnId: 'player-2',
      });
    });
  });

  describe('skipOfflineTurn — bỏ qua lượt người OFFLINE sau 1 phút', () => {
    it('chặn bỏ qua lượt khi người giữ lượt chưa OFFLINE đủ 60 giây', async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000_000);
      prisma.player.findUnique
        .mockResolvedValueOnce({
          id: 'player-2',
          gameSessionId: 'session-1',
          role: 'PLAYER',
          isBankrupt: false,
        })
        .mockResolvedValueOnce({
          id: 'player-1',
          connectionStatus: 'OFFLINE',
          lastSeen: new Date(1_000_000_000 - 25_000),
        });
      prisma.boardState.findUnique.mockResolvedValue({
        gameSessionId: 'session-1',
        currentTurnId: 'player-1',
      });

      await expect(
        service.skipOfflineTurn('session-1', 'player-2'),
      ).rejects.toThrow('Cần chờ thêm 35 giây nữa mới có thể bỏ qua lượt');

      nowSpy.mockRestore();
    });

    it('chuyển lượt sang người ONLINE kế tiếp khi đã OFFLINE >= 60 giây', async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000_000);
      prisma.player.findUnique
        .mockResolvedValueOnce({
          id: 'player-2',
          gameSessionId: 'session-1',
          role: 'PLAYER',
          isBankrupt: false,
        })
        .mockResolvedValueOnce({
          id: 'player-1',
          connectionStatus: 'OFFLINE',
          lastSeen: new Date(1_000_000_000 - 65_000),
        });
      prisma.boardState.findUnique.mockResolvedValue({
        gameSessionId: 'session-1',
        currentTurnId: 'player-1',
      });
      prisma.player.findMany.mockResolvedValue([
        { id: 'player-1', connectionStatus: 'OFFLINE', turnOrder: 1 },
        { id: 'player-2', connectionStatus: 'ONLINE', turnOrder: 2 },
      ]);
      prisma.boardState.update.mockResolvedValue({});

      const result = await service.skipOfflineTurn('session-1', 'player-2');

      expect(result).toEqual({
        skippedPlayerId: 'player-1',
        nextTurnId: 'player-2',
      });
      expect(prisma.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId: 'session-1' },
        data: {
          currentTurnId: 'player-2',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });

      nowSpy.mockRestore();
    });
  });

  describe('declareBankruptcy — chuyển lượt đúng người kế tiếp thay vì quay về người đầu tiên', () => {
    it('khi player 2 (turnOrder 2) phá sản, lượt phải chuyển sang player 3 (turnOrder 3), không quay về player 1', async () => {
      prisma.player.update.mockResolvedValue({
        id: 'player-2',
        turnOrder: 2,
        isBankrupt: true,
      });
      prisma.property.deleteMany.mockResolvedValue({ count: 1 });
      prisma.player.count.mockResolvedValue(2); // còn player 1 và player 3
      prisma.boardState.findUnique.mockResolvedValue({
        gameSessionId: 'session-1',
        currentTurnId: 'player-2',
      });
      prisma.player.findMany.mockResolvedValue([
        { id: 'player-1', connectionStatus: 'ONLINE', turnOrder: 1 },
        { id: 'player-3', connectionStatus: 'ONLINE', turnOrder: 3 },
      ]);
      prisma.boardState.update.mockResolvedValue({});

      const result = await service.declareBankruptcy('session-1', 'player-2');

      expect(result).toEqual({
        gameOver: false,
        bankruptPlayerId: 'player-2',
        nextTurnId: 'player-3',
      });
      expect(prisma.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId: 'session-1' },
        data: {
          currentTurnId: 'player-3',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
    });

    it('khi player cuối (turnOrder 3) phá sản, lượt mới vòng lại player 1 (turnOrder 1)', async () => {
      prisma.player.update.mockResolvedValue({
        id: 'player-3',
        turnOrder: 3,
        isBankrupt: true,
      });
      prisma.property.deleteMany.mockResolvedValue({ count: 0 });
      prisma.player.count.mockResolvedValue(2);
      prisma.boardState.findUnique.mockResolvedValue({
        gameSessionId: 'session-1',
        currentTurnId: 'player-3',
      });
      prisma.player.findMany.mockResolvedValue([
        { id: 'player-1', connectionStatus: 'ONLINE', turnOrder: 1 },
        { id: 'player-2', connectionStatus: 'ONLINE', turnOrder: 2 },
      ]);
      prisma.boardState.update.mockResolvedValue({});

      const result = await service.declareBankruptcy('session-1', 'player-3');

      expect(result).toEqual({
        gameOver: false,
        bankruptPlayerId: 'player-3',
        nextTurnId: 'player-1',
      });
    });

    it('khi chỉ còn <= 1 người chơi, đánh dấu GAME_OVER và gameSession status FINISHED', async () => {
      prisma.player.update.mockResolvedValue({
        id: 'player-2',
        turnOrder: 2,
        isBankrupt: true,
      });
      prisma.property.deleteMany.mockResolvedValue({ count: 0 });
      prisma.player.count.mockResolvedValue(1);
      prisma.boardState.update.mockResolvedValue({});
      prisma.gameSession.update.mockResolvedValue({});
      prisma.player.findMany.mockResolvedValue([
        {
          id: 'player-1',
          userId: 'user-1',
          balance: 1500,
          isBankrupt: false,
          user: { username: 'alice' },
          properties: [],
        },
      ]);
      prisma.matchHistory.findUnique.mockResolvedValue(null);
      prisma.matchHistory.create.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});

      const result = await service.declareBankruptcy('session-1', 'player-2');

      expect(result.gameOver).toBe(true);
      expect(prisma.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId: 'session-1' },
        data: { state: 'GAME_OVER' },
      });
      expect(prisma.gameSession.update).toHaveBeenCalledWith({
        where: { id: 'session-1' },
        data: { status: 'FINISHED' },
      });
    });
  });

  describe('getActiveRoom & leaveOtherActiveRooms (1 user tối đa 1 phòng)', () => {
    it('getActiveRoom trả về phòng đang hoạt động gần nhất của user', async () => {
      prisma.player.findFirst.mockResolvedValue({
        id: 'player-active',
        gameSessionId: 'room-A',
        role: 'PLAYER',
      });

      const active = await service.getActiveRoom('user-1');
      expect(active).toEqual({
        sessionId: 'room-A',
        playerId: 'player-active',
        role: 'PLAYER',
      });
    });

    it('getActiveRoom trả về null khi user không ở phòng nào', async () => {
      prisma.player.findFirst.mockResolvedValue(null);
      const active = await service.getActiveRoom('user-1');
      expect(active).toBeNull();
    });

    it('leaveOtherActiveRooms tự động gọi leaveRoom cho các phòng cũ khác targetSessionId', async () => {
      prisma.player.findMany.mockResolvedValue([
        { id: 'old-player-1', gameSessionId: 'room-A' },
        { id: 'old-player-2', gameSessionId: 'room-B' },
      ]);
      const leaveSpy = jest.spyOn(service, 'leaveRoom').mockResolvedValue({
        gameOver: false,
        removed: true,
        nextTurnId: 'p2',
      });

      const left = await service.leaveOtherActiveRooms('user-1', 'room-C');

      expect(leaveSpy).toHaveBeenCalledTimes(2);
      expect(leaveSpy).toHaveBeenNthCalledWith(1, 'room-A', 'old-player-1');
      expect(leaveSpy).toHaveBeenNthCalledWith(2, 'room-B', 'old-player-2');
      expect(left).toHaveLength(2);
      expect(left[0].sessionId).toBe('room-A');
      expect(left[1].sessionId).toBe('room-B');
    });

    it('kickStaleOfflinePlayers tìm các player OFFLINE > 10 phút và gọi leaveRoom cho từng người', async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(2_000_000_000);
      prisma.player.findMany.mockResolvedValue([
        { id: 'stale-p1', gameSessionId: 'room-1' },
      ]);
      const leaveSpy = jest.spyOn(service, 'leaveRoom').mockResolvedValue({
        gameOver: false,
        removed: true,
        nextTurnId: 'p2',
      });

      const kicked = await service.kickStaleOfflinePlayers();

      expect(kicked).toHaveLength(1);
      expect(kicked[0]).toEqual({
        sessionId: 'room-1',
        playerId: 'stale-p1',
        result: { gameOver: false, removed: true, nextTurnId: 'p2' },
      });
      expect(leaveSpy).toHaveBeenCalledWith('room-1', 'stale-p1');

      const [findArgs] = prisma.player.findMany.mock.calls[0] as [
        { where: { lastSeen: { lt: Date }; connectionStatus: string } },
      ];
      expect(findArgs.where.connectionStatus).toBe('OFFLINE');
      expect(findArgs.where.lastSeen.lt.getTime()).toBe(
        2_000_000_000 - 10 * 60 * 1000,
      );

      nowSpy.mockRestore();
    });
  });

  describe('togglePlayerReady — sẵn sàng & trộn lượt ngẫu nhiên trước khi vào trận', () => {
    it('khi chỉ có 1 người chơi bấm Sẵn sàng, phòng vẫn giữ WAITING và chưa bắt đầu', async () => {
      prisma.gameSession.findUnique.mockResolvedValue({
        id: 'room-1',
        status: 'WAITING',
      });
      prisma.player.findUnique.mockResolvedValue({
        id: 'p1',
        gameSessionId: 'room-1',
        role: 'PLAYER',
        isBankrupt: false,
        isReady: false,
      });
      prisma.player.update.mockResolvedValue({ id: 'p1', isReady: true });
      prisma.player.findMany.mockResolvedValue([
        { id: 'p1', isReady: true, turnOrder: 1 },
      ]);

      const res = await service.togglePlayerReady('room-1', 'p1');

      expect(res).toEqual({
        gameStarted: false,
        gameStatus: 'WAITING',
        playerId: 'p1',
        isReady: true,
        readyCount: 1,
        totalPlayers: 1,
      });
      expect(prisma.gameSession.update).not.toHaveBeenCalled();
    });

    it('khi >= 2 người chơi và tất cả đã Sẵn sàng, trộn turnOrder 1..N, chuyển PLAYING và gán lượt đầu', async () => {
      prisma.gameSession.findUnique.mockResolvedValue({
        id: 'room-1',
        status: 'WAITING',
      });
      prisma.player.findUnique.mockResolvedValue({
        id: 'p2',
        gameSessionId: 'room-1',
        role: 'PLAYER',
        isBankrupt: false,
        isReady: false,
      });
      prisma.player.update.mockResolvedValue({});
      prisma.player.findMany
        .mockResolvedValueOnce([
          { id: 'p1', isReady: true, turnOrder: 1 },
          { id: 'p2', isReady: true, turnOrder: 2 },
        ])
        .mockResolvedValueOnce([
          {
            id: 'p2',
            isReady: true,
            turnOrder: 1,
            user: { username: 'bob' },
            properties: [],
          },
          {
            id: 'p1',
            isReady: true,
            turnOrder: 2,
            user: { username: 'alice' },
            properties: [],
          },
        ]);
      prisma.gameSession.update.mockResolvedValue({
        id: 'room-1',
        status: 'PLAYING',
      });
      prisma.boardState.update.mockResolvedValue({});

      const res = await service.togglePlayerReady('room-1', 'p2');

      expect(res.gameStarted).toBe(true);
      expect(res.gameStatus).toBe('PLAYING');
      expect(['p1', 'p2']).toContain(res.currentTurnId);
      expect(prisma.gameSession.update).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { status: 'PLAYING' },
      });
      expect(prisma.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId: 'room-1' },
        data: {
          currentTurnId: res.currentTurnId,
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
    });
  });

  describe('joinRoom đồng bộ username mới nhất vào RoomStateStore', () => {
    it('cập nhật username mới trong hot cache khi người chơi vào phòng đã được nạp trên RAM', async () => {
      const store = new RoomStateStore(prisma as unknown as PrismaService);
      store.hydrateFromDbRecord({
        id: 'room-hot',
        status: 'WAITING',
        boardState: {
          gameSessionId: 'room-hot',
          currentTurnId: null,
          state: 'WAITING_ROLL',
          pendingActionData: null,
          version: 1,
          endGameVotes: [],
        },
        players: [
          {
            id: 'p1',
            userId: 'u1',
            gameSessionId: 'room-hot',
            socketId: null,
            connectionStatus: 'OFFLINE',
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
            user: { username: 'TenCu' },
          },
        ],
        properties: [],
      });

      const roomServiceWithStore = new RoomService(
        prisma as unknown as PrismaService,
        store,
      );

      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        username: 'TenMoiSauKhiDoi',
      });
      prisma.gameSession.findUnique.mockResolvedValue({
        id: 'room-hot',
        status: 'WAITING',
      });
      prisma.boardState.findUnique.mockResolvedValue({
        gameSessionId: 'room-hot',
        currentTurnId: null,
        state: 'WAITING_ROLL',
      });
      prisma.player.findFirst.mockResolvedValue({
        id: 'p1',
        userId: 'u1',
        gameSessionId: 'room-hot',
        socketId: null,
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
      });
      prisma.player.count.mockResolvedValue(0);

      await roomServiceWithStore.joinRoom('TenCu', 'room-hot', 'u1', 'PLAYER');

      const state = await roomServiceWithStore.getGameState('room-hot');
      expect(state.players).toHaveLength(1);
      expect(state.players[0].user?.username).toBe('TenMoiSauKhiDoi');
      store.onModuleDestroy();
    });
  });
});

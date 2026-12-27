import { Test, TestingModule } from '@nestjs/testing';
import { TurnService } from './turn.service';
import { PrismaService } from '../../prisma/prisma.service';
import { GameEngineService } from '../engine/game-engine.service';
import { TransactionLedgerService } from './transaction-ledger.service';

type TxMock = {
  player: { findUnique: jest.Mock; update: jest.Mock; findMany: jest.Mock };
  boardState: { findUnique: jest.Mock; update: jest.Mock };
  property: { findUnique: jest.Mock; count: jest.Mock };
  transaction: { create: jest.Mock };
};

describe('TurnService', () => {
  let service: TurnService;
  let tx: TxMock;
  let prisma: { $transaction: jest.Mock };
  let ledger: { flush: jest.Mock };
  let engine: { rollDice: jest.Mock; calculateNewPosition: jest.Mock };

  const gameSessionId = 'session-1';
  const playerId = 'player-1';

  beforeEach(async () => {
    tx = {
      player: {
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      boardState: { findUnique: jest.fn(), update: jest.fn() },
      property: { findUnique: jest.fn(), count: jest.fn() },
      transaction: { create: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn((fn: (tx: TxMock) => unknown) => fn(tx)),
    };
    ledger = { flush: jest.fn().mockResolvedValue(undefined) };
    engine = {
      rollDice: jest.fn(),
      calculateNewPosition: jest.fn(
        (currentPosition: number, diceSum: number) => ({
          newPosition: (currentPosition + diceSum) % 40,
          passedGo: currentPosition + diceSum >= 40,
        }),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TurnService,
        { provide: PrismaService, useValue: prisma },
        { provide: GameEngineService, useValue: engine },
        { provide: TransactionLedgerService, useValue: ledger },
      ],
    }).compile();

    service = module.get<TurnService>(TurnService);

    tx.player.update.mockImplementation(
      (args: { where: { id: string }; data: Record<string, unknown> }) =>
        Promise.resolve({ id: args.where.id, ...args.data }),
    );
    tx.property.findUnique.mockResolvedValue(null);
    tx.property.count.mockResolvedValue(0);
    tx.player.findMany.mockResolvedValue([
      { id: playerId, turnOrder: 1 },
      { id: 'player-2', turnOrder: 2 },
    ]);
    tx.boardState.update.mockResolvedValue({});
  });

  describe('rollAndMove — không có sự kiện đặc biệt', () => {
    it('không ghi audit-log nào (tx.transaction.create không gọi, ledger.flush gọi với mảng rỗng)', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 2,
        total: 3,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 20,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      await service.rollAndMove(gameSessionId, playerId);

      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([]);
    });
  });

  describe('rollAndMove — đi qua ô BẮT ĐẦU (PASS_GO)', () => {
    it('cộng 200 và ghi audit PASS_GO qua ledger, không ghi trong transaction', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 2,
        total: 3,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 38,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      const result = await service.rollAndMove(gameSessionId, playerId);

      expect(result.passedGo).toBe(true);
      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          toPlayerId: playerId,
          amount: 200,
          reason: 'PASS_GO',
        },
      ]);
    });
  });

  describe('rollAndMove — đóng phạt tự động khi hết hạn ở tù (JAIL_FINE_AUTO)', () => {
    it('trừ 50 và ghi audit JAIL_FINE_AUTO qua ledger, không ghi trong transaction', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 2,
        total: 3,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 0,
        balance: 1000,
        jailTurns: 3,
        doublesCount: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      await service.rollAndMove(gameSessionId, playerId);

      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          amount: 50,
          reason: 'JAIL_FINE_AUTO',
        },
      ]);
    });
  });

  describe('rollAndMove — đáp vào ô Thuế Thu Nhập (INCOME_TAX)', () => {
    it('trừ tiền thuế và ghi audit INCOME_TAX qua ledger, không ghi trong transaction', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 3,
        total: 4,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 0,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      await service.rollAndMove(gameSessionId, playerId);

      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          amount: 200,
          reason: 'INCOME_TAX',
        },
      ]);
    });
  });

  describe('rollAndMove — đáp vào ô đất đang thế chấp của đối thủ', () => {
    it('trả rentPaid=0, needsUtilityRoll=false và giữ lượt ở WAITING_MORTGAGED_ACK chờ người chơi đóng modal', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 2,
        total: 3,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 0,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 0,
        rollCount: 2,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-3',
        ownerId: 'player-2',
        isMortgaged: true,
        mortgagedAtRoll: 1,
        houses: 0,
        hotels: 0,
      });

      const result = await service.rollAndMove(gameSessionId, playerId);

      expect(result.propertyOwnerId).toBe('player-2');
      expect(result.propertyDetails).toEqual({
        houses: 0,
        hotels: 0,
        isMortgaged: true,
        mortgagedAtRoll: 1,
      });
      expect(result.rentPaid).toBe(0);
      expect(result.player.balance).toBe(1000);
      expect(result.needsUtilityRoll).toBe(false);
      expect(result.nextTurnId).toBe('player-2');
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          state: 'WAITING_MORTGAGED_ACK',
          pendingActionData: JSON.stringify({
            type: 'MORTGAGED_ACK',
            position: 3,
            nextTurnId: 'player-2',
          }),
        },
      });
    });
  });

  describe('rollAndMove — đổ đúp 3 lần liên tiếp bị vào tù', () => {
    it('trả wentToJailByDoubles=true, isGoToJail=true, chuyển về ô 10 và đổi lượt sang người kế tiếp', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 4,
        dice2: 4,
        total: 8,
        isDouble: true,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 15,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 2,
        rollCount: 3,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      const result = await service.rollAndMove(gameSessionId, playerId);

      expect(result.wentToJailByDoubles).toBe(true);
      expect(result.isGoToJail).toBe(true);
      expect(result.player.position).toBe(10);
      expect(result.player.jailTurns).toBe(1);
      expect(result.nextTurnId).toBe('player-2');
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          currentTurnId: 'player-2',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
    });
  });

  describe('rollAndMove — đổ đúp khi đang ở tù chỉ để ra tù', () => {
    it('thoát tù (jailTurns=0), đứng nguyên tại ô 10, giữ lượt để lắc thêm lần nữa di chuyển', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 3,
        dice2: 3,
        total: 6,
        isDouble: true,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 10,
        balance: 1000,
        jailTurns: 1,
        doublesCount: 0,
        rollCount: 2,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      const result = await service.rollAndMove(gameSessionId, playerId);

      expect(result.rolledDoubleToGetOutOfJail).toBe(true);
      expect(result.forceStayInJail).toBe(false);
      expect(result.player.jailTurns).toBe(0);
      expect(result.player.position).toBe(10);
      expect(result.nextTurnId).toBe(playerId);
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          currentTurnId: playerId,
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
    });
  });

  describe('rollAndMove — đáp vào ô 10 (JAIL / Thăm Tù)', () => {
    it('chỉ là Thăm Tù (jailTurns giữ nguyên 0, isGoToJail=false) và chuyển lượt bình thường', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 2,
        total: 3,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 7,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 0,
        rollCount: 1,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });

      const result = await service.rollAndMove(gameSessionId, playerId);

      expect(result.player.position).toBe(10);
      expect(result.player.jailTurns).toBe(0);
      expect(result.isGoToJail).toBe(false);
      expect(result.forceStayInJail).toBe(false);
      expect(result.nextTurnId).toBe('player-2');
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          currentTurnId: 'player-2',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
    });
  });

  describe('rollAndMove & endTurn — khóa chuyển lượt khi đang chờ xây nhà / thuế / delay chuyển lượt', () => {
    it('giữ nguyên lượt ở WAITING_UPGRADE khi đáp vào ô đất của chính mình (chưa chuyển sang người khác)', async () => {
      engine.rollDice.mockReturnValue({
        dice1: 1,
        dice2: 2,
        total: 3,
        isDouble: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        position: 0,
        balance: 1000,
        jailTurns: 0,
        doublesCount: 0,
        rollCount: 2,
      });
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
      });
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-3',
        ownerId: playerId,
        isMortgaged: false,
        mortgagedAtRoll: null,
        houses: 0,
        hotels: 0,
      });

      await service.rollAndMove(gameSessionId, playerId);

      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          state: 'WAITING_UPGRADE',
          pendingActionData: JSON.stringify({
            type: 'UPGRADE_PROPERTY',
            position: 3,
            nextTurnId: 'player-2',
          }),
        },
      });
    });

    it('chặn rollAndMove khi đang trong cửa sổ delay chuyển lượt', async () => {
      service.setTurnTransitionLock(gameSessionId, 1000);

      await expect(
        service.rollAndMove(gameSessionId, playerId),
      ).rejects.toThrow('Đang chuyển lượt, vui lòng chờ giây lát...');

      service.clearTurnTransitionLock(gameSessionId);
    });

    it('chặn rollAndMove khi phòng đang ở trạng thái WAITING (chưa sẵn sàng)', async () => {
      const txWithSession = tx as unknown as {
        gameSession?: { findUnique: jest.Mock };
      };
      txWithSession.gameSession = {
        findUnique: jest.fn().mockResolvedValue({ status: 'WAITING' }),
      };

      await expect(
        service.rollAndMove(gameSessionId, playerId),
      ).rejects.toThrow('Trận đấu chưa bắt đầu');

      delete txWithSession.gameSession;
    });
  });
});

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
});

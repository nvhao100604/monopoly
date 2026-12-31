import { Test, TestingModule } from '@nestjs/testing';
import { PropertyService } from './property.service';
import { PrismaService } from '../../prisma/prisma.service';
import { GameEngineService } from '../engine/game-engine.service';
import { TransactionLedgerService } from './transaction-ledger.service';

type TxMock = {
  player: { findUnique: jest.Mock; update: jest.Mock };
  property: {
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    count: jest.Mock;
  };
  transaction: { create: jest.Mock };
  boardState: { findUnique: jest.Mock; update: jest.Mock };
};

describe('PropertyService', () => {
  let service: PropertyService;
  let tx: TxMock;
  let prisma: { $transaction: jest.Mock };
  let ledger: { flush: jest.Mock };
  let engine: { rollDice: jest.Mock };

  beforeEach(async () => {
    tx = {
      player: { findUnique: jest.fn(), update: jest.fn() },
      property: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      transaction: { create: jest.fn() },
      boardState: { findUnique: jest.fn(), update: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn((fn: (tx: TxMock) => unknown) => fn(tx)),
    };
    ledger = { flush: jest.fn().mockResolvedValue(undefined) };
    engine = { rollDice: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PropertyService,
        { provide: PrismaService, useValue: prisma },
        { provide: GameEngineService, useValue: engine },
        { provide: TransactionLedgerService, useValue: ledger },
      ],
    }).compile();

    service = module.get<PropertyService>(PropertyService);
  });

  describe('buyProperty', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';
    const position = 1; // Đất Thường rẻ nhất theo BOARD_CELLS

    beforeEach(() => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        balance: 1000,
      });
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.update.mockResolvedValue({ id: playerId, balance: 940 });
      tx.property.create.mockResolvedValue({
        id: 'prop-1',
        gameSessionId,
        position,
        ownerId: playerId,
      });
    });

    it('vẫn trừ tiền người chơi và tạo property như cũ', async () => {
      const result = await service.buyProperty(
        gameSessionId,
        playerId,
        position,
      );

      expect(tx.player.update).toHaveBeenCalledWith({
        where: { id: playerId },
        data: { balance: 940 },
      });
      expect(tx.property.create).toHaveBeenCalledWith({
        data: { gameSessionId, position, ownerId: playerId },
      });
      expect(result.player.balance).toBe(940);
      expect(result.property.id).toBe('prop-1');
    });

    it('không ghi audit-log bên trong transaction (tx.transaction.create không được gọi)', async () => {
      await service.buyProperty(gameSessionId, playerId, position);

      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('ghi audit-log qua TransactionLedgerService sau khi transaction commit', async () => {
      await service.buyProperty(gameSessionId, playerId, position);

      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          toPlayerId: undefined,
          amount: 60,
          reason: 'BUY_PROPERTY',
        },
      ]);
    });

    it('chuyển luôn boardState sang WAITING_ROLL và trả nextTurnId ngay trong transaction khi đang WAITING_BUY', async () => {
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_BUY',
        pendingActionData: JSON.stringify({
          type: 'BUY_PROPERTY',
          position,
          nextTurnId: 'player-2',
        }),
      });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.buyProperty(
        gameSessionId,
        playerId,
        position,
      );

      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          currentTurnId: 'player-2',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
      expect(result.turnEnded).toBe(true);
      expect(result.nextTurnId).toBe('player-2');
      expect(result.transitionDelayMs).toBeGreaterThan(0);
    });
  });

  describe('upgradeProperty', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';
    const position = 1;

    beforeEach(() => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        gameSessionId,
        balance: 1000,
      });
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId: playerId,
        houses: 0,
        hotels: 0,
      });
      tx.player.update.mockResolvedValue({ id: playerId, balance: 950 });
      tx.property.update.mockResolvedValue({
        id: 'prop-1',
        houses: 1,
        hotels: 0,
      });
    });

    it('vẫn trừ tiền và nâng cấp property như cũ', async () => {
      const result = await service.upgradeProperty(
        gameSessionId,
        playerId,
        position,
      );

      expect(tx.player.update).toHaveBeenCalledWith({
        where: { id: playerId },
        data: { balance: 950 },
      });
      expect(result.property.houses).toBe(1);
    });

    it('không ghi audit-log bên trong transaction', async () => {
      await service.upgradeProperty(gameSessionId, playerId, position);
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('ghi audit-log qua TransactionLedgerService sau khi transaction commit', async () => {
      await service.upgradeProperty(gameSessionId, playerId, position);

      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          amount: 50,
          reason: 'UPGRADE_PROPERTY',
        },
      ]);
    });

    it('chặn xây nhà liên tục khi boardState không còn ở WAITING_UPGRADE', async () => {
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_ROLL',
        pendingActionData: null,
      });

      await expect(
        service.upgradeProperty(gameSessionId, playerId, position),
      ).rejects.toThrow('Chỉ có thể xây tối đa 1 nhà');
      expect(tx.property.update).not.toHaveBeenCalled();
    });

    it('chuyển luôn boardState từ WAITING_UPGRADE sang WAITING_ROLL trong cùng transaction sau khi xây 1 nhà', async () => {
      tx.boardState.findUnique.mockResolvedValue({
        gameSessionId,
        currentTurnId: playerId,
        state: 'WAITING_UPGRADE',
        pendingActionData: JSON.stringify({
          type: 'UPGRADE_PROPERTY',
          position,
          nextTurnId: 'player-2',
        }),
      });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.upgradeProperty(
        gameSessionId,
        playerId,
        position,
      );

      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          currentTurnId: 'player-2',
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
      expect(result.turnEnded).toBe(true);
      expect(result.nextTurnId).toBe('player-2');
      expect(result.transitionDelayMs).toBeGreaterThan(0);
    });
  });

  describe('payRent', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';
    const ownerId = 'player-2';
    const position = 1;

    beforeEach(() => {
      tx.player.findUnique.mockResolvedValueOnce({
        id: playerId,
        balance: 1000,
      });
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId,
        isMortgaged: false,
        houses: 0,
        hotels: 0,
      });
      tx.player.update
        .mockResolvedValueOnce({ id: playerId, balance: 998 })
        .mockResolvedValueOnce({ id: ownerId, balance: 502 });
      tx.player.findUnique.mockResolvedValueOnce({
        id: ownerId,
        balance: 500,
      });
      tx.boardState.findUnique.mockResolvedValue({
        currentTurnId: playerId,
        pendingActionData: null,
      });
    });

    it('vẫn trừ tiền người trả và cộng tiền chủ đất như cũ', async () => {
      const result = await service.payRent(gameSessionId, playerId, position);

      expect(result.rentAmount).toBe(2);
      expect(result.payerNewBalance).toBe(998);
      expect(result.ownerNewBalance).toBe(502);
    });

    it('không ghi audit-log bên trong transaction', async () => {
      await service.payRent(gameSessionId, playerId, position);
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('ghi audit-log qua TransactionLedgerService sau khi transaction commit', async () => {
      await service.payRent(gameSessionId, playerId, position);

      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          toPlayerId: ownerId,
          amount: 2,
          reason: 'PAY_RENT',
        },
      ]);
    });

    it('không throw và trả skipped=true khi ô đất đang thế chấp (isMortgaged=true)', async () => {
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId,
        isMortgaged: true,
        houses: 0,
        hotels: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({
        currentTurnId: playerId,
        state: 'WAITING_PAY',
        pendingActionData: JSON.stringify({ nextTurnId: ownerId }),
      });

      const result = await service.payRent(gameSessionId, playerId, position);

      expect(result.skipped).toBe(true);
      expect(result.rentAmount).toBe(0);
      expect(result.nextTurnId).toBe(ownerId);
      expect(tx.player.update).not.toHaveBeenCalled();
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          currentTurnId: ownerId,
          state: 'WAITING_ROLL',
          pendingActionData: null,
        },
      });
      expect(ledger.flush).not.toHaveBeenCalled();
    });
  });

  describe('mortgageProperty', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';
    const position = 1;

    beforeEach(() => {
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId: playerId,
        houses: 0,
        hotels: 0,
        isMortgaged: false,
      });
      tx.player.findUnique.mockResolvedValue({ id: playerId, balance: 1000 });
      tx.player.update.mockResolvedValue({ id: playerId, balance: 1030 });
      tx.property.update.mockResolvedValue({});
    });

    it('không ghi audit-log bên trong transaction', async () => {
      await service.mortgageProperty(gameSessionId, playerId, position);
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('ghi audit-log qua TransactionLedgerService sau khi transaction commit', async () => {
      await service.mortgageProperty(gameSessionId, playerId, position);

      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          toPlayerId: playerId,
          amount: 30,
          reason: 'MORTGAGE',
        },
      ]);
    });

    it('lưu lại mortgagedAtRoll theo rollCount hiện tại của người chơi', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        rollCount: 5,
      });

      const result = await service.mortgageProperty(
        gameSessionId,
        playerId,
        position,
      );

      expect(tx.property.update).toHaveBeenCalledWith({
        where: { id: 'prop-1' },
        data: { isMortgaged: true, mortgagedAtRoll: 5, houses: 0, hotels: 0 },
      });
      expect(result.property.mortgagedAtRoll).toBe(5);
    });

    it('cho phép thế chấp đất đang có nhà/khách sạn và dỡ bỏ toàn bộ (houses=0, hotels=0)', async () => {
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId: playerId,
        houses: 3,
        hotels: 1,
        isMortgaged: false,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        rollCount: 4,
      });

      const result = await service.mortgageProperty(
        gameSessionId,
        playerId,
        position,
      );

      expect(tx.property.update).toHaveBeenCalledWith({
        where: { id: 'prop-1' },
        data: { isMortgaged: true, mortgagedAtRoll: 4, houses: 0, hotels: 0 },
      });
      expect(result.property.houses).toBe(0);
      expect(result.property.hotels).toBe(0);
      expect(result.property.isMortgaged).toBe(true);
    });
  });

  describe('unmortgageProperty', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';
    const position = 1;

    beforeEach(() => {
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId: playerId,
        isMortgaged: true,
      });
      tx.player.findUnique.mockResolvedValue({ id: playerId, balance: 1000 });
      tx.player.update.mockResolvedValue({ id: playerId, balance: 967 });
      tx.property.update.mockResolvedValue({});
    });

    it('không ghi audit-log bên trong transaction', async () => {
      await service.unmortgageProperty(gameSessionId, playerId, position);
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('ghi audit-log qua TransactionLedgerService sau khi transaction commit', async () => {
      await service.unmortgageProperty(gameSessionId, playerId, position);

      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          amount: 33,
          reason: 'UNMORTGAGE',
        },
      ]);
    });

    it('chặn chuộc đất khi chưa đổ xúc xắc đủ 2 lần kể từ lúc thế chấp', async () => {
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId: playerId,
        isMortgaged: true,
        mortgagedAtRoll: 4,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        rollCount: 4,
      });

      await expect(
        service.unmortgageProperty(gameSessionId, playerId, position),
      ).rejects.toThrow('Cần đổ xúc xắc thêm 2 lần nữa mới có thể chuộc đất');

      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        rollCount: 5,
      });

      await expect(
        service.unmortgageProperty(gameSessionId, playerId, position),
      ).rejects.toThrow('Cần đổ xúc xắc thêm 1 lần nữa mới có thể chuộc đất');
      expect(tx.property.update).not.toHaveBeenCalled();
    });

    it('cho phép chuộc đất khi đã đổ đủ >= 2 lần và tính tròn giá chuộc (Boardwalk $400 -> $220)', async () => {
      const boardwalkPos = 39; // price = 400 -> mortgage = 200 -> unmortgage = 220 (tránh lỗi 200 * 1.1 = 220.00000000000003)
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-39',
        ownerId: playerId,
        isMortgaged: true,
        mortgagedAtRoll: 4,
      });
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        rollCount: 6,
      });
      tx.player.update.mockResolvedValue({ id: playerId, balance: 780 });

      const result = await service.unmortgageProperty(
        gameSessionId,
        playerId,
        boardwalkPos,
      );

      expect(tx.player.update).toHaveBeenCalledWith({
        where: { id: playerId },
        data: { balance: 780 },
      });
      expect(tx.property.update).toHaveBeenCalledWith({
        where: { id: 'prop-39' },
        data: { isMortgaged: false, mortgagedAtRoll: null },
      });
      expect(result.property.mortgagedAtRoll).toBeNull();
    });
  });

  describe('resolveUtilityRent', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';
    const ownerId = 'player-2';
    const position = 12;

    beforeEach(() => {
      engine.rollDice.mockReturnValue({ total: 8, isDouble: false });
      tx.player.findUnique.mockResolvedValueOnce({
        id: playerId,
        balance: 1000,
      });
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId,
      });
      tx.property.count.mockResolvedValue(1);
      tx.player.update
        .mockResolvedValueOnce({ id: playerId, balance: 960 })
        .mockResolvedValueOnce({ id: ownerId, balance: 540 });
      tx.player.findUnique.mockResolvedValueOnce({
        id: ownerId,
        balance: 500,
      });
    });

    it('không ghi audit-log bên trong transaction', async () => {
      await service.resolveUtilityRent(gameSessionId, playerId, position);
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('ghi audit-log qua TransactionLedgerService sau khi transaction commit', async () => {
      const result = await service.resolveUtilityRent(
        gameSessionId,
        playerId,
        position,
      );

      expect(result.ownerNewBalance).toBe(500 + result.rentAmount);
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          toPlayerId: ownerId,
          amount: result.rentAmount,
          reason: 'PAY_RENT',
        },
      ]);
    });

    it('ưu tiên hệ số x10 từ pendingActionData khi đi tới Công ty bằng thẻ Cơ Hội dù chủ chỉ sở hữu 1 Công ty', async () => {
      tx.boardState.findUnique.mockResolvedValue({
        state: 'WAITING_UTILITY_ROLL',
        pendingActionData: JSON.stringify({
          type: 'UTILITY_ROLL',
          multiplier: 10,
          position,
          ownerId,
        }),
      });

      const result = await service.resolveUtilityRent(
        gameSessionId,
        playerId,
        position,
      );

      expect(result.multiplier).toBe(10);
      expect(result.rentAmount).toBe(80);
    });
  });
});

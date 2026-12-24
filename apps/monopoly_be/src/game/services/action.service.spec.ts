import { Test, TestingModule } from '@nestjs/testing';
import { ActionService } from './action.service';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionLedgerService } from './transaction-ledger.service';
import { CardAction, CardType, GameCard } from '../constants/board.constant';

type TxMock = {
  player: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
  };
  property: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
  };
  transaction: { create: jest.Mock };
  boardState: { findUnique: jest.Mock; update: jest.Mock };
};

describe('ActionService', () => {
  let service: ActionService;
  let tx: TxMock;
  let prisma: { $transaction: jest.Mock };
  let ledger: { flush: jest.Mock };

  beforeEach(async () => {
    tx = {
      player: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      property: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
      },
      transaction: { create: jest.fn() },
      boardState: { findUnique: jest.fn(), update: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn((fn: (tx: TxMock) => unknown) => fn(tx)),
    };
    ledger = { flush: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActionService,
        { provide: PrismaService, useValue: prisma },
        { provide: TransactionLedgerService, useValue: ledger },
      ],
    }).compile();

    service = module.get<ActionService>(ActionService);
  });

  describe('applyCardEffectAction', () => {
    const gameSessionId = 'session-1';
    const playerId = 'player-1';

    it('thẻ MONEY: vẫn cộng tiền player, không ghi audit-log trong transaction, ghi qua ledger sau khi commit', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        position: 5,
        jailTurns: 0,
        getOutOfJailFreeCards: 0,
      });
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 1050,
        getOutOfJailFreeCards: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({ pendingActionData: null });
      tx.boardState.update.mockResolvedValue({});

      const card: GameCard = {
        id: 'c1',
        type: CardType.CHANCE,
        text: 'Nhận $50',
        action: CardAction.MONEY,
        value: 50,
      };

      const result = await service.applyCardEffectAction(
        gameSessionId,
        playerId,
        card,
      );

      expect(result.balance).toBe(1050);
      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          toPlayerId: playerId,
          amount: 50,
          reason: 'CARD_EFFECT',
        },
      ]);
    });

    it('thẻ PAY_ALL_PLAYERS: ghi N bản audit (1 mỗi người nhận) qua ledger, không ghi trong transaction', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        position: 5,
        jailTurns: 0,
        getOutOfJailFreeCards: 0,
      });
      tx.player.findMany.mockResolvedValue([
        { id: playerId, balance: 1000 },
        { id: 'player-2', balance: 500 },
        { id: 'player-3', balance: 300 },
      ]);
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 900,
        getOutOfJailFreeCards: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({ pendingActionData: null });
      tx.boardState.update.mockResolvedValue({});

      const card: GameCard = {
        id: 'c2',
        type: CardType.COMMUNITY_CHEST,
        text: 'Trả 50 cho mỗi người chơi',
        action: CardAction.PAY_ALL_PLAYERS,
        value: 50,
      };

      await service.applyCardEffectAction(gameSessionId, playerId, card);

      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          toPlayerId: 'player-2',
          amount: 50,
          reason: 'CARD_EFFECT_PAY_ALL',
        },
        {
          gameSessionId,
          fromPlayerId: playerId,
          toPlayerId: 'player-3',
          amount: 50,
          reason: 'CARD_EFFECT_PAY_ALL',
        },
      ]);
    });

    it('thẻ MOVE_BY lùi qua ô GO (2 -> 39): trả isMoveBack=true, passedGo=false, không cộng $200', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        position: 2,
        jailTurns: 0,
        getOutOfJailFreeCards: 0,
      });
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 1000,
        getOutOfJailFreeCards: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({ pendingActionData: null });
      tx.boardState.update.mockResolvedValue({});

      const card: GameCard = {
        id: 'c6',
        type: CardType.CHANCE,
        text: 'Lùi lại 3 ô',
        action: CardAction.MOVE_BY,
        value: -3,
      };

      const result = await service.applyCardEffectAction(
        gameSessionId,
        playerId,
        card,
      );

      expect(result.newPosition).toBe(39);
      expect(result.naturalPosition).toBe(39);
      expect(result.balance).toBe(1000);
      expect(result.isMoveBack).toBe(true);
      expect(result.passedGo).toBe(false);
      expect(result.isGoToJail).toBe(false);
      expect(ledger.flush).toHaveBeenCalledWith([]);
    });

    it('thẻ MOVE_TO tiến qua ô GO: trả passedGo=true, isMoveBack=false, cộng $200', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        position: 22,
        jailTurns: 0,
        getOutOfJailFreeCards: 0,
      });
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 1200,
        getOutOfJailFreeCards: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({ pendingActionData: null });
      tx.boardState.update.mockResolvedValue({});

      const card: GameCard = {
        id: 'c2',
        type: CardType.CHANCE,
        text: 'Tiến tới ô GO',
        action: CardAction.MOVE_TO,
        value: 0,
      };

      const result = await service.applyCardEffectAction(
        gameSessionId,
        playerId,
        card,
      );

      expect(result.newPosition).toBe(0);
      expect(result.balance).toBe(1200);
      expect(result.passedGo).toBe(true);
      expect(result.isMoveBack).toBe(false);
      expect(result.isGoToJail).toBe(false);
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          toPlayerId: playerId,
          amount: 200,
          reason: 'PASS_GO',
        },
      ]);
    });

    it('thẻ REPAIR_PROPERTY: trừ đúng chi phí theo tổng số nhà và khách sạn', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        position: 7,
        jailTurns: 0,
        getOutOfJailFreeCards: 0,
      });
      tx.property.findMany.mockResolvedValue([
        { houses: 2, hotels: 0 },
        { houses: 1, hotels: 1 },
      ]);
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 825,
        getOutOfJailFreeCards: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({ pendingActionData: null });
      tx.boardState.update.mockResolvedValue({});

      const card: GameCard = {
        id: 'CH_ALL_IN_REPAIR',
        type: CardType.CHANCE,
        text: 'Đóng $25 mỗi nhà và $100 mỗi khách sạn.',
        action: CardAction.REPAIR_PROPERTY,
        houseCost: 25,
        hotelCost: 100,
      };

      const result = await service.applyCardEffectAction(
        gameSessionId,
        playerId,
        card,
      );

      // 3 nhà * 25 + 1 khách sạn * 100 = 175
      expect(result.balance).toBe(825);
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          amount: 175,
          reason: 'CARD_EFFECT_REPAIR',
        },
      ]);
    });

    it('thẻ GO_TO_JAIL: trả isGoToJail=true, newPosition=10, jailTurns=1, passedGo=false', async () => {
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 1000,
        position: 22,
        jailTurns: 0,
        getOutOfJailFreeCards: 0,
      });
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 1000,
        getOutOfJailFreeCards: 0,
      });
      tx.boardState.findUnique.mockResolvedValue({ pendingActionData: null });
      tx.boardState.update.mockResolvedValue({});

      const card: GameCard = {
        id: 'c4',
        type: CardType.CHANCE,
        text: 'Vào tù',
        action: CardAction.GO_TO_JAIL,
      };

      const result = await service.applyCardEffectAction(
        gameSessionId,
        playerId,
        card,
      );

      expect(result.newPosition).toBe(10);
      expect(result.jailTurns).toBe(1);
      expect(result.isGoToJail).toBe(true);
      expect(result.passedGo).toBe(false);
      expect(result.isMoveBack).toBe(false);
    });
  });

  describe('payJailFine', () => {
    it('trừ 50 tiền phạt, không ghi audit trong transaction, ghi qua ledger sau khi commit', async () => {
      const gameSessionId = 'session-1';
      const playerId = 'player-1';
      tx.player.findUnique.mockResolvedValue({
        id: playerId,
        balance: 200,
        jailTurns: 2,
      });
      tx.player.update.mockResolvedValue({
        id: playerId,
        balance: 150,
        jailTurns: 0,
      });

      const result = await service.payJailFine(gameSessionId, playerId);

      expect(result.balance).toBe(150);
      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: playerId,
          amount: 50,
          reason: 'JAIL_FINE',
        },
      ]);
    });
  });

  describe('startAuction', () => {
    const gameSessionId = 'session-1';

    it('ô đất đã có chủ: không mở đấu giá, chuyển boardState về WAITING_ROLL với nextTurnId', async () => {
      tx.property.findUnique.mockResolvedValue({
        id: 'prop-1',
        ownerId: 'player-1',
        position: 3,
      });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.startAuction(
        gameSessionId,
        3,
        'player-2',
        'player-1',
      );

      expect(result).toEqual({
        auctionStarted: false,
        nextTurnId: 'player-2',
        reason: 'ALREADY_OWNED',
      });
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          state: 'WAITING_ROLL',
          currentTurnId: 'player-2',
          pendingActionData: null,
        },
      });
    });

    it('phòng 1 người chơi: lọc bỏ người từ chối còn 0 bidder thì không mở đấu giá và chuyển lượt ngay', async () => {
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.findMany.mockResolvedValue([{ id: 'player-1', turnOrder: 1 }]);
      tx.boardState.findUnique.mockResolvedValue({ currentTurnId: 'player-1' });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.startAuction(
        gameSessionId,
        3,
        'player-1',
        'player-1',
      );

      expect(result).toEqual({
        auctionStarted: false,
        nextTurnId: 'player-1',
        reason: 'NO_BIDDERS',
      });
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          state: 'WAITING_ROLL',
          currentTurnId: 'player-1',
          pendingActionData: null,
        },
      });
    });

    it('phòng 3 người chơi: loại bỏ đúng người từ chối khỏi activeBidders và bắt đầu từ index 0', async () => {
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.findMany.mockResolvedValue([
        { id: 'player-1', turnOrder: 1 },
        { id: 'player-2', turnOrder: 2 },
        { id: 'player-3', turnOrder: 3 },
      ]);
      tx.boardState.findUnique.mockResolvedValue({ currentTurnId: 'player-1' });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.startAuction(
        gameSessionId,
        3,
        'player-2',
        'player-1',
      );

      expect(result.auctionStarted).toBe(true);
      if (result.auctionStarted) {
        expect(result.activeBidders).toEqual(['player-2', 'player-3']);
        expect(result.currentBidderIndex).toBe(0);
        // Ô số 3 giá gốc $60 -> khởi điểm đấu giá +50% = $90
        expect(result.minBid).toBe(90);
      }
    });

    it('loại bỏ người chơi đang ở trong tù (jailTurns > 0) khỏi danh sách đấu giá', async () => {
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.findMany.mockResolvedValue([
        { id: 'player-1', turnOrder: 1, jailTurns: 0 },
        { id: 'player-2', turnOrder: 2, jailTurns: 2 }, // đang ở tù -> bỏ qua
        { id: 'player-3', turnOrder: 3, jailTurns: 0 },
      ]);
      tx.boardState.findUnique.mockResolvedValue({ currentTurnId: 'player-1' });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.startAuction(
        gameSessionId,
        3,
        'player-2',
        'player-1',
      );

      expect(result.auctionStarted).toBe(true);
      if (result.auctionStarted) {
        expect(result.activeBidders).toEqual(['player-3']);
        expect(result.minBid).toBe(90);
      }
    });

    it('nếu tất cả đối thủ còn lại đều đang ở trong tù: không mở đấu giá và chuyển lượt ngay', async () => {
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.findMany.mockResolvedValue([
        { id: 'player-1', turnOrder: 1, jailTurns: 0 },
        { id: 'player-2', turnOrder: 2, jailTurns: 1 },
      ]);
      tx.boardState.findUnique.mockResolvedValue({ currentTurnId: 'player-1' });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.startAuction(
        gameSessionId,
        3,
        'player-2',
        'player-1',
      );

      expect(result).toEqual({
        auctionStarted: false,
        nextTurnId: 'player-2',
        reason: 'NO_BIDDERS',
      });
    });

    it('bỏ qua người chơi đang OFFLINE khi mở đấu giá (nếu không còn ai ONLINE thì không mở)', async () => {
      tx.property.findUnique.mockResolvedValue(null);
      tx.player.findMany.mockResolvedValue([
        {
          id: 'player-1',
          turnOrder: 1,
          jailTurns: 0,
          connectionStatus: 'ONLINE',
        },
        {
          id: 'player-2',
          turnOrder: 2,
          jailTurns: 0,
          connectionStatus: 'OFFLINE',
        },
      ]);
      tx.boardState.findUnique.mockResolvedValue({ currentTurnId: 'player-1' });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.startAuction(
        gameSessionId,
        3,
        'player-2',
        'player-1',
      );

      expect(result).toEqual({
        auctionStarted: false,
        nextTurnId: 'player-2',
        reason: 'NO_BIDDERS',
      });
    });
  });

  describe('cancelAuctionIfParticipantOffline', () => {
    const gameSessionId = 'session-1';

    it('hủy phiên đấu giá đang diễn ra và chuyển lượt nếu 1 bidder bị OFFLINE', async () => {
      tx.boardState.findUnique.mockResolvedValue({
        state: 'WAITING_AUCTION',
        pendingActionData: JSON.stringify({
          type: 'AUCTION',
          position: 5,
          minBid: 300,
          highestBid: 0,
          highestBidderId: null,
          activeBidders: ['player-2', 'player-3'],
          currentBidderIndex: 0,
          nextTurnId: 'player-2',
        }),
      });
      tx.boardState.update.mockResolvedValue({});

      const res = await service.cancelAuctionIfParticipantOffline(
        gameSessionId,
        'player-2',
      );

      expect(res).toEqual({
        auctionCancelled: true,
        position: 5,
        nextTurnId: 'player-2',
        offlinePlayerId: 'player-2',
      });
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          state: 'WAITING_ROLL',
          currentTurnId: 'player-2',
          pendingActionData: null,
        },
      });
    });

    it('không hủy nếu người OFFLINE không nằm trong danh sách activeBidders', async () => {
      tx.boardState.findUnique.mockResolvedValue({
        state: 'WAITING_AUCTION',
        pendingActionData: JSON.stringify({
          type: 'AUCTION',
          position: 5,
          minBid: 300,
          highestBid: 0,
          highestBidderId: null,
          activeBidders: ['player-2', 'player-3'],
          currentBidderIndex: 0,
          nextTurnId: 'player-2',
        }),
      });

      const res = await service.cancelAuctionIfParticipantOffline(
        gameSessionId,
        'player-1',
      );

      expect(res).toEqual({ auctionCancelled: false });
      expect(tx.boardState.update).not.toHaveBeenCalled();
    });
  });

  describe('placeBid', () => {
    it('chỉ còn 1 người đấu giá (phòng 2 người): ra giá hợp lệ thì trúng đấu giá luôn', async () => {
      const gameSessionId = 'session-1';
      tx.boardState.findUnique.mockResolvedValue({
        state: 'WAITING_AUCTION',
        pendingActionData: JSON.stringify({
          type: 'AUCTION',
          position: 3,
          minBid: 60,
          highestBid: 0,
          highestBidderId: null,
          activeBidders: ['player-2'],
          currentBidderIndex: 0,
          nextTurnId: 'player-2',
        }),
      });
      tx.player.findUnique.mockResolvedValue({ id: 'player-2', balance: 500 });
      tx.player.update.mockResolvedValue({ id: 'player-2', balance: 420 });
      tx.property.create.mockResolvedValue({});
      tx.boardState.update.mockResolvedValue({});

      const result = await service.placeBid(gameSessionId, 'player-2', 80);

      expect(result).toEqual({
        auctionEnded: true,
        winnerId: 'player-2',
        finalPrice: 80,
        nextTurnId: 'player-2',
        position: 3,
      });
      expect(tx.player.update).toHaveBeenCalledWith({
        where: { id: 'player-2' },
        data: { balance: 420 },
      });
      expect(tx.property.create).toHaveBeenCalledWith({
        data: { gameSessionId, position: 3, ownerId: 'player-2' },
      });
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: 'player-2',
          amount: 80,
          reason: 'BUY_PROPERTY_AUCTION',
        },
      ]);
    });
  });

  describe('passBid', () => {
    it('khi người cuối cùng bấm Pass: kết thúc đấu giá không người thắng và chuyển lượt', async () => {
      const gameSessionId = 'session-1';
      tx.boardState.findUnique.mockResolvedValue({
        state: 'WAITING_AUCTION',
        pendingActionData: JSON.stringify({
          type: 'AUCTION',
          position: 3,
          minBid: 60,
          highestBid: 0,
          highestBidderId: null,
          activeBidders: ['player-2'],
          currentBidderIndex: 0,
          nextTurnId: 'player-2',
        }),
      });
      tx.boardState.update.mockResolvedValue({});

      const result = await service.passBid(gameSessionId, 'player-2');

      expect(result).toEqual({
        auctionEnded: true,
        winnerId: null,
        finalPrice: 0,
        nextTurnId: 'player-2',
        position: 3,
      });
      expect(tx.boardState.update).toHaveBeenCalledWith({
        where: { gameSessionId },
        data: {
          state: 'WAITING_ROLL',
          currentTurnId: 'player-2',
          pendingActionData: null,
        },
      });
    });

    it('khi đấu giá kết thúc có người thắng: cộng property, trừ tiền, không ghi audit trong transaction, ghi qua ledger sau khi commit', async () => {
      const gameSessionId = 'session-1';
      const winnerId = 'player-2';
      const passingPlayerId = 'player-1';

      tx.boardState.findUnique.mockResolvedValue({
        state: 'WAITING_AUCTION',
        pendingActionData: JSON.stringify({
          type: 'AUCTION',
          position: 3,
          minBid: 60,
          highestBid: 100,
          highestBidderId: winnerId,
          activeBidders: [passingPlayerId, winnerId],
          currentBidderIndex: 0,
          nextTurnId: 'player-3',
        }),
      });
      tx.player.findUnique.mockResolvedValue({
        id: winnerId,
        balance: 500,
      });
      tx.player.update.mockResolvedValue({ id: winnerId, balance: 400 });
      tx.property.create.mockResolvedValue({});
      tx.boardState.update.mockResolvedValue({});

      const result = await service.passBid(gameSessionId, passingPlayerId);

      expect(result.auctionEnded).toBe(true);
      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(ledger.flush).toHaveBeenCalledWith([
        {
          gameSessionId,
          fromPlayerId: winnerId,
          amount: 100,
          reason: 'BUY_PROPERTY_AUCTION',
        },
      ]);
    });
  });
});

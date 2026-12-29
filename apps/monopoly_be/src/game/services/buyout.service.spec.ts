import { PrismaService } from '../../prisma/prisma.service';
import {
  BUYOUT_RESPONSE_TIMEOUT_MS,
  BuyoutService,
  calculateBaseBuyoutPrice,
} from './buyout.service';
import { TransactionLedgerService } from './transaction-ledger.service';
import { TurnService } from './turn.service';

function createMockPrisma() {
  const tx = {
    player: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    property: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    boardState: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  return {
    ...tx,
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
}

describe('BuyoutService', () => {
  const sessionId = 'room-buyout-1';
  const buyerId = 'buyer-1';
  const sellerId = 'seller-1';
  const nextTurnId = 'player-3';

  afterEach(() => {
    jest.useRealTimers();
  });

  it('tính đúng công thức giá mua lại mặc định = 2 * (price + houses * housePrice)', () => {
    // Ô số 1: price = 60, housePrice = 50, houses = 2 => 2 * (60 + 100) = 320
    expect(calculateBaseBuyoutPrice(60, 2, 50)).toBe(320);
    expect(calculateBaseBuyoutPrice(200, 0, 100)).toBe(400);
  });

  it('chặn hoàn toàn mua lại khi ô đất đã có khách sạn (hotels > 0)', async () => {
    const prisma = createMockPrisma();
    const turnService = { endTurn: jest.fn() } as unknown as TurnService;
    const ledger = { flush: jest.fn() } as unknown as TransactionLedgerService;
    const service = new BuyoutService(
      prisma as unknown as PrismaService,
      turnService,
      ledger,
    );

    prisma.boardState.findUnique.mockResolvedValue({
      gameSessionId: sessionId,
      currentTurnId: buyerId,
      state: 'WAITING_BUYOUT_OFFER',
      pendingActionData: JSON.stringify({
        type: 'BUYOUT_OFFER',
        tileId: 1,
        tileName: 'Đường Đinh Tiên Hoàng',
        houses: 0,
        buyerId,
        sellerId,
        sellerUsername: 'seller',
        basePrice: 120,
        buyerBalance: 1000,
        nextTurnId,
      }),
    });
    prisma.property.findUnique.mockResolvedValue({
      id: 'prop-1',
      ownerId: sellerId,
      isMortgaged: false,
      houses: 0,
      hotels: 1,
    });

    await expect(service.initiateBuyout(sessionId, buyerId)).rejects.toThrow(
      'đã có khách sạn',
    );
    service.onModuleDestroy();
  });

  it('chặn người chơi khác chen lượt (endTurn bị khóa) khi đang ở trạng thái NEGOTIATING_BUYOUT', async () => {
    const prisma = createMockPrisma();
    prisma.boardState.findUnique.mockResolvedValue({
      gameSessionId: sessionId,
      currentTurnId: buyerId,
      state: 'NEGOTIATING_BUYOUT',
    });

    const turnService = new TurnService(
      prisma as unknown as PrismaService,
      {} as never,
      { flush: jest.fn() } as unknown as TransactionLedgerService,
    );

    const endRes = await turnService.endTurn(sessionId, nextTurnId, 'other-p');
    expect(endRes).toEqual({ changed: false, transitionDelayMs: 0 });
    expect(prisma.boardState.update).not.toHaveBeenCalled();

    prisma.player.findUnique.mockResolvedValue({
      id: buyerId,
      gameSessionId: sessionId,
    });
    await expect(turnService.rollAndMove(sessionId, buyerId)).rejects.toThrow(
      'thương lượng mua lại đất',
    );
  });

  it('trả giá qua lại (COUNTER) rồi chốt thành công (ACCEPT) — chuyển chủ, giữ nguyên nhà và kết thúc lượt với delay 1s', async () => {
    const prisma = createMockPrisma();
    const endTurnMock = jest
      .fn()
      .mockResolvedValue({ changed: true, transitionDelayMs: 1000 });
    const turnService = { endTurn: endTurnMock } as unknown as TurnService;
    const ledger = { flush: jest.fn() } as unknown as TransactionLedgerService;
    const service = new BuyoutService(
      prisma as unknown as PrismaService,
      turnService,
      ledger,
    );

    prisma.boardState.findUnique.mockResolvedValue({
      gameSessionId: sessionId,
      currentTurnId: buyerId,
      state: 'WAITING_BUYOUT_OFFER',
      pendingActionData: JSON.stringify({
        type: 'BUYOUT_OFFER',
        tileId: 1,
        tileName: 'Đường Đinh Tiên Hoàng',
        houses: 2,
        buyerId,
        sellerId,
        sellerUsername: 'seller',
        basePrice: 320,
        buyerBalance: 1000,
        nextTurnId,
      }),
    });
    prisma.property.findUnique.mockResolvedValue({
      id: 'prop-1',
      ownerId: sellerId,
      isMortgaged: false,
      houses: 2,
      hotels: 0,
    });
    prisma.player.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) => {
        if (where.id === buyerId) {
          return Promise.resolve({
            id: buyerId,
            balance: 1000,
            isBankrupt: false,
            user: { username: 'buyer' },
          });
        }
        return Promise.resolve({
          id: sellerId,
          balance: 500,
          isBankrupt: false,
          user: { username: 'seller' },
        });
      },
    );
    prisma.boardState.update.mockResolvedValue({});

    // Vòng 1: Buyer đề nghị giá gốc $320
    const initRes = await service.initiateBuyout(sessionId, buyerId);
    expect(initRes.negotiation.currentOffer).toBe(320);
    expect(initRes.negotiation.responderId).toBe(sellerId);
    expect(initRes.negotiation.round).toBe(1);

    // Vòng 2: Seller trả giá lên $450
    const counterRes = await service.respondBuyout(
      sessionId,
      sellerId,
      'COUNTER',
      450,
    );
    expect(counterRes.status).toBe('COUNTERED');
    if (counterRes.status === 'COUNTERED') {
      expect(counterRes.negotiation.currentOffer).toBe(450);
      expect(counterRes.negotiation.proposerId).toBe(sellerId);
      expect(counterRes.negotiation.responderId).toBe(buyerId);
      expect(counterRes.negotiation.round).toBe(2);
    }

    // Buyer chấp nhận $450
    prisma.player.update
      .mockResolvedValueOnce({ id: buyerId, balance: 550 })
      .mockResolvedValueOnce({ id: sellerId, balance: 950 });
    prisma.property.update.mockResolvedValue({
      id: 'prop-1',
      ownerId: buyerId,
      houses: 2,
    });

    const acceptRes = await service.respondBuyout(sessionId, buyerId, 'ACCEPT');
    expect(acceptRes.status).toBe('ACCEPTED');
    if (acceptRes.status === 'ACCEPTED') {
      expect(acceptRes.finalPrice).toBe(450);
      expect(acceptRes.buyerNewBalance).toBe(550);
      expect(acceptRes.sellerNewBalance).toBe(950);
      expect(acceptRes.houses).toBe(2);
      expect(acceptRes.transitionDelayMs).toBe(1000);
    }
    expect(prisma.property.update).toHaveBeenCalledWith({
      where: { id: 'prop-1' },
      data: { ownerId: buyerId },
    });
    expect(endTurnMock).toHaveBeenCalledWith(sessionId, nextTurnId, buyerId, {
      bypassBuyoutLock: true,
    });
    expect(service.getActiveNegotiation(sessionId)).toBeNull();
    service.onModuleDestroy();
  });

  it('hủy ngang khi bên phản hồi bấm Từ chối (REJECT) và tự động hủy khi hết 20 giây', async () => {
    jest.useFakeTimers();
    const prisma = createMockPrisma();
    const endTurnMock = jest
      .fn()
      .mockResolvedValue({ changed: true, transitionDelayMs: 1000 });
    const turnService = { endTurn: endTurnMock } as unknown as TurnService;
    const ledger = { flush: jest.fn() } as unknown as TransactionLedgerService;
    const service = new BuyoutService(
      prisma as unknown as PrismaService,
      turnService,
      ledger,
    );

    prisma.boardState.findUnique.mockResolvedValue({
      gameSessionId: sessionId,
      currentTurnId: buyerId,
      state: 'WAITING_BUYOUT_OFFER',
      pendingActionData: JSON.stringify({
        type: 'BUYOUT_OFFER',
        tileId: 1,
        tileName: 'Đường Đinh Tiên Hoàng',
        houses: 0,
        buyerId,
        sellerId,
        sellerUsername: 'seller',
        basePrice: 120,
        buyerBalance: 1000,
        nextTurnId,
      }),
    });
    prisma.property.findUnique.mockResolvedValue({
      id: 'prop-1',
      ownerId: sellerId,
      isMortgaged: false,
      houses: 0,
      hotels: 0,
    });
    prisma.player.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve({
          id: where.id,
          balance: 1000,
          isBankrupt: false,
          user: { username: where.id },
        }),
    );
    prisma.boardState.update.mockResolvedValue({});

    // Case 1: REJECT
    await service.initiateBuyout(sessionId, buyerId);
    const rejectRes = await service.respondBuyout(
      sessionId,
      sellerId,
      'REJECT',
    );
    expect(rejectRes.status).toBe('REJECTED');
    expect(service.getActiveNegotiation(sessionId)).toBeNull();

    // Case 2: Timeout 20 giây
    const onTimeout = jest.fn();
    await service.initiateBuyout(sessionId, buyerId, onTimeout);
    expect(service.getActiveNegotiation(sessionId)).not.toBeNull();

    jest.advanceTimersByTime(BUYOUT_RESPONSE_TIMEOUT_MS);
    await Promise.resolve();
    await Promise.resolve();

    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(service.getActiveNegotiation(sessionId)).toBeNull();
    service.onModuleDestroy();
  });
});

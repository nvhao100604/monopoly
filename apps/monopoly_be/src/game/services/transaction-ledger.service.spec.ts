import { Test, TestingModule } from '@nestjs/testing';
import { TransactionLedgerService } from './transaction-ledger.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('TransactionLedgerService', () => {
  let service: TransactionLedgerService;
  let prisma: { transaction: { createMany: jest.Mock } };

  beforeEach(async () => {
    prisma = {
      transaction: { createMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionLedgerService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<TransactionLedgerService>(TransactionLedgerService);
  });

  describe('flush', () => {
    it('ghi các bản ghi audit bằng createMany khi mảng không rỗng', async () => {
      prisma.transaction.createMany.mockResolvedValue({ count: 2 });

      await service.flush([
        {
          gameSessionId: 'session-1',
          fromPlayerId: 'player-1',
          toPlayerId: null,
          amount: 50,
          reason: 'JAIL_FINE_AUTO',
        },
        {
          gameSessionId: 'session-1',
          fromPlayerId: null,
          toPlayerId: 'player-1',
          amount: 200,
          reason: 'PASS_GO',
        },
      ]);

      expect(prisma.transaction.createMany).toHaveBeenCalledTimes(1);
      const [args] = prisma.transaction.createMany.mock.calls[0] as [
        { data: unknown[] },
      ];
      expect(args.data).toHaveLength(2);
    });

    it('không gọi createMany khi mảng rỗng', async () => {
      await service.flush([]);

      expect(prisma.transaction.createMany).not.toHaveBeenCalled();
    });

    it('không throw khi createMany thất bại (chỉ log lỗi)', async () => {
      prisma.transaction.createMany.mockRejectedValue(new Error('DB down'));

      await expect(
        service.flush([
          {
            gameSessionId: 'session-1',
            fromPlayerId: 'player-1',
            toPlayerId: null,
            amount: 50,
            reason: 'JAIL_FINE_AUTO',
          },
        ]),
      ).resolves.toBeUndefined();
    });
  });
});

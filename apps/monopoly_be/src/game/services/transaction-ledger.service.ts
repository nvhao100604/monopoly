import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Ghi các bản ghi audit-log (bảng Transaction) sau khi transaction game-state
 * đã commit — bảng này chỉ dùng để tra cứu lịch sử, không được đọc lại bởi
 * bất kỳ logic game nào, nên có thể ghi ngoài critical path để giảm round-trip.
 */
@Injectable()
export class TransactionLedgerService {
  private readonly logger = new Logger(TransactionLedgerService.name);

  constructor(private readonly prisma: PrismaService) {}

  async flush(entries: Prisma.TransactionCreateManyInput[]): Promise<void> {
    if (entries.length === 0) return;

    try {
      await this.prisma.transaction.createMany({ data: entries });
    } catch (error: unknown) {
      this.logger.error(
        `Failed to write ${entries.length} audit-log entries: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

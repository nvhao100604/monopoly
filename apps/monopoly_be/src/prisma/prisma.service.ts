import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';

/**
 * Số connection tối thiểu giữ ấm trong pool — pg-pool không tự đóng các
 * connection này khi rảnh, tránh phải mở lại (TCP+TLS) giữa các lượt chơi.
 */
const POOL_MIN_CONNECTIONS = 2;

/**
 * Thời gian rảnh tối đa trước khi 1 connection (ngoài mức min) bị đóng.
 * Đặt dài hơn mặc định (10s) của pg-pool vì nhịp nghỉ giữa các lượt chơi
 * cờ tỷ phú (người chơi suy nghĩ) thường vượt quá 10s.
 */
const POOL_IDLE_TIMEOUT_MS = 300_000;

/**
 * Bắn `count` query no-op song song để buộc pool mở sẵn connection ngay,
 * thay vì chờ query thật đầu tiên (thường là JOIN_ROOM) phải trả chi phí
 * mở connection (TCP+TLS) tới Lakebase Postgres (Neon).
 */
export async function warmPool(
  pool: Pick<Pool, 'query'>,
  count: number,
): Promise<void> {
  await Promise.all(
    Array.from({ length: count }, () => pool.query('SELECT 1')),
  );
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    const pool = new Pool({
      connectionString,
      min: POOL_MIN_CONNECTIONS,
      idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
    });
    const adapter = new PrismaPg(pool);
    super({ adapter });
    this.pool = pool;
  }

  async onModuleInit() {
    await this.$connect();

    try {
      await warmPool(this.pool, POOL_MIN_CONNECTIONS);
    } catch (error: unknown) {
      this.logger.warn(
        `Failed to warm connection pool: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

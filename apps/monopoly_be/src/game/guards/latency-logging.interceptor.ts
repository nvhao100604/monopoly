import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Socket } from 'socket.io';

const SLOW_EVENT_THRESHOLD_MS = 200;

/**
 * Log cảnh báo khi 1 socket event xử lý lâu hơn ngưỡng cho phép — chỉ log
 * server-side để debug/giám sát, không emit gì về client.
 * Áp dụng class-wide trên GameGateway via @UseInterceptors — xem game.gateway.ts.
 */
@Injectable()
export class LatencyLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LatencyLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const wsContext = context.switchToWs();
    const eventName = wsContext.getPattern();
    const client = wsContext.getClient<Socket>();
    const start = Date.now();

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - start;
        if (durationMs > SLOW_EVENT_THRESHOLD_MS) {
          this.logger.warn(
            `Slow socket event ${eventName} (client ${client.id}): ${durationMs}ms`,
          );
        }
      }),
    );
  }
}

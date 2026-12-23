import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Socket } from 'socket.io';

const WINDOW_MS = 1000;
const MAX_EVENTS_PER_WINDOW = 10;

/**
 * Per-socket sliding-window rate limiter for Socket.io gameplay events.
 * Applied class-wide on GameGateway via @UseGuards — see game.gateway.ts.
 */
@Injectable()
export class WsThrottlerGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const wsContext = context.switchToWs();
    const client = wsContext.getClient<Socket>();
    const eventName = wsContext.getPattern();
    const now = Date.now();

    const timestamps = this.hits.get(client.id) ?? [];
    const recent = timestamps.filter((t) => now - t < WINDOW_MS);

    if (recent.length >= MAX_EVENTS_PER_WINDOW) {
      this.hits.set(client.id, recent);
      client.emit('RATE_LIMIT_EXCEEDED', {
        event: eventName,
        message: `Bạn đang thao tác quá nhanh, vui lòng thử lại sau ${WINDOW_MS}ms.`,
      });
      return false;
    }

    recent.push(now);
    this.hits.set(client.id, recent);
    return true;
  }

  /** Called from GameGateway.handleDisconnect to avoid unbounded Map growth. */
  clearClient(clientId: string): void {
    this.hits.delete(clientId);
  }
}

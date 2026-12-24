import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

export interface ProxyAwareRequest {
  headers?: Record<string, string | string[] | undefined>;
  ips?: string[];
  ip?: string;
  path?: string;
  url?: string;
  originalUrl?: string;
  body?: Record<string, unknown>;
}

@Injectable()
export class ProxyAwareThrottlerGuard extends ThrottlerGuard {
  protected errorMessage =
    'Bạn thao tác quá nhanh, vui lòng thử lại sau ít giây.';

  protected getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(
      ProxyAwareThrottlerGuard.resolveTracker(req as ProxyAwareRequest),
    );
  }

  static resolveClientIp(req: ProxyAwareRequest): string {
    const rawForwarded = req.headers?.['x-forwarded-for'];
    const forwardedStr = Array.isArray(rawForwarded)
      ? rawForwarded[0]
      : rawForwarded;

    if (typeof forwardedStr === 'string' && forwardedStr.trim().length > 0) {
      const firstHopIp = forwardedStr.split(',')[0]?.trim();
      if (firstHopIp) return firstHopIp;
    }

    if (Array.isArray(req.ips) && req.ips.length > 0 && req.ips[0]) {
      return req.ips[0];
    }

    return req.ip ?? 'unknown';
  }

  static resolveTracker(req: ProxyAwareRequest): string {
    const clientIp = ProxyAwareThrottlerGuard.resolveClientIp(req);
    const routePath = req.path ?? req.originalUrl ?? req.url ?? '';

    if (routePath.includes('/auth/send-otp')) {
      const rawEmail = req.body?.email;
      if (typeof rawEmail === 'string' && rawEmail.trim().length > 0) {
        return `${clientIp}:${rawEmail.trim().toLowerCase()}`;
      }
    }

    return clientIp;
  }
}

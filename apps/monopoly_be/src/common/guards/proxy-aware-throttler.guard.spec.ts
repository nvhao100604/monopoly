import { ProxyAwareThrottlerGuard } from './proxy-aware-throttler.guard';

describe('ProxyAwareThrottlerGuard', () => {
  it('tách riêng tracker theo IP thật trong X-Forwarded-For khi đi qua Ngrok (req.ip = 127.0.0.1)', () => {
    const player1 = ProxyAwareThrottlerGuard.resolveTracker({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '123.21.117.125, 10.0.0.1' },
      path: '/game/join',
    });
    const player2 = ProxyAwareThrottlerGuard.resolveTracker({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '14.161.22.88' },
      path: '/game/join',
    });

    expect(player1).toBe('123.21.117.125');
    expect(player2).toBe('14.161.22.88');
    expect(player1).not.toBe(player2);
  });

  it('tách riêng tracker theo IP + email ở /auth/send-otp để nhiều người chung Wi-Fi không khóa nhau', () => {
    const userA = ProxyAwareThrottlerGuard.resolveTracker({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '123.21.117.125' },
      path: '/auth/send-otp',
      body: { email: 'PlayerA@gmail.com ' },
    });
    const userB = ProxyAwareThrottlerGuard.resolveTracker({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '123.21.117.125' },
      path: '/auth/send-otp',
      body: { email: 'playerb@gmail.com' },
    });

    expect(userA).toBe('123.21.117.125:playera@gmail.com');
    expect(userB).toBe('123.21.117.125:playerb@gmail.com');
    expect(userA).not.toBe(userB);
  });

  it('fallback an toàn về req.ips[0] hoặc req.ip khi không có X-Forwarded-For', () => {
    expect(
      ProxyAwareThrottlerGuard.resolveTracker({
        ips: ['192.168.1.10'],
        ip: '127.0.0.1',
        path: '/auth/me',
      }),
    ).toBe('192.168.1.10');

    expect(
      ProxyAwareThrottlerGuard.resolveTracker({
        ip: '127.0.0.1',
        path: '/auth/me',
      }),
    ).toBe('127.0.0.1');
  });
});

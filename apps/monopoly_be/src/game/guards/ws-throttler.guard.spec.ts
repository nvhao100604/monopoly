import { ExecutionContext } from '@nestjs/common';
import { WsThrottlerGuard } from './ws-throttler.guard';

function createMockContext(
  clientId: string,
  pattern: string,
  emit: jest.Mock,
): ExecutionContext {
  const client = { id: clientId, emit };
  return {
    switchToWs: () => ({
      getClient: () => client,
      getPattern: () => pattern,
      getData: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

describe('WsThrottlerGuard', () => {
  let guard: WsThrottlerGuard;

  beforeEach(() => {
    guard = new WsThrottlerGuard();
  });

  it('cho phép tối đa 10 event/giây trên cùng 1 socket', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-1', 'ROLL_DICE', emit);

    for (let i = 0; i < 10; i++) {
      expect(guard.canActivate(context)).toBe(true);
    }
    expect(emit).not.toHaveBeenCalled();
  });

  it('chặn event thứ 11 trong cùng 1 giây và emit RATE_LIMIT_EXCEEDED', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-2', 'PLACE_BID', emit);

    for (let i = 0; i < 10; i++) {
      guard.canActivate(context);
    }
    const allowed = guard.canActivate(context);

    expect(allowed).toBe(false);
    expect(emit).toHaveBeenCalledTimes(1);
    const [eventName, payload] = emit.mock.calls[0] as [
      string,
      { event: string; message: string },
    ];
    expect(eventName).toBe('RATE_LIMIT_EXCEEDED');
    expect(payload.event).toBe('PLACE_BID');
    expect(payload.message).toContain('quá nhanh');
  });

  it('2 socket khác nhau có bộ đếm độc lập', () => {
    const emitA = jest.fn();
    const emitB = jest.fn();
    const contextA = createMockContext('socket-a', 'ROLL_DICE', emitA);
    const contextB = createMockContext('socket-b', 'ROLL_DICE', emitB);

    for (let i = 0; i < 10; i++) {
      guard.canActivate(contextA);
    }
    expect(guard.canActivate(contextB)).toBe(true);
  });

  it('cho phép lại sau khi qua window 1 giây', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-3', 'ROLL_DICE', emit);
    const nowSpy = jest.spyOn(Date, 'now');

    nowSpy.mockReturnValue(1_000_000);
    for (let i = 0; i < 10; i++) {
      guard.canActivate(context);
    }
    expect(guard.canActivate(context)).toBe(false);

    nowSpy.mockReturnValue(1_000_000 + 1_001);
    expect(guard.canActivate(context)).toBe(true);

    nowSpy.mockRestore();
  });

  it('clearClient — xoá bộ đếm của 1 socket, cho phép lại ngay', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-4', 'ROLL_DICE', emit);

    for (let i = 0; i < 10; i++) {
      guard.canActivate(context);
    }
    expect(guard.canActivate(context)).toBe(false);

    guard.clearClient('socket-4');

    expect(guard.canActivate(context)).toBe(true);
  });
});

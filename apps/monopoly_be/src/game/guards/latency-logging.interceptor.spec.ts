import { CallHandler, ExecutionContext, Logger } from '@nestjs/common';
import { of } from 'rxjs';
import { LatencyLoggingInterceptor } from './latency-logging.interceptor';

function createMockContext(
  clientId: string,
  pattern: string,
): ExecutionContext {
  const client = { id: clientId };
  return {
    switchToWs: () => ({
      getClient: () => client,
      getPattern: () => pattern,
      getData: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

function createMockCallHandler(): CallHandler {
  return { handle: () => of('result') };
}

describe('LatencyLoggingInterceptor', () => {
  let interceptor: LatencyLoggingInterceptor;
  let loggerWarnSpy: jest.SpyInstance;
  let nowSpy: jest.SpyInstance;

  beforeEach(() => {
    interceptor = new LatencyLoggingInterceptor();
    loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    nowSpy = jest.spyOn(Date, 'now');
  });

  afterEach(() => {
    loggerWarnSpy.mockRestore();
    nowSpy.mockRestore();
  });

  it('log warning khi xử lý mất hơn 200ms', (done) => {
    nowSpy.mockReturnValueOnce(1000).mockReturnValueOnce(1300);
    const context = createMockContext('socket-1', 'ROLL_DICE');

    interceptor.intercept(context, createMockCallHandler()).subscribe(() => {
      expect(loggerWarnSpy).toHaveBeenCalledTimes(1);
      const [message] = loggerWarnSpy.mock.calls[0] as [string];
      expect(message).toContain('ROLL_DICE');
      expect(message).toContain('socket-1');
      expect(message).toContain('300ms');
      done();
    });
  });

  it('không log khi xử lý dưới 200ms', (done) => {
    nowSpy.mockReturnValueOnce(1000).mockReturnValueOnce(1050);
    const context = createMockContext('socket-2', 'END_TURN');

    interceptor.intercept(context, createMockCallHandler()).subscribe(() => {
      expect(loggerWarnSpy).not.toHaveBeenCalled();
      done();
    });
  });
});

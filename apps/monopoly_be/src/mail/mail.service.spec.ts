import { MailService } from './mail.service';

describe('MailService (Brevo HTTP API)', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('gửi OTP qua Brevo HTTP API khi có BREVO_API_KEY', async () => {
    process.env.BREVO_API_KEY = 'test-key';
    process.env.MAIL_FROM_EMAIL = 'sender@gmail.com';
    process.env.MAIL_FROM_NAME = 'Monopoly Sender';

    const fetchMock = jest.fn<
      Promise<Response>,
      [RequestInfo | URL, RequestInit?]
    >(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ messageId: '<msg-1>' }),
      } as unknown as Response),
    );
    global.fetch = fetchMock;

    const service = new MailService();
    const ok = await service.sendOtpEmail('player@gmail.com', '123456');

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)?.['api-key']).toBe(
      'test-key',
    );

    const parsed = JSON.parse(
      typeof init?.body === 'string' ? init.body : '{}',
    ) as {
      sender: { name: string; email: string };
      to: Array<{ email: string }>;
      htmlContent: string;
    };
    expect(parsed.sender).toEqual({
      name: 'Monopoly Sender',
      email: 'sender@gmail.com',
    });
    expect(parsed.to).toEqual([{ email: 'player@gmail.com' }]);
    expect(parsed.htmlContent).toContain('123456');
  });

  it('trả về false an toàn khi Brevo HTTP trả lỗi', async () => {
    process.env.BREVO_API_KEY = 'test-key';
    process.env.MAIL_FROM_EMAIL = 'sender@gmail.com';

    const fetchMock = jest.fn<
      Promise<Response>,
      [RequestInfo | URL, RequestInit?]
    >(() =>
      Promise.resolve({
        ok: false,
        status: 401,
        text: () => Promise.resolve('unauthorized'),
      } as unknown as Response),
    );
    global.fetch = fetchMock;

    const service = new MailService();
    const ok = await service.sendOtpEmail('player@gmail.com', '654321');
    expect(ok).toBe(false);
  });
});

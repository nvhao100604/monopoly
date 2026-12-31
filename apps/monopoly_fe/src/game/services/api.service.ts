import { BOARD_CELLS } from '../constants/board.constant';
import type { CharacterType } from './socket.service';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
  retryStatuses?: readonly number[];
}

const DEFAULT_READ_RETRY_STATUSES = [408, 425, 429, 500, 502, 503, 504] as const;
const DEFAULT_MUTATION_RETRY_STATUSES = [408, 425, 500, 502, 503, 504] as const;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function computeBackoffMs(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  retryAfterHeader?: string | null,
): number {
  if (retryAfterHeader) {
    const retrySec = Number(retryAfterHeader);
    if (!Number.isNaN(retrySec) && retrySec > 0) {
      return Math.min(maxDelayMs, Math.round(retrySec * 1000));
    }
  }
  const exp = baseDelayMs * Math.pow(2, attempt);
  const jitter = Math.round(Math.random() * 160);
  return Math.min(maxDelayMs, exp + jitter);
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/**
 * Gọi fetch kèm timeout mỗi lần thử và tự động retry theo exponential backoff + jitter
 * khi gặp lỗi mạng tạm thời, timeout hoặc lỗi gateway/cold-start (500/502/503/504/408).
 * Các lỗi nghiệp vụ 400/401/403/404 trả về ngay lập tức để không làm trễ phản hồi người dùng.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  options: RetryOptions = {},
): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const isRead = method === 'GET' || method === 'HEAD';

  const retries = options.retries ?? (isRead ? 3 : 2);
  const baseDelayMs = options.baseDelayMs ?? 500;
  const maxDelayMs = options.maxDelayMs ?? 4000;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const retryStatuses =
    options.retryStatuses ??
    (isRead ? DEFAULT_READ_RETRY_STATUSES : DEFAULT_MUTATION_RETRY_STATUSES);

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (
        !res.ok &&
        attempt < retries &&
        retryStatuses.includes(res.status)
      ) {
        const delay = computeBackoffMs(
          attempt,
          baseDelayMs,
          maxDelayMs,
          res.headers.get('retry-after'),
        );
        await sleep(delay);
        continue;
      }

      return res;
    } catch (err: unknown) {
      lastError = err;
      if (attempt < retries) {
        const delay = computeBackoffMs(attempt, baseDelayMs, maxDelayMs);
        await sleep(delay);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  const isTimeout =
    lastError instanceof Error && lastError.name === 'AbortError';
  throw new ApiRequestError(
    isTimeout
      ? 'Máy chủ phản hồi quá lâu, vui lòng thử lại.'
      : 'Không thể kết nối máy chủ, vui lòng kiểm tra mạng và thử lại.',
    0,
  );
}

// Helper để lấy JWT token từ localStorage
const getToken = () =>
  typeof window !== 'undefined' ? localStorage.getItem('monopoly_jwt') : null;

// Header chung giúp bỏ qua trang HTML cảnh báo của Ngrok Free trên mọi GET/POST request
const commonHeaders = (): Record<string, string> => ({
  'ngrok-skip-browser-warning': 'true',
});

// Helper để build header với Authorization
const authHeaders = (includeJson = true): HeadersInit => {
  const token = getToken();
  return {
    ...commonHeaders(),
    ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

function extractErrorMessage(
  payload: unknown,
  fallbackMessage: string,
): string {
  if (
    payload &&
    typeof payload === 'object' &&
    'message' in payload &&
    typeof (payload as { message?: unknown }).message === 'string'
  ) {
    return (payload as { message: string }).message;
  }
  if (
    payload &&
    typeof payload === 'object' &&
    'message' in payload &&
    Array.isArray((payload as { message?: unknown }).message)
  ) {
    return (payload as { message: string[] }).message.join(', ');
  }
  return fallbackMessage;
}

export const apiService = {
  // ─── AUTH ────────────────────────────────────────────────────────────────

  async sendOtp(email: string): Promise<{ message: string }> {
    const res = await fetchWithRetry(
      `${API_URL}/auth/send-otp`,
      {
        method: 'POST',
        headers: {
          ...commonHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      },
      { retries: 2, timeoutMs: 15_000 },
    );
    const data = await parseJsonSafe<{ message?: string }>(res);
    if (!res.ok) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Không thể gửi OTP'),
        res.status,
      );
    }
    return { message: data?.message || 'Đã gửi OTP' };
  },

  async verifyOtp(
    email: string,
    otp: string,
  ): Promise<{
    access_token: string;
    userId: string;
    username: string;
    email: string;
  }> {
    const res = await fetchWithRetry(
      `${API_URL}/auth/verify-otp`,
      {
        method: 'POST',
        headers: {
          ...commonHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, otp }),
      },
      { retries: 2 },
    );
    const data = await parseJsonSafe<{
      access_token: string;
      userId: string;
      username: string;
      email: string;
      message?: string;
    }>(res);
    if (!res.ok || !data?.access_token) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'OTP không đúng'),
        res.status,
      );
    }
    return data;
  },

  async getMe(): Promise<{ userId: string; email: string; username: string }> {
    const res = await fetchWithRetry(`${API_URL}/auth/me`, {
      headers: authHeaders(false),
    });
    const data = await parseJsonSafe<{
      userId: string;
      email: string;
      username: string;
      message?: string;
    }>(res);
    if (!res.ok || !data?.userId) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Phiên đăng nhập đã hết hạn'),
        res.status,
      );
    }
    return data;
  },

  async getHistory() {
    const res = await fetchWithRetry(`${API_URL}/auth/me/history`, {
      headers: authHeaders(false),
    });
    const data = await parseJsonSafe<any[]>(res);
    if (!res.ok) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Không thể tải lịch sử trận đấu'),
        res.status,
      );
    }
    return Array.isArray(data) ? data : [];
  },

  async updateUsername(
    username: string,
  ): Promise<{ username: string; access_token?: string }> {
    const res = await fetchWithRetry(
      `${API_URL}/auth/me/username`,
      {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ username }),
      },
      { retries: 2 },
    );
    const data = await parseJsonSafe<{
      username: string;
      access_token?: string;
      message?: string;
    }>(res);
    if (!res.ok || !data?.username) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Không thể đổi tên'),
        res.status,
      );
    }
    return data;
  },

  // ─── GAME ────────────────────────────────────────────────────────────────

  async getPlayersInSession(sessionId: string) {
    if (!sessionId) return { players: [] };
    try {
      const res = await fetchWithRetry(`${API_URL}/game/${sessionId}/players`, {
        headers: commonHeaders(),
      });
      if (!res.ok) throw new ApiRequestError('Failed to fetch players', res.status);
      return (await parseJsonSafe<any>(res)) ?? { players: [] };
    } catch (err) {
      console.warn(`getPlayersInSession failed for session ${sessionId}:`, err);
      return { players: [] };
    }
  },

  async getGameState(sessionId: string) {
    const res = await fetchWithRetry(`${API_URL}/game/state/${sessionId}`, {
      headers: commonHeaders(),
    });
    const data = await parseJsonSafe<any>(res);
    if (!res.ok || !data) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Failed to fetch game state'),
        res.status,
      );
    }
    return data;
  },

  async getMyProperties(sessionId: string, playerId: string) {
    const res = await fetchWithRetry(
      `${API_URL}/game/${sessionId}/players/${playerId}/properties`,
      { headers: commonHeaders() },
    );
    const data = await parseJsonSafe<any[]>(res);
    if (!res.ok) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Failed to fetch properties'),
        res.status,
      );
    }
    return Array.isArray(data) ? data : [];
  },

  async getBoardData() {
    try {
      const res = await fetchWithRetry(`${API_URL}/game/board`, {
        headers: commonHeaders(),
      });
      if (!res.ok) throw new ApiRequestError('Failed to fetch board', res.status);
      const data = await parseJsonSafe<any[]>(res);
      return Array.isArray(data) && data.length > 0 ? data : BOARD_CELLS;
    } catch (err) {
      console.warn(
        'Không thể lấy boardData từ server sau khi retry, dùng BOARD_CELLS mặc định:',
        err,
      );
      return BOARD_CELLS;
    }
  },

  async getActiveRoom(): Promise<{
    sessionId: string;
    playerId: string;
    role: string;
  } | null> {
    try {
      const res = await fetchWithRetry(`${API_URL}/game/active-room`, {
        headers: authHeaders(false),
      });
      if (!res.ok) return null;
      const data = await parseJsonSafe<{
        activeRoom?: { sessionId: string; playerId: string; role: string } | null;
      }>(res);
      return data?.activeRoom ?? null;
    } catch {
      return null;
    }
  },

  async joinRoom(
    roomId?: string,
    role: string = 'PLAYER',
    characterType?: CharacterType,
  ) {
    const res = await fetchWithRetry(
      `${API_URL}/game/join`,
      {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId, role, characterType }),
      },
      { retries: 2 },
    );
    const data = await parseJsonSafe<{
      sessionId: string;
      playerId: string;
      username: string;
      userId: string;
      role: string;
      message?: string;
    }>(res);
    if (!res.ok || !data?.sessionId) {
      throw new ApiRequestError(
        extractErrorMessage(data, 'Lỗi tham gia phòng'),
        res.status,
      );
    }
    return data;
  },
};

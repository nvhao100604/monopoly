import { BOARD_CELLS } from '../constants/board.constant';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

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

export const apiService = {
  // ─── AUTH ────────────────────────────────────────────────────────────────

  async sendOtp(email: string): Promise<{ message: string }> {
    const res = await fetch(`${API_URL}/auth/send-otp`, {
      method: 'POST',
      headers: {
        ...commonHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Không thể gửi OTP');
    return data;
  },

  async verifyOtp(
    email: string,
    otp: string,
  ): Promise<{ access_token: string; userId: string; username: string; email: string }> {
    const res = await fetch(`${API_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: {
        ...commonHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, otp }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'OTP không đúng');
    return data;
  },

  async getMe(): Promise<{ userId: string; email: string; username: string }> {
    const res = await fetch(`${API_URL}/auth/me`, { headers: authHeaders(false) });
    if (!res.ok) throw new Error('Phiên đăng nhập đã hết hạn');
    return res.json();
  },

  async getHistory() {
    const res = await fetch(`${API_URL}/auth/me/history`, { headers: authHeaders(false) });
    if (!res.ok) throw new Error('Không thể tải lịch sử trận đấu');
    return res.json();
  },

  async updateUsername(username: string): Promise<{ username: string }> {
    const res = await fetch(`${API_URL}/auth/me/username`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ username }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Không thể đổi tên');
    return data;
  },

  // ─── GAME ────────────────────────────────────────────────────────────────

  async getPlayersInSession(sessionId: string) {
    if (!sessionId) return { players: [] };
    try {
      const res = await fetch(`${API_URL}/game/${sessionId}/players`, {
        headers: commonHeaders(),
      });
      if (!res.ok) throw new Error('Failed to fetch players');
      return await res.json();
    } catch (err) {
      console.warn(`getPlayersInSession failed for session ${sessionId}:`, err);
      return { players: [] };
    }
  },

  async getGameState(sessionId: string) {
    const res = await fetch(`${API_URL}/game/state/${sessionId}`, {
      headers: commonHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch game state');
    return res.json();
  },

  async getMyProperties(sessionId: string, playerId: string) {
    const res = await fetch(
      `${API_URL}/game/${sessionId}/players/${playerId}/properties`,
      { headers: commonHeaders() },
    );
    if (!res.ok) throw new Error('Failed to fetch properties');
    return res.json();
  },

  async getBoardData() {
    try {
      const res = await fetch(`${API_URL}/game/board`, {
        headers: commonHeaders(),
      });
      if (!res.ok) throw new Error('Failed to fetch board');
      return await res.json();
    } catch (err) {
      console.warn('Không thể lấy boardData từ server, dùng BOARD_CELLS mặc định:', err);
      return BOARD_CELLS;
    }
  },

  async getActiveRoom(): Promise<{
    sessionId: string;
    playerId: string;
    role: string;
  } | null> {
    try {
      const res = await fetch(`${API_URL}/game/active-room`, {
        headers: authHeaders(false),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.activeRoom ?? null;
    } catch {
      return null;
    }
  },

  async joinRoom(roomId?: string, role: string = 'PLAYER') {
    const res = await fetch(`${API_URL}/game/join`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ roomId, role }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Lỗi tham gia phòng');
    return data;
  },
};

'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiService, ApiRequestError } from '@/game/services/api.service';
import { broadcastTabEvent, subscribeTabEvents } from '@/game/utils/tabSync';
import {
  Dices,
  Gamepad2,
  Eye,
  Trophy,
  Crown,
  Medal,
  Skull,
  Pencil,
  LogOut,
  Check,
  X,
  Settings,
} from 'lucide-react';
import { SettingsModal } from '@/components/game/SettingsModal';
import {
  TutorialPanel,
  TutorToggleButton,
} from '@/components/game/TutorialPanel';
import { useTutorialState } from '@/game/hooks/useTutorialState';

interface UserInfo {
  userId: string;
  email: string;
  username: string;
}

interface HistoryItem {
  id: string;
  gameSessionId: string;
  winnerName: string;
  myRank: number | null;
  totalPlayers: number;
  createdAt: string;
}

export default function LobbyPage() {
  const router = useRouter();

  const [user, setUser] = useState<UserInfo | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [roomId, setRoomId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editingUsername, setEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const {
    isTutorialOpen,
    autoShowFirstTime,
    closeTutorial,
    toggleTutorial,
    setAutoShowPreference,
  } = useTutorialState({ enableAutoOpenOnFirstVisit: false });

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await apiService.getHistory();
      setHistory(data);
    } catch {}
    setHistoryLoading(false);
  }, []);

  // Xác thực JWT, nếu không hợp lệ → về /auth
  useEffect(() => {
    const token = localStorage.getItem('monopoly_jwt');
    if (!token) {
      router.replace('/auth');
      return;
    }
    apiService
      .getMe()
      .then(async (me) => {
        // Nếu người chơi đang ở trong 1 phòng hoạt động (VD: mở tab mới), tự động đưa thẳng về phòng đó
        const activeRoom = await apiService.getActiveRoom();
        if (activeRoom?.sessionId && activeRoom?.playerId) {
          const payload = JSON.stringify({
            sessionId: activeRoom.sessionId,
            playerId: activeRoom.playerId,
            role: activeRoom.role || 'PLAYER',
          });
          sessionStorage.setItem('monopoly_session', payload);
          localStorage.setItem('monopoly_active_session', payload);
          router.replace('/game');
          return;
        }
        sessionStorage.removeItem('monopoly_session');
        localStorage.removeItem('monopoly_active_session');
        setUser(me);
        loadHistory();
      })
      .catch((err: unknown) => {
        if (
          err instanceof ApiRequestError &&
          (err.status === 401 || err.status === 403)
        ) {
          localStorage.removeItem('monopoly_jwt');
          localStorage.removeItem('monopoly_active_session');
          sessionStorage.removeItem('monopoly_session');
          router.replace('/auth');
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể kết nối máy chủ, vui lòng tải lại trang.',
          );
        }
      });
  }, [router, loadHistory]);

  // Đồng bộ tức thì khi mở 2 tab cùng lúc: tab kia đăng xuất, đổi tên hoặc bấm vào phòng
  useEffect(() => {
    return subscribeTabEvents((event) => {
      if (event.type === 'AUTH_LOGOUT') {
        sessionStorage.removeItem('monopoly_session');
        router.replace('/auth');
      } else if (event.type === 'USERNAME_UPDATED') {
        setUser((prev) =>
          prev ? { ...prev, username: event.username } : prev,
        );
      } else if (event.type === 'ROOM_JOINED') {
        const serialized = JSON.stringify({
          sessionId: event.sessionId,
          playerId: event.playerId,
          role: event.role,
        });
        sessionStorage.setItem('monopoly_session', serialized);
        router.replace('/game');
      }
    });
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem('monopoly_jwt');
    localStorage.removeItem('monopoly_roomId');
    localStorage.removeItem('monopoly_active_session');
    sessionStorage.removeItem('monopoly_session');
    broadcastTabEvent({ type: 'AUTH_LOGOUT' });
    router.replace('/auth');
  };

  const handleUpdateUsername = async () => {
    if (!newUsername.trim()) return;
    try {
      const result = await apiService.updateUsername(newUsername);
      setUser((prev) => (prev ? { ...prev, username: result.username } : prev));
      broadcastTabEvent({
        type: 'USERNAME_UPDATED',
        username: result.username,
      });
      setEditingUsername(false);
      setNewUsername('');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      alert(message || 'Không thể đổi tên');
    }
  };

  const handleJoin = async (role: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.joinRoom(roomId || undefined, role);
      // Lưu session info vào cả sessionStorage và localStorage để đồng bộ giữa các tab
      const sessionPayload = JSON.stringify({
        sessionId: res.sessionId,
        playerId: res.playerId,
        role: res.role || role,
      });
      sessionStorage.setItem('monopoly_session', sessionPayload);
      localStorage.setItem('monopoly_active_session', sessionPayload);
      if (roomId) localStorage.setItem('monopoly_roomId', res.sessionId);
      broadcastTabEvent({
        type: 'ROOM_JOINED',
        sessionId: res.sessionId,
        playerId: res.playerId,
        role: res.role || role,
      });
      router.push('/game');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message || 'Lỗi tham gia phòng');
    }
    setLoading(false);
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center h-dvh w-screen overflow-hidden bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600">
        <div className="w-10 h-10 border-4 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <main className="h-dvh w-screen overflow-hidden bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center p-4 relative">
      {/* Cụm nút Hướng dẫn & Cài đặt âm thanh ở góc trên bên phải sảnh chờ */}
      <div className="fixed top-5 right-6 z-[163] flex items-center gap-2">
        <TutorToggleButton
          size="lobby"
          isOpen={isTutorialOpen}
          onToggle={() => {
            setIsSettingsOpen(false);
            toggleTutorial();
          }}
        />
        <button
          type="button"
          onClick={() => {
            closeTutorial();
            setIsSettingsOpen(true);
          }}
          aria-label="Cài đặt"
          title="Cài đặt âm thanh"
          className="bg-panel-tactile w-10 h-10 rounded-2xl flex items-center justify-center text-slate-800 hover:bg-[#f3ede0] transition-colors cursor-pointer"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      <TutorialPanel
        isOpen={isTutorialOpen}
        autoShowFirstTime={autoShowFirstTime}
        onClose={closeTutorial}
        onChangeAutoShow={setAutoShowPreference}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <div className="w-full max-w-md max-h-full flex flex-col gap-4">
        {/* User Profile Card */}
        <div className="bg-white/95 text-slate-900 rounded-3xl border-4 border-white/60 p-4 shadow-xl backdrop-blur-md relative overflow-hidden shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 border-2 border-white flex items-center justify-center text-white font-display font-black text-xl shadow-md">
                {user.username[0].toUpperCase()}
              </div>
              <div>
                {editingUsername ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      onKeyDown={(e) =>
                        e.key === 'Enter' && handleUpdateUsername()
                      }
                      placeholder={user.username}
                      className="bg-sky-50 text-slate-900 text-sm px-2.5 py-1 rounded-xl border-2 border-emerald-500 focus:outline-none w-32 font-bold"
                      autoFocus
                    />
                    <button
                      onClick={handleUpdateUsername}
                      className="text-emerald-600 p-1 hover:text-emerald-700 transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setEditingUsername(false)}
                      className="text-slate-400 p-1 hover:text-slate-600 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-900 font-extrabold text-base tracking-wide">
                      {user.username}
                    </span>
                    <button
                      id="edit-username-btn"
                      onClick={() => {
                        setEditingUsername(true);
                        setNewUsername(user.username);
                      }}
                      className="text-slate-400 hover:text-emerald-600 p-1 transition-colors cursor-pointer"
                      title="Đổi tên"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-slate-500 text-xs font-semibold mt-0.5">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              id="logout-btn"
              onClick={handleLogout}
              className="text-slate-600 hover:text-red-600 text-xs font-bold px-3 py-1.5 rounded-xl border-2 border-slate-200 hover:border-red-400 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>

        {/* Join Game Card */}
        <div className="bg-white/95 text-slate-900 rounded-3xl border-4 border-white/60 p-5 shadow-2xl backdrop-blur-md relative shrink-0">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center">
              <Dices className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <h2 className="text-slate-900 font-display font-black text-2xl tracking-wide uppercase">
                Sảnh Trò Chơi
              </h2>
              <p className="text-slate-500 text-xs font-semibold">
                Vào chơi hoặc tham gia phòng khán giả
              </p>
            </div>
          </div>

          {error && (
            <div className="bg-red-100 border-2 border-red-400 text-red-700 text-sm px-4 py-3 rounded-2xl mb-4 font-bold">
              {error}
            </div>
          )}

          <div className="mb-5">
            <label className="text-slate-600 text-xs font-extrabold mb-2 block uppercase tracking-widest">
              Mã phòng (Tùy chọn)
            </label>
            <input
              id="room-id-input"
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              placeholder="Để trống sẽ vào phòng mặc định"
              className="w-full bg-sky-50/80 border-2 border-sky-200 rounded-2xl px-4 py-3.5 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all placeholder:text-slate-400 font-medium"
            />
          </div>

          <div className="flex flex-col gap-3">
            <button
              id="join-player-btn"
              onClick={() => handleJoin('PLAYER')}
              disabled={loading}
              className="btn-3d-base btn-3d-emerald w-full py-4 text-base gap-2"
            >
              <Gamepad2 className="w-5 h-5" />
              {loading ? 'ĐANG VÀO...' : 'VÀO CHƠI (PLAYER)'}
            </button>
            <button
              id="join-spectator-btn"
              onClick={() => handleJoin('SPECTATOR')}
              disabled={loading}
              className="btn-3d-base btn-3d-gold w-full py-4 text-base gap-2"
            >
              <Eye className="w-5 h-5" />
              {loading ? 'ĐANG VÀO...' : 'VÀO XEM (SPECTATOR)'}
            </button>
          </div>
        </div>

        {/* Match History Card */}
        <div className="bg-white/95 text-slate-900 rounded-3xl border-4 border-white/60 p-5 shadow-xl backdrop-blur-md flex-1 min-h-0 flex flex-col">
          <h3 className="text-slate-900 font-bold text-base mb-3 shrink-0 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span className="font-display tracking-wide uppercase">Lịch Sử Trận Đấu</span>
            </span>
            {historyLoading && (
              <span className="text-slate-400 text-xs font-semibold">
                Đang tải...
              </span>
            )}
          </h3>

          {history.length === 0 && !historyLoading && (
            <p className="text-slate-400 text-sm text-center py-6 italic border-2 border-dashed border-sky-200 rounded-2xl font-medium">
              Chưa có trận đấu nào. Bắt đầu ngay!
            </p>
          )}

          <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
            {history.map((h) => {
              const isWin = h.myRank === 1;
              const date = new Date(h.createdAt).toLocaleDateString('vi-VN', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              });
              return (
                <div
                  key={h.id}
                  className={`flex items-center justify-between rounded-2xl px-4 py-3 border-2 transition-all ${
                    isWin
                      ? 'bg-amber-50 border-amber-300 shadow-sm'
                      : 'bg-sky-50/70 border-sky-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl flex items-center justify-center">
                      {isWin ? (
                        <Crown className="w-6 h-6 text-amber-500 drop-shadow-sm" />
                      ) : h.myRank === 2 ? (
                        <Medal className="w-5 h-5 text-slate-400" />
                      ) : h.myRank === 3 ? (
                        <Medal className="w-5 h-5 text-amber-700" />
                      ) : (
                        <Skull className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                    <div>
                      <p className="text-slate-900 text-xs font-extrabold tracking-wide">
                        Hạng {h.myRank ?? '?'}/{h.totalPlayers} · {h.totalPlayers} người
                      </p>
                      <p className="text-slate-500 text-xs mt-0.5 flex items-center gap-1 font-semibold">
                        <Trophy className="w-3 h-3 text-amber-500 inline" /> {h.winnerName} · {date}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-display font-black px-3 py-1 rounded-full ${
                      isWin
                        ? 'bg-amber-400 text-amber-950 shadow-sm'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {isWin ? 'WIN' : 'LOSE'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}

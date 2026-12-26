'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiService, ApiRequestError } from '@/game/services/api.service';
import type { CharacterType } from '@/game/services/socket.service';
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
  const [characterType, setCharacterType] = useState<CharacterType>('male');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('monopoly_character_type');
      if (saved === 'male' || saved === 'female' || saved === 'y') {
        setCharacterType(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSelectCharacter = (next: CharacterType) => {
    setCharacterType(next);
    try {
      localStorage.setItem('monopoly_character_type', next);
    } catch {
      // ignore
    }
  };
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
      const res = await apiService.joinRoom(
        roomId || undefined,
        role,
        characterType,
      );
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

          <div className="mb-4">
            <label className="text-slate-600 text-xs font-extrabold mb-2 block uppercase tracking-widest">
              Kiểu nhân vật
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'male', label: 'Nam' },
                  { id: 'female', label: 'Nữ' },
                  { id: 'y', label: 'Học Y' },
                ] as const
              ).map((item) => {
                const isSelected = characterType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectCharacter(item.id)}
                    aria-pressed={isSelected}
                    className={`rounded-xl px-2 py-2 flex flex-col items-center justify-center gap-1 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                        : 'bg-[#f7f5f0] border-[#d8d3c8] text-slate-700 hover:bg-[#efebe2]'
                    }`}
                  >
                    <svg viewBox="0 0 38 32" className="w-8 h-7 block" aria-hidden="true">
                      {item.id === 'female' && (
                        <>
                          {/* Chùm tóc đuôi ngựa rủ nhẹ sang bên */}
                          <path d="M26 11C31 11 34 14 33 21C32.5 23.5 30 24 28.5 22.5C28 19 27.5 16 25.5 14Z" fill="#1e293b" />
                          {/* Dây buộc tóc nhỏ */}
                          <ellipse cx="26.8" cy="12.2" rx="1.6" ry="2.2" fill="#fef08a" stroke="#1e293b" strokeWidth="0.8" />
                        </>
                      )}
                      <rect x="8" y="8" width="20" height="18" rx="6" fill="#fdecc8" stroke="#1e293b" strokeWidth="1.2" />
                      {item.id === 'male' && (
                        <>
                          <path d="M7 12C7 7 12 4 18 4C24 4 29 7 29 12H7Z" fill="#10b981" />
                          <path d="M10 11H31L29 13.5H10V11Z" fill="#059669" />
                          <ellipse cx="14.5" cy="17" rx="1.6" ry="2.2" fill="#1e293b" />
                          <ellipse cx="21.5" cy="17" rx="1.6" ry="2.2" fill="#1e293b" />
                          <path d="M15 21.5C16.5 23.2 19.5 23.2 21 21.5" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                        </>
                      )}
                      {item.id === 'female' && (
                        <>
                          {/* Mái tóc gọn ôm đỉnh đầu */}
                          <path d="M7.5 13C7.5 7 12 4.5 18 4.5C24 4.5 28.5 7 28.5 13H7.5Z" fill="#1e293b" />
                          <ellipse cx="14.5" cy="17" rx="1.5" ry="2.1" fill="#1e293b" />
                          <ellipse cx="21.5" cy="17" rx="1.5" ry="2.1" fill="#1e293b" />
                          <path d="M12.5 15.2L13.6 16M23.5 15.2L22.4 16" stroke="#1e293b" strokeWidth="1.2" strokeLinecap="round" />
                          <path d="M15 21.5C16.5 23.2 19.5 23.2 21 21.5" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                        </>
                      )}
                      {item.id === 'y' && (
                        <>
                          {/* Tóc gọn gàng, cân đối trên đỉnh đầu */}
                          <path d="M7.5 13C7.5 7 12 4.5 18 4.5C24 4.5 28.5 7 28.5 13H7.5Z" fill="#334155" />
                          {/* Khuôn mặt nháy mắt */}
                          <ellipse cx="14.5" cy="17" rx="1.5" ry="2.1" fill="#1e293b" />
                          <path d="M19.8 17.2C20.8 15.6 22.8 15.6 23.6 17.2" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                          <path d="M15 21.5C16.6 23.2 19.6 23.2 21.2 21.2" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                          {/* Cổ áo blouse trắng với ve chữ V lộ áo trong & ống nghe nhỏ */}
                          <path d="M8 24.5H28V30.5C28 31.1 27.5 31.5 26.8 31.5H9.2C8.5 31.5 8 31.1 8 30.5V24.5Z" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                          <path d="M13.5 24.5H22.5L18 30.2Z" fill="#10b981" />
                          <path d="M13.5 24.5L18 30.2L15.4 30.8L12.2 26.2Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.7" />
                          <path d="M22.5 24.5L18 30.2L20.6 30.8L23.8 26.2Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.7" />
                          <path d="M12.5 24.5C12.2 27.2 13.8 29 15.4 29.6" stroke="#334155" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                          <path d="M23.5 24.5C23.8 27.2 22.2 29 21.8 29.6" stroke="#334155" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                          <circle cx="21.8" cy="29.9" r="1.2" fill="#94a3b8" stroke="#334155" strokeWidth="0.7" />
                        </>
                      )}
                    </svg>
                    <span className="font-display font-bold text-xs leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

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

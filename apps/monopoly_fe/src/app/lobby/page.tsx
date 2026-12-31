'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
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
import { useViewportMode } from '@/game/hooks/useViewportMode';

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
  const { isMobileLandscape, isMobilePortrait, isTablet, width, height } =
    useViewportMode();
  const isHorizontalSplit =
    isMobileLandscape || (isTablet && width > height);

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
  const [savingUsername, setSavingUsername] = useState(false);
  const pendingUsernameSaveRef = useRef<Promise<boolean> | null>(null);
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

  const handleUpdateUsername = async (): Promise<boolean> => {
    const trimmed = newUsername.trim();
    if (!trimmed) return false;
    if (user && trimmed === user.username) {
      setEditingUsername(false);
      setNewUsername('');
      return true;
    }

    const savePromise = (async () => {
      setSavingUsername(true);
      setError('');
      try {
        const result = await apiService.updateUsername(trimmed);
        if (result.access_token) {
          localStorage.setItem('monopoly_jwt', result.access_token);
        }
        setUser((prev) =>
          prev ? { ...prev, username: result.username } : prev,
        );
        broadcastTabEvent({
          type: 'USERNAME_UPDATED',
          username: result.username,
        });
        setEditingUsername(false);
        setNewUsername('');
        return true;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message || 'Không thể đổi tên');
        return false;
      } finally {
        setSavingUsername(false);
      }
    })();

    pendingUsernameSaveRef.current = savePromise;
    try {
      return await savePromise;
    } finally {
      if (pendingUsernameSaveRef.current === savePromise) {
        pendingUsernameSaveRef.current = null;
      }
    }
  };

  const handleJoin = async (role: string) => {
    setLoading(true);
    setError('');
    try {
      // Nếu đang lưu tên dở hoặc người chơi đã gõ tên mới nhưng chưa bấm dấu tích, lưu tên xong rồi mới vào phòng
      if (pendingUsernameSaveRef.current) {
        const saved = await pendingUsernameSaveRef.current;
        if (!saved) {
          setLoading(false);
          return;
        }
      } else if (
        editingUsername &&
        newUsername.trim() &&
        newUsername.trim() !== user?.username
      ) {
        const saved = await handleUpdateUsername();
        if (!saved) {
          setLoading(false);
          return;
        }
      }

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

  const renderHeaderUtilityButtons = (compactBar = false) => (
    <div className="flex items-center gap-2 shrink-0">
      <TutorToggleButton
        size={compactBar ? 'hud' : 'lobby'}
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
        className={`bg-panel-tactile ${
          compactBar ? 'w-9 h-9 rounded-xl' : 'w-10 h-10 rounded-2xl'
        } flex items-center justify-center text-slate-800 hover:bg-[#f3ede0] transition-colors cursor-pointer shrink-0`}
      >
        <Settings className={compactBar ? 'w-4 h-4' : 'w-5 h-5'} />
      </button>
    </div>
  );

  const userProfileCard = (
    <div
      className={`bg-white/95 text-slate-900 border-4 border-white/60 shadow-xl backdrop-blur-md relative overflow-hidden shrink-0 ${
        isMobileLandscape ? 'rounded-2xl p-2.5' : 'rounded-3xl p-4'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 border-2 border-white flex items-center justify-center text-white font-display font-black shadow-md shrink-0 ${
              isMobileLandscape ? 'w-9 h-9 text-base' : 'w-12 h-12 text-xl'
            }`}
          >
            {user.username[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            {editingUsername ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' && handleUpdateUsername()
                  }
                  placeholder={user.username}
                  className="bg-sky-50 text-slate-900 text-sm px-2.5 py-1 rounded-xl border-2 border-emerald-500 focus:outline-none w-28 sm:w-32 font-bold"
                  autoFocus
                />
                <button
                  onClick={() => void handleUpdateUsername()}
                  disabled={savingUsername}
                  className="text-emerald-600 p-1 hover:text-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
                  title="Lưu tên mới"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setEditingUsername(false)}
                  disabled={savingUsername}
                  className="text-slate-400 p-1 hover:text-slate-600 disabled:opacity-50 transition-colors cursor-pointer"
                  title="Hủy"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-slate-900 font-extrabold tracking-wide truncate ${
                    isMobileLandscape ? 'text-sm' : 'text-base'
                  }`}
                >
                  {user.username}
                </span>
                <button
                  id="edit-username-btn"
                  onClick={() => {
                    setEditingUsername(true);
                    setNewUsername(user.username);
                  }}
                  className="text-slate-400 hover:text-emerald-600 p-1 transition-colors cursor-pointer shrink-0"
                  title="Đổi tên"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <p className="text-slate-500 text-xs font-semibold mt-0.5 truncate">
              {user.email}
            </p>
          </div>
        </div>
        <button
          id="logout-btn"
          onClick={handleLogout}
          className={`text-slate-600 hover:text-red-600 text-xs font-bold rounded-xl border-2 border-slate-200 hover:border-red-400 transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
            isMobileLandscape ? 'px-2.5 py-1' : 'px-3 py-1.5'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className={isMobileLandscape ? 'hidden sm:inline' : ''}>
            Đăng xuất
          </span>
        </button>
      </div>
    </div>
  );

  const joinGameCard = (
    <div
      className={`bg-white/95 text-slate-900 border-4 border-white/60 shadow-2xl backdrop-blur-md relative shrink-0 ${
        isMobileLandscape ? 'rounded-2xl p-3' : 'rounded-3xl p-5'
      }`}
    >
      <div
        className={`flex items-center gap-3 ${
          isMobileLandscape ? 'mb-2.5' : 'mb-5'
        }`}
      >
        <div
          className={`rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0 ${
            isMobileLandscape ? 'w-8 h-8' : 'w-10 h-10'
          }`}
        >
          <Dices
            className={
              isMobileLandscape
                ? 'w-5 h-5 text-amber-600'
                : 'w-6 h-6 text-amber-600'
            }
          />
        </div>
        <div>
          <h2
            className={`text-slate-900 font-display font-black tracking-wide uppercase leading-tight ${
              isMobileLandscape ? 'text-lg' : 'text-2xl'
            }`}
          >
            Sảnh Trò Chơi
          </h2>
          {!isMobileLandscape && (
            <p className="text-slate-500 text-xs font-semibold">
              Vào chơi hoặc tham gia phòng khán giả
            </p>
          )}
        </div>
      </div>

      {error && (
        <div
          className={`bg-red-100 border-2 border-red-400 text-red-700 rounded-2xl font-bold ${
            isMobileLandscape
              ? 'text-xs px-3 py-2 mb-2.5'
              : 'text-sm px-4 py-3 mb-4'
          }`}
        >
          {error}
        </div>
      )}

      <div className={isMobileLandscape ? 'mb-2.5' : 'mb-4'}>
        <label
          className={`text-slate-600 text-xs font-extrabold block uppercase tracking-widest ${
            isMobileLandscape ? 'mb-1' : 'mb-2'
          }`}
        >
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
                className={`rounded-xl px-2 flex flex-col items-center justify-center gap-0.5 border transition-colors cursor-pointer ${
                  isMobileLandscape ? 'py-1.5' : 'py-2'
                } ${
                  isSelected
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                    : 'bg-[#f7f5f0] border-[#d8d3c8] text-slate-700 hover:bg-[#efebe2]'
                }`}
              >
                <svg
                  viewBox="0 0 38 32"
                  className={
                    isMobileLandscape ? 'w-7 h-6 block' : 'w-8 h-7 block'
                  }
                  aria-hidden="true"
                >
                  {item.id === 'female' && (
                    <>
                      {/* Chùm tóc đuôi ngựa rủ nhẹ sang bên */}
                      <path
                        d="M26 11C31 11 34 14 33 21C32.5 23.5 30 24 28.5 22.5C28 19 27.5 16 25.5 14Z"
                        fill="#1e293b"
                      />
                      {/* Dây buộc tóc nhỏ */}
                      <ellipse
                        cx="26.8"
                        cy="12.2"
                        rx="1.6"
                        ry="2.2"
                        fill="#fef08a"
                        stroke="#1e293b"
                        strokeWidth="0.8"
                      />
                    </>
                  )}
                  <rect
                    x="8"
                    y="8"
                    width="20"
                    height="18"
                    rx="6"
                    fill="#fdecc8"
                    stroke="#1e293b"
                    strokeWidth="1.2"
                  />
                  {item.id === 'male' && (
                    <>
                      <path
                        d="M7 12C7 7 12 4 18 4C24 4 29 7 29 12H7Z"
                        fill="#10b981"
                      />
                      <path d="M10 11H31L29 13.5H10V11Z" fill="#059669" />
                      <ellipse
                        cx="14.5"
                        cy="17"
                        rx="1.6"
                        ry="2.2"
                        fill="#1e293b"
                      />
                      <ellipse
                        cx="21.5"
                        cy="17"
                        rx="1.6"
                        ry="2.2"
                        fill="#1e293b"
                      />
                      <path
                        d="M15 21.5C16.5 23.2 19.5 23.2 21 21.5"
                        stroke="#1e293b"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </>
                  )}
                  {item.id === 'female' && (
                    <>
                      {/* Mái tóc gọn ôm đỉnh đầu */}
                      <path
                        d="M7.5 13C7.5 7 12 4.5 18 4.5C24 4.5 28.5 7 28.5 13H7.5Z"
                        fill="#1e293b"
                      />
                      <ellipse
                        cx="14.5"
                        cy="17"
                        rx="1.5"
                        ry="2.1"
                        fill="#1e293b"
                      />
                      <ellipse
                        cx="21.5"
                        cy="17"
                        rx="1.5"
                        ry="2.1"
                        fill="#1e293b"
                      />
                      <path
                        d="M12.5 15.2L13.6 16M23.5 15.2L22.4 16"
                        stroke="#1e293b"
                        strokeWidth="1.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M15 21.5C16.5 23.2 19.5 23.2 21 21.5"
                        stroke="#1e293b"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </>
                  )}
                  {item.id === 'y' && (
                    <>
                      {/* Tóc gọn gàng, cân đối trên đỉnh đầu */}
                      <path
                        d="M7.5 13C7.5 7 12 4.5 18 4.5C24 4.5 28.5 7 28.5 13H7.5Z"
                        fill="#334155"
                      />
                      {/* Khuôn mặt nháy mắt */}
                      <ellipse
                        cx="14.5"
                        cy="17"
                        rx="1.5"
                        ry="2.1"
                        fill="#1e293b"
                      />
                      <path
                        d="M19.8 17.2C20.8 15.6 22.8 15.6 23.6 17.2"
                        stroke="#1e293b"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d="M15 21.5C16.6 23.2 19.6 23.2 21.2 21.2"
                        stroke="#1e293b"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        fill="none"
                      />
                      {/* Cổ áo blouse trắng với ve chữ V lộ áo trong & ống nghe nhỏ */}
                      <path
                        d="M8 24.5H28V30.5C28 31.1 27.5 31.5 26.8 31.5H9.2C8.5 31.5 8 31.1 8 30.5V24.5Z"
                        fill="#f8fafc"
                        stroke="#94a3b8"
                        strokeWidth="1"
                      />
                      <path d="M13.5 24.5H22.5L18 30.2Z" fill="#10b981" />
                      <path
                        d="M13.5 24.5L18 30.2L15.4 30.8L12.2 26.2Z"
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth="0.7"
                      />
                      <path
                        d="M22.5 24.5L18 30.2L20.6 30.8L23.8 26.2Z"
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth="0.7"
                      />
                      <path
                        d="M12.5 24.5C12.2 27.2 13.8 29 15.4 29.6"
                        stroke="#334155"
                        strokeWidth="1.2"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d="M23.5 24.5C23.8 27.2 22.2 29 21.8 29.6"
                        stroke="#334155"
                        strokeWidth="1.2"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <circle
                        cx="21.8"
                        cy="29.9"
                        r="1.2"
                        fill="#94a3b8"
                        stroke="#334155"
                        strokeWidth="0.7"
                      />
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

      <div className={isMobileLandscape ? 'mb-2.5' : 'mb-5'}>
        <label
          className={`text-slate-600 text-xs font-extrabold block uppercase tracking-widest ${
            isMobileLandscape ? 'mb-1' : 'mb-2'
          }`}
        >
          Mã phòng (Tùy chọn)
        </label>
        <input
          id="room-id-input"
          type="text"
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          placeholder="Để trống sẽ vào phòng mặc định"
          className={`w-full bg-sky-50/80 border-2 border-sky-200 rounded-2xl px-4 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all placeholder:text-slate-400 font-medium ${
            isMobileLandscape ? 'py-2' : 'py-3.5'
          }`}
        />
      </div>

      <div
        className={
          isHorizontalSplit
            ? 'grid grid-cols-2 gap-2.5'
            : 'flex flex-col gap-3'
        }
      >
        <button
          id="join-player-btn"
          onClick={() => handleJoin('PLAYER')}
          disabled={loading || savingUsername}
          className={`btn-3d-base btn-3d-emerald w-full gap-2 ${
            isMobileLandscape
              ? 'py-2.5 text-xs'
              : isHorizontalSplit
                ? 'py-3.5 text-sm'
                : 'py-4 text-base'
          }`}
        >
          <Gamepad2 className={isMobileLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
          {loading
            ? 'ĐANG VÀO...'
            : isHorizontalSplit
              ? 'VÀO CHƠI'
              : 'VÀO CHƠI (PLAYER)'}
        </button>
        <button
          id="join-spectator-btn"
          onClick={() => handleJoin('SPECTATOR')}
          disabled={loading || savingUsername}
          className={`btn-3d-base btn-3d-gold w-full gap-2 ${
            isMobileLandscape
              ? 'py-2.5 text-xs'
              : isHorizontalSplit
                ? 'py-3.5 text-sm'
                : 'py-4 text-base'
          }`}
        >
          <Eye className={isMobileLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
          {loading
            ? 'ĐANG VÀO...'
            : isHorizontalSplit
              ? 'VÀO XEM'
              : 'VÀO XEM (SPECTATOR)'}
        </button>
      </div>
    </div>
  );

  const matchHistoryCard = (
    <div
      className={`bg-white/95 text-slate-900 border-4 border-white/60 shadow-xl backdrop-blur-md flex-1 min-h-0 flex flex-col ${
        isMobileLandscape ? 'rounded-2xl p-3' : 'rounded-3xl p-5'
      }`}
    >
      <div
        className={`shrink-0 flex items-center justify-between gap-2 ${
          isMobileLandscape ? 'mb-2' : 'mb-3'
        }`}
      >
        <h3
          className={`text-slate-900 font-bold flex items-center gap-2 min-w-0 ${
            isMobileLandscape ? 'text-sm' : 'text-base'
          }`}
        >
          <Trophy
            className={`${
              isMobileLandscape ? 'w-4 h-4' : 'w-5 h-5'
            } text-amber-500 shrink-0`}
          />
          <span className="font-display tracking-wide uppercase truncate">
            Lịch Sử Trận Đấu
          </span>
        </h3>
        <div className="flex items-center gap-2 shrink-0">
          {historyLoading && (
            <span className="text-slate-400 text-xs font-semibold">
              Đang tải...
            </span>
          )}
          {isHorizontalSplit && renderHeaderUtilityButtons(true)}
        </div>
      </div>

      {history.length === 0 && !historyLoading && (
        <p
          className={`text-slate-400 text-center italic border-2 border-dashed border-sky-200 rounded-2xl font-medium ${
            isMobileLandscape ? 'text-xs py-4' : 'text-sm py-6'
          }`}
        >
          Chưa có trận đấu nào. Bắt đầu ngay!
        </p>
      )}

      <div
        className={`space-y-2 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 ${
          isMobilePortrait ? 'max-h-56' : ''
        }`}
      >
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
              className={`flex items-center justify-between rounded-2xl border-2 transition-all ${
                isMobileLandscape ? 'px-3 py-2' : 'px-4 py-3'
              } ${
                isWin
                  ? 'bg-amber-50 border-amber-300 shadow-sm'
                  : 'bg-sky-50/70 border-sky-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0">
                  {isWin ? (
                    <Crown className="w-5 h-5 text-amber-500 drop-shadow-sm" />
                  ) : h.myRank === 2 ? (
                    <Medal className="w-4 h-4 text-slate-400" />
                  ) : h.myRank === 3 ? (
                    <Medal className="w-4 h-4 text-amber-700" />
                  ) : (
                    <Skull className="w-4 h-4 text-red-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-slate-900 text-xs font-extrabold tracking-wide truncate">
                    Hạng {h.myRank ?? '?'}/{h.totalPlayers} · {h.totalPlayers}{' '}
                    người
                  </p>
                  <p className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-1 font-semibold truncate">
                    <Trophy className="w-3 h-3 text-amber-500 inline shrink-0" />{' '}
                    <span className="truncate">
                      {h.winnerName} · {date}
                    </span>
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-display font-black px-2.5 py-0.5 rounded-full shrink-0 ml-2 ${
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
  );

  return (
    <main
      className="h-dvh w-screen overflow-y-auto custom-scrollbar bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex relative"
      style={{
        paddingTop: isMobileLandscape
          ? 'max(10px, var(--safe-top))'
          : 'max(16px, var(--safe-top))',
        paddingBottom: isMobileLandscape
          ? 'max(10px, var(--safe-bottom))'
          : 'max(16px, var(--safe-bottom))',
        paddingLeft: 'max(16px, var(--safe-left))',
        paddingRight: 'max(16px, var(--safe-right))',
      }}
    >
      {/* Cụm nút Hướng dẫn & Cài đặt âm thanh ở góc trên bên phải sảnh chờ (trên Desktop / màn dọc) */}
      {!isHorizontalSplit && (
        <div
          className="fixed z-[163] flex items-center gap-2"
          style={{
            top: 'max(14px, var(--safe-top))',
            right: 'max(16px, var(--safe-right))',
          }}
        >
          {renderHeaderUtilityButtons(isMobilePortrait)}
        </div>
      )}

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

      {isHorizontalSplit ? (
        <div
          className="m-auto w-full max-w-4xl grid grid-cols-12 gap-3 items-stretch"
          style={{
            maxHeight:
              height >= 540
                ? 'min(640px, calc(100dvh - 32px))'
                : undefined,
          }}
        >
          <div className="col-span-7 flex flex-col gap-2.5">
            {userProfileCard}
            {joinGameCard}
          </div>
          <div
            className="col-span-5 flex flex-col min-h-0"
            style={{
              maxHeight: isMobileLandscape
                ? 'calc(100dvh - 20px)'
                : 'min(640px, calc(100dvh - 32px))',
            }}
          >
            {matchHistoryCard}
          </div>
        </div>
      ) : (
        <div
          className={`m-auto w-full max-w-md flex flex-col gap-4 ${
            isMobilePortrait ? 'pt-11 pb-2' : 'max-h-full'
          }`}
        >
          {userProfileCard}
          {joinGameCard}
          {matchHistoryCard}
        </div>
      )}
    </main>
  );
}

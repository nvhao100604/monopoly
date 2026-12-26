'use client';

import { useEffect, useRef, useState } from 'react';
import { Users, Eye, Crown, Skull, WifiOff, Copy, Check, KeyRound } from 'lucide-react';
import type { CharacterType } from '@/game/services/socket.service';

const CHARACTER_LABELS: Record<CharacterType, string> = {
  male: 'Nam',
  female: 'Nữ',
  y: 'Học Y',
};

const CHARACTER_BADGE_STYLES: Record<CharacterType, string> = {
  male: 'bg-sky-50 text-sky-800',
  female: 'bg-pink-50 text-pink-800',
  y: 'bg-indigo-50 text-indigo-800',
};

export default function PlayerScoreboard({
  sessionId,
  currentPlayerId,
  players,
  currentTurnId,
  canChangeCharacter = false,
  onChangeCharacter,
}: {
  sessionId?: string;
  currentPlayerId: string;
  players: any[];
  currentTurnId: string | null;
  canChangeCharacter?: boolean;
  onChangeCharacter?: (type: CharacterType) => void;
}) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyRoomId = async () => {
    if (!sessionId) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(sessionId);
      } else if (typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.value = sessionId;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Bỏ qua an toàn nếu trình duyệt chặn quyền clipboard
    }
  };

  const activePlayers = players.filter((p) => p.role === 'PLAYER');
  const spectators = players.filter((p) => p.role === 'SPECTATOR');

  return (
    <div className="absolute top-5 left-5 flex flex-col gap-3 z-40 max-h-[85vh] overflow-y-auto custom-scrollbar pl-1 pr-3 pt-1 pb-10">
      {/* Mã phòng hiện tại + nút Copy */}
      {sessionId && (
        <div className="w-64 bg-panel-tactile rounded-xl px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="text-[10px] font-display font-extrabold uppercase tracking-wider text-slate-500 shrink-0">
              Phòng:
            </span>
            <span
              title={sessionId}
              className="font-mono text-[11px] font-bold text-slate-900 truncate select-all"
            >
              {sessionId}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyRoomId()}
            aria-label="Sao chép mã phòng"
            title={copied ? 'Đã sao chép mã phòng!' : `Sao chép mã phòng: ${sessionId}`}
            className={`px-2 py-1 rounded-lg text-[10px] font-display font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-[#f4f1ea] text-slate-700 hover:bg-[#e8e3d9] hover:text-slate-950'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 shrink-0" />
                <span>Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 shrink-0" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Nhãn danh sách người chơi */}
      <div className="self-start bg-panel-tactile rounded-xl px-3 py-1.5 font-display font-extrabold text-xs tracking-wider uppercase flex items-center gap-2">
        <Users className="w-3.5 h-3.5 text-emerald-600" />
        <span>Người chơi ({activePlayers.length}/8)</span>
      </div>

      {activePlayers.map((player, index) => {
        const colors = [
          'bg-emerald-500',
          'bg-blue-500',
          'bg-amber-500',
          'bg-purple-500',
          'bg-pink-500',
          'bg-rose-500',
          'bg-teal-500',
          'bg-indigo-500',
        ];
        const avatarColor = colors[index % colors.length];

        const isMe = player.id === currentPlayerId;
        const isMyTurn = player.id === currentTurnId;
        const isBankrupt = player.isBankrupt;
        const isOffline = !isBankrupt && player.connectionStatus === 'OFFLINE';
        const charType: CharacterType =
          player.characterType === 'female' || player.characterType === 'y'
            ? player.characterType
            : 'male';

        return (
          <div
            key={player.id}
            className={`rounded-2xl p-3.5 w-64 flex flex-col gap-2 transition-transform duration-200 ${
              isBankrupt
                ? 'bg-panel-tactile opacity-65 grayscale'
                : isMyTurn
                  ? 'bg-panel-active translate-x-1'
                  : isOffline
                    ? 'bg-panel-tactile opacity-80'
                    : 'bg-panel-tactile'
            }`}
          >
            <div className="flex items-center gap-3.5 w-full">
              {/* Avatar phẳng đồng màu quân cờ */}
              <div
                className={`w-11 h-11 rounded-xl ${avatarColor} flex-shrink-0 flex items-center justify-center relative font-display`}
              >
                <span className="text-white font-bold text-lg uppercase">
                  {player.user?.username?.charAt(0) || '?'}
                </span>
                {isMyTurn && !isBankrupt && (
                  <div className="absolute -top-1.5 -right-1.5 bg-amber-400 rounded-full p-0.5 shadow-sm">
                    <Crown className="w-3 h-3 text-amber-950" />
                  </div>
                )}
              </div>

              {/* Thông tin */}
              <div className="flex-1 min-w-0">
                <div className="text-slate-900 font-bold text-sm truncate flex items-center gap-1.5">
                  <span className="truncate">{player.user?.username || 'Unknown'}</span>
                  {isMe && (
                    <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-1.5 py-0.5 rounded-md leading-none shrink-0">
                      BẠN
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md leading-none shrink-0 ${CHARACTER_BADGE_STYLES[charType]}`}
                  >
                    {CHARACTER_LABELS[charType]}
                  </span>
                  {isOffline && (
                    <span className="text-[10px] bg-slate-200 text-slate-700 font-bold px-1.5 py-0.5 rounded-md leading-none shrink-0 inline-flex items-center gap-0.5">
                      <WifiOff className="w-2.5 h-2.5" /> OFF
                    </span>
                  )}
                </div>

                <div
                  className={`font-display text-xl leading-tight mt-0.5 tabular-nums ${
                    isBankrupt
                      ? 'text-red-600 line-through'
                      : isMyTurn
                        ? 'text-amber-700 font-extrabold'
                        : 'text-emerald-700 font-bold'
                  }`}
                >
                  ${(player.balance ?? 0).toLocaleString()}
                </div>

                {isBankrupt ? (
                  <div className="text-[10px] text-red-700 uppercase font-bold tracking-wider mt-0.5 flex items-center gap-1">
                    <Skull className="w-3 h-3 text-red-600" /> Đã phá sản
                  </div>
                ) : (
                  isMyTurn && (
                    <div className="text-[10px] text-amber-800 uppercase font-bold tracking-wider mt-0.5">
                      Lượt hiện tại
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Bộ chọn đổi nhân vật trực tiếp trong phòng chờ khi chưa có lượt đổ đầu tiên */}
            {isMe && !isBankrupt && canChangeCharacter && onChangeCharacter && (
              <div className="bg-[#f4f1ea] p-1 rounded-xl grid grid-cols-3 gap-1 border border-[#e5dfd3]">
                {(['male', 'female', 'y'] as const).map((opt) => {
                  const active = charType === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onChangeCharacter(opt)}
                      className={`py-1 rounded-lg text-[10px] font-display whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-slate-900 font-bold shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-slate-500 font-semibold hover:text-slate-800'
                      }`}
                    >
                      {CHARACTER_LABELS[opt]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Danh sách khán giả */}
      {spectators.length > 0 && (
        <>
          <div className="self-start bg-panel-tactile rounded-xl px-3 py-1 font-display font-extrabold text-[11px] tracking-wider uppercase mt-2 flex items-center gap-1.5 text-slate-700">
            <Eye className="w-3.5 h-3.5 text-slate-600" />
            <span>Khán giả ({spectators.length})</span>
          </div>
          <div className="flex flex-col gap-2">
            {spectators.map((spec) => (
              <div
                key={spec.id}
                className="bg-panel-tactile rounded-xl p-2 px-3 flex items-center gap-2.5 w-64"
              >
                <div className="w-7 h-7 rounded-lg bg-[#f4f1ea] flex items-center justify-center text-xs font-bold text-slate-800 uppercase font-display">
                  {spec.user?.username?.charAt(0) || '?'}
                </div>
                <div className="text-slate-800 text-xs font-bold truncate">
                  {spec.user?.username || 'Unknown'}
                  {spec.id === currentPlayerId && (
                    <span className="text-[10px] text-amber-700 ml-1 font-extrabold">(Bạn)</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

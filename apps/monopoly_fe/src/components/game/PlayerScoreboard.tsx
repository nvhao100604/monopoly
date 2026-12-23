import { Users, Eye, Crown, Skull, WifiOff } from 'lucide-react';

export default function PlayerScoreboard({
  currentPlayerId,
  players,
  currentTurnId,
}: {
  sessionId?: string;
  currentPlayerId: string;
  players: any[];
  currentTurnId: string | null;
}) {
  const activePlayers = players.filter((p) => p.role === 'PLAYER');
  const spectators = players.filter((p) => p.role === 'SPECTATOR');

  return (
    <div className="absolute top-5 left-5 flex flex-col gap-3 z-40 max-h-[85vh] overflow-y-auto custom-scrollbar pl-1 pr-3 pt-1 pb-10">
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

        return (
          <div
            key={player.id}
            className={`rounded-2xl p-3.5 w-64 flex items-center gap-3.5 transition-transform duration-200 ${
              isBankrupt
                ? 'bg-panel-tactile opacity-65 grayscale'
                : isMyTurn
                  ? 'bg-panel-active translate-x-1'
                  : isOffline
                    ? 'bg-panel-tactile opacity-80'
                    : 'bg-panel-tactile'
            }`}
          >
            {/* Avatar viền mực khớp quân cờ */}
            <div
              className={`w-12 h-12 rounded-xl ${avatarColor} border-2 border-slate-900 shadow-[0_3px_0_#0f172a] flex-shrink-0 flex items-center justify-center relative font-display`}
            >
              <span className="text-white font-black text-xl uppercase">
                {player.user?.username?.charAt(0) || '?'}
              </span>
              {isMyTurn && !isBankrupt && (
                <div className="absolute -top-3 -right-2 bg-amber-400 border-2 border-slate-900 rounded-full p-0.5 shadow-[0_2px_0_#0f172a]">
                  <Crown className="w-3.5 h-3.5 text-slate-950" />
                </div>
              )}
            </div>

            {/* Thông tin */}
            <div className="flex-1 min-w-0">
              <div className="text-slate-900 font-extrabold text-sm truncate flex items-center gap-1.5">
                <span className="truncate">{player.user?.username || 'Unknown'}</span>
                {isMe && (
                  <span className="text-[10px] bg-amber-300 border border-slate-900 text-slate-950 font-black px-1.5 py-0.5 rounded-md leading-none shrink-0">
                    BẠN
                  </span>
                )}
                {isOffline && (
                  <span className="text-[10px] bg-slate-200 border border-slate-700 text-slate-700 font-black px-1.5 py-0.5 rounded-md leading-none shrink-0 inline-flex items-center gap-0.5">
                    <WifiOff className="w-2.5 h-2.5" /> OFF
                  </span>
                )}
              </div>

              <div
                className={`font-display text-xl leading-tight mt-0.5 ${
                  isBankrupt
                    ? 'text-red-600 line-through'
                    : isMyTurn
                      ? 'text-amber-700 font-black'
                      : 'text-emerald-700 font-extrabold'
                }`}
              >
                ${(player.balance ?? 0).toLocaleString()}
              </div>

              {isBankrupt ? (
                <div className="text-[10px] text-red-700 uppercase font-black tracking-wider mt-0.5 flex items-center gap-1">
                  <Skull className="w-3 h-3 text-red-600" /> Đã phá sản
                </div>
              ) : (
                isMyTurn && (
                  <div className="text-[10px] text-amber-800 uppercase font-extrabold tracking-wider mt-0.5 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 border border-amber-900 inline-block animate-pulse shrink-0" />
                    Lượt hiện tại
                  </div>
                )
              )}
            </div>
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
                <div className="w-7 h-7 rounded-lg bg-[#f3ede0] border border-slate-800 flex items-center justify-center text-xs font-black text-slate-800 uppercase font-display">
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

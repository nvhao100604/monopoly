import React from 'react';
import { Trophy, Crown, Medal, Skull, Home, BarChart2 } from 'lucide-react';
import { broadcastTabEvent } from '@/game/utils/tabSync';

interface GameOverModalProps {
  isOpen: boolean;
  ranking: any[];
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  isOpen,
  ranking,
}) => {
  if (!isOpen || !ranking) return null;

  const winner = ranking.find((r) => r.rank === 1);

  const handleReturnToLobby = () => {
    localStorage.removeItem('monopoly_active_session');
    sessionStorage.removeItem('monopoly_session');
    broadcastTabEvent({ type: 'ROOM_LEFT' });
    window.location.href = '/lobby';
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-modal-tactile rounded-2xl max-w-2xl w-full overflow-hidden relative z-10 animate-fade-in-down">
        <div className="bg-amber-400 px-6 py-4 text-center border-b-2 border-slate-900 flex items-center justify-center gap-2.5">
          <Trophy className="w-6 h-6 text-slate-950" />
          <h2 className="text-2xl font-display font-black text-slate-950 uppercase tracking-wide">
            NGƯỜI CHIẾN THẮNG
          </h2>
          <Trophy className="w-6 h-6 text-slate-950" />
        </div>

        <div className="p-7 text-center space-y-5">
          <div className="inline-block bg-[#f3ede0] border-2 border-slate-900 text-slate-800 font-extrabold text-xs uppercase tracking-[0.25em] px-4 py-1.5 rounded-full">
            Game Over
          </div>

          <div className="text-5xl font-display font-black text-slate-900 tracking-tight flex items-center justify-center gap-3">
            <Crown className="w-10 h-10 text-amber-500" />
            <span>{winner?.username}</span>
          </div>

          <div className="bg-inset-well rounded-xl p-5">
            <h3 className="text-slate-600 font-extrabold uppercase tracking-widest text-xs mb-4 text-left border-b-2 border-[#d6cbb5] pb-3 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-amber-700" />
              <span>Bảng Xếp Hạng Chung Cuộc</span>
            </h3>

            <div className="space-y-2.5">
              {ranking.map((player) => (
                <div
                  key={player.playerId}
                  className={`flex items-center justify-between p-3.5 rounded-xl border-2 transition-all ${
                    player.rank === 1
                      ? 'bg-amber-100 border-amber-700 shadow-[0_3px_0_#b45309]'
                      : 'bg-[#fffdf7] border-slate-800/30'
                  } ${player.isBankrupt ? 'opacity-60 grayscale' : ''}`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-10 h-10 rounded-xl border-2 border-slate-900 flex items-center justify-center font-display font-black text-lg ${
                        player.rank === 1
                          ? 'bg-amber-400 text-slate-950 shadow-[0_2px_0_#0f172a]'
                          : player.rank === 2
                            ? 'bg-slate-200 text-slate-900'
                            : player.rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-300 text-slate-700'
                      }`}
                    >
                      {player.rank === 1 ? (
                        <Crown className="w-5 h-5 text-slate-950" />
                      ) : player.rank === 2 ? (
                        <Medal className="w-5 h-5 text-slate-800" />
                      ) : player.rank === 3 ? (
                        <Medal className="w-5 h-5 text-white" />
                      ) : (
                        `#${player.rank}`
                      )}
                    </div>
                    <div className="text-left">
                      <div className="font-extrabold text-slate-900 text-base">
                        {player.username}
                      </div>
                      {player.isBankrupt && (
                        <div className="text-red-700 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                          <Skull className="w-3 h-3" /> Phá sản
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-0.5 font-bold">
                      Tổng tài sản
                    </div>
                    <div
                      className={`font-display font-black text-xl ${
                        player.rank === 1 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      $
                      {player.totalAssets > 0
                        ? player.totalAssets.toLocaleString()
                        : 0}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={handleReturnToLobby}
            className="btn-3d-base btn-3d-emerald mt-2 w-full py-4 text-lg gap-2"
          >
            <Home className="w-5 h-5" />
            QUAY VỀ SẢNH CHỜ
          </button>
        </div>
      </div>
    </div>
  );
};


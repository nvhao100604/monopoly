import React, { useState, useEffect } from 'react';
import { socketService } from '@/game/services/socket.service';
import {
  Gavel,
  Tag,
  Coins,
  UserCheck,
  Zap,
  TrendingUp,
  Flag,
  AlertCircle,
  Clock,
  Eye,
} from 'lucide-react';

interface AuctionModalProps {
  isOpen: boolean;
  auctionData: any;
  currentPlayerId: string;
  currentTurnId?: string | null;
  players: any[];
  testSessionId: string;
  boardData?: any[];
}

export const AuctionModal: React.FC<AuctionModalProps> = ({
  isOpen,
  auctionData,
  currentPlayerId,
  currentTurnId,
  players,
  testSessionId,
  boardData,
}) => {
  const [bidAmount, setBidAmount] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    const handleError = (msg: string) => {
      if (msg === 'INSUFFICIENT_FUNDS') {
        setErrorMsg('Bạn không đủ tiền để ra giá này!');
      } else {
        setErrorMsg(msg);
      }
    };
    socketService.on('AUCTION_ERROR', handleError);
    return () => {
      socketService.off('AUCTION_ERROR', handleError);
    };
  }, []);

  useEffect(() => {
    if (auctionData) {
      const minValid = auctionData.highestBidderId
        ? auctionData.highestBid + 10
        : auctionData.minBid;
      setBidAmount(minValid);
      setErrorMsg('');
    }
  }, [auctionData]);

  if (!isOpen || !auctionData) return null;

  const activeBidders: string[] = Array.isArray(auctionData.activeBidders)
    ? auctionData.activeBidders
    : [];
  const currentBidderId = activeBidders[auctionData.currentBidderIndex];
  const isParticipant = activeBidders.includes(currentPlayerId);
  const isMyTurn = isParticipant && currentBidderId === currentPlayerId;

  const currentPlayer = players.find((p) => p.id === currentPlayerId);
  const isSpectator = currentPlayer?.role === 'SPECTATOR';
  const isDecliner =
    !isParticipant &&
    (auctionData.declinerId === currentPlayerId ||
      auctionData.declinedBy === currentPlayerId ||
      (!!currentTurnId && currentTurnId === currentPlayerId));

  const minValidBid = auctionData.highestBidderId
    ? auctionData.highestBid + 1
    : auctionData.minBid;

  const getPlayerName = (id?: string | null) =>
    players.find((p) => p.id === id)?.user?.username || 'Ai đó';

  const currentBidderName = getPlayerName(currentBidderId);
  const highestBidderName = auctionData.highestBidderId
    ? getPlayerName(auctionData.highestBidderId)
    : 'Chưa có ai';
  const cellName =
    boardData?.find((c) => c.position === auctionData.position)?.name ||
    `Ô số ${auctionData.position}`;

  const handlePlaceBid = () => {
    if (bidAmount < minValidBid) {
      setErrorMsg(`Giá phải từ $${minValidBid} trở lên`);
      return;
    }
    socketService.placeBid(testSessionId, currentPlayerId, bidAmount);
  };

  const handlePass = () => {
    socketService.passBid(testSessionId, currentPlayerId);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 z-[150] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-modal-tactile rounded-2xl max-w-md w-full overflow-hidden relative">
        <div className="bg-amber-400 px-5 py-3.5 text-center border-b-2 border-slate-900">
          <h3 className="text-xl font-display font-extrabold text-slate-950 uppercase tracking-wide flex items-center justify-center gap-2">
            <Gavel className="w-5 h-5 text-slate-950" />
            <span>Phiên Đấu Giá</span>
          </h3>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-center text-slate-700">
            <p className="text-sm font-bold flex items-center justify-center gap-1.5">
              <Tag className="w-4 h-4 text-amber-700" />
              <span>Đang đấu giá:</span>
              <span className="font-display font-extrabold text-amber-800 text-base">
                {cellName}
              </span>
            </p>
          </div>

          <div className="bg-inset-well p-4 rounded-xl flex justify-between items-center">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-emerald-700" />
                {auctionData.highestBidderId ? 'Giá cao nhất' : 'Giá khởi điểm'}
              </p>
              <p className="text-2xl font-display font-black text-emerald-700 mt-0.5">
                ${auctionData.highestBidderId ? auctionData.highestBid : auctionData.minBid}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-end gap-1">
                <UserCheck className="w-3.5 h-3.5 text-amber-700" />
                Người giữ giá
              </p>
              <p className="font-extrabold text-slate-900 text-base mt-0.5">{highestBidderName}</p>
            </div>
          </div>

          {isParticipant ? (
            <>
              <div className="text-center">
                {isMyTurn ? (
                  <div className="inline-flex items-center gap-1.5 bg-amber-100 border border-amber-700/40 text-amber-900 font-extrabold text-xs px-3 py-1.5 rounded-lg">
                    <Zap className="w-3.5 h-3.5 text-amber-700" /> Đến lượt bạn ra giá!
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 bg-[#f3ede0] border border-[#d6cbb5] text-slate-700 font-bold text-xs px-3 py-1.5 rounded-lg">
                    <Clock className="w-3.5 h-3.5 text-amber-700 animate-pulse" />
                    <span>
                      Đang chờ <strong className="text-slate-900">{currentBidderName}</strong> ra giá...
                    </span>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="bg-red-100 text-red-800 p-3 rounded-xl text-sm text-center font-bold border-2 border-red-800/40 flex items-center justify-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-700 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-3 border-t-2 border-dashed border-[#d6cbb5] space-y-3">
                <div className="flex gap-3">
                  <div className="flex-1 relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-700 font-display font-black text-lg">
                      $
                    </span>
                    <input
                      type="number"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(Number(e.target.value))}
                      disabled={!isMyTurn}
                      className="bg-input-tactile w-full text-slate-900 font-display font-black text-xl rounded-xl pl-8 pr-3 py-2.5 outline-none disabled:opacity-50"
                      min={minValidBid}
                    />
                  </div>
                  <button
                    onClick={handlePlaceBid}
                    disabled={!isMyTurn}
                    className="btn-3d-base btn-3d-emerald px-5 py-2.5 text-sm flex-1 gap-1.5"
                  >
                    <TrendingUp className="w-4 h-4" />
                    Đặt giá
                  </button>
                </div>

                <button
                  onClick={handlePass}
                  disabled={!isMyTurn}
                  className="btn-3d-base btn-3d-ruby w-full py-3 text-sm gap-1.5"
                >
                  <Flag className="w-4 h-4" />
                  Rút lui (Pass)
                </button>
              </div>

              <div className="text-center">
                <p className="text-xs text-slate-500 font-bold">
                  Số người còn trụ lại: {activeBidders.length}
                </p>
              </div>
            </>
          ) : (
            <div className="pt-3 border-t-2 border-dashed border-[#d6cbb5]">
              <div className="bg-inset-well rounded-xl p-4 text-center space-y-3">
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-amber-300 border-2 border-slate-900 shadow-[0_2px_0_#0f172a] mx-auto">
                  {isSpectator ? (
                    <Eye className="w-5 h-5 text-slate-950" />
                  ) : (
                    <Clock className="w-5 h-5 text-slate-950 animate-pulse" />
                  )}
                </div>

                <div className="space-y-1">
                  <p className="font-display font-extrabold text-base text-slate-900">
                    Đang đợi các người chơi khác đấu giá...
                  </p>
                  <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                    {isDecliner
                      ? 'Bạn đã từ chối mua ô đất này. Phiên đấu giá sẽ tự đóng khi có người trúng hoặc tất cả rút lui.'
                      : isSpectator
                        ? 'Bạn đang theo dõi diễn biến phiên đấu giá hiện tại.'
                        : 'Bạn đã rút lui khỏi phiên đấu giá này. Đang chờ kết quả từ những người còn lại.'}
                  </p>
                </div>

                {activeBidders.length > 0 && (
                  <div className="pt-2 border-t border-[#d6cbb5] space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Đang tham gia ({activeBidders.length})
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {activeBidders.map((bidderId) => {
                        const isActing = bidderId === currentBidderId;
                        return (
                          <span
                            key={bidderId}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border ${
                              isActing
                                ? 'bg-amber-300 border-slate-900 text-slate-950 shadow-[0_2px_0_#0f172a]'
                                : 'bg-[#fffdf7] border-[#d6cbb5] text-slate-700'
                            }`}
                          >
                            {isActing && (
                              <span className="w-2 h-2 rounded-full bg-emerald-600 border border-slate-900 animate-pulse" />
                            )}
                            <span>{getPlayerName(bidderId)}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

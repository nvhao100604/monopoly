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
} from 'lucide-react';
import { GamePopupShell } from './GamePopupShell';

interface AuctionModalProps {
  isOpen: boolean;
  auctionData: any;
  currentPlayerId: string;
  currentTurnId?: string | null;
  players: any[];
  testSessionId: string;
  boardData?: any[];
  hidden?: boolean;
  onMinimize?: () => void;
}

export const AuctionModal: React.FC<AuctionModalProps> = ({
  isOpen,
  auctionData,
  currentPlayerId,
  currentTurnId,
  players,
  testSessionId,
  boardData,
  hidden = false,
  onMinimize,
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
  const isInJail = !isParticipant && (currentPlayer?.jailTurns ?? 0) > 0;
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
    <GamePopupShell
      title={
        <>
          <Gavel className="w-5 h-5 text-amber-700 shrink-0" />
          <span className="truncate">Phiên Đấu Giá</span>
        </>
      }
      hidden={hidden}
      maxWidthClassName="max-w-md"
      onMinimize={onMinimize}
      bodyClassName="p-4 sm:p-6 space-y-3 sm:space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0"
    >
          <p className="text-sm font-semibold flex items-center gap-1.5 min-w-0 text-slate-600">
            <Tag className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="shrink-0">Đang đấu giá:</span>
            <span className="font-display font-bold text-slate-900 text-base truncate">
              {cellName}
            </span>
          </p>

          <div className="bg-inset-well p-4 rounded-xl flex justify-between items-center">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-emerald-700" />
                {auctionData.highestBidderId ? 'Giá cao nhất' : 'Giá khởi điểm (+50%)'}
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
                  <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 font-bold text-xs px-3 py-1.5 rounded-lg">
                    <Zap className="w-3.5 h-3.5 text-amber-700" /> Đến lượt bạn ra giá!
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 bg-[#f4f1ea] text-slate-700 font-semibold text-xs px-3 py-1.5 rounded-lg">
                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                    <span>
                      Đang chờ <strong className="text-slate-900">{currentBidderName}</strong> ra giá...
                    </span>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="bg-red-50 text-red-700 p-3 rounded-xl text-sm text-center font-semibold border border-red-200 flex items-center justify-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#e8e3d9] space-y-3">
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
            <div className="pt-1 text-center space-y-3">
              <div className="inline-flex items-center gap-2 text-slate-700 font-semibold text-sm">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Đang chờ <strong className="text-slate-950">{currentBidderName}</strong> ra giá...
                </span>
              </div>

              {activeBidders.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {activeBidders.map((bidderId) => {
                    const isActing = bidderId === currentBidderId;
                    return (
                      <span
                        key={bidderId}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                          isActing
                            ? 'bg-amber-200 text-amber-950'
                            : 'bg-[#f4f1ea] text-slate-600'
                        }`}
                      >
                        <span>{getPlayerName(bidderId)}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              <p className="text-xs font-medium text-slate-500">
                {isDecliner
                  ? 'Bạn đã bỏ qua quyền mua ô đất này'
                  : isInJail
                    ? 'Bạn đang ở trong tù nên bị bỏ qua lượt đấu giá'
                    : isSpectator
                      ? 'Đang theo dõi phiên đấu giá'
                      : 'Bạn đã rút lui khỏi phiên đấu giá'}
              </p>
            </div>
          )}
    </GamePopupShell>
  );
};

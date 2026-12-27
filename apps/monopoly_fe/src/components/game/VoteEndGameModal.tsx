import React from 'react';
import { socketService } from '@/game/services/socket.service';
import { AlertTriangle, Check, X, Users } from 'lucide-react';

interface VoteEndGameModalProps {
  isOpen: boolean;
  votes: string[];
  threshold: number;
  proposerName: string;
  currentPlayerId: string;
  testSessionId: string;
  onClose: () => void;
}

export const VoteEndGameModal: React.FC<VoteEndGameModalProps> = ({
  isOpen,
  votes,
  threshold,
  proposerName,
  currentPlayerId,
  testSessionId,
  onClose,
}) => {
  if (!isOpen) return null;

  const hasVoted = votes.includes(currentPlayerId);

  const handleVoteYes = () => {
    socketService.voteEndGame(testSessionId, currentPlayerId);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 z-[150] flex items-center justify-center p-2 sm:p-4 backdrop-blur-sm">
      <div className="bg-modal-tactile rounded-2xl max-w-md w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden relative">
        <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-2.5 sm:pb-3 border-b border-[#e8e3d9] text-center shrink-0">
          <h3 className="text-lg font-display font-bold text-slate-900 flex items-center justify-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <span>Bỏ phiếu kết thúc game</span>
          </h3>
        </div>

        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 text-center overflow-y-auto custom-scrollbar flex-1 min-h-0">
          <p className="text-slate-700 text-sm leading-relaxed font-semibold">
            Người chơi{' '}
            <span className="font-extrabold text-slate-900 text-base">
              {proposerName}
            </span>{' '}
            vừa đề xuất nghỉ game và tính điểm xếp hạng ngay lập tức.
          </p>

          <div className="bg-inset-well rounded-xl p-4">
            <p className="text-slate-500 text-xs font-extrabold uppercase tracking-widest mb-1.5 flex items-center justify-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-700" />
              Tiến độ đồng thuận
            </p>
            <div className="text-3xl font-display font-black text-amber-700">
              {votes.length} / {threshold}
            </div>
            <p className="text-xs text-slate-500 mt-1.5 font-bold">
              Cần {threshold} phiếu đồng ý để tự động kết thúc trận đấu
            </p>
          </div>

          {!hasVoted ? (
            <div className="flex gap-3 pt-2">
              <button
                onClick={onClose}
                className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm gap-1.5"
              >
                <X className="w-4 h-4 text-red-600" />
                TỪ CHỐI
              </button>
              <button
                onClick={handleVoteYes}
                className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm gap-1.5"
              >
                <Check className="w-4 h-4 text-white" />
                ĐỒNG Ý NGHỈ
              </button>
            </div>
          ) : (
            <div className="bg-emerald-50 text-emerald-800 py-3.5 rounded-xl font-bold text-sm border border-emerald-200 flex items-center justify-center gap-2">
              <Check className="w-4 h-4 text-emerald-700" />
              <span>Bạn đã bỏ phiếu Đồng ý. Đang chờ phản hồi...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


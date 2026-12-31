import React from 'react';
import { socketService } from '@/game/services/socket.service';
import { AlertTriangle, Check, X, Users } from 'lucide-react';
import { GamePopupShell } from './GamePopupShell';

interface VoteEndGameModalProps {
  isOpen: boolean;
  votes: string[];
  threshold: number;
  proposerName: string;
  currentPlayerId: string;
  testSessionId: string;
  hidden?: boolean;
  onMinimize?: () => void;
  onClose: () => void;
}

export const VoteEndGameModal: React.FC<VoteEndGameModalProps> = ({
  isOpen,
  votes,
  threshold,
  proposerName,
  currentPlayerId,
  testSessionId,
  hidden = false,
  onMinimize,
  onClose,
}) => {
  if (!isOpen) return null;

  const hasVoted = votes.includes(currentPlayerId);

  const handleVoteYes = () => {
    socketService.voteEndGame(testSessionId, currentPlayerId);
  };

  return (
    <GamePopupShell
      title={
        <>
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span className="truncate">Bỏ phiếu kết thúc game</span>
        </>
      }
      hidden={hidden}
      maxWidthClassName="max-w-md"
      onMinimize={onMinimize}
      onClose={hasVoted ? onMinimize : onClose}
      closeTitle={hasVoted ? 'Thu gọn (có thể mở lại)' : 'Từ chối và đóng'}
      bodyClassName="p-4 sm:p-6 space-y-4 sm:space-y-5 text-center overflow-y-auto custom-scrollbar flex-1 min-h-0"
    >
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
    </GamePopupShell>
  );
};


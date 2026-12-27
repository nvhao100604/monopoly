'use client';

import React, { useEffect, useState } from 'react';
import { Coins, Dices, Minimize2, UserCheck, X, Zap } from 'lucide-react';
import { soundManager } from '@/game/utils/soundManager';

export interface UtilityRollPending {
  multiplier: number;
  position: number;
}

export interface UtilityRollResult {
  dice1: number;
  dice2: number;
  total: number;
  multiplier: number;
  amount: number;
  position?: number;
  ownerId?: string | null;
  ownerName?: string | null;
  cellName?: string | null;
}

interface UtilityRollModalProps {
  pending: UtilityRollPending | null;
  result: UtilityRollResult | null;
  isMyTurn: boolean;
  currentTurnName: string | null;
  ownerName?: string | null;
  cellName?: string | null;
  isOwnerMe?: boolean;
  hidden?: boolean;
  nonBlocking?: boolean;
  onMinimize?: () => void;
  onRoll: () => void;
  onComplete: () => void;
}

const getFaceRotation = (val: number): { x: number; y: number } => {
  switch (val) {
    case 1:
      return { x: 0, y: 0 };
    case 2:
      return { x: 0, y: 180 };
    case 3:
      return { x: 0, y: 90 };
    case 4:
      return { x: 0, y: -90 };
    case 5:
      return { x: 90, y: 0 };
    case 6:
      return { x: -90, y: 0 };
    default:
      return { x: 0, y: 0 };
  }
};

const renderDots = (value: number) => {
  const isRed = value === 1;
  const dotClass = `dice-dot ${isRed ? 'bg-red-600' : 'black'}`;
  const activeIndices: Record<number, number[]> = {
    1: [5],
    2: [1, 9],
    3: [1, 5, 9],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
  };
  const active = activeIndices[value] || [5];
  return Array.from({ length: 9 }).map((_, i) => (
    <div key={i} className="flex items-center justify-center">
      {active.includes(i + 1) ? <div className={dotClass} /> : null}
    </div>
  ));
};

function Dice3DFaces() {
  return (
    <>
      <div className="dice-face dice-face-1">{renderDots(1)}</div>
      <div className="dice-face dice-face-2">{renderDots(2)}</div>
      <div className="dice-face dice-face-3">{renderDots(3)}</div>
      <div className="dice-face dice-face-4">{renderDots(4)}</div>
      <div className="dice-face dice-face-5">{renderDots(5)}</div>
      <div className="dice-face dice-face-6">{renderDots(6)}</div>
    </>
  );
}

export const UtilityRollModal: React.FC<UtilityRollModalProps> = ({
  pending,
  result,
  isMyTurn,
  currentTurnName,
  ownerName,
  cellName,
  isOwnerMe = false,
  hidden = false,
  nonBlocking = false,
  onMinimize,
  onRoll,
  onComplete,
}) => {
  const [rolled, setRolled] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!result) {
      setRolled(false);
      setSettled(false);
      return;
    }

    setRolled(false);
    setSettled(false);
    soundManager.playDiceRoll();

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setRolled(true);
      });
    });

    const settleTimer = setTimeout(() => {
      setSettled(true);
    }, 1150);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(settleTimer);
    };
  }, [result]);

  if (!pending && !result) return null;

  const rot1 = getFaceRotation(result?.dice1 || 1);
  const rot2 = getFaceRotation(result?.dice2 || 1);

  const transform1 = rolled
    ? `rotateX(${rot1.x + 720}deg) rotateY(${rot1.y + 720}deg) scale(1)`
    : `rotateX(-120deg) rotateY(-180deg) scale(0.75)`;

  const transform2 = rolled
    ? `rotateX(${rot2.x + 720}deg) rotateY(${rot2.y - 720}deg) scale(1)`
    : `rotateX(120deg) rotateY(180deg) scale(0.75)`;

  const displayCellName = result?.cellName || cellName || 'TIỀN ĐIỆN / NƯỚC';
  const displayOwnerName = result?.ownerName || ownerName || null;
  const canQuickClose = Boolean(result && settled && isMyTurn);

  return (
    <div
      className={`absolute inset-0 z-[110] items-center justify-center p-2 sm:p-4 ${
        nonBlocking
          ? 'pointer-events-none'
          : 'bg-slate-950/60 backdrop-blur-sm pointer-events-auto'
      } ${hidden ? 'hidden' : 'flex'}`}
    >
      <div
        className={`bg-modal-tactile rounded-2xl max-w-sm w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden text-center relative pointer-events-auto ${
          nonBlocking ? 'shadow-[0_24px_48px_rgba(15,23,42,0.45)]' : ''
        }`}
      >
        <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-2.5 sm:pb-3 border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Zap className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-display font-bold text-lg text-slate-900 truncate">
              {displayCellName}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                title="Thu gọn để xem bàn cờ"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            )}
            {canQuickClose && (
              <button
                type="button"
                onClick={onComplete}
                title="Đóng và kết thúc lượt"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          <div className="text-slate-500 font-semibold text-xs uppercase tracking-wider mb-3 flex items-center justify-center gap-1">
            <Zap className="w-3.5 h-3.5 text-amber-500" /> Công Ty Tiện Ích
          </div>

          {displayOwnerName && (
            <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
              <UserCheck className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>
                Chủ sở hữu:{' '}
                <strong className="font-display font-black">
                  {isOwnerMe ? `${displayOwnerName} (Bạn)` : displayOwnerName}
                </strong>
              </span>
            </div>
          )}

          {pending && !result && (
            <>
              <div className="bg-inset-well rounded-xl p-4 mb-5">
                <div className="text-slate-700 text-sm font-bold">
                  Nhân hệ số:{' '}
                  <span className="text-amber-700 font-display font-black text-3xl ml-1">
                    &times;{pending.multiplier}
                  </span>
                </div>
                <div className="text-slate-500 text-xs mt-1 font-semibold">
                  Tung xúc xắc để xác định tiền phải trả!
                </div>
              </div>
              {isMyTurn ? (
                <button
                  onClick={onRoll}
                  className="btn-3d-base btn-3d-gold w-full py-3.5 text-base flex items-center justify-center gap-2"
                >
                  <Dices className="w-5 h-5" /> TUNG NGAY
                </button>
              ) : (
                <div className="text-amber-700 italic font-extrabold text-sm animate-pulse mt-2">
                  Đang chờ {currentTurnName} tung xúc xắc...
                </div>
              )}
            </>
          )}

          {result && (
            <div className="flex flex-col items-center gap-3">
              {/* 2 viên xúc xắc 3D xoay mượt tới mặt kết quả */}
              <div className="flex items-center justify-center gap-8 py-3">
                <div className="dice-scene scale-90">
                  <div className="dice-cube" style={{ transform: transform1 }}>
                    <Dice3DFaces />
                  </div>
                </div>
                <div className="dice-scene scale-90">
                  <div className="dice-cube" style={{ transform: transform2 }}>
                    <Dice3DFaces />
                  </div>
                </div>
              </div>

              {!settled ? (
                <div className="text-amber-700 font-display font-extrabold text-base tracking-wide animate-pulse py-3">
                  Đang tung xúc xắc...
                </div>
              ) : (
                <div className="w-full flex flex-col items-center gap-2.5 animate-in fade-in zoom-in-95 duration-200">
                  <div className="text-slate-700 text-base font-extrabold">
                    = {result.total} &times; {result.multiplier}
                  </div>
                  <div className="w-full bg-red-100 border-2 border-red-400 rounded-2xl p-3 flex items-center justify-center gap-3 shadow-inner">
                    <img
                      src="/images/cry.jpg"
                      alt="Nộp tiền tiện ích"
                      className="w-14 h-14 object-contain rounded-lg select-none pointer-events-none shrink-0"
                    />
                    <div className="text-left">
                      <div className="text-red-700 text-[11px] font-bold uppercase tracking-wider">
                        Tiền dịch vụ phải trả
                      </div>
                      <div className="text-red-600 font-display font-black text-3xl leading-tight">
                        -${result.amount}
                      </div>
                    </div>
                  </div>
                  {isMyTurn ? (
                    <button
                      onClick={onComplete}
                      className="btn-3d-base btn-3d-ruby w-full py-3.5 text-base flex items-center justify-center gap-2 mt-1"
                    >
                      <Coins className="w-5 h-5 text-white" /> ĐÓNG TIỀN -${result.amount}
                    </button>
                  ) : (
                    <div className="text-slate-500 italic text-xs font-bold mt-1">
                      Đang chờ {currentTurnName || 'người chơi'} đóng tiền...
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { soundManager } from '@/game/utils/soundManager';

interface Dice3DModalProps {
  isOpen: boolean;
  dice1: number;
  dice2: number;
  nonBlocking?: boolean;
  onComplete?: () => void;
}

// Maps die value 1..6 to the required 3D cube rotation so that face shows in front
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

  // Grid index matrix for 3x3 layout (1..9)
  // 1: center (5)
  // 2: top-left(1), bottom-right(9)
  // 3: top-left(1), center(5), bottom-right(9)
  // 4: top-left(1), top-right(3), bottom-left(7), bottom-right(9)
  // 5: top-left(1), top-right(3), center(5), bottom-left(7), bottom-right(9)
  // 6: top-left(1), top-right(3), mid-left(4), mid-right(6), bottom-left(7), bottom-right(9)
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

export const Dice3DModal: React.FC<Dice3DModalProps> = ({
  isOpen,
  dice1,
  dice2,
  nonBlocking = false,
  onComplete,
}) => {
  const [rolled, setRolled] = useState(false);
  const [settled, setSettled] = useState(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!isOpen) return;

    setRolled(false);
    setSettled(false);
    soundManager.playDiceRoll();

    // Trigger single smooth 3D roll transition on next animation frame
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setRolled(true);
      });
    });

    const settleTimer = setTimeout(() => {
      setSettled(true);
    }, 1150);

    const closeTimer = setTimeout(() => {
      if (onCompleteRef.current) onCompleteRef.current();
    }, 2000);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(settleTimer);
      clearTimeout(closeTimer);
    };
  }, [isOpen, dice1, dice2]);

  if (!isOpen) return null;

  const rot1 = getFaceRotation(dice1 || 1);
  const rot2 = getFaceRotation(dice2 || 1);

  // Start tilted, then smoothly spin +720deg (exact multiple of 360) straight onto the final face — no second spin!
  const transform1 = rolled
    ? `rotateX(${rot1.x + 720}deg) rotateY(${rot1.y + 720}deg) scale(1)`
    : `rotateX(-120deg) rotateY(-180deg) scale(0.75)`;

  const transform2 = rolled
    ? `rotateX(${rot2.x + 720}deg) rotateY(${rot2.y - 720}deg) scale(1)`
    : `rotateX(120deg) rotateY(180deg) scale(0.75)`;

  const total = (dice1 || 1) + (dice2 || 1);
  const isDouble = dice1 > 0 && dice1 === dice2;

  return (
    <div
      className={`fixed inset-0 flex flex-col items-center justify-center p-4 ${
        nonBlocking
          ? 'z-[120] pointer-events-none'
          : 'z-[200] bg-slate-950/60 backdrop-blur-sm'
      }`}
    >
      <div
        className={`bg-modal-tactile rounded-2xl max-w-sm w-full overflow-hidden ${
          nonBlocking ? 'shadow-[0_24px_48px_rgba(15,23,42,0.45)]' : ''
        }`}
      >
        <div className="bg-[#f3ede0] border-b-2 border-slate-900 px-6 py-3 flex items-center justify-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-600" />
          <h3 className="font-display font-extrabold text-lg uppercase tracking-wider text-slate-900">
            Tung Xúc Xắc
          </h3>
        </div>

        <div className="p-7 flex flex-col items-center gap-6">
          {/* Khay đổ xúc xắc có viền lõm giống khay nỉ */}
          <div className="dice-scene bg-inset-well w-full rounded-xl flex items-center justify-center gap-10 py-8 min-h-[140px]">
            {/* Die 1 */}
            <div
              className="dice-cube"
              style={{
                transform: transform1,
                transition: rolled ? 'transform 1.1s cubic-bezier(0.2, 0.85, 0.25, 1)' : 'none',
              }}
            >
              {[1, 2, 3, 4, 5, 6].map((faceNum) => (
                <div key={faceNum} className={`dice-face dice-face-${faceNum}`}>
                  {renderDots(faceNum)}
                </div>
              ))}
            </div>

            {/* Die 2 */}
            <div
              className="dice-cube"
              style={{
                transform: transform2,
                transition: rolled ? 'transform 1.1s cubic-bezier(0.2, 0.85, 0.25, 1)' : 'none',
              }}
            >
              {[1, 2, 3, 4, 5, 6].map((faceNum) => (
                <div key={faceNum} className={`dice-face dice-face-${faceNum}`}>
                  {renderDots(faceNum)}
                </div>
              ))}
            </div>
          </div>

          {/* Bảng kết quả tổng điểm rõ nét */}
          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`font-display font-black text-xl px-6 py-2 rounded-xl border-2 border-slate-900 transition-all duration-200 ${
                settled
                  ? 'bg-amber-400 text-slate-950 shadow-[0_3px_0_#0f172a] scale-100'
                  : 'bg-[#f3ede0] text-slate-500 scale-95'
              }`}
            >
              {settled ? `TỔNG ĐIỂM: ${total}` : 'ĐANG TUNG...'}
            </div>
            {isDouble && settled && (
              <span className="text-emerald-700 font-extrabold text-xs uppercase tracking-wider mt-1">
                Tung đúp! Bạn được đi thêm lượt
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

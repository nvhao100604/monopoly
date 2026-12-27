'use client';

import React from 'react';
import { ScrollText, Crosshair, X, Check } from 'lucide-react';
import type { ThrowableItemType } from '@/game/services/socket.service';
import {
  THROWABLE_ITEMS_META,
  ThrowableItemSvg,
} from './Interaction3DEffects';

export type SocialInteractionMode = 'idle' | 'talisman' | 'throw';

const PAWN_DOT_COLORS = [
  '#10b981', // emerald
  '#3b82f6', // blue
  '#f59e0b', // amber
  '#a855f7', // purple
  '#ec4899', // pink
  '#f43f5e', // rose
  '#14b8a6', // teal
  '#6366f1', // indigo
];

/**
 * Vòng tròn hồi chiêu 1 giây quét xoay theo chiều kim đồng hồ (từ góc 12h quay đủ 360° về 12h).
 */
const ClockwiseCooldownRing: React.FC<{
  cycleKey: number;
  size?: number;
}> = ({ cycleKey, size = 18 }) => (
  <svg
    key={cycleKey}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className="shrink-0"
    aria-label="Đang hồi chiêu 1 giây"
  >
    {/* Vòng nền mờ */}
    <circle
      cx="12"
      cy="12"
      r="9"
      stroke="#cbd5e1"
      strokeWidth="2.8"
    />
    {/* Cung tròn chạy đầy dần theo chiều kim đồng hồ từ đỉnh 12h */}
    <circle
      cx="12"
      cy="12"
      r="9"
      stroke="#d97706"
      strokeWidth="2.8"
      strokeLinecap="round"
      transform="rotate(-90 12 12)"
      className="animate-throw-ring-cw"
    />
    {/* Kim xoay chiều kim đồng hồ quanh tâm */}
    <g className="animate-throw-hand-cw">
      <line
        x1="12"
        y1="12"
        x2="12"
        y2="4.5"
        stroke="#92400e"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.8" fill="#78350f" />
    </g>
  </svg>
);

interface SocialInteractionBarProps {
  mode: SocialInteractionMode;
  selectedItem: ThrowableItemType;
  players: any[];
  currentPlayerId: string;
  isMyTurn: boolean;
  hasUsedTalismanThisTurn: boolean;
  isThrowCoolingDown: boolean;
  throwCooldownCycleKey: number;
  feedbackMsg: string | null;
  compact?: boolean;
  onToggleMode: (nextMode: SocialInteractionMode) => void;
  onSelectItem: (item: ThrowableItemType) => void;
  onThrowAtTarget: (targetPlayerId: string) => void;
}

export const SocialInteractionBar: React.FC<SocialInteractionBarProps> = ({
  mode,
  selectedItem,
  players,
  currentPlayerId,
  isMyTurn,
  hasUsedTalismanThisTurn,
  isThrowCoolingDown,
  throwCooldownCycleKey,
  feedbackMsg,
  compact = false,
  onToggleMode,
  onSelectItem,
  onThrowAtTarget,
}) => {
  const activePlayers = players.filter((p) => p.role !== 'SPECTATOR');
  const opponents = activePlayers
    .map((p, index) => ({
      id: p.id as string,
      username: (p.user?.username as string) || `Người chơi ${index + 1}`,
      color: PAWN_DOT_COLORS[index % PAWN_DOT_COLORS.length],
      isBankrupt: Boolean(p.isBankrupt),
    }))
    .filter((p) => p.id !== currentPlayerId && !p.isBankrupt);

  const canPlaceTalisman = !isMyTurn && !hasUsedTalismanThisTurn;
  const talismanButtonLabel = hasUsedTalismanThisTurn && !isMyTurn ? 'Đã dán' : 'Dán bùa';
  const talismanTooltip = isMyTurn
    ? 'Chỉ được dán bùa trong lượt của người chơi khác'
    : hasUsedTalismanThisTurn
      ? 'Bạn đã dán bùa ở lượt này — hết lượt bùa sẽ mất và sang người mới sẽ hồi lại'
      : 'Dán bùa lên 1 ô đất trong lượt hiện tại của đối thủ';

  return (
    <div className="relative flex flex-col items-stretch gap-1.5 pointer-events-none w-full">
      {/* Banner hướng dẫn chọn ô dán bùa */}
      {mode === 'talisman' && canPlaceTalisman && (
        <div
          className={`pointer-events-auto bg-panel-tactile px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 border-amber-400 ${
            compact
              ? 'absolute bottom-full right-0 mb-1.5 w-[240px] z-30 shadow-lg'
              : ''
          }`}
        >
          <ScrollText className="w-3.5 h-3.5 text-red-700 shrink-0" />
          <span className="text-[11px] font-bold text-slate-800 flex-1 leading-snug">
            {compact ? (
              'Chạm 1 ô trên bàn cờ để dán bùa'
            ) : (
              <>
                Chọn 1 ô trên bàn cờ để dán bùa ·{' '}
                <span className="text-amber-800 font-black">Esc</span> để hủy
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => onToggleMode('idle')}
            className="w-5 h-5 rounded-md flex items-center justify-center text-slate-600 hover:bg-[#efe7d6] hover:text-slate-900 cursor-pointer"
            title="Hủy dán bùa"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Khay chọn 5 vật phẩm & chọn nhanh tên đối thủ */}
      {mode === 'throw' && (
        <div
          className={`pointer-events-auto bg-panel-tactile p-2 rounded-2xl flex flex-col gap-1.5 shadow-lg ${
            compact
              ? 'absolute bottom-full right-0 mb-1.5 w-[264px] z-30'
              : 'w-full p-2.5 gap-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span>
                {compact ? (
                  'Chạm quân cờ hoặc tên đối thủ'
                ) : (
                  <>
                    Click quân cờ trên bàn hoặc bấm tên đối thủ ·{' '}
                    <strong className="text-slate-900">Esc</strong> để đóng
                  </>
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onToggleMode('idle')}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 hover:bg-[#efe7d6] hover:text-slate-900 cursor-pointer shrink-0"
              title="Đóng khay ném đồ"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Dải 5 vật phẩm */}
          <div className="grid grid-cols-5 gap-1.5 bg-inset-well p-1.5 rounded-xl">
            {THROWABLE_ITEMS_META.map((meta) => {
              const isSelected = selectedItem === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => onSelectItem(meta.id)}
                  title={meta.hint}
                  className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-amber-100 ring-1 ring-amber-500'
                      : 'bg-[#fffdf9] hover:bg-[#efebe2]'
                  }`}
                >
                  <ThrowableItemSvg item={meta.id} size={24} />
                  <span className="text-[10px] font-display font-extrabold text-slate-800 leading-tight whitespace-nowrap">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Danh sách nút mục tiêu đối thủ kèm vòng tròn hồi chiêu 1s xoay chiều kim đồng hồ */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 mr-0.5 flex items-center gap-1">
              {isThrowCoolingDown && (
                <ClockwiseCooldownRing
                  cycleKey={throwCooldownCycleKey}
                  size={15}
                />
              )}
              <span>{isThrowCoolingDown ? 'Hồi 1s:' : 'Ném ngay:'}</span>
            </span>
            {opponents.length === 0 ? (
              <span className="text-[11px] font-semibold text-slate-500 italic">
                Chưa có đối thủ khác trong bàn
              </span>
            ) : (
              opponents.map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  disabled={isThrowCoolingDown}
                  onClick={() => onThrowAtTarget(opp.id)}
                  className="btn-3d-base btn-3d-slate px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-55 cursor-pointer"
                  title={`Ném ${
                    THROWABLE_ITEMS_META.find((m) => m.id === selectedItem)
                      ?.label || 'vật phẩm'
                  } vào ${opp.username}`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: opp.color }}
                  />
                  <span className="max-w-[92px] truncate text-slate-900">
                    {opp.username}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Thông báo ngắn gọn (nếu có lỗi từ server) */}
      {feedbackMsg && (
        <div
          className={`pointer-events-none px-2.5 py-1 rounded-lg bg-[#7f1d1d] text-[#fef08a] text-[11px] font-bold shadow-sm self-center text-center ${
            compact ? 'absolute bottom-full right-0 mb-1.5 z-30 w-max max-w-[230px]' : ''
          }`}
        >
          {feedbackMsg}
        </div>
      )}

      {/* Cụm 2 nút tương tác chính */}
      <div
        className={`pointer-events-auto ${
          compact
            ? 'p-1 rounded-xl grid grid-cols-2 gap-1'
            : 'px-2.5 py-1.5 rounded-2xl flex items-center justify-between gap-1.5'
        } transition-shadow ${
          !isMyTurn
            ? 'bg-panel-tactile ring-1 ring-amber-400'
            : 'bg-panel-tactile opacity-95 hover:opacity-100'
        }`}
      >
        {!isMyTurn && !compact && (
          <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-display font-bold uppercase tracking-wide">
            Chờ lượt
          </span>
        )}

        <button
          type="button"
          disabled={!canPlaceTalisman}
          onClick={() => {
            if (!canPlaceTalisman) return;
            onToggleMode(mode === 'talisman' ? 'idle' : 'talisman');
          }}
          className={`btn-3d-base ${
            compact
              ? 'px-1.5 py-1 rounded-lg text-[10px] gap-1'
              : 'px-2.5 py-1.5 rounded-xl text-[11px] gap-1.5'
          } font-display font-extrabold flex items-center justify-center ${
            !canPlaceTalisman
              ? 'btn-3d-slate opacity-55 cursor-not-allowed'
              : mode === 'talisman'
                ? 'btn-3d-gold cursor-pointer'
                : 'btn-3d-slate cursor-pointer'
          }`}
          title={talismanTooltip}
        >
          {hasUsedTalismanThisTurn && !isMyTurn ? (
            <Check className="w-3 h-3 text-emerald-700 shrink-0" />
          ) : (
            <ScrollText className="w-3 h-3 shrink-0" />
          )}
          <span className="truncate">{compact ? 'Bùa' : talismanButtonLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleMode(mode === 'throw' ? 'idle' : 'throw')}
          className={`btn-3d-base ${
            compact
              ? 'px-1.5 py-1 rounded-lg text-[10px] gap-1'
              : 'px-2.5 py-1.5 rounded-xl text-[11px] gap-1.5'
          } font-display font-extrabold flex items-center justify-center cursor-pointer ${
            mode === 'throw' ? 'btn-3d-gold' : 'btn-3d-slate'
          }`}
          title="Ném gạch, đá, dép, cà chua hoặc trà sữa vào đối thủ (hồi chiêu 1 giây)"
        >
          {isThrowCoolingDown ? (
            <ClockwiseCooldownRing
              cycleKey={throwCooldownCycleKey}
              size={compact ? 14 : 17}
            />
          ) : (
            <ThrowableItemSvg item={selectedItem} size={compact ? 14 : 16} />
          )}
          <span className="truncate">{compact ? 'Ném' : 'Ném đồ'}</span>
        </button>
      </div>
    </div>
  );
};

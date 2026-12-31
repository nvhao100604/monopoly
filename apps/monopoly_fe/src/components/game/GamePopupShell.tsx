'use client';

import React from 'react';
import { Minimize2, X } from 'lucide-react';

export interface GamePopupShellProps {
  /** Tiêu đề trên header (có thể kèm icon) */
  title: React.ReactNode;
  /** Phần phụ bên phải header trước cụm nút đóng/thu gọn (VD: đồng hồ đếm ngược) */
  headerExtra?: React.ReactNode;
  /** Ẩn bằng CSS `hidden` khi đang thu gọn để giữ nguyên state/animation bên trong */
  hidden?: boolean;
  /** Không chặn chuột nền (dùng cho popup đang mở ở lượt đối thủ) */
  nonBlocking?: boolean;
  /** 'fixed' (mặc định) hoặc 'absolute' */
  positioning?: 'fixed' | 'absolute';
  /** z-index class, mặc định 'z-[150]' */
  zIndexClassName?: string;
  /** Max-width class cho thẻ popup, mặc định 'max-w-sm' */
  maxWidthClassName?: string;
  /** Thu gọn padding trên màn hình thấp (mobile landscape) */
  compact?: boolean;
  /** Thu gọn popup để xem bàn cờ & mở lại từ nút MỞ LẠI */
  onMinimize?: () => void;
  minimizeTitle?: string;
  /**
   * Đóng popup. Nếu không truyền `onClose` nhưng có `onMinimize`,
   * nút X sẽ tự fallback sang `onMinimize` để mọi popup đều có nút tắt nhất quán.
   */
  onClose?: () => void;
  closeTitle?: string;
  /** Cho phép bấm vào nền tối bên ngoài để đóng/thu gọn */
  closeOnBackdropClick?: boolean;
  /** Chỉ render phần card bên trong (dùng bên trong FlyingCardModal đã có stage/backdrop riêng) */
  embedded?: boolean;
  /** Class bổ sung cho khung card */
  cardClassName?: string;
  /** Class cho phần thân cuộn bên trong */
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Khung Popup thống nhất cho toàn bộ modal trong game Monopoly.
 * Đảm bảo mọi popup đều có header phẳng sạch, cuộn an toàn theo `100dvh`,
 * và cụm nút Thu gọn (`Minimize2`) / Đóng (`X`) nhất quán thay vì hardcode lặp lại.
 */
export const GamePopupShell: React.FC<GamePopupShellProps> = ({
  title,
  headerExtra,
  hidden = false,
  nonBlocking = false,
  positioning = 'fixed',
  zIndexClassName = 'z-[150]',
  maxWidthClassName = 'max-w-sm',
  compact = false,
  onMinimize,
  minimizeTitle = 'Thu gọn để xem bàn cờ',
  onClose,
  closeTitle,
  closeOnBackdropClick = false,
  embedded = false,
  cardClassName = '',
  bodyClassName,
  children,
}) => {
  const effectiveClose = onClose ?? onMinimize;
  const effectiveCloseTitle =
    closeTitle ?? (onClose ? 'Đóng' : 'Đóng tạm (có thể mở lại)');

  const card = (
    <div
      className={`bg-modal-tactile rounded-2xl w-full ${
        embedded ? '' : maxWidthClassName
      } max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden relative ${
        nonBlocking ? 'pointer-events-auto' : ''
      } ${cardClassName}`}
      onClick={closeOnBackdropClick ? (e) => e.stopPropagation() : undefined}
    >
      <div
        className={`px-4 sm:px-5 ${
          compact ? 'pt-3 pb-2' : 'pt-4 sm:pt-5 pb-2.5 sm:pb-3'
        } border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0`}
      >
        <div className="font-display font-bold text-base sm:text-lg text-slate-900 flex items-center gap-2 min-w-0">
          {title}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {headerExtra}
          {onMinimize && (
            <button
              type="button"
              onClick={onMinimize}
              title={minimizeTitle}
              aria-label={minimizeTitle}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer shrink-0"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          )}
          {effectiveClose && (
            <button
              type="button"
              onClick={effectiveClose}
              title={effectiveCloseTitle}
              aria-label={effectiveCloseTitle}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div
        className={
          bodyClassName ??
          `${
            compact ? 'p-3.5' : 'p-4 sm:p-5'
          } overflow-y-auto custom-scrollbar flex-1 min-h-0`
        }
      >
        {children}
      </div>
    </div>
  );

  if (embedded) {
    return card;
  }

  return (
    <div
      className={`${positioning} inset-0 ${zIndexClassName} items-center justify-center p-2 sm:p-4 ${
        nonBlocking
          ? 'pointer-events-none'
          : 'bg-slate-950/60 backdrop-blur-sm pointer-events-auto'
      } ${hidden ? 'hidden' : 'flex'}`}
      onClick={
        closeOnBackdropClick && !nonBlocking && effectiveClose
          ? effectiveClose
          : undefined
      }
    >
      {card}
    </div>
  );
};

'use client';

import React from 'react';
import {
  ScrollText,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
} from 'lucide-react';

export interface ActivityLogItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  time: string;
}

interface ActivityLogPanelProps {
  logs: ActivityLogItem[];
  isOpen: boolean;
  unreadCount: number;
  onToggle: () => void;
}

export const ActivityLogPanel: React.FC<ActivityLogPanelProps> = ({
  logs,
  isOpen,
  unreadCount,
  onToggle,
}) => {
  const renderIcon = (type: ActivityLogItem['type']) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />;
    }
  };

  return (
    <div className="absolute bottom-5 left-6 z-40 flex flex-col items-start gap-2.5">
      {isOpen && (
        <div className="bg-panel-tactile rounded-2xl w-80 overflow-hidden animate-toast-pop">
          <div className="bg-[#f3ede0] border-b-2 border-slate-900 px-4 py-2.5 flex items-center justify-between">
            <div className="font-display font-extrabold text-xs uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <ScrollText className="w-4 h-4 text-amber-700" />
              <span>Nhật ký ({logs.length}/10)</span>
            </div>
            <button
              onClick={onToggle}
              className="p-1 rounded-lg hover:bg-slate-900/10 text-slate-700 transition-colors cursor-pointer"
              title="Ẩn nhật ký"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 max-h-72 overflow-y-auto custom-scrollbar flex flex-col gap-2">
            {logs.length === 0 ? (
              <div className="bg-inset-well rounded-xl py-6 px-3 text-center text-xs font-semibold text-slate-500 italic">
                Chưa có hoạt động nào trong ván đấu
              </div>
            ) : (
              logs.map((item) => (
                <div
                  key={item.id}
                  className="bg-inset-well rounded-xl px-3 py-2 flex items-start gap-2 text-xs"
                >
                  {renderIcon(item.type)}
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-800 font-semibold leading-snug break-words">
                      {item.message}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 shrink-0 mt-0.5 tabular-nums">
                    {item.time}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <button
        onClick={onToggle}
        className={`btn-3d-base px-3.5 py-2 text-xs flex items-center gap-2 relative ${
          isOpen ? 'btn-3d-gold' : 'btn-3d-slate'
        }`}
      >
        <ScrollText className="w-4 h-4" />
        <span>Nhật ký</span>
        {!isOpen && unreadCount > 0 && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white border-2 border-slate-900 text-[10px] font-black flex items-center justify-center leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
};

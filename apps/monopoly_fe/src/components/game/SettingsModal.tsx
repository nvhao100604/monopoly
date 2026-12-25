'use client';

import React, { useEffect } from 'react';
import {
  Music,
  Play,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAudioSettings } from '@/game/hooks/useAudioSettings';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  // Luôn gọi hook kể cả khi modal đang đóng để hydrate SoundManager & gắn Autoplay unlock trên Lobby/Game
  const { settings, updateSettings, playTestSfx } = useAudioSettings();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const bgmPercent = Math.round(settings.bgmVolume * 100);
  const sfxPercent = Math.round(settings.sfxVolume * 100);
  const bgmDimmed = settings.masterMuted || !settings.bgmEnabled;
  const sfxDimmed = settings.masterMuted || !settings.sfxEnabled;

  return (
    <div
      className="fixed inset-0 z-[165] flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt âm thanh"
    >
      <div
        className="bg-modal-tactile rounded-2xl w-full max-w-sm overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header thanh mực navy/kem */}
        <div className="bg-[#f3ede0] border-b-2 border-slate-900 px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Settings className="w-5 h-5 text-slate-800 shrink-0" />
            <h2 className="font-display font-extrabold text-lg uppercase tracking-wide text-slate-900 truncate">
              Cài đặt
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-950 hover:bg-[#e5dcc8] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nội dung mục Âm thanh */}
        <div className="p-5 space-y-4">
          <div className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">
            Âm thanh
          </div>

          {/* 1. Công tắc Tắt tất cả âm thanh */}
          <button
            type="button"
            onClick={() =>
              updateSettings({ masterMuted: !settings.masterMuted })
            }
            className={`w-full rounded-xl border-2 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
              settings.masterMuted
                ? 'bg-red-50 border-red-400 text-red-900'
                : 'bg-[#faf6ec] border-[#d6cbb5] hover:bg-[#f3ede0] text-slate-800'
            }`}
          >
            <span className="flex items-center gap-2.5 text-sm font-extrabold">
              {settings.masterMuted ? (
                <VolumeX className="w-4 h-4 text-red-600 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <span>Tắt tất cả âm thanh</span>
            </span>

            <span
              className={`w-11 h-6 rounded-full border-2 border-slate-900 p-0.5 flex items-center transition-colors shrink-0 ${
                settings.masterMuted
                  ? 'bg-red-500 justify-end'
                  : 'bg-[#e6decb] justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white border border-slate-900 shadow-sm block" />
            </span>
          </button>

          {/* 2. Dòng Nhạc nền (BGM) */}
          <div
            className={`bg-inset-well rounded-xl p-3.5 space-y-2.5 transition-opacity ${
              bgmDimmed ? 'opacity-55' : 'opacity-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ bgmEnabled: !settings.bgmEnabled })
                  }
                  aria-label={
                    settings.bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'
                  }
                  className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    settings.bgmEnabled && !settings.masterMuted
                      ? 'bg-emerald-500 border-slate-900 text-white shadow-[0_2px_0_#0f172a]'
                      : 'bg-[#ebe4d4] border-[#bfb39a] text-slate-500'
                  }`}
                >
                  <Music className="w-4 h-4" />
                </button>
                <span className="text-sm font-extrabold text-slate-800 truncate">
                  Nhạc nền
                </span>
              </div>

              <span className="font-display font-black text-sm text-slate-700 tabular-nums">
                {bgmPercent}%
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={bgmPercent}
              aria-label="Âm lượng nhạc nền"
              onChange={(e) => {
                const nextVol = Number(e.target.value) / 100;
                updateSettings({
                  bgmVolume: nextVol,
                  ...(nextVol > 0 && !settings.bgmEnabled
                    ? { bgmEnabled: true }
                    : {}),
                });
              }}
              className="audio-range-slider audio-range-emerald w-full"
            />
          </div>

          {/* 3. Dòng Hiệu ứng (SFX) + nút Nghe thử */}
          <div
            className={`bg-inset-well rounded-xl p-3.5 space-y-2.5 transition-opacity ${
              sfxDimmed ? 'opacity-55' : 'opacity-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ sfxEnabled: !settings.sfxEnabled })
                  }
                  aria-label={
                    settings.sfxEnabled
                      ? 'Tắt hiệu ứng âm thanh'
                      : 'Bật hiệu ứng âm thanh'
                  }
                  className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    settings.sfxEnabled && !settings.masterMuted
                      ? 'bg-amber-400 border-slate-900 text-slate-950 shadow-[0_2px_0_#0f172a]'
                      : 'bg-[#ebe4d4] border-[#bfb39a] text-slate-500'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </button>
                <span className="text-sm font-extrabold text-slate-800 truncate">
                  Hiệu ứng (SFX)
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={playTestSfx}
                  disabled={sfxDimmed || sfxPercent === 0}
                  className="px-2.5 py-1 rounded-lg border-2 border-slate-900 bg-amber-300 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 text-[11px] font-extrabold flex items-center gap-1 shadow-[0_2px_0_#0f172a] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  Nghe thử
                </button>
                <span className="font-display font-black text-sm text-slate-700 tabular-nums min-w-[36px] text-right">
                  {sfxPercent}%
                </span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={sfxPercent}
              aria-label="Âm lượng hiệu ứng"
              onChange={(e) => {
                const nextVol = Number(e.target.value) / 100;
                updateSettings({
                  sfxVolume: nextVol,
                  ...(nextVol > 0 && !settings.sfxEnabled
                    ? { sfxEnabled: true }
                    : {}),
                });
              }}
              className="audio-range-slider audio-range-amber w-full"
            />
          </div>

          {/* Ghi nguồn nhạc nền */}
          <div className="pt-1 border-t border-dashed border-[#d6cbb5] text-center">
            <p className="text-[11px] font-semibold text-slate-500">
              Nhạc nền: &ldquo;Backyard&rdquo; — Dagored (Free To Use)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

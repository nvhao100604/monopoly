'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_AUDIO_SETTINGS,
  soundManager,
  type AudioSettings,
} from '@/game/utils/soundManager';

/**
 * Hook đồng bộ reactive cấu hình âm thanh với SoundManager singleton.
 * Luôn khởi tạo bằng DEFAULT_AUDIO_SETTINGS ở lần render đầu (SSR-safe, không hydration mismatch)
 * rồi đồng bộ từ localStorage sau khi mount phía client.
 */
export function useAudioSettings() {
  const [settings, setSettings] = useState<AudioSettings>(DEFAULT_AUDIO_SETTINGS);

  useEffect(() => {
    const hydrated = soundManager.hydrate();
    setSettings(hydrated);
    return soundManager.subscribe((next) => {
      setSettings(next);
    });
  }, []);

  const updateSettings = useCallback((partial: Partial<AudioSettings>) => {
    soundManager.updateSettings(partial);
  }, []);

  const playTestSfx = useCallback(() => {
    soundManager.playTestSfx();
  }, []);

  return {
    settings,
    updateSettings,
    playTestSfx,
  };
}

export interface AudioSettings {
  masterMuted: boolean;
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterMuted: false,
  bgmEnabled: true,
  bgmVolume: 0.2,
  sfxEnabled: true,
  sfxVolume: 0.7,
};

const STORAGE_KEY = 'monopoly_audio_settings_v1';
const BGM_SRC = '/audio/bgm-backyard.mp3';
const BGM_FADE_IN_MS = 1500;
const BGM_RESUME_FADE_MS = 600;
const TEST_SFX_DEBOUNCE_MS = 200;

type SettingsListener = (settings: AudioSettings) => void;

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

function normalizeSettings(raw: Partial<AudioSettings> | null | undefined): AudioSettings {
  return {
    masterMuted:
      typeof raw?.masterMuted === 'boolean'
        ? raw.masterMuted
        : DEFAULT_AUDIO_SETTINGS.masterMuted,
    bgmEnabled:
      typeof raw?.bgmEnabled === 'boolean'
        ? raw.bgmEnabled
        : DEFAULT_AUDIO_SETTINGS.bgmEnabled,
    bgmVolume: clampVolume(raw?.bgmVolume, DEFAULT_AUDIO_SETTINGS.bgmVolume),
    sfxEnabled:
      typeof raw?.sfxEnabled === 'boolean'
        ? raw.sfxEnabled
        : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
    sfxVolume: clampVolume(raw?.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
  };
}

class SoundManager {
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private listeners = new Set<SettingsListener>();
  private hydrated = false;
  private lifecycleBound = false;
  private autoplayUnlocked = false;

  private audioCtx: AudioContext | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private fadeRafId: number | null = null;
  private lastTestSfxAt = 0;

  getSettings(): AudioSettings {
    return this.settings;
  }

  subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitSettings(): void {
    const snapshot = this.settings;
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Bỏ qua lỗi từ subscriber riêng lẻ
      }
    });
  }

  /**
   * Đồng bộ cấu hình từ localStorage phía client (gọi sau mount để tránh SSR hydration mismatch)
   * và gắn các listener mở khóa Autoplay + visibilitychange đúng một lần duy nhất.
   */
  hydrate(): AudioSettings {
    if (typeof window === 'undefined') return this.settings;

    if (!this.hydrated) {
      this.hydrated = true;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AudioSettings>;
          this.settings = normalizeSettings(parsed);
        }
      } catch {
        // Bỏ qua an toàn nếu localStorage bị chặn hoặc JSON lỗi
      }
      this.emitSettings();
    }

    this.bindBrowserLifecycle();
    return this.settings;
  }

  updateSettings(partial: Partial<AudioSettings>): AudioSettings {
    const next = normalizeSettings({
      ...this.settings,
      ...partial,
    });
    this.settings = next;

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Bỏ qua an toàn nếu trình duyệt chặn ghi localStorage
      }
    }

    this.applyBgmState(false);
    this.emitSettings();
    return next;
  }

  getEffectiveBgmVolume(): number {
    if (this.settings.masterMuted || !this.settings.bgmEnabled) return 0;
    return clampVolume(this.settings.bgmVolume, 0);
  }

  getEffectiveSfxVolume(): number {
    if (this.settings.masterMuted || !this.settings.sfxEnabled) return 0;
    return clampVolume(this.settings.sfxVolume, 0);
  }

  /**
   * AudioContext dùng chung cho toàn bộ SFX (bước nhảy, chat @mention, dán bùa, ném đồ).
   */
  getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private bindBrowserLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const handleFirstInteraction = () => {
      this.autoplayUnlocked = true;
      window.removeEventListener('pointerdown', handleFirstInteraction, true);
      window.removeEventListener('keydown', handleFirstInteraction, true);

      try {
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
          void this.audioCtx.resume().catch(() => {});
        }
      } catch {
        // Bỏ qua an toàn
      }

      this.applyBgmState(true, BGM_FADE_IN_MS);
    };

    window.addEventListener('pointerdown', handleFirstInteraction, {
      capture: true,
      passive: true,
    });
    window.addEventListener('keydown', handleFirstInteraction, {
      capture: true,
      passive: true,
    });

    document.addEventListener('visibilitychange', () => {
      try {
        if (document.hidden) {
          this.cancelBgmFade();
          if (this.bgmAudio && !this.bgmAudio.paused) {
            this.bgmAudio.pause();
          }
        } else if (this.autoplayUnlocked && this.getEffectiveBgmVolume() > 0) {
          this.applyBgmState(true, BGM_RESUME_FADE_MS);
        }
      } catch {
        // Bỏ qua an toàn
      }
    });
  }

  private ensureBgmElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgmAudio) {
      try {
        const audio = new Audio(BGM_SRC);
        audio.loop = true;
        audio.preload = 'none';
        audio.volume = 0;
        this.bgmAudio = audio;
      } catch {
        return null;
      }
    }
    return this.bgmAudio;
  }

  private cancelBgmFade(): void {
    if (this.fadeRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
  }

  private fadeBgmTo(audio: HTMLAudioElement, targetVolume: number, durationMs: number): void {
    this.cancelBgmFade();
    const clampedTarget = clampVolume(targetVolume, 0);

    if (durationMs <= 0 || typeof requestAnimationFrame === 'undefined') {
      try {
        audio.volume = clampedTarget;
      } catch {
        // Bỏ qua an toàn
      }
      return;
    }

    const startVolume = clampVolume(audio.volume, 0);
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 2);
      try {
        audio.volume = clampVolume(
          startVolume + (clampedTarget - startVolume) * eased,
          clampedTarget,
        );
      } catch {
        this.fadeRafId = null;
        return;
      }

      if (progress < 1) {
        this.fadeRafId = requestAnimationFrame(step);
      } else {
        this.fadeRafId = null;
      }
    };

    this.fadeRafId = requestAnimationFrame(step);
  }

  private applyBgmState(useFadeIn: boolean, fadeMs = BGM_FADE_IN_MS): void {
    try {
      const targetVol = this.getEffectiveBgmVolume();

      if (targetVol <= 0) {
        this.cancelBgmFade();
        if (this.bgmAudio) {
          this.bgmAudio.volume = 0;
          if (!this.bgmAudio.paused) {
            this.bgmAudio.pause();
          }
        }
        return;
      }

      if (!this.autoplayUnlocked) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const audio = this.ensureBgmElement();
      if (!audio) return;

      if (audio.paused) {
        audio.volume = useFadeIn ? 0 : targetVol;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (this.getEffectiveBgmVolume() <= 0) {
                audio.pause();
                return;
              }
              if (useFadeIn) {
                this.fadeBgmTo(audio, this.getEffectiveBgmVolume(), fadeMs);
              } else {
                audio.volume = this.getEffectiveBgmVolume();
              }
            })
            .catch(() => {
              // Bỏ qua an toàn nếu trình duyệt chưa cho phép phát hoặc file chưa tải được
            });
        } else if (useFadeIn) {
          this.fadeBgmTo(audio, targetVol, fadeMs);
        }
      } else {
        this.cancelBgmFade();
        audio.volume = targetVol;
      }
    } catch {
      // Bỏ qua an toàn
    }
  }

  /**
   * Tiếng bước nhảy mềm ("tốc/bụp") khớp nhịp quân cờ 3D nhảy qua từng ô.
   * - stepIndex tăng nhẹ cao độ theo từng bước liên tiếp trong cùng lượt đi.
   * - isLanding thêm nhịp tiếp đất trầm gọn ở ô đích.
   */
  playPawnHop(stepIndex = 0, isLanding = false): void {
    try {
      const vol = this.getEffectiveSfxVolume();
      if (vol <= 0) return;
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const clampedStep = Math.max(0, Math.min(12, stepIndex));
      const pitchFactor = Math.pow(1.045, clampedStep);
      const startFreq = (isLanding ? 255 : 295) * pitchFactor;
      const endFreq = (isLanding ? 115 : 155) * pitchFactor;

      // Nhịp bật nhảy chính (mềm, gỗ/nỉ)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.068);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.078);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);

      // Nếu là bước cuối dừng ở ô đích, thêm tiếng tiếp đất trầm nhẹ
      if (isLanding) {
        const landStart = now + 0.055;
        const thud = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(165, landStart);
        thud.frequency.exponentialRampToValueAtTime(78, landStart + 0.08);

        thudGain.gain.setValueAtTime(0.0001, landStart);
        thudGain.gain.linearRampToValueAtTime(0.13 * vol, landStart + 0.008);
        thudGain.gain.exponentialRampToValueAtTime(0.0001, landStart + 0.09);

        thud.connect(thudGain);
        thudGain.connect(ctx.destination);
        thud.start(landStart);
        thud.stop(landStart + 0.095);
      }
    } catch {
      // Bỏ qua an toàn
    }
  }

  /**
   * Tiếng "ting" đồng xu vui tai khi nhân vật đi ngang qua ô Bắt Đầu (GO).
   */
  playGoCoinTing(): void {
    try {
      const vol = this.getEffectiveSfxVolume();
      if (vol <= 0) return;
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [
        { freq: 987.77, offset: 0, dur: 0.14 }, // B5
        { freq: 1318.51, offset: 0.075, dur: 0.24 }, // E6
      ];

      notes.forEach(({ freq, offset, dur }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.14 * vol, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.01);
      });
    } catch {
      // Bỏ qua an toàn
    }
  }

  /**
   * Nút "Nghe thử" trong SettingsModal (debounce ~200ms).
   */
  playTestSfx(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastTestSfxAt < TEST_SFX_DEBOUNCE_MS) return;
    this.lastTestSfxAt = nowMs;
    this.playGoCoinTing();
  }
}

export const soundManager = new SoundManager();

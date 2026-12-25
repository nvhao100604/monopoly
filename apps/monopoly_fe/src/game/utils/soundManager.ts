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

  /**
   * Chạy callback tổng hợp âm thanh khi AudioContext chắc chắn đã ở trạng thái 'running',
   * tránh việc osc.start/stop bị nuốt mất khi ctx.resume() chưa kịp hoàn tất.
   */
  withRunningAudioContext(cb: (ctx: AudioContext, vol: number) => void): void {
    try {
      const vol = this.getEffectiveSfxVolume();
      if (vol <= 0) return;
      const ctx = this.getAudioContext();
      if (!ctx) return;

      if (ctx.state === 'running') {
        cb(ctx, vol);
        return;
      }

      void ctx
        .resume()
        .then(() => {
          const latestVol = this.getEffectiveSfxVolume();
          if (latestVol > 0 && ctx.state === 'running') {
            try {
              cb(ctx, latestVol);
            } catch {
              // Bỏ qua an toàn
            }
          }
        })
        .catch(() => {});
    } catch {
      // Bỏ qua an toàn
    }
  }

  private unlockWebAudio(): void {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      // Phát 1 mẫu im lặng siêu ngắn trong user gesture để mở khóa hoàn toàn đầu ra âm thanh trên Chrome/Safari
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Bỏ qua an toàn
    }
  }

  private bindBrowserLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const unlockEvents = ['pointerdown', 'click', 'touchend', 'keydown'] as const;

    const handleFirstInteraction = () => {
      const wasUnlocked = this.autoplayUnlocked;
      this.autoplayUnlocked = true;
      this.unlockWebAudio();

      if (!wasUnlocked) {
        this.applyBgmState(true, BGM_FADE_IN_MS);
      }

      if (this.audioCtx && this.audioCtx.state === 'running') {
        unlockEvents.forEach((evt) => {
          window.removeEventListener(evt, handleFirstInteraction, true);
        });
      }
    };

    unlockEvents.forEach((evt) => {
      window.addEventListener(evt, handleFirstInteraction, true);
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
   * Tiếng lắc xúc xắc lạch cạch ngắn trên khay gỗ khi mở Dice3DModal / UtilityRollModal.
   */
  playDiceRoll(): void {
    this.withRunningAudioContext((ctx, vol) => {
      const now = ctx.currentTime;
      const taps = [0, 0.065, 0.14, 0.23, 0.34, 0.47];

      taps.forEach((offset, idx) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const freq = 520 + ((idx * 137) % 260);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(185, start + 0.045);

        const amp = (0.36 - idx * 0.03) * vol;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(Math.max(0.12 * vol, amp), start + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.052);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.058);
      });
    });
  }

  /**
   * Tiếng bước nhảy quân cờ gỗ rõ nét ("tốc/bụp") khớp nhịp 3D nhảy qua từng ô.
   * - stepIndex tăng nhẹ cao độ theo từng bước liên tiếp trong cùng lượt đi.
   * - isLanding thêm nhịp tiếp đất trầm gọn ở ô đích.
   */
  playPawnHop(stepIndex = 0, isLanding = false): void {
    this.withRunningAudioContext((ctx, vol) => {
      const now = ctx.currentTime;
      const clampedStep = Math.max(0, Math.min(12, stepIndex));
      const pitchFactor = Math.pow(1.045, clampedStep);
      const startFreq = (isLanding ? 380 : 440) * pitchFactor;
      const endFreq = (isLanding ? 155 : 195) * pitchFactor;

      // 1. Thân âm gỗ bật nhảy rõ trên cả loa laptop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.075);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.45 * vol, now + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.088);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);

      // 2. Transient gõ nhẹ ở đầu bước để tạo cảm giác quân cờ chạm mặt bàn
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'sine';
      clickOsc.frequency.setValueAtTime(startFreq * 2.1, now);
      clickOsc.frequency.exponentialRampToValueAtTime(startFreq * 0.9, now + 0.024);

      clickGain.gain.setValueAtTime(0.0001, now);
      clickGain.gain.linearRampToValueAtTime(0.24 * vol, now + 0.003);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickOsc.start(now);
      clickOsc.stop(now + 0.032);

      // 3. Nếu là bước cuối dừng ở ô đích, thêm tiếng tiếp đất chắc gọn
      if (isLanding) {
        const landStart = now + 0.06;
        const thud = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thud.type = 'triangle';
        thud.frequency.setValueAtTime(260, landStart);
        thud.frequency.exponentialRampToValueAtTime(105, landStart + 0.095);

        thudGain.gain.setValueAtTime(0.0001, landStart);
        thudGain.gain.linearRampToValueAtTime(0.42 * vol, landStart + 0.008);
        thudGain.gain.exponentialRampToValueAtTime(0.0001, landStart + 0.105);

        thud.connect(thudGain);
        thudGain.connect(ctx.destination);
        thud.start(landStart);
        thud.stop(landStart + 0.11);
      }
    });
  }

  /**
   * Tiếng "ting" đồng xu vui tai khi nhân vật đi ngang qua ô Bắt Đầu (GO).
   */
  playGoCoinTing(): void {
    this.withRunningAudioContext((ctx, vol) => {
      const now = ctx.currentTime;
      const notes = [
        { freq: 987.77, offset: 0, dur: 0.16 }, // B5
        { freq: 1318.51, offset: 0.08, dur: 0.28 }, // E6
      ];

      notes.forEach(({ freq, offset, dur }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.42 * vol, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.015);
      });
    });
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

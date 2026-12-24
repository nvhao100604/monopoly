import type { ThrowableItemType } from '@/game/services/socket.service';

let interactionAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!interactionAudioCtx) {
    interactionAudioCtx = new AudioCtx();
  }
  if (interactionAudioCtx.state === 'suspended') {
    void interactionAudioCtx.resume().catch(() => {});
  }
  return interactionAudioCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Tiếng dán lá bùa giấy đập xuống mặt bàn gỗ ("phập" ngắn gọn ~160ms).
 */
export function playTalismanSlapSound(): void {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Tiếng giấy vỗ giòn (bandpass noise)
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(1.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.13, now + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.12);

    // 2. Tiếng chạm mặt bàn trầm ấm
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);

    oscGain.gain.setValueAtTime(0.12, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  } catch {
    // Bỏ qua an toàn nếu trình duyệt chặn autoplay
  }
}

/**
 * Tiếng chuông linh nghiệm nhẹ (~240ms) khi có người dẫm trúng ô đang dán bùa của đối thủ.
 */
export function playTalismanTriggerSound(): void {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.045;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, start + 0.18);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.21);
    });
  } catch {
    // Bỏ qua an toàn
  }
}

/**
 * Tiếng va chạm vui nhộn theo từng loại vật phẩm ném:
 * - brick / rock: tiếng "cốp" rỗng
 * - slipper: tiếng "bốp" giòn
 * - tomato / boba: tiếng "bẹp" mọng nước
 */
export function playItemImpactSound(item: ThrowableItemType): void {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (item === 'brick' || item === 'rock') {
      // Tiếng "cốp" gõ đầu chibi
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = item === 'brick' ? 310 : 370;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.11);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
      return;
    }

    if (item === 'slipper') {
      // Tiếng "bốp" dép lào giòn đanh
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.09);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.Q.setValueAtTime(1.1, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.16, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.09);

      const pop = ctx.createOscillator();
      const pGain = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(420, now);
      pop.frequency.exponentialRampToValueAtTime(150, now + 0.065);
      pGain.gain.setValueAtTime(0.11, now);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      pop.connect(pGain);
      pGain.connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.075);
      return;
    }

    // tomato / boba: tiếng "bẹp" mọng nước vui tai
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.18);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.16);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.18);

    const blip = ctx.createOscillator();
    const bGain = ctx.createGain();
    blip.type = 'sine';
    blip.frequency.setValueAtTime(item === 'boba' ? 320 : 240, now);
    blip.frequency.exponentialRampToValueAtTime(95, now + 0.13);
    bGain.gain.setValueAtTime(0.1, now);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    blip.connect(bGain);
    bGain.connect(ctx.destination);
    blip.start(now);
    blip.stop(now + 0.145);
  } catch {
    // Bỏ qua an toàn
  }
}

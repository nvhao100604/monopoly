import type { ThrowableItemType } from '@/game/services/socket.service';
import { soundManager } from '@/game/utils/soundManager';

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
  soundManager.withRunningAudioContext((ctx, vol) => {
    const now = ctx.currentTime;

    // 1. Tiếng giấy vỗ giòn (bandpass noise)
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.13);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(1.2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.45 * vol, now + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);

    // 2. Tiếng chạm mặt bàn trầm ấm
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.095);

    oscGain.gain.setValueAtTime(0.42 * vol, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.115);
  });
}

/**
 * Tiếng chuông linh nghiệm nhẹ (~240ms) khi có người dẫm trúng ô đang dán bùa của đối thủ.
 */
export function playTalismanTriggerSound(): void {
  soundManager.withRunningAudioContext((ctx, vol) => {
    const now = ctx.currentTime;

    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.045;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, start + 0.19);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.38 * vol, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  });
}

/**
 * Tiếng va chạm vui nhộn theo từng loại vật phẩm ném:
 * - brick / rock: tiếng "cốp" rỗng
 * - slipper: tiếng "bốp" giòn
 * - tomato / boba: tiếng "bẹp" mọng nước
 */
export function playItemImpactSound(item: ThrowableItemType): void {
  soundManager.withRunningAudioContext((ctx, vol) => {
    const now = ctx.currentTime;

    if (item === 'brick' || item === 'rock') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = item === 'brick' ? 360 : 420;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.115);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.48 * vol, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.135);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.145);
      return;
    }

    if (item === 'slipper') {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.095);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.Q.setValueAtTime(1.0, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.5 * vol, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.095);

      const pop = ctx.createOscillator();
      const pGain = ctx.createGain();
      pop.type = 'triangle';
      pop.frequency.setValueAtTime(460, now);
      pop.frequency.exponentialRampToValueAtTime(165, now + 0.07);
      pGain.gain.setValueAtTime(0.38 * vol, now);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      pop.connect(pGain);
      pGain.connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.08);
      return;
    }

    // tomato / boba: tiếng "bẹp" mọng nước vui tai
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.18);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1350, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.16);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.45 * vol, now + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.18);

    const blip = ctx.createOscillator();
    const bGain = ctx.createGain();
    blip.type = 'triangle';
    blip.frequency.setValueAtTime(item === 'boba' ? 350 : 270, now);
    blip.frequency.exponentialRampToValueAtTime(110, now + 0.13);
    bGain.gain.setValueAtTime(0.38 * vol, now);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    blip.connect(bGain);
    bGain.connect(ctx.destination);
    blip.start(now);
    blip.stop(now + 0.145);
  });
}

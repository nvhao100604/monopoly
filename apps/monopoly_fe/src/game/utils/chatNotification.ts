import { soundManager } from '@/game/utils/soundManager';

/**
 * Phát tiếng "ting" nhẹ (~180ms) bằng Web Audio API khi bị đối thủ nhắc tên (@) trong chat.
 * Đi qua SoundManager để tôn trọng masterMuted, sfxEnabled và sfxVolume.
 */
export function playMentionTing(): void {
  soundManager.withRunningAudioContext((ctx, vol) => {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.065);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.38 * vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.22);
  });
}

'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';

interface FlyingCardModalProps {
  cardType: 'CHANCE' | 'COMMUNITY_CHEST';
  originRef: React.RefObject<HTMLDivElement | null>;
  hidden?: boolean;
  nonBlocking?: boolean;
  children: React.ReactNode;
}

const FLY_DURATION = 680;
const FLIP_DURATION = 520;

export const FlyingCardModal: React.FC<FlyingCardModalProps> = ({
  cardType,
  originRef,
  hidden = false,
  nonBlocking = false,
  children,
}) => {
  const isChance = cardType === 'CHANCE';
  const [phase, setPhase] = useState<'fly' | 'flip' | 'open'>('fly');
  const flightRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = flightRef.current;
    if (!el) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (document.hidden || prefersReducedMotion) {
      el.style.transform = 'translate3d(0px, 0px, 0px) scale(1) rotateZ(0deg)';
      const immediateTimer = setTimeout(() => setPhase('open'), 0);
      return () => clearTimeout(immediateTimer);
    }

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const rect = originRef.current?.getBoundingClientRect();

    // Tọa độ xuất phát so với tâm màn hình (lấy trực tiếp từ chồng thẻ trên bàn 3D)
    const startX = rect ? rect.left + rect.width / 2 - centerX : isChance ? 140 : -140;
    const startY = rect ? rect.top + rect.height / 2 - centerY : isChance ? 90 : -90;
    const startScale = rect ? Math.max(0.24, Math.min(0.45, rect.width / 360)) : 0.34;
    const startAngle = isChance ? -36 : -28;

    // Điểm điều khiển kéo quỹ đạo uốn cong sang bên phải rồi quay về tâm màn hình
    const maxSafeRight = Math.max(240, window.innerWidth / 2 - 160);
    const curveX = Math.min(Math.max(300, startX + 160), maxSafeRight);
    const curveY = isChance ? startY * 0.35 - 20 : startY * 0.35 - 45;

    const steps = 18;
    const keyframes: Keyframe[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const x = inv * inv * startX + 2 * inv * t * curveX;
      const y = inv * inv * startY + 2 * inv * t * curveY;
      const scale = startScale + (1 - startScale) * (1 - Math.pow(1 - t, 2.2));
      const tilt = startAngle * Math.pow(1 - t, 1.5) + Math.sin(t * Math.PI) * 14;
      const lift = Math.sin(t * Math.PI) * 24;

      keyframes.push({
        transform: `translate3d(${x.toFixed(1)}px, ${(y - lift).toFixed(1)}px, 0px) scale(${scale.toFixed(3)}) rotateZ(${tilt.toFixed(1)}deg)`,
        offset: t,
      });
    }

    el.style.transform = keyframes[0].transform as string;

    const anim = el.animate(keyframes, {
      duration: FLY_DURATION,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    });

    let cancelled = false;

    const flipTimer = setTimeout(() => {
      if (cancelled) return;
      el.style.transform = 'translate3d(0px, 0px, 0px) scale(1) rotateZ(0deg)';
      anim.cancel();
      setPhase('flip');
    }, FLY_DURATION);

    const openTimer = setTimeout(() => {
      if (cancelled) return;
      setPhase('open');
    }, FLY_DURATION + FLIP_DURATION);

    return () => {
      cancelled = true;
      clearTimeout(flipTimer);
      clearTimeout(openTimer);
      anim.cancel();
    };
  }, [isChance, originRef]);

  const isFlipped = phase === 'flip' || phase === 'open';

  return (
    <div
      className={`fixed inset-0 z-[130] items-center justify-center p-2 sm:p-4 ${
        hidden ? 'hidden' : 'flex'
      } ${nonBlocking ? 'pointer-events-none' : ''}`}
    >
      {/* Lớp nền mờ chỉ bật khi là lượt hành động của chính mình để không chặn tương tác bàn cờ ở lượt đối thủ */}
      {!nonBlocking && (
        <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm animate-backdrop-fade" />
      )}

      <div className="flying-card-stage relative z-10 max-w-sm w-full max-h-[calc(100dvh-16px)]">
        <div ref={flightRef} className="w-full will-change-transform">
          <div className={phase === 'flip' ? 'animate-card-flip-pop' : ''}>
            <div
              className="flying-card-inner w-full"
              style={{
                transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              }}
            >
              {/* Mặt lưng thẻ bài đồng bộ với 2 chồng thẻ trên bàn cờ */}
              <div
                className={`flying-card-face flying-card-back w-full h-full rounded-2xl p-2.5 sm:p-3 border-[2.5px] border-slate-900 shadow-[0_8px_0_rgba(15,23,42,0.34)] flex flex-col ${
                  isChance ? 'bg-amber-400' : 'bg-sky-500'
                }`}
              >
                <div
                  className={`flex-1 w-full rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 min-h-[180px] sm:min-h-[260px] ${
                    isChance
                      ? 'bg-amber-100/90 border-amber-800/45 text-amber-700'
                      : 'bg-sky-100/90 border-sky-900/45 text-sky-700'
                  }`}
                >
                  <div
                    className={`w-16 h-16 rounded-2xl border-2 border-slate-900 shadow-[0_4px_0_#0f172a] flex items-center justify-center font-display font-black text-4xl leading-none ${
                      isChance
                        ? 'bg-amber-300 text-slate-950'
                        : 'bg-sky-300 text-slate-950'
                    }`}
                  >
                    {isChance ? '?' : '★'}
                  </div>
                  <span className="font-display font-extrabold text-xl tracking-wider uppercase text-slate-900">
                    {isChance ? 'Cơ Hội' : 'Khí Vận'}
                  </span>
                </div>
              </div>

              {/* Mặt trước thẻ bài (khóa tương tác nhẹ cho tới khi lật xong) */}
              <div
                className={`flying-card-face flying-card-front w-full ${
                  phase === 'open' ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                {children}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

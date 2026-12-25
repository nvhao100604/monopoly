'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import type {
  TalismanPlacedPayload,
  ThrowableItemType,
} from '@/game/services/socket.service';

export interface ThrowableItemMeta {
  id: ThrowableItemType;
  label: string;
  hint: string;
}

export const THROWABLE_ITEMS_META: readonly ThrowableItemMeta[] = [
  { id: 'brick', label: 'Gạch', hint: 'Cốp choáng váng' },
  { id: 'rock', label: 'Đá', hint: 'Nảy sao trên đầu' },
  { id: 'slipper', label: 'Dép', hint: 'Bốp lệch mũ' },
  { id: 'tomato', label: 'Cà chua', hint: 'Bẹp đỏ mặt 2.5s' },
  { id: 'boba', label: 'Trà sữa', hint: 'Văng trân châu đen' },
];

export interface ProjectileFlight {
  id: string;
  fromPlayerId: string;
  targetPlayerId: string;
  item: ThrowableItemType;
}

export interface ImpactVfx {
  id: string;
  targetPlayerId: string;
  item: ThrowableItemType;
}

/**
 * SVG 2D viền mực đậm theo đúng phong cách board game tactile cho 5 vật phẩm ném.
 */
export const ThrowableItemSvg: React.FC<{
  item: ThrowableItemType;
  size?: number;
}> = ({ item, size = 28 }) => {
  switch (item) {
    case 'brick':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          {/* Khối gạch nung có 3 lỗ tròn đặc trưng */}
          <path
            d="M4 14L14 8L32 14L22 20L4 14Z"
            fill="#ef4444"
            stroke="#1e293b"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M4 14V23L22 29V20L4 14Z"
            fill="#dc2626"
            stroke="#1e293b"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M22 20V29L32 23V14L22 20Z"
            fill="#991b1b"
            stroke="#1e293b"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <ellipse cx="12.5" cy="13" rx="1.9" ry="1.2" fill="#450a0a" />
          <ellipse cx="18" cy="14.8" rx="1.9" ry="1.2" fill="#450a0a" />
          <ellipse cx="23.5" cy="16.6" rx="1.9" ry="1.2" fill="#450a0a" />
        </svg>
      );

    case 'rock':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          <path
            d="M9 27L5 18L11 9L22 7L31 14L29 25L19 29L9 27Z"
            fill="#94a3b8"
            stroke="#1e293b"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M11 9L17 16L29 14"
            stroke="#cbd5e1"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17 16L19 28"
            stroke="#475569"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="21" r="1.4" fill="#475569" />
        </svg>
      );

    case 'slipper':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          {/* Dép tông huyền thoại */}
          <path
            d="M11 6C16 4 23 6 25 12C27 18 27 25 23 30C19 33 12 32 10 27C8 21 7 10 11 6Z"
            fill="#38bdf8"
            stroke="#1e293b"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 8.5C16.2 7 21.2 8.5 22.8 13C24.2 17.5 24.1 23.5 21.2 27.5"
            stroke="#bae6fd"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Quai dép chữ Y trắng viền mực */}
          <path
            d="M10 21C13 16 16 14 16 14C16 14 20 15.5 25 19.5"
            stroke="#fffdf7"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10 21C13 16 16 14 16 14C16 14 20 15.5 25 19.5"
            stroke="#1e293b"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="16"
            cy="13.5"
            r="2"
            fill="#facc15"
            stroke="#1e293b"
            strokeWidth="1.5"
          />
        </svg>
      );

    case 'tomato':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          <circle
            cx="18"
            cy="20"
            r="11.5"
            fill="#ef4444"
            stroke="#1e293b"
            strokeWidth="2.4"
          />
          <path
            d="M12 16C12.8 13.8 14.8 12.5 17 12.5"
            stroke="#fecaca"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Cuống lá xanh */}
          <path
            d="M18 6V11M18 10L12.5 8.5M18 10L23.5 8.5M18 10.5L14.5 13.5M18 10.5L21.5 13.5"
            stroke="#16a34a"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'boba':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          {/* Ống hút to */}
          <path
            d="M21 4L18.5 13"
            stroke="#f43f5e"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M21 4L18.5 13"
            stroke="#1e293b"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Thân ly trà sữa */}
          <path
            d="M10 13H26L23.8 30.5C23.6 31.6 22.7 32.4 21.6 32.4H14.4C13.3 32.4 12.4 31.6 12.2 30.5L10 13Z"
            fill="#f5d0a9"
            stroke="#1e293b"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          {/* Nắp vòm */}
          <path
            d="M9 13H27"
            stroke="#1e293b"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Trân châu đen dưới đáy ly */}
          <circle cx="15" cy="28.5" r="1.9" fill="#0f172a" />
          <circle cx="18.5" cy="29" r="1.9" fill="#0f172a" />
          <circle cx="21.5" cy="28" r="1.9" fill="#0f172a" />
          <circle cx="16.8" cy="25.5" r="1.8" fill="#0f172a" />
          <circle cx="20.2" cy="25.2" r="1.8" fill="#0f172a" />
        </svg>
      );
  }
};

/**
 * SVG dự phòng cho lá bùa vàng chữ chu sa đỏ ngoằn ngoèo khi chưa có file /images/talisman.png.
 */
const FallbackTalismanSvg: React.FC = () => (
  <svg width="30" height="48" viewBox="0 0 32 52" fill="none">
    <path
      d="M4 5L9 2H23L28 5V49H4V5Z"
      fill="#facc15"
      stroke="#78350f"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <rect
      x="6.8"
      y="6"
      width="18.4"
      height="40"
      rx="1.5"
      stroke="#dc2626"
      strokeWidth="1.5"
    />
    {/* Ấn dấu đỏ đầu lá bùa */}
    <circle cx="16" cy="12" r="3.4" fill="#dc2626" />
    {/* Nét bùa chu sa đỏ ngoằn ngoèo */}
    <path
      d="M11.5 18.5H20.5L13 23.5L20 27.5L12 32.5C15 34.5 19.5 34.5 19 37.5C18.5 40.5 13 41 16 43.5"
      stroke="#dc2626"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const STACK_FAN_LAYOUTS: ReadonlyArray<
  ReadonlyArray<{ ox: number; oy: number; z: number; angleDelta: number }>
> = [
  [{ ox: 0, oy: 0, z: 6, angleDelta: 0 }],
  [
    { ox: -5, oy: 1, z: 6, angleDelta: -15 },
    { ox: 5, oy: -1, z: 7.5, angleDelta: 14 },
  ],
  [
    { ox: -8, oy: 2, z: 6, angleDelta: -22 },
    { ox: 0, oy: -1, z: 7.5, angleDelta: -1 },
    { ox: 8, oy: 2, z: 9, angleDelta: 20 },
  ],
];

/**
 * Cụm xấp bùa 3D trên cùng 1 ô đất:
 * - Tối đa 3 thẻ ảnh talisman.png xếp xòe lệch góc làm đại diện để giữ mượt FPS khi xoay 3D.
 * - Chỉ gắn 1 nhãn gọn duy nhất cho cả ô (VD: "×3 · +6%", chặn trần hiển thị "+14%").
 * - Không dùng filter blur hay box-shadow lặp trên từng lá bùa.
 */
export const TalismanStack3D: React.FC<{
  talismans: TalismanPlacedPayload[];
  cx: number;
  cy: number;
  burstTick?: number;
}> = ({ talismans, cx, cy, burstTick = 0 }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (talismans.length === 0) return null;

  const visible = talismans.slice(-3);
  const latest = talismans[talismans.length - 1];
  const layoutGroup = STACK_FAN_LAYOUTS[visible.length - 1];
  const totalCount = talismans.length;
  const bonusPct = Math.min(14, totalCount * 2);
  const badgeLabel =
    totalCount >= 2
      ? `×${totalCount} · +${bonusPct}%`
      : `${latest.username.slice(0, 7)} · +2%`;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${cx}px`,
        top: `${cy}px`,
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
      }}
    >
      {/* Sóng chấn động nhẹ chỉ chạy theo lá mới nhất vừa đập xuống ô */}
      <div key={`wave-${latest.id}`} className="talisman-shockwave-ring" />

      {/* Nổ sáng linh nghiệm khi có đối thủ dẫm trúng ô đang dán bùa */}
      {burstTick > 0 && (
        <div
          key={`burst-${latest.tilePosition}-${burstTick}`}
          className="talisman-trigger-burst"
        />
      )}

      {/* Tối đa 3 lá bùa đại diện xếp xòe — tách vị trí 3D tĩnh và animation đập xuống để không bị biến mất trên Chromium */}
      {visible.map((stamp, idx) => {
        const slot = layoutGroup[idx];
        const finalAngle =
          visible.length === 1 ? stamp.angle : slot.angleDelta;
        return (
          <div
            key={stamp.id}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: '34px',
              height: '52px',
              marginLeft: '-17px',
              marginTop: '-26px',
              transform: `translate3d(${slot.ox}px, ${slot.oy}px, ${slot.z}px) rotateZ(${finalAngle}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            <div className="talisman-3d-slam flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src="/images/talisman.png"
                  alt="Lá bùa"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-contain select-none"
                />
              ) : (
                <FallbackTalismanSvg />
              )}
            </div>
          </div>
        );
      })}

      {/* Nhãn tổng hợp duy nhất cho cả ô */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: '22px',
          transform: 'translate(-50%, -50%) translateZ(11px)',
        }}
      >
        <span className="px-1.5 py-[1px] rounded bg-[#7f1d1d] text-[#fef08a] border border-[#1e293b] text-[8px] font-display font-black leading-tight whitespace-nowrap">
          {badgeLabel}
        </span>
      </div>
    </div>
  );
};

/**
 * Vật phẩm bay theo quỹ đạo vòng cung 3D (cao Z ~ 120px) + tự xoay tròn từ người ném tới người nhận.
 */
export const Projectile3D: React.FC<{
  flight: ProjectileFlight;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  rotX: number;
  rotZ: number;
  onArrive: (flight: ProjectileFlight) => void;
}> = ({ flight, fromX, fromY, toX, toY, rotX, rotZ, onArrive }) => {
  const carrierRef = useRef<HTMLDivElement | null>(null);
  const spinRef = useRef<HTMLDivElement | null>(null);
  const arrivedRef = useRef(false);

  useLayoutEffect(() => {
    const carrier = carrierRef.current;
    const spinner = spinRef.current;
    if (!carrier || !spinner) return;

    if (typeof document !== 'undefined' && document.hidden) {
      if (!arrivedRef.current) {
        arrivedRef.current = true;
        onArrive(flight);
      }
      return;
    }

    const steps = 18;
    const arcFrames: Keyframe[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = fromX + (toX - fromX) * t;
      const y = fromY + (toY - fromY) * t;
      // Vòng cung parabol đạt đỉnh ~120px ở giữa đường bay, đáp xuống đầu quân cờ ở Z=28px
      const baseZ = 18 + (28 - 18) * t;
      const arcZ = Math.sin(t * Math.PI) * 102;
      const z = baseZ + arcZ;
      const scale = 0.85 + Math.sin(t * Math.PI) * 0.32;
      arcFrames.push({
        transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg) scale(${scale.toFixed(2)})`,
        offset: t,
      });
    }

    const arcAnim = carrier.animate(arcFrames, {
      duration: 540,
      easing: 'linear',
      fill: 'forwards',
    });

    const spinAnim = spinner.animate(
      [
        { transform: 'translate(-50%, -50%) rotateZ(0deg)' },
        { transform: 'translate(-50%, -50%) rotateZ(720deg)' },
      ],
      {
        duration: 540,
        easing: 'linear',
        fill: 'forwards',
      },
    );

    const finish = () => {
      if (arrivedRef.current) return;
      arrivedRef.current = true;
      onArrive(flight);
    };

    arcAnim.onfinish = finish;
    arcAnim.oncancel = finish;

    return () => {
      arcAnim.onfinish = null;
      arcAnim.oncancel = null;
      arcAnim.cancel();
      spinAnim.cancel();
    };
    // Chỉ khởi chạy quỹ đạo 1 lần tại thời điểm phát sự kiện ném
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight.id]);

  return (
    <div
      ref={carrierRef}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
        willChange: 'transform',
      }}
    >
      <div
        ref={spinRef}
        className="drop-shadow-[0_4px_2px_rgba(15,23,42,0.35)]"
        style={{ position: 'absolute', left: 0, top: 0 }}
      >
        <ThrowableItemSvg item={flight.item} size={34} />
      </div>
    </div>
  );
};

/**
 * Hiệu ứng nổ / văng miểng / cà chua bẹp / trân châu nảy trên đầu nhân vật mục tiêu lúc trúng đòn.
 */
export const ImpactEffect3D: React.FC<{
  impact: ImpactVfx;
  x: number;
  y: number;
  rotX: number;
  rotZ: number;
}> = ({ impact, x, y, rotX, rotZ }) => {
  const { item } = impact;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform: `translate3d(${x}px, ${y}px, 38px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
        zIndex: 55,
      }}
    >
      {(item === 'brick' || item === 'rock') && (
        <>
          {/* Vòng sao choáng quay trên đầu */}
          <div className="impact-dizzy-orbit">
            {[
              { left: '2px', top: '4px' },
              { left: '20px', top: '-4px' },
              { left: '34px', top: '10px' },
            ].map((pos, idx) => (
              <svg
                key={idx}
                style={{ position: 'absolute', left: pos.left, top: pos.top }}
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="#facc15"
                stroke="#78350f"
                strokeWidth="2"
              >
                <path d="M12 2L14.9 8.6L22 9.3L16.6 14L18.2 21L12 17.3L5.8 21L7.4 14L2 9.3L9.1 8.6L12 2Z" />
              </svg>
            ))}
          </div>

          {/* Bụi văng xung quanh */}
          {[
            { dx: '-20px', dy: '-10px' },
            { dx: '20px', dy: '-12px' },
            { dx: '-14px', dy: '10px' },
            { dx: '16px', dy: '9px' },
          ].map((d, idx) => (
            <div
              key={idx}
              className="impact-dust-puff"
              style={
                {
                  '--dx': d.dx,
                  '--dy': d.dy,
                } as React.CSSProperties
              }
            />
          ))}
        </>
      )}

      {item === 'slipper' && (
        <div className="impact-slap-burst">
          <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
            <path
              d="M26 3L31 16L45 10L36 22L49 29L35 33L41 46L28 38L20 49L20 35L6 38L15 26L4 16L18 17L26 3Z"
              fill="#fef08a"
              stroke="#dc2626"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {item === 'tomato' && (
        <div className="impact-tomato-splat">
          <svg width="50" height="48" viewBox="0 0 50 48" fill="none">
            <path
              d="M25 8C30 4 37 7 36 13C43 13 46 20 40 24C45 29 41 37 34 35C33 42 25 45 22 38C16 43 9 38 12 31C5 29 5 20 12 18C9 11 17 6 22 11C23 9 24 8.5 25 8Z"
              fill="#ef4444"
              stroke="#7f1d1d"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="21" cy="21" r="3" fill="#fca5a5" opacity="0.75" />
            <circle cx="7" cy="12" r="2.6" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.4" />
            <circle cx="44" cy="11" r="2.2" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.4" />
            <circle cx="43" cy="37" r="2.5" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.4" />
          </svg>
        </div>
      )}

      {item === 'boba' && (
        <>
          {/* Vệt trà sữa bắn tung tóe */}
          <div className="impact-slap-burst">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
              <path
                d="M24 6C28 13 35 10 34 17C41 19 39 27 33 28C36 35 29 40 24 34C19 40 12 35 15 28C9 26 9 18 16 17C14 10 21 11 24 6Z"
                fill="#eab676"
                stroke="#78350f"
                strokeWidth="2"
              />
            </svg>
          </div>
          {/* Các hạt trân châu đen nảy văng ra xung quanh */}
          {[
            { px: '-22px', py: '-6px' },
            { px: '-12px', py: '-18px' },
            { px: '14px', py: '-16px' },
            { px: '24px', py: '-4px' },
            { px: '-16px', py: '10px' },
            { px: '18px', py: '12px' },
          ].map((p, idx) => (
            <div
              key={idx}
              className="impact-boba-pearl"
              style={
                {
                  '--px': p.px,
                  '--py': p.py,
                } as React.CSSProperties
              }
            />
          ))}
        </>
      )}
    </div>
  );
};

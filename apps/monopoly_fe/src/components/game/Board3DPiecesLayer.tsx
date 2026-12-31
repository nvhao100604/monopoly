'use client';

import React, { useEffect, useRef, useState } from 'react';
import type {
  CharacterType,
  TalismanPlacedPayload,
  ThrowableItemType,
} from '@/game/services/socket.service';
import {
  ImpactEffect3D,
  Projectile3D,
  TalismanStack3D,
  type ImpactVfx,
  type ProjectileFlight,
} from './Interaction3DEffects';
import { soundManager } from '@/game/utils/soundManager';

interface Board3DPiecesLayerProps {
  players: any[];
  currentTurnId: string | null;
  rotX?: number;
  rotZ?: number;
  pendingDicePlayerId?: string | null;
  highlightedPosition?: number | null;
  speechBubbles?: Record<string, { id: string; text: string }>;
  talismans?: TalismanPlacedPayload[];
  talismanBursts?: Record<number, number>;
  projectiles?: ProjectileFlight[];
  impacts?: ImpactVfx[];
  pawnHits?: Record<string, { tick: number; item: ThrowableItemType }>;
  isSelectingTalismanTile?: boolean;
  isSelectingThrowTarget?: boolean;
  currentPlayerId?: string;
  onPawnTargetClick?: (targetPlayerId: string) => void;
  onProjectileArrive?: (flight: ProjectileFlight) => void;
  onCellHover?: (position: number | null, clientX: number, clientY: number) => void;
  onCellClick?: (position: number) => void;
}

// Bảng 8 màu nhân vật khớp tuyệt đối với PlayerScoreboard.tsx
const PAWN_PALETTE = [
  { body: '#10b981', cap: '#059669' }, // emerald
  { body: '#3b82f6', cap: '#2563eb' }, // blue
  { body: '#f59e0b', cap: '#d97706' }, // amber
  { body: '#a855f7', cap: '#9333ea' }, // purple
  { body: '#ec4899', cap: '#db2777' }, // pink
  { body: '#f43f5e', cap: '#e11d48' }, // rose
  { body: '#14b8a6', cap: '#0d9488' }, // teal
  { body: '#6366f1', cap: '#4f46e5' }, // indigo
];

const BOARD_SIZE = 800;
const CORNER_SIZE = 100;
const CELL_WIDTH = (BOARD_SIZE - 2 * CORNER_SIZE) / 9;

function getCellBounds(position: number) {
  let x = 0,
    y = 0,
    w = 0,
    h = 0,
    angle = 0;
  const p = ((position % 40) + 40) % 40;

  if (p === 0) {
    x = BOARD_SIZE - CORNER_SIZE;
    y = BOARD_SIZE - CORNER_SIZE;
    w = CORNER_SIZE;
    h = CORNER_SIZE;
    angle = 0;
  } else if (p >= 1 && p <= 9) {
    x = BOARD_SIZE - CORNER_SIZE - p * CELL_WIDTH;
    y = BOARD_SIZE - CORNER_SIZE;
    w = CELL_WIDTH;
    h = CORNER_SIZE;
    angle = 0;
  } else if (p === 10) {
    x = 0;
    y = BOARD_SIZE - CORNER_SIZE;
    w = CORNER_SIZE;
    h = CORNER_SIZE;
    angle = 90;
  } else if (p >= 11 && p <= 19) {
    x = 0;
    y = BOARD_SIZE - CORNER_SIZE - (p - 10) * CELL_WIDTH;
    w = CORNER_SIZE;
    h = CELL_WIDTH;
    angle = 90;
  } else if (p === 20) {
    x = 0;
    y = 0;
    w = CORNER_SIZE;
    h = CORNER_SIZE;
    angle = 180;
  } else if (p >= 21 && p <= 29) {
    x = CORNER_SIZE + (p - 21) * CELL_WIDTH;
    y = 0;
    w = CELL_WIDTH;
    h = CORNER_SIZE;
    angle = 180;
  } else if (p === 30) {
    x = BOARD_SIZE - CORNER_SIZE;
    y = 0;
    w = CORNER_SIZE;
    h = CORNER_SIZE;
    angle = -90;
  } else {
    x = BOARD_SIZE - CORNER_SIZE;
    y = CORNER_SIZE + (p - 31) * CELL_WIDTH;
    w = CORNER_SIZE;
    h = CELL_WIDTH;
    angle = -90;
  }

  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, angle };
}

function getTokenOffset(index: number) {
  const offsets = [
    { x: -16, y: -12 },
    { x: 16, y: -12 },
    { x: -16, y: 18 },
    { x: 16, y: 18 },
    { x: 0, y: -20 },
    { x: 0, y: 22 },
    { x: -22, y: 4 },
    { x: 22, y: 4 },
  ];
  return offsets[index % offsets.length];
}

function getDefaultFacing(position: number): number {
  const p = ((position % 40) + 40) % 40;
  if (p >= 0 && p < 10) return 90;   // Cạnh dưới: quay sang trái (Tây)
  if (p >= 10 && p < 20) return 180; // Cạnh trái: quay lên trên (Bắc)
  if (p >= 20 && p < 30) return -90; // Cạnh trên: quay sang phải (Đông)
  return 0;                          // Cạnh phải: quay xuống dưới (Nam)
}

function getDirectionAngle(fromPos: number, toPos: number): number | null {
  if (fromPos === toPos) return null;
  const from = getCellBounds(fromPos);
  const to = getCellBounds(toPos);
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  if (dx === 0 && dy === 0) return null;
  return (Math.atan2(dy, dx) * 180) / Math.PI - 90;
}

function getShortestRotation(currentAngle: number, targetAngle: number): number {
  const delta = ((((targetAngle - currentAngle) % 360) + 540) % 360) - 180;
  return currentAngle + delta;
}

// Khối hộp 3D dùng chung để ghép nhà, khách sạn và nhân vật
function VoxelBox({
  w,
  d,
  h,
  z = 0,
  wallColor,
  topColor,
  wallClassName = '',
  toy = false,
  topContent,
  frontContent,
  backContent,
  leftContent,
  rightContent,
}: {
  w: number;
  d: number;
  h: number;
  z?: number;
  wallColor: string;
  topColor: string;
  wallClassName?: string;
  toy?: boolean;
  topContent?: React.ReactNode;
  frontContent?: React.ReactNode;
  backContent?: React.ReactNode;
  leftContent?: React.ReactNode;
  rightContent?: React.ReactNode;
}) {
  const style = {
    '--w': `${w}px`,
    '--d': `${d}px`,
    '--h': `${h}px`,
    transform: `translateZ(${z}px)`,
  } as React.CSSProperties;

  return (
    <div className={`voxel-box ${toy ? 'voxel-toy' : ''}`} style={style}>
      <div className="voxel-face voxel-top" style={{ backgroundColor: topColor }}>
        {topContent}
      </div>
      <div
        className={`voxel-face voxel-south ${frontContent ? '' : wallClassName}`}
        style={{ backgroundColor: wallColor }}
      >
        {frontContent}
      </div>
      <div
        className={`voxel-face voxel-north ${backContent ? '' : wallClassName}`}
        style={{ backgroundColor: wallColor }}
      >
        {backContent}
      </div>
      <div
        className={`voxel-face voxel-east ${rightContent ? '' : wallClassName}`}
        style={{ backgroundColor: wallColor }}
      >
        {rightContent}
      </div>
      <div
        className={`voxel-face voxel-west ${leftContent ? '' : wallClassName}`}
        style={{ backgroundColor: wallColor }}
      >
        {leftContent}
      </div>
    </div>
  );
}

function House3D({
  offsetX,
  roofColor,
  roofDarkColor,
}: {
  offsetX: number;
  roofColor: string;
  roofDarkColor: string;
}) {
  return (
    <div
      className="animate-build-pop"
      style={{
        position: 'absolute',
        left: `${offsetX}px`,
        top: `-39px`,
        transformStyle: 'preserve-3d',
      }}
    >
      <div className="piece-ground-shadow" style={{ width: '16px', height: '15px' }} />

      {/* Thân nhà tường kem + cửa chính & 1 cửa sổ ở mặt trước */}
      <VoxelBox
        w={12}
        d={12}
        h={9}
        z={0}
        wallColor="#fef9ec"
        topColor={roofDarkColor}
        frontContent={
          <div className="house-front-facade">
            <span className="house-door" />
            <span className="house-window-front" />
          </div>
        }
      />

      {/* Hai mảng đầu hồi tam giác trái/phải */}
      <div className="house-gable house-gable-east" />
      <div className="house-gable house-gable-west" />

      {/* Hai mái dốc đồng màu với người chơi giao đỉnh tam giác */}
      <div
        className="house-roof-slope house-roof-south"
        style={{ backgroundColor: roofColor, borderColor: '#1e293b' }}
      />
      <div
        className="house-roof-slope house-roof-north"
        style={{ backgroundColor: roofDarkColor, borderColor: '#1e293b' }}
      />
    </div>
  );
}

// Khách sạn 3D cao tầng đồng màu người chơi kèm viền mái vàng
function Hotel3D({
  wallColor,
  topColor,
}: {
  wallColor: string;
  topColor: string;
}) {
  return (
    <div
      className="animate-build-pop"
      style={{
        position: 'absolute',
        left: '0px',
        top: '-39px',
        transformStyle: 'preserve-3d',
      }}
    >
      <div className="piece-ground-shadow" style={{ width: '28px', height: '18px' }} />
      {/* Thân khách sạn */}
      <VoxelBox
        w={24}
        d={14}
        h={20}
        z={0}
        wallColor={wallColor}
        topColor={topColor}
        wallClassName="hotel-wall-pattern"
      />
      {/* Tầng thượng viền vàng */}
      <VoxelBox w={26} d={16} h={4} z={20} wallColor="#f59e0b" topColor="#fbbf24" />
      {/* Chóp mái */}
      <VoxelBox w={12} d={8} h={4} z={24} wallColor={topColor} topColor={wallColor} />
    </div>
  );
}

function truncateSpeechText(text: string, maxWords = 5, maxChars = 34): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const words = cleaned.split(' ');
  const wordTrimmed =
    words.length > maxWords ? `${words.slice(0, maxWords).join(' ')}...` : cleaned;

  if (wordTrimmed.length > maxChars) {
    return `${wordTrimmed.slice(0, maxChars).trimEnd()}...`;
  }
  return wordTrimmed;
}

// Nhân vật 3D (đế + thân áo màu + đầu chibi + chữ cái đầu trên đỉnh mũ)
function PlayerCharacter3D({
  x,
  y,
  bodyColor,
  capColor,
  initial,
  username,
  characterType = 'male',
  isCurrentTurn,
  isBankrupt,
  hopTick,
  facingAngle,
  rotX,
  rotZ,
  speechBubble,
  pawnHit,
  isTargetable,
  onTargetClick,
}: {
  x: number;
  y: number;
  bodyColor: string;
  capColor: string;
  initial: string;
  username?: string;
  characterType?: CharacterType;
  isCurrentTurn: boolean;
  isBankrupt: boolean;
  hopTick: number;
  facingAngle: number;
  rotX: number;
  rotZ: number;
  speechBubble?: { id: string; text: string } | null;
  pawnHit?: { tick: number; item: ThrowableItemType } | null;
  isTargetable?: boolean;
  onTargetClick?: () => void;
}) {
  const hitAnimClass = !pawnHit
    ? ''
    : pawnHit.item === 'brick' || pawnHit.item === 'rock'
      ? 'animate-pawn-hit-heavy'
      : pawnHit.item === 'slipper'
        ? 'animate-pawn-hit-slipper'
        : 'animate-pawn-hit-splat';

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform: `translate3d(${x}px, ${y}px, 0px)`,
        transition: 'transform 0.24s cubic-bezier(0.25, 0.85, 0.35, 1)',
        transformStyle: 'preserve-3d',
        opacity: isBankrupt ? 0.45 : 1,
        filter: isBankrupt ? 'grayscale(0.85)' : 'none',
      }}
    >
      {/* Vùng click trực tiếp lên quân cờ đối thủ khi đang ở chế độ Ném đồ */}
      {isTargetable && !isBankrupt && (
        <div
          className="pawn-throw-hitbox pointer-events-auto cursor-pointer"
          title={username ? `Ném vào ${username}` : 'Ném vào đối thủ này'}
          style={{
            position: 'absolute',
            left: '-22px',
            top: '-22px',
            width: '44px',
            height: '44px',
            transform: 'translateZ(2px)',
            transformStyle: 'preserve-3d',
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onMouseUp={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onTargetClick?.();
          }}
        >
          <div
            className="pawn-throw-target-ring"
            style={{ left: '2px', top: '2px' }}
          />
        </div>
      )}

      {/* Bong bóng thoại 3D đặt ngoài lớp facingAngle và xoay ngược theo camera để chữ luôn đứng thẳng */}
      {speechBubble && (
        <div
          key={speechBubble.id}
          className="speech-bubble-anchor"
          style={{
            transform: `translateZ(46px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
          }}
        >
          <div className="speech-bubble-card">
            <span className="block truncate max-w-[216px]">
              {truncateSpeechText(speechBubble.text)}
            </span>
          </div>
        </div>
      )}

      {/* Vòng sáng chân đế cho người đang tới lượt */}
      {isCurrentTurn && !isBankrupt && <div className="active-turn-ring" />}

      {/* Bóng đổ tiếp xúc ôm sát chân đế tròn */}
      <div
        className="piece-ground-shadow"
        style={{
          width: '24px',
          height: '24px',
          background: 'rgba(15, 23, 42, 0.32)',
        }}
      />

      {/* Lớp phản ứng rung lắc / bẹp / nghiêng khi trúng vật phẩm ném */}
      <div
        key={pawnHit ? `hit-${pawnHit.tick}` : 'hit-idle'}
        className={hitAnimClass}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Lớp xoay hướng mặt theo chiều di chuyển */}
        <div
          style={{
            transform: `rotateZ(${facingAngle}deg)`,
            transition: 'transform 0.16s cubic-bezier(0.25, 0.85, 0.35, 1)',
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Thân nhân vật có animation nhảy khi đổi ô */}
          <div
            key={hopTick}
            className={hopTick > 0 ? 'animate-pawn-hop' : ''}
            style={{ transformStyle: 'preserve-3d' }}
          >
              {/* 1. Đế đứng tròn gọn, mỏng */}
              <div
                style={{
                  position: 'absolute',
                  left: '-11px',
                  top: '-11px',
                  width: '22px',
                  height: '22px',
                  borderRadius: '9999px',
                  background: 'radial-gradient(circle at 35% 30%, #64748b 0%, #334155 72%, #1e293b 100%)',
                  boxShadow: '0 1.5px 0 #1e293b',
                  transform: 'translateZ(1.4px)',
                  pointerEvents: 'none',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: '-9px',
                  top: '-9px',
                  width: '18px',
                  height: '18px',
                  borderRadius: '9999px',
                  background: '#475569',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  transform: 'translateZ(2.8px)',
                  pointerEvents: 'none',
                }}
              />

              {/* 2. Thân áo theo biến thể nhân vật (chất liệu đồ chơi nhựa mờ) */}
              {characterType === 'female' ? (
                <>
                  {/* Chân váy hơi loe nhẹ cho nhân vật Nữ */}
                  <VoxelBox
                    toy
                    w={16.5}
                    d={13.5}
                    h={5.2}
                    z={2.8}
                    wallColor={bodyColor}
                    topColor={capColor}
                  />
                  {/* Thân áo trên thon gọn */}
                  <VoxelBox
                    toy
                    w={12.5}
                    d={10.5}
                    h={6.0}
                    z={8.0}
                    wallColor={bodyColor}
                    topColor={bodyColor}
                  />
                </>
              ) : characterType === 'y' ? (
                <VoxelBox
                  toy
                  w={13}
                  d={11}
                  h={11}
                  z={2.8}
                  wallColor="#f8fafc"
                  topColor="#ffffff"
                  frontContent={
                    <svg
                      viewBox="0 0 39 33"
                      className="w-full h-full block"
                      fill="none"
                      aria-hidden="true"
                    >
                      {/* Nền áo blouse trắng */}
                      <rect x="0" y="0" width="39" height="33" fill="#f8fafc" />
                      {/* Phần áo trong mang màu đại diện của người chơi lộ qua cổ chữ V */}
                      <path d="M12.5 0H26.5L19.5 16.5Z" fill={bodyColor} />
                      {/* Đường xẻ giữa thân áo blouse */}
                      <line x1="19.5" y1="16.5" x2="19.5" y2="33" stroke="#cbd5e1" strokeWidth="1.2" />
                      {/* Cúc áo blouse nhỏ */}
                      <circle cx="19.5" cy="21" r="1" fill="#94a3b8" />
                      <circle cx="19.5" cy="27" r="1" fill="#94a3b8" />
                      {/* Ve áo blouse chữ V hai bên */}
                      <path
                        d="M12.5 0L19.5 16.5L15 17.5L9.5 6L12.5 0Z"
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth="1"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M26.5 0L19.5 16.5L24 17.5L29.5 6L26.5 0Z"
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth="1"
                        strokeLinejoin="round"
                      />
                      {/* Ống nghe y tế vắt gọn quanh cổ */}
                      <path
                        d="M11 0.5C10 6.5 12.2 12 16 14.5"
                        stroke="#334155"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      <path
                        d="M28 0.5C29 6.5 26.8 12 24.5 15.5V20.5"
                        stroke="#334155"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      {/* Mặt tròn ống nghe */}
                      <circle cx="24.5" cy="21.5" r="2.2" fill="#94a3b8" stroke="#334155" strokeWidth="1.2" />
                      {/* Túi áo ngực bên trái kèm thẻ tên điểm dải pastel mảnh */}
                      <rect x="4.5" y="19" width="8.5" height="9" rx="1.2" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
                      <rect x="5.7" y="16.4" width="6.2" height="3.2" rx="0.6" fill="#fef3c7" stroke="#94a3b8" strokeWidth="0.6" />
                      <rect x="6.4" y="17.2" width="1.6" height="1.6" rx="0.3" fill="#fda4af" />
                      <rect x="8.3" y="17.2" width="1.6" height="1.6" rx="0.3" fill="#7dd3fc" />
                      <rect x="10.2" y="17.2" width="1.1" height="1.6" rx="0.3" fill="#86efac" />
                    </svg>
                  }
                />
              ) : (
                <VoxelBox
                  toy
                  w={13}
                  d={11}
                  h={11}
                  z={2.8}
                  wallColor={bodyColor}
                  topColor={bodyColor}
                />
              )}

              {/* 2b. Hai tay nhỏ cân đối hai bên thân */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  transform: 'translate3d(-8.5px, 0px, 0px)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <VoxelBox
                  toy
                  w={3.8}
                  d={4.8}
                  h={7.5}
                  z={4.5}
                  wallColor={characterType === 'y' ? '#f8fafc' : bodyColor}
                  topColor={characterType === 'y' ? '#ffffff' : bodyColor}
                />
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  transform: 'translate3d(8.5px, 0px, 0px)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <VoxelBox
                  toy
                  w={3.8}
                  d={4.8}
                  h={7.5}
                  z={4.5}
                  wallColor={characterType === 'y' ? '#f8fafc' : bodyColor}
                  topColor={characterType === 'y' ? '#ffffff' : bodyColor}
                />
              </div>

              {/* 2c. Cổ áo trắng (Nam/Nữ) hoặc cổ áo blouse trắng gọn gàng (Học Y) */}
              {characterType === 'y' ? (
                <VoxelBox
                  toy
                  w={14.5}
                  d={12.5}
                  h={1.8}
                  z={13.8}
                  wallColor="#f8fafc"
                  topColor="#ffffff"
                  frontContent={
                    <div className="w-full h-full flex justify-center bg-[#f8fafc]">
                      <span
                        className="h-full w-[42%]"
                        style={{ backgroundColor: bodyColor }}
                      />
                    </div>
                  }
                />
              ) : (
                <VoxelBox
                  toy
                  w={14.5}
                  d={12.5}
                  h={1.8}
                  z={13.8}
                  wallColor="#f8fafc"
                  topColor="#ffffff"
                />
              )}

              {/* 3. Đầu chibi màu kem với khuôn mặt SVG tối giản theo từng nhân vật */}
              <VoxelBox
                toy
                w={15}
                d={14}
                h={12}
                z={15.6}
                wallColor="#fdecc8"
                topColor="#fef3c7"
                frontContent={
                  <div className="w-full h-full flex items-center justify-center">
                    <svg
                      viewBox="0 0 40 32"
                      className="w-full h-full block"
                      fill="none"
                      aria-hidden="true"
                    >
                      {characterType === 'female' ? (
                        <>
                          <ellipse cx="14" cy="13.5" rx="2.2" ry="3.3" fill="#1E293B" />
                          <ellipse cx="26" cy="13.5" rx="2.2" ry="3.3" fill="#1E293B" />
                          <path d="M10.5 11.4L12.6 12.6" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
                          <path d="M29.5 11.4L27.4 12.6" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
                          <path
                            d="M14.5 21C16.8 24 23.2 24 25.5 21"
                            stroke="#1E293B"
                            strokeWidth="2"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </>
                      ) : characterType === 'y' ? (
                        <>
                          <ellipse cx="14" cy="13.5" rx="2.3" ry="3.3" fill="#1E293B" />
                          <path
                            d="M23.2 14.2C24.6 11.4 27.6 11.4 29 14.2"
                            stroke="#1E293B"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            fill="none"
                          />
                          <path
                            d="M14.5 20.8C17 24.2 23.4 24.2 26 20.2"
                            stroke="#1E293B"
                            strokeWidth="2"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </>
                      ) : (
                        <>
                          <ellipse cx="14" cy="13.5" rx="2.3" ry="3.4" fill="#1E293B" />
                          <ellipse cx="26" cy="13.5" rx="2.3" ry="3.4" fill="#1E293B" />
                          <path
                            d="M14.5 21C16.8 24 23.2 24 25.5 21"
                            stroke="#1E293B"
                            strokeWidth="2"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </>
                      )}
                    </svg>
                  </div>
                }
              />

              {/* 4. Kiểu mũ / tóc đặc trưng cho 3 biến thể */}
              {characterType === 'female' ? (
                <>
                  {/* Mái tóc gọn ôm đỉnh đầu (tóc đen tự động cho nhân vật nữ) in chữ cái đại diện */}
                  <VoxelBox
                    toy
                    w={16.2}
                    d={15}
                    h={3.4}
                    z={27.4}
                    wallColor="#1e293b"
                    topColor="#111827"
                    topContent={
                      <span className="font-display font-black text-[11px] leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)] select-none">
                        {initial}
                      </span>
                    }
                  />
                  {/* Khối tóc gáy ôm gọn phía sau đầu */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate3d(0px, -7.8px, 0px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <VoxelBox
                      toy
                      w={15.2}
                      d={2.6}
                      h={9.2}
                      z={18.8}
                      wallColor="#1e293b"
                      topColor="#111827"
                    />
                  </div>
                  {/* Vòng dây buộc tóc sáng màu tạo điểm nhấn ở gáy */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate3d(0px, -10.2px, 0px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <VoxelBox
                      toy
                      w={5.6}
                      d={2.4}
                      h={3.6}
                      z={23.2}
                      wallColor="#fef08a"
                      topColor="#fef9c3"
                    />
                  </div>
                  {/* Đuôi ngựa (ponytail) nổi rõ phía sau đầu, dễ nhìn ở mọi góc 3D / Isometric / Top-down */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate3d(0px, -13.6px, 0px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <VoxelBox
                      toy
                      w={6.4}
                      d={4.8}
                      h={4.4}
                      z={21.8}
                      wallColor="#1e293b"
                      topColor="#0f172a"
                    />
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate3d(0px, -15.4px, 0px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <VoxelBox
                      toy
                      w={5.2}
                      d={3.8}
                      h={8.5}
                      z={13.5}
                      wallColor="#0f172a"
                      topColor="#1e293b"
                    />
                  </div>
                </>
              ) : characterType === 'y' ? (
                <>
                  {/* Tóc gọn gàng, cân đối nằm chính giữa đỉnh đầu (bỏ mũ nồi lệch) */}
                  <VoxelBox
                    toy
                    w={16}
                    d={15}
                    h={3.4}
                    z={27.4}
                    wallColor="#334155"
                    topColor="#1e293b"
                    topContent={
                      <span className="font-display font-black text-[11px] leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)] select-none">
                        {initial}
                      </span>
                    }
                  />
                  {/* Phần tóc gáy mỏng gọn cân đối */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate3d(0px, -7.6px, 0px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <VoxelBox
                      toy
                      w={15.2}
                      d={2}
                      h={6.5}
                      z={21.2}
                      wallColor="#334155"
                      topColor="#1e293b"
                    />
                  </div>
                </>
              ) : (
                <>
                  {/* Mũ lưỡi trai cùng tông màu người chơi + chữ cái đầu sắc nét trên đỉnh */}
                  <VoxelBox
                    toy
                    w={16}
                    d={15}
                    h={3.2}
                    z={27.6}
                    wallColor={capColor}
                    topColor={capColor}
                    topContent={
                      <span className="font-display font-black text-[11px] leading-none text-white drop-shadow-[0_1px_1px_rgba(15,23,42,0.45)] select-none">
                        {initial}
                      </span>
                    }
                  />
                  {/* Vành mũ lưỡi trai nhô nhẹ ra phía trước */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate3d(0px, 8.8px, 0px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <VoxelBox
                      toy
                      w={14}
                      d={5.5}
                      h={1.5}
                      z={27.6}
                      wallColor={capColor}
                      topColor={capColor}
                    />
                  </div>
                </>
              )}
            </div>
        </div>
      </div>
    </div>
  );
}

// Hiệu ứng tờ đô la có cánh + huy hiệu +$200 bay lên trên ô Bắt Đầu (GO)
function WingedDollarGoEffect({ rotX, rotZ }: { rotX: number; rotZ: number }) {
  const goBounds = getCellBounds(0);

  return (
    <div
      className="go-reward-anchor"
      style={{
        left: `${goBounds.cx}px`,
        top: `${goBounds.cy}px`,
        transform: `translateZ(36px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
      }}
    >
      <div className="go-reward-flight">
        <div className="winged-bill-wrap">
          {/* Sao lấp lánh hai bên */}
          <svg
            className="go-sparkle go-sparkle-left"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2Z" />
          </svg>
          <svg
            className="go-sparkle go-sparkle-right"
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2Z" />
          </svg>

          {/* Cánh trái */}
          <svg
            className="dollar-wing-left"
            width="28"
            height="24"
            viewBox="0 0 32 26"
            fill="none"
          >
            <path
              d="M30 15C24 6 14 2 2 4C5 9 8 11 11 12C6 12 3 13 2 15C6 17 10 17 13 17C9 19 7 21 7 23C14 23 23 21 30 15Z"
              fill="#fffdf7"
              stroke="#1e293b"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M27 16C21 15 16 14 11 12M27 16C21 18 16 19 11 19"
              stroke="#cbd5e1"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>

          {/* Tờ tiền đô la */}
          <svg
            className="dollar-bill-body"
            width="46"
            height="28"
            viewBox="0 0 54 32"
            fill="none"
          >
            <rect
              x="1.5"
              y="1.5"
              width="51"
              height="29"
              rx="4"
              fill="#22c55e"
              stroke="#14532d"
              strokeWidth="2.5"
            />
            <rect
              x="5.5"
              y="5.5"
              width="43"
              height="21"
              rx="2.5"
              fill="#dcfce7"
              stroke="#15803d"
              strokeWidth="1.6"
            />
            <circle cx="9.5" cy="9.5" r="1.5" fill="#15803d" />
            <circle cx="44.5" cy="9.5" r="1.5" fill="#15803d" />
            <circle cx="9.5" cy="22.5" r="1.5" fill="#15803d" />
            <circle cx="44.5" cy="22.5" r="1.5" fill="#15803d" />
            <circle
              cx="27"
              cy="16"
              r="8.5"
              fill="#16a34a"
              stroke="#14532d"
              strokeWidth="1.8"
            />
            <text
              x="27"
              y="20.5"
              textAnchor="middle"
              fill="#fef08a"
              fontSize="14"
              fontWeight="900"
              fontFamily="Baloo 2, Be Vietnam Pro, Arial, sans-serif"
            >
              $
            </text>
          </svg>

          {/* Cánh phải */}
          <svg
            className="dollar-wing-right"
            width="28"
            height="24"
            viewBox="0 0 32 26"
            fill="none"
          >
            <path
              d="M2 15C8 6 18 2 30 4C27 9 24 11 21 12C26 12 29 13 30 15C26 17 22 17 19 17C23 19 25 21 25 23C18 23 9 21 2 15Z"
              fill="#fffdf7"
              stroke="#1e293b"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M5 16C11 15 16 14 21 12M5 16C11 18 16 19 21 19"
              stroke="#cbd5e1"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div className="go-amount-badge">+$200</div>
      </div>
    </div>
  );
}

// Bảng biểu trưng MONOPOLY 3D nổi khối ở trung tâm bàn cờ
function CenterMonopolyLogo3D() {
  const extrusionLayers = [
    { z: 1.4, color: '#94a3b8' },
    { z: 2.6, color: '#aeb9c7' },
    { z: 3.8, color: '#cbd5e1' },
    { z: 5.0, color: '#d7e0ea' },
    { z: 6.2, color: '#e2e8f0' },
    { z: 7.4, color: '#eef2f6' },
  ];

  return (
    <div
      style={{
        position: 'absolute',
        left: '400px',
        top: '400px',
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
      }}
    >
      {/* Bóng đổ mềm nhẹ dưới mép dưới-phải dải băng đỏ lên mặt nỉ xanh */}
      <div
        style={{
          position: 'absolute',
          left: '-205px',
          top: '-38px',
          width: '416px',
          height: '88px',
          borderRadius: '2px',
          background: 'rgba(5, 45, 22, 0.38)',
          filter: 'blur(6px)',
          transform: 'translateZ(0.3px)',
        }}
      />

      {/* Nền bảng đỏ phẳng sát mặt nỉ xanh (không đùn nổi 3D) */}
      <div
        style={{
          position: 'absolute',
          left: '-208px',
          top: '-44px',
          width: '416px',
          height: '88px',
          boxSizing: 'border-box',
          border: '3.5px solid #fef08a',
          boxShadow: 'inset 0 0 0 2px rgba(153, 27, 27, 0.85)',
          background: '#dc2626',
          transform: 'translateZ(0.6px)',
        }}
      />

      {/* Lớp 3a: Bóng đổ dài có hướng xa (tông đỏ rượu vang thẫm, hướng trên-trái → dưới-phải) */}
      <span
        className="monopoly-3d-word"
        style={{
          color: 'rgba(60, 0, 0, 0.3)',
          filter: 'blur(12px)',
          transform: 'translate(calc(-50% + 8px), calc(-50% + 10px)) translateZ(0.7px)',
        }}
      >
        MONOPOLY
      </span>

      {/* Lớp 3b: Bóng đổ dài có hướng gần */}
      <span
        className="monopoly-3d-word"
        style={{
          color: 'rgba(95, 8, 8, 0.55)',
          filter: 'blur(6px)',
          transform: 'translate(calc(-50% + 4px), calc(-50% + 5px)) translateZ(0.8px)',
        }}
      >
        MONOPOLY
      </span>

      {/* Lớp 2: Bóng tiếp xúc sắc nét sát chân khối chữ 3D */}
      <span
        className="monopoly-3d-word"
        style={{
          color: 'rgba(55, 5, 5, 0.78)',
          filter: 'blur(1.5px)',
          transform: 'translate(calc(-50% + 1.5px), calc(-50% + 2px)) translateZ(0.95px)',
        }}
      >
        MONOPOLY
      </span>

      {/* Lớp 1: Các lớp đùn chiều cao thân chữ 3D chuyển sắc #94A3B8 → #CBD5E1 → #E2E8F0 */}
      {extrusionLayers.map((layer) => (
        <span
          key={layer.z}
          className="monopoly-3d-word"
          style={{
            color: layer.color,
            WebkitTextStroke: `1.2px ${layer.color}`,
            paintOrder: 'stroke fill',
            transform: `translate(-50%, -50%) translateZ(${layer.z}px)`,
          }}
        >
          MONOPOLY
        </span>
      ))}

      {/* Mặt chữ MONOPOLY trắng sáng sắc nét trên đỉnh khối nổi */}
      <span
        className="monopoly-3d-word"
        style={{
          color: '#ffffff',
          WebkitTextStroke: '0.8px rgba(148, 163, 184, 0.25)',
          paintOrder: 'stroke fill',
          transform: 'translate(-50%, -50%) translateZ(8.8px)',
        }}
      >
        MONOPOLY
      </span>

      {/* Dòng phụ EDITION VIỆT NAM đồng bộ hướng sáng trên-trái → dưới-phải */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: '62px',
          transform: 'translate(-50%, -50%) translateZ(1.2px)',
          fontFamily: 'var(--font-display), "Baloo 2", sans-serif',
          fontSize: '12px',
          fontWeight: 800,
          letterSpacing: '0.32em',
          color: '#fef08a',
          whiteSpace: 'nowrap',
          textShadow: '1.5px 2px 3px rgba(5, 45, 22, 0.65)',
        }}
      >
        EDITION VIỆT NAM
      </div>
    </div>
  );
}

// Xấp thẻ Khí Vận / Cơ Hội 3D dày lên như một xấp giấy nhiều lá
function CardDeck3D({
  x,
  y,
  angle,
  label,
  symbol,
  accentColor,
  bgTint,
  badgeBg,
}: {
  x: number;
  y: number;
  angle: number;
  label: string;
  symbol: string;
  accentColor: string;
  bgTint: string;
  badgeBg: string;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: `${x}px`,
        top: `${y}px`,
        transform: `rotateZ(${angle}deg)`,
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
      }}
    >
      {/* Bóng đổ của xấp thẻ trên mặt bàn */}
      <div
        style={{
          position: 'absolute',
          left: '-66px',
          top: '-38px',
          width: '136px',
          height: '84px',
          borderRadius: '10px',
          background: 'rgba(5, 46, 22, 0.48)',
          filter: 'blur(3.5px)',
          transform: 'translateZ(0.4px)',
        }}
      />

      {/* Xấp lá bài xếp chồng dày 14px, bo góc và viền đồng bộ với tấm thẻ trên cùng */}
      {Array.from({ length: 7 }).map((_, idx) => {
        const layerZ = 1 + idx * 2;
        const isEdgeBand = idx % 2 === 0;
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: '-66px',
              top: '-40px',
              width: '132px',
              height: '80px',
              borderRadius: '8px',
              backgroundColor: isEdgeBand ? '#fffdf7' : '#e7e2d5',
              border: `2px solid ${accentColor}`,
              transform: `translateZ(${layerZ}px)`,
              boxSizing: 'border-box',
              pointerEvents: 'none',
            }}
          />
        );
      })}

      {/* Lá bài trên cùng hơi lệch nhẹ 1.2° tạo cảm giác xấp giấy thật */}
      <div
        style={{
          position: 'absolute',
          left: '-66px',
          top: '-40px',
          width: '132px',
          height: '80px',
          borderRadius: '8px',
          backgroundColor: bgTint,
          border: `2.5px solid ${accentColor}`,
          boxShadow: 'inset 0 0 0 3px rgba(255, 255, 255, 0.55)',
          transform: 'translateZ(15px) rotateZ(1.2deg)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '3px',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '4px',
            borderRadius: '5px',
            border: `1.5px dashed ${accentColor}`,
            opacity: 0.45,
          }}
        />
        <div
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            backgroundColor: badgeBg,
            border: '2px solid #0f172a',
            boxShadow: '0 2px 0 #0f172a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-display), "Baloo 2", sans-serif',
            fontSize: '20px',
            fontWeight: 900,
            lineHeight: 1,
            color: '#0f172a',
          }}
        >
          {symbol}
        </div>
        <span
          style={{
            fontFamily: 'var(--font-display), "Baloo 2", sans-serif',
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '0.08em',
            color: '#0f172a',
            textTransform: 'uppercase',
            lineHeight: 1.1,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

// Cột ánh sáng 3D chiếu thẳng từ mặt đất lên trục +Z khi hover vào tài sản ở cột phải
function CellLightBeam3D({ position }: { position: number }) {
  const b = getCellBounds(position);
  return (
    <div
      className="cell-light-beam"
      style={
        {
          left: `${b.x}px`,
          top: `${b.y}px`,
          width: `${b.w}px`,
          height: `${b.h}px`,
          '--bw': `${b.w}px`,
          '--bh': `${b.h}px`,
        } as React.CSSProperties
      }
    >
      <div className="cell-beam-floor" />
      <div className="cell-beam-wall cell-beam-wall-south" />
      <div className="cell-beam-wall cell-beam-wall-north" />
      <div className="cell-beam-wall cell-beam-wall-west" />
      <div className="cell-beam-wall cell-beam-wall-east" />
      <div className="cell-beam-ring" />
      <div className="cell-beam-ring cell-beam-ring-delay" />
    </div>
  );
}

// Mô hình xe buýt / xe khách mini 3D tại các Bến xe — không che tên bến xe trên mặt ô
function OwnerCar3D({
  bodyColor,
  isMortgaged,
}: {
  bodyColor: string;
  isMortgaged: boolean;
}) {
  const body = isMortgaged ? '#94a3b8' : bodyColor;
  const roof = isMortgaged ? '#cbd5e1' : '#f8fafc';
  const glassGradient =
    'linear-gradient(135deg, rgba(255,255,255,0.68) 0%, rgba(186,230,253,0.92) 38%, rgba(125,211,252,0.85) 100%)';

  const wheels: Array<{ x: number; y: number }> = [
    { x: -7.5, y: -6.1 },
    { x: 7.5, y: -6.1 },
    { x: -7.5, y: 6.1 },
    { x: 7.5, y: 6.1 },
  ];

  const sideStripe = (
    <div className="w-full h-full flex items-center">
      <div className="w-full h-[1.8px] bg-white/75" />
    </div>
  );

  const sideWindows = (
    <div className="w-full h-full flex items-center justify-evenly px-[2px] gap-[1.5px]">
      {[0, 1, 2].map((wIdx) => (
        <div
          key={wIdx}
          style={{
            flex: 1,
            height: '72%',
            borderRadius: '1px',
            background: glassGradient,
            border: '0.5px solid rgba(15, 23, 42, 0.25)',
          }}
        />
      ))}
    </div>
  );

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: '-41px',
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Bóng tiếp xúc sát gầm */}
      <div
        className="piece-ground-shadow"
        style={{
          width: '30px',
          height: '15px',
          background: 'rgba(15, 23, 42, 0.34)',
        }}
      />

      {/* Cản gầm xám đậm */}
      <VoxelBox
        toy
        w={26}
        d={12}
        h={1.8}
        z={1.8}
        wallColor="#334155"
        topColor="#475569"
      />

      {/* 4 bánh xe bo tròn kèm mâm bạc ở giữa */}
      {wheels.map((wh, idx) => (
        <div
          key={idx}
          style={{
            position: 'absolute',
            left: `${wh.x}px`,
            top: `${wh.y}px`,
            width: '6px',
            height: '6px',
            marginLeft: '-3px',
            marginTop: '-3px',
            borderRadius: '9999px',
            backgroundColor: '#1e293b',
            border: '0.6px solid rgba(255, 255, 255, 0.14)',
            transform: 'translateZ(2.8px) rotateX(90deg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              width: '2.4px',
              height: '2.4px',
              borderRadius: '9999px',
              backgroundColor: '#cbd5e1',
              display: 'block',
            }}
          />
        </div>
      ))}

      {/* Thân dưới xe có dải sọc ngang + đèn pha vàng phía trước + đèn hậu đỏ phía sau */}
      <VoxelBox
        toy
        w={25}
        d={11.5}
        h={5.2}
        z={3.4}
        wallColor={body}
        topColor={body}
        frontContent={sideStripe}
        backContent={sideStripe}
        rightContent={
          <div className="w-full h-full flex items-center justify-between px-[1.5px]">
            <span className="w-[2.4px] h-[2.4px] rounded-[1px] bg-amber-300 shadow-[0_0_2px_rgba(253,224,71,0.85)]" />
            <span className="w-[2.4px] h-[2.4px] rounded-[1px] bg-amber-300 shadow-[0_0_2px_rgba(253,224,71,0.85)]" />
          </div>
        }
        leftContent={
          <div className="w-full h-full flex items-center justify-between px-[1.5px]">
            <span className="w-[2.4px] h-[2.2px] rounded-[1px] bg-red-500" />
            <span className="w-[2.4px] h-[2.2px] rounded-[1px] bg-red-500" />
          </div>
        }
      />

      {/* Khoang kính tầng trên có phản chiếu sáng chéo + nóc sáng */}
      <VoxelBox
        toy
        w={24}
        d={11}
        h={4.6}
        z={8.6}
        wallColor={body}
        topColor={roof}
        frontContent={sideWindows}
        backContent={sideWindows}
        rightContent={
          <div
            style={{
              width: '82%',
              height: '72%',
              margin: 'auto',
              marginTop: '14%',
              borderRadius: '1px',
              background: glassGradient,
              border: '0.5px solid rgba(15, 23, 42, 0.25)',
            }}
          />
        }
        leftContent={
          <div
            style={{
              width: '76%',
              height: '66%',
              margin: 'auto',
              marginTop: '16%',
              borderRadius: '1px',
              background: glassGradient,
              border: '0.5px solid rgba(15, 23, 42, 0.25)',
            }}
          />
        }
      />

      {/* Khối máy lạnh / giá nóc trên mái xe */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          transform: 'translate3d(-1px, 0px, 0px)',
          transformStyle: 'preserve-3d',
        }}
      >
        <VoxelBox
          toy
          w={9}
          d={6}
          h={2}
          z={13.2}
          wallColor="#e2e8f0"
          topColor="#f8fafc"
        />
      </div>
    </div>
  );
}

// Cột cờ mini 3D đánh dấu chủ sở hữu đặt giữa dải trên cùng (vị trí sẽ xây nhà sau này)
function OwnerTerritoryMarker3D({
  position,
  bodyColor,
  initial,
  isMortgaged,
  rotZ,
}: {
  position: number;
  bodyColor: string;
  initial: string;
  isMortgaged: boolean;
  rotZ: number;
}) {
  const bounds = getCellBounds(position);
  const flagColor = isMortgaged ? '#94a3b8' : bodyColor;
  const isRailroadCell = position % 10 === 5;

  if (isRailroadCell) {
    return (
      <div
        style={{
          position: 'absolute',
          left: `${bounds.cx}px`,
          top: `${bounds.cy}px`,
          transform: `rotateZ(${bounds.angle}deg)`,
          transformStyle: 'preserve-3d',
          pointerEvents: 'none',
          opacity: isMortgaged ? 0.58 : 1,
        }}
      >
        <OwnerCar3D bodyColor={bodyColor} isMortgaged={isMortgaged} />
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: `${bounds.cx}px`,
        top: `${bounds.cy}px`,
        transform: `rotateZ(${bounds.angle}deg)`,
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
        opacity: isMortgaged ? 0.58 : 1,
      }}
    >
      {/* Cột cờ mini 3D đặt giữa dải trên cùng (vị trí xây nhà sau này) */}
      <div
        className="owner-flag-anchor"
        style={{
          left: '0px',
          top: '-39px',
          transform: `rotateZ(${-bounds.angle - rotZ}deg)`,
        }}
      >
        {/* Bóng chân cột cờ */}
        <div
          className="piece-ground-shadow"
          style={{ width: '9px', height: '7px', left: '0px', top: '0px' }}
        />

        {/* Đế cột cờ nằm sát mặt đất */}
        <div
          style={{
            position: 'absolute',
            left: '-3px',
            top: '-3px',
            width: '6px',
            height: '6px',
            borderRadius: '9999px',
            backgroundColor: '#1e293b',
            transform: 'translateZ(1.3px)',
          }}
        />

        {/* Thân cột cờ + lá cờ dựng thẳng đứng dọc trục +Z */}
        <div
          className="owner-flag-upright"
          style={{
            top: '-27px',
            width: '18px',
            height: '27px',
            transform: 'translateZ(1.3px) rotateX(-90deg)',
          }}
        >
          {/* Cột cờ viền mực */}
          <div
            style={{
              position: 'absolute',
              left: '-1px',
              bottom: '0px',
              width: '2.5px',
              height: '26px',
              backgroundColor: '#1e293b',
              borderRadius: '2px',
            }}
          />
          {/* Chóp tròn đầu cột cờ */}
          <div
            style={{
              position: 'absolute',
              left: '-2.2px',
              top: '0px',
              width: '5px',
              height: '5px',
              borderRadius: '9999px',
              backgroundColor: isMortgaged ? '#cbd5e1' : '#facc15',
              border: '1px solid #1e293b',
            }}
          />
          {/* Lá cờ mang màu chủ sở hữu + chữ cái đầu */}
          <div
            style={{
              position: 'absolute',
              left: '1px',
              top: '2px',
              minWidth: '15px',
              height: '13px',
              padding: '0 3px',
              backgroundColor: flagColor,
              border: '1.5px solid #1e293b',
              borderRadius: '2px 4px 4px 2px',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '8px',
              fontWeight: 900,
              lineHeight: 1,
              textShadow: '0 1px 0 rgba(15,23,42,0.55)',
              fontFamily: 'var(--font-display), "Baloo 2", sans-serif',
            }}
          >
            {initial}
          </div>
        </div>
      </div>
    </div>
  );
}

export const Board3DPiecesLayer: React.FC<Board3DPiecesLayerProps> = ({
  players,
  currentTurnId,
  rotX = 46,
  rotZ = 0,
  pendingDicePlayerId = null,
  highlightedPosition = null,
  speechBubbles = {},
  talismans = [],
  talismanBursts = {},
  projectiles = [],
  impacts = [],
  pawnHits = {},
  isSelectingTalismanTile = false,
  isSelectingThrowTarget = false,
  currentPlayerId,
  onPawnTargetClick,
  onProjectileArrive,
  onCellHover,
  onCellClick,
}) => {
  const activePlayers = players.filter((p) => p.role !== 'SPECTATOR');
  const cellPointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const [visualPositions, setVisualPositions] = useState<Record<string, number>>({});
  const [hopTicks, setHopTicks] = useState<Record<string, number>>({});
  const [facingAngles, setFacingAngles] = useState<Record<string, number>>({});
  const [goEffects, setGoEffects] = useState<Array<{ id: string }>>([]);
  const movingPlayersRef = useRef<Set<string>>(new Set());
  const moveQueuesRef = useRef<Record<string, any[]>>({});
  const playersRef = useRef<any[]>(players);
  const pendingDicePlayerIdRef = useRef<string | null>(pendingDicePlayerId);
  const visualPositionsRef = useRef<Record<string, number>>({});
  const facingAnglesRef = useRef<Record<string, number>>({});
  const effectTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    pendingDicePlayerIdRef.current = pendingDicePlayerId;
  }, [pendingDicePlayerId]);

  useEffect(() => {
    return () => {
      effectTimersRef.current.forEach((timer) => clearTimeout(timer));
      effectTimersRef.current = [];
    };
  }, []);

  const spawnGoEffect = (pid?: string, didPassGo?: boolean) => {
    const id = `${Date.now()}-${Math.random()}`;
    setGoEffects((prev) => [...prev, { id }]);
    if (didPassGo) {
      soundManager.playGoCoinTing();
    }
    if (pid && didPassGo) {
      window.dispatchEvent(
        new CustomEvent('playerSteppedOnGo', { detail: { playerId: pid } }),
      );
    }
    const timer = setTimeout(() => {
      setGoEffects((prev) => prev.filter((item) => item.id !== id));
    }, 2100);
    effectTimersRef.current.push(timer);
  };

  useEffect(() => {
    visualPositionsRef.current = visualPositions;
  }, [visualPositions]);

  useEffect(() => {
    facingAnglesRef.current = facingAngles;
  }, [facingAngles]);

  // Đồng bộ vị trí ban đầu / khi F5 / khi có người mới vào
  // Không ghi đè nếu nhân vật đang chạy animation, đang có hàng đợi, hoặc đang mở Dice3DModal
  useEffect(() => {
    const active = players.filter((p) => p.role !== 'SPECTATOR');
    setVisualPositions((prev) => {
      const next = { ...prev };
      active.forEach((p) => {
        const hasQueue = (moveQueuesRef.current[p.id]?.length ?? 0) > 0;
        if (
          !movingPlayersRef.current.has(p.id) &&
          !hasQueue &&
          p.id !== pendingDicePlayerId
        ) {
          next[p.id] = p.position ?? 0;
        }
      });
      return next;
    });
    setFacingAngles((prev) => {
      const next = { ...prev };
      active.forEach((p) => {
        if (next[p.id] === undefined) {
          next[p.id] = getDefaultFacing(p.position ?? 0);
        }
      });
      return next;
    });
  }, [players, pendingDicePlayerId]);

  // Khi người chơi quay lại tab sau khi ở nền, đồng bộ lại vị trí từ players nếu không có animation đang chạy
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) return;
      const active = playersRef.current.filter((p) => p.role !== 'SPECTATOR');
      setVisualPositions((prev) => {
        const next = { ...prev };
        active.forEach((p) => {
          const hasQueue = (moveQueuesRef.current[p.id]?.length ?? 0) > 0;
          if (
            !movingPlayersRef.current.has(p.id) &&
            !hasQueue &&
            p.id !== pendingDicePlayerIdRef.current
          ) {
            next[p.id] = p.position ?? 0;
          }
        });
        return next;
      });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Lắng nghe startPlayerMove theo hàng đợi riêng từng playerId để không bao giờ chạy song song đè nhau
  useEffect(() => {
    const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

    const buildSteps = (from: number, to: number, back = false) => {
      const steps: number[] = [];
      if (back) {
        let count = from - to;
        if (count < 0) count += 40;
        for (let i = 1; i <= count; i++) {
          steps.push((((from - i) % 40) + 40) % 40);
        }
      } else {
        let count = to - from;
        if (count < 0) count += 40;
        for (let i = 1; i <= count; i++) {
          steps.push((from + i) % 40);
        }
      }
      return steps;
    };

    const runSingleMove = async (pid: string, data: any) => {
      const fromPos =
        typeof data.fromPosition === 'number'
          ? data.fromPosition
          : (visualPositionsRef.current[pid] ?? 0);
      if (visualPositionsRef.current[pid] !== fromPos) {
        visualPositionsRef.current[pid] = fromPos;
        setVisualPositions((prev) => ({ ...prev, [pid]: fromPos }));
      }
      const isCardMove = Boolean(data.isCardEffect);
      // Chỉ kích hoạt nhảy vào tù / đi lùi theo thẻ khi người chơi ĐÃ xác nhận thẻ (isCardEffect === true),
      // tránh nhảy nhầm vào ô 10 ngay ở lượt đổ xúc xắc vừa đáp lên ô Cơ Hội / Khí Vận.
      const isGoToJail =
        Boolean(data.isGoToJail) ||
        (!isCardMove && data.landedCell?.type === 'GO_TO_JAIL') ||
        (isCardMove &&
          (data.chanceCard?.action === 'GO_TO_JAIL' ||
            data.communityChestCard?.action === 'GO_TO_JAIL'));
      const isMoveBack =
        Boolean(data.isMoveBack) ||
        (isCardMove &&
          ((data.chanceCard?.action === 'MOVE_BY' && data.chanceCard.value < 0) ||
            (data.communityChestCard?.action === 'MOVE_BY' && data.communityChestCard.value < 0)));

      // Nếu tab đang ẩn hoặc được yêu cầu skipAnimation, nhảy thẳng sang vị trí đích
      if (data.skipAnimation || (typeof document !== 'undefined' && document.hidden)) {
        const finalPos = isGoToJail ? 10 : (data.newPosition ?? fromPos);
        const nextAngle = getDefaultFacing(finalPos);
        visualPositionsRef.current[pid] = finalPos;
        facingAnglesRef.current[pid] = nextAngle;
        setVisualPositions((prev) => ({ ...prev, [pid]: finalPos }));
        setFacingAngles((prev) => ({ ...prev, [pid]: nextAngle }));
        if (!data.skipDoneEvent) {
          window.dispatchEvent(new CustomEvent('playerAnimationDone', { detail: { playerId: pid } }));
        }
        return;
      }

      let goEffectTriggered = false;
      const maybeTriggerGoEffect = (pos: number, movingBack: boolean) => {
        if (
          !goEffectTriggered &&
          !isGoToJail &&
          !movingBack &&
          pos === 0 &&
          data.passedGo === true
        ) {
          goEffectTriggered = true;
          spawnGoEffect(pid, true);
        }
      };

      const stepTo = async (
        pos: number,
        delay = 250,
        movingBack = false,
        stepIndex = 0,
        isLanding = false,
      ) => {
        const prevPos = visualPositionsRef.current[pid] ?? 0;
        const targetAngle = getDirectionAngle(prevPos, pos);

        if (targetAngle !== null) {
          const prevAngle = facingAnglesRef.current[pid] ?? getDefaultFacing(prevPos);
          const nextAngle = getShortestRotation(prevAngle, targetAngle);
          facingAnglesRef.current[pid] = nextAngle;
          setFacingAngles((prev) => ({ ...prev, [pid]: nextAngle }));
        }

        visualPositionsRef.current[pid] = pos;
        setVisualPositions((prev) => ({ ...prev, [pid]: pos }));
        setHopTicks((prev) => ({ ...prev, [pid]: (prev[pid] || 0) + 1 }));
        soundManager.playPawnHop(stepIndex, isLanding);
        maybeTriggerGoEffect(pos, movingBack);
        await sleep(delay);
      };

      if (isGoToJail) {
        let stepCounter = 0;
        if (!data.isCardEffect && data.landedCell?.type === 'GO_TO_JAIL') {
          const pathTo30 = buildSteps(fromPos, 30);
          for (const pos of pathTo30) {
            await stepTo(pos, 250, false, stepCounter++, false);
          }
        }
        // Nhảy thẳng về ô 10 (Tù)
        await stepTo(10, 340, false, stepCounter, true);
      } else {
        const naturalPos = data.naturalPosition ?? data.newPosition;
        const finalPos = data.newPosition;
        const moveBack1 = Boolean(data.isCardEffect) && isMoveBack;

        const path1 = buildSteps(fromPos, naturalPos, moveBack1);
        const path2 =
          naturalPos !== finalPos
            ? buildSteps(naturalPos, finalPos, isMoveBack)
            : [];
        const totalSteps = path1.length + path2.length;
        let stepCounter = 0;

        for (const pos of path1) {
          const isLanding = stepCounter === totalSteps - 1;
          await stepTo(pos, isLanding ? 300 : 250, moveBack1, stepCounter++, isLanding);
        }

        for (const pos of path2) {
          const isLanding = stepCounter === totalSteps - 1;
          await stepTo(pos, isLanding ? 300 : 250, isMoveBack, stepCounter++, isLanding);
        }
      }

      if (!goEffectTriggered && !isGoToJail && !isMoveBack && data.passedGo) {
        goEffectTriggered = true;
        spawnGoEffect(pid, true);
      }

      if (!data.skipDoneEvent) {
        window.dispatchEvent(new CustomEvent('playerAnimationDone', { detail: { playerId: pid } }));
      }
    };

    const processQueue = async (pid: string) => {
      if (movingPlayersRef.current.has(pid)) return;
      movingPlayersRef.current.add(pid);

      try {
        while ((moveQueuesRef.current[pid]?.length ?? 0) > 0) {
          const nextMove = moveQueuesRef.current[pid].shift();
          if (nextMove) {
            await runSingleMove(pid, nextMove);
          }
        }
      } finally {
        movingPlayersRef.current.delete(pid);
      }
    };

    const handleStartMove = (event: Event) => {
      const data = (event as CustomEvent).detail;
      if (!data?.playerId) return;

      const pid: string = data.playerId;
      if (!moveQueuesRef.current[pid]) {
        moveQueuesRef.current[pid] = [];
      }
      moveQueuesRef.current[pid].push(data);
      void processQueue(pid);
    };

    window.addEventListener('startPlayerMove', handleStartMove);
    return () => window.removeEventListener('startPlayerMove', handleStartMove);
  }, []);

  // Gom toàn bộ các ô đang thuộc sở hữu của người chơi (chưa phá sản) để cắm cờ & dải màu chủ quyền
  const ownedProperties: Array<{
    position: number;
    bodyColor: string;
    initial: string;
    isMortgaged: boolean;
  }> = [];

  // Gom toàn bộ các ô đang có nhà hoặc khách sạn kèm màu của chủ sở hữu
  const builtProperties: Array<{
    position: number;
    houses: number;
    hotels: number;
    bodyColor: string;
    capColor: string;
  }> = [];

  activePlayers.forEach((p, index) => {
    const palette = PAWN_PALETTE[index % PAWN_PALETTE.length];
    const initial = (p.user?.username?.charAt(0) || `${index + 1}`).toUpperCase();
    (p.properties || []).forEach((prop: any) => {
      const hasBuildings = (prop.houses || 0) > 0 || (prop.hotels || 0) > 0;
      if (!p.isBankrupt && !hasBuildings) {
        ownedProperties.push({
          position: prop.position,
          bodyColor: palette.body,
          initial,
          isMortgaged: Boolean(prop.isMortgaged),
        });
      }
      if (hasBuildings) {
        builtProperties.push({
          position: prop.position,
          houses: prop.houses || 0,
          hotels: prop.hotels || 0,
          bodyColor: palette.body,
          capColor: palette.cap,
        });
      }
    });
  });

  // Bản đồ tọa độ (x, y) trực tiếp của từng quân cờ để vẽ đường đạn bay & hiệu ứng trúng đòn chính xác
  const pawnCoordsMap: Record<string, { x: number; y: number }> = {};
  activePlayers.forEach((player, index) => {
    const pos = visualPositions[player.id] ?? player.position ?? 0;
    const bounds = getCellBounds(pos);
    const offset = getTokenOffset(index);
    pawnCoordsMap[player.id] = {
      x: bounds.cx + offset.x,
      y: bounds.cy + offset.y,
    };
  });

  return (
    <div className="diorama-pieces-layer">
      {/* 0. Lớp vùng tương tác 40 ô (Hover + Click, không cản trở kéo xoay bàn cờ) */}
      {(onCellHover || onCellClick) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: 'translateZ(0.8px)',
            pointerEvents: 'none',
          }}
        >
          {Array.from({ length: 40 }).map((_, pos) => {
            const b = getCellBounds(pos);
            return (
              <div
                key={`hitbox-${pos}`}
                className={`pointer-events-auto cursor-pointer transition-colors ${
                  isSelectingTalismanTile
                    ? 'hover:bg-amber-400/35 hover:ring-2 hover:ring-inset hover:ring-red-600/80'
                    : 'hover:bg-amber-300/20'
                }`}
                style={{
                  position: 'absolute',
                  left: `${b.x}px`,
                  top: `${b.y}px`,
                  width: `${b.w}px`,
                  height: `${b.h}px`,
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    onCellHover?.(pos, e.clientX, e.clientY);
                  }
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === 'mouse') {
                    onCellHover?.(pos, e.clientX, e.clientY);
                  }
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    onCellHover?.(null, 0, 0);
                  }
                }}
                onPointerDown={(e) => {
                  cellPointerDownRef.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerUp={(e) => {
                  const down = cellPointerDownRef.current;
                  cellPointerDownRef.current = null;
                  if (!down) return;
                  const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
                  if (dist < 8) {
                    onCellClick?.(pos);
                  }
                }}
              />
            );
          })}
        </div>
      )}

      {/* 0.25. Bảng MONOPOLY nổi khối 3D & 2 xấp thẻ giấy Khí Vận / Cơ Hội ở trung tâm */}
      <CenterMonopolyLogo3D />
      <CardDeck3D
        x={215}
        y={225}
        angle={-45}
        label="KHÍ VẬN"
        symbol="★"
        accentColor="#0ea5e9"
        bgTint="#e0f2fe"
        badgeBg="#7dd3fc"
      />
      <CardDeck3D
        x={585}
        y={575}
        angle={-45}
        label="CƠ HỘI"
        symbol="?"
        accentColor="#f59e0b"
        bgTint="#fef3c7"
        badgeBg="#fcd34d"
      />

      {/* 0.5. Lớp dải màu chủ quyền & cột cờ mini 3D cho mọi ô đất/ga/công ty đã mua */}
      {ownedProperties.map((prop) => (
        <OwnerTerritoryMarker3D
          key={`owner-marker-${prop.position}`}
          position={prop.position}
          bodyColor={prop.bodyColor}
          initial={prop.initial}
          isMortgaged={prop.isMortgaged}
          rotZ={rotZ}
        />
      ))}

      {/* 0.6. Lớp Xấp bùa 3D nhóm theo từng ô đất (tối đa 3 thẻ xòe đại diện / ô) */}
      {(() => {
        if (talismans.length === 0) return null;
        const grouped = new Map<number, TalismanPlacedPayload[]>();
        for (const t of talismans) {
          const bucket = grouped.get(t.tilePosition);
          if (bucket) {
            bucket.push(t);
          } else {
            grouped.set(t.tilePosition, [t]);
          }
        }
        return Array.from(grouped.entries()).map(([tilePos, tileStamps]) => {
          const b = getCellBounds(tilePos);
          return (
            <TalismanStack3D
              key={`talisman-stack-${tilePos}`}
              talismans={tileStamps}
              cx={b.cx}
              cy={b.cy}
              burstTick={talismanBursts[tilePos] || 0}
            />
          );
        });
      })()}

      {/* 0.75. Cột ánh sáng 3D chiếu lên từ ô đất khi hover vào danh sách Tài sản của bạn */}
      {highlightedPosition !== null && highlightedPosition !== undefined && (
        <CellLightBeam3D position={highlightedPosition} />
      )}

      {/* 1. Lớp Nhà 3D & Khách sạn 3D */}
      {builtProperties.map((prop) => {
        const bounds = getCellBounds(prop.position);
        const houseCount = Math.min(4, prop.houses);
        const spacing = 15;
        const startX = -((houseCount - 1) * spacing) / 2;

        return (
          <div
            key={`prop-${prop.position}`}
            style={{
              position: 'absolute',
              left: `${bounds.cx}px`,
              top: `${bounds.cy}px`,
              transform: `rotateZ(${bounds.angle}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {prop.hotels > 0 ? (
              <Hotel3D wallColor={prop.bodyColor} topColor={prop.capColor} />
            ) : (
              Array.from({ length: houseCount }).map((_, idx) => (
                <House3D
                  key={idx}
                  offsetX={startX + idx * spacing}
                  roofColor={prop.bodyColor}
                  roofDarkColor={prop.capColor}
                />
              ))
            )}
          </div>
        );
      })}

      {/* 2. Lớp Nhân vật 3D của người chơi */}
      {activePlayers.map((player, index) => {
        const pos = visualPositions[player.id] ?? player.position ?? 0;
        const coords = pawnCoordsMap[player.id] ?? { x: 400, y: 400 };
        const palette = PAWN_PALETTE[index % PAWN_PALETTE.length];
        const initial = (player.user?.username?.charAt(0) || `${index + 1}`).toUpperCase();
        const isOpponentTargetable =
          Boolean(isSelectingThrowTarget) &&
          player.id !== currentPlayerId &&
          !player.isBankrupt;

        const charType: CharacterType =
          player.characterType === 'female' || player.characterType === 'y'
            ? player.characterType
            : 'male';

        return (
          <PlayerCharacter3D
            key={player.id}
            x={coords.x}
            y={coords.y}
            bodyColor={palette.body}
            capColor={palette.cap}
            initial={initial}
            username={player.user?.username}
            characterType={charType}
            isCurrentTurn={player.id === currentTurnId}
            isBankrupt={!!player.isBankrupt}
            hopTick={hopTicks[player.id] || 0}
            facingAngle={facingAngles[player.id] ?? getDefaultFacing(pos)}
            rotX={rotX}
            rotZ={rotZ}
            speechBubble={speechBubbles[player.id] ?? null}
            pawnHit={pawnHits[player.id] ?? null}
            isTargetable={isOpponentTargetable}
            onTargetClick={() => onPawnTargetClick?.(player.id)}
          />
        );
      })}

      {/* 2.5. Lớp Vật phẩm ném bay vòng cung 3D & hiệu ứng trúng đòn */}
      {projectiles.map((flight) => {
        const from = pawnCoordsMap[flight.fromPlayerId] ?? { x: 400, y: 400 };
        const to = pawnCoordsMap[flight.targetPlayerId] ?? { x: 400, y: 400 };
        return (
          <Projectile3D
            key={flight.id}
            flight={flight}
            fromX={from.x}
            fromY={from.y}
            toX={to.x}
            toY={to.y}
            rotX={rotX}
            rotZ={rotZ}
            onArrive={(arrived) => onProjectileArrive?.(arrived)}
          />
        );
      })}

      {impacts.map((imp) => {
        const coords = pawnCoordsMap[imp.targetPlayerId];
        if (!coords) return null;
        return (
          <ImpactEffect3D
            key={imp.id}
            impact={imp}
            x={coords.x}
            y={coords.y}
            rotX={rotX}
            rotZ={rotZ}
          />
        );
      })}

      {/* 3. Hiệu ứng +$200 & tờ đô la có cánh khi đi đến / đi ngang ô GO */}
      {goEffects.map((fx) => (
        <WingedDollarGoEffect key={fx.id} rotX={rotX} rotZ={rotZ} />
      ))}
    </div>
  );
};

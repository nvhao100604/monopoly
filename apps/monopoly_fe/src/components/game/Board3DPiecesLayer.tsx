'use client';

import React, { useEffect, useRef, useState } from 'react';

interface Board3DPiecesLayerProps {
  players: any[];
  currentTurnId: string | null;
  rotX?: number;
  rotZ?: number;
  pendingDicePlayerId?: string | null;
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
  topContent,
  frontContent,
}: {
  w: number;
  d: number;
  h: number;
  z?: number;
  wallColor: string;
  topColor: string;
  wallClassName?: string;
  topContent?: React.ReactNode;
  frontContent?: React.ReactNode;
}) {
  const style = {
    '--w': `${w}px`,
    '--d': `${d}px`,
    '--h': `${h}px`,
    transform: `translateZ(${z}px)`,
  } as React.CSSProperties;

  return (
    <div className="voxel-box" style={style}>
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
        className={`voxel-face voxel-north ${wallClassName}`}
        style={{ backgroundColor: wallColor }}
      />
      <div
        className={`voxel-face voxel-east ${wallClassName}`}
        style={{ backgroundColor: wallColor }}
      />
      <div
        className={`voxel-face voxel-west ${wallClassName}`}
        style={{ backgroundColor: wallColor }}
      />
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

// Nhân vật 3D (đế + thân áo màu + đầu chibi + chữ cái đầu trên đỉnh mũ)
function PlayerCharacter3D({
  x,
  y,
  bodyColor,
  capColor,
  initial,
  isCurrentTurn,
  isBankrupt,
  hopTick,
  facingAngle,
}: {
  x: number;
  y: number;
  bodyColor: string;
  capColor: string;
  initial: string;
  isCurrentTurn: boolean;
  isBankrupt: boolean;
  hopTick: number;
  facingAngle: number;
}) {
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
      {/* Vòng sáng chân đế cho người đang tới lượt */}
      {isCurrentTurn && !isBankrupt && <div className="active-turn-ring" />}

      {/* Bóng đổ trên mặt bàn */}
      <div className="piece-ground-shadow" style={{ width: '24px', height: '24px' }} />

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
          {/* 1. Chân đế gỗ tối màu */}
          <VoxelBox w={20} d={20} h={4} z={0} wallColor="#334155" topColor="#475569" />

          {/* 2. Thân áo theo màu người chơi */}
          <VoxelBox w={14} d={14} h={13} z={4} wallColor={bodyColor} topColor={capColor} />

          {/* 3. Đầu chibi màu kem với gương mặt tối giản ở mặt trước */}
          <VoxelBox
            w={16}
            d={16}
            h={13}
            z={17}
            wallColor="#fef3c7"
            topColor={capColor}
            frontContent={
              <div className="w-full h-full flex flex-col items-center justify-center gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-[2.5px] h-[2.5px] rounded-full bg-slate-900" />
                  <span className="w-[2.5px] h-[2.5px] rounded-full bg-slate-900" />
                </div>
                <span className="w-1.5 h-[1.5px] rounded-full bg-amber-800/80" />
              </div>
            }
            topContent={
              <span className="font-display font-black text-[10px] leading-none text-white drop-shadow-sm select-none">
                {initial}
              </span>
            }
          />

          {/* 4. Mũ chóp nhỏ cùng màu phía trên */}
          <VoxelBox
            w={18}
            d={18}
            h={3}
            z={30}
            wallColor={capColor}
            topColor={bodyColor}
            topContent={
              <span className="font-display font-black text-[11px] leading-none text-white select-none">
                {initial}
              </span>
            }
          />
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

export const Board3DPiecesLayer: React.FC<Board3DPiecesLayerProps> = ({
  players,
  currentTurnId,
  rotX = 46,
  rotZ = 0,
  pendingDicePlayerId = null,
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
      const fromPos = visualPositionsRef.current[pid] ?? 0;
      const isGoToJail =
        Boolean(data.isGoToJail) ||
        data.landedCell?.type === 'GO_TO_JAIL' ||
        data.chanceCard?.action === 'GO_TO_JAIL' ||
        data.communityChestCard?.action === 'GO_TO_JAIL';
      const isMoveBack =
        Boolean(data.isMoveBack) ||
        (data.chanceCard?.action === 'MOVE_BY' && data.chanceCard.value < 0) ||
        (data.communityChestCard?.action === 'MOVE_BY' && data.communityChestCard.value < 0);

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
          data.passedGo !== false
        ) {
          goEffectTriggered = true;
          spawnGoEffect(pid, Boolean(data.passedGo));
        }
      };

      const stepTo = async (pos: number, delay = 250, movingBack = false) => {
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
        maybeTriggerGoEffect(pos, movingBack);
        await sleep(delay);
      };

      if (isGoToJail) {
        if (!data.isCardEffect && data.landedCell?.type === 'GO_TO_JAIL') {
          const pathTo30 = buildSteps(fromPos, 30);
          for (const pos of pathTo30) {
            await stepTo(pos, 250, false);
          }
        }
        // Nhảy thẳng về ô 10 (Tù)
        await stepTo(10, 340, false);
      } else {
        const naturalPos = data.naturalPosition ?? data.newPosition;
        const finalPos = data.newPosition;

        const path1 = buildSteps(fromPos, naturalPos, Boolean(data.isCardEffect) && isMoveBack);
        for (const pos of path1) {
          await stepTo(pos, 250, Boolean(data.isCardEffect) && isMoveBack);
        }

        if (naturalPos !== finalPos) {
          const path2 = buildSteps(naturalPos, finalPos, isMoveBack);
          for (const pos of path2) {
            await stepTo(pos, 250, isMoveBack);
          }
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
    (p.properties || []).forEach((prop: any) => {
      if ((prop.houses || 0) > 0 || (prop.hotels || 0) > 0) {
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
                className="pointer-events-auto cursor-pointer transition-colors hover:bg-amber-300/20"
                style={{
                  position: 'absolute',
                  left: `${b.x}px`,
                  top: `${b.y}px`,
                  width: `${b.w}px`,
                  height: `${b.h}px`,
                }}
                onMouseEnter={(e) => onCellHover?.(pos, e.clientX, e.clientY)}
                onMouseMove={(e) => onCellHover?.(pos, e.clientX, e.clientY)}
                onMouseLeave={() => onCellHover?.(null, 0, 0)}
                onMouseDown={(e) => {
                  cellPointerDownRef.current = { x: e.clientX, y: e.clientY };
                }}
                onMouseUp={(e) => {
                  const down = cellPointerDownRef.current;
                  cellPointerDownRef.current = null;
                  if (!down) return;
                  const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
                  if (dist < 6) {
                    onCellClick?.(pos);
                  }
                }}
              />
            );
          })}
        </div>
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
        const bounds = getCellBounds(pos);
        const offset = getTokenOffset(index);
        const palette = PAWN_PALETTE[index % PAWN_PALETTE.length];
        const initial = (player.user?.username?.charAt(0) || `${index + 1}`).toUpperCase();

        return (
          <PlayerCharacter3D
            key={player.id}
            x={bounds.cx + offset.x}
            y={bounds.cy + offset.y}
            bodyColor={palette.body}
            capColor={palette.cap}
            initial={initial}
            isCurrentTurn={player.id === currentTurnId}
            isBankrupt={!!player.isBankrupt}
            hopTick={hopTicks[player.id] || 0}
            facingAngle={facingAngles[player.id] ?? getDefaultFacing(pos)}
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

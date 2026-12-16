# Monopoly Web Game — Tổng Hợp Code UI Bàn Cờ

> Tài liệu tổng hợp nguyên văn toàn bộ mã nguồn UI của màn hình bàn cờ (`apps/monopoly_fe`) phục vụ phân tích kiến trúc UI/UX và brainstorming.

## Kiến trúc UI Bàn Cờ (Tóm tắt)

- **Framework**: Next.js (App Router) + React + Tailwind CSS
- **Board Renderer**: Phaser 3 Canvas (`MainScene.ts`) vẽ 40 ô đất, thanh màu tài sản, nhà/khách sạn, quân cờ và animation di chuyển (Tween).
- **Hiệu ứng 3D Diorama**: CSS 3D Transform (`globals.css` + `PhaserGame.tsx`) biến bàn cờ thành **3D Floating Sky Island Diorama** nghiêng Isometric với 4 vách đất/đá chân đế, khung viền cỏ `.diorama-grass-lip-frame`, hỗ trợ kéo chuột xoay 360° và các nút chọn góc nhìn nhanh.
- **HUD & Modals**: React overlay components đặt xung quanh bàn cờ (`PlayerScoreboard`, `Dice3DModal`, `AuctionModal`, `VoteEndGameModal`, `GameOverModal` và các panel hành động trong `PhaserGame.tsx`).

## Mục lục File

| # | File | Số dòng | Vai trò |
|---:|---|---:|---|
| 1 | `apps/monopoly_fe/src/app/game/page.tsx` | 57 | Entry page cho màn hình bàn cờ (/game) |
| 2 | `apps/monopoly_fe/src/app/globals.css` | 464 | Theme Vibrant Sky & Candy, CSS 3D Floating Sky Island Diorama, 4 vách chân đế & hiệu ứng |
| 3 | `apps/monopoly_fe/src/game/config.ts` | 16 | Cấu hình Phaser 3 (kích thước canvas, scale mode, danh sách scenes) |
| 4 | `apps/monopoly_fe/src/game/constants/board.constant.ts` | 425 | Dữ liệu 40 ô bàn cờ Monopoly (tọa độ, nhóm màu, giá đất, tiền thuê, fallback offline) |
| 5 | `apps/monopoly_fe/src/game/scenes/BootScene.ts` | 29 | Phaser BootScene: nạp dữ liệu bàn cờ & khởi tạo MainScene |
| 6 | `apps/monopoly_fe/src/game/scenes/MainScene.ts` | 515 | Phaser MainScene: render 40 ô đất, logo MONOPOLY 3D, nhà/khách sạn, quân cờ & tween di chuyển |
| 7 | `apps/monopoly_fe/src/components/game/PhaserGame.tsx` | 1477 | Component chính bọc Phaser canvas: khung 3D Diorama, xoay 360° orbit drag, camera presets, HUD, hành động & overlay |
| 8 | `apps/monopoly_fe/src/components/game/PlayerScoreboard.tsx` | 137 | Bảng điểm & danh sách người chơi (số dư, trạng thái online/phá sản, lượt hiện tại) |
| 9 | `apps/monopoly_fe/src/components/game/Dice3DModal.tsx` | 166 | Modal hiệu ứng xúc xắc 3D Tumbling Cube |
| 10 | `apps/monopoly_fe/src/components/game/AuctionModal.tsx` | 186 | Modal Đấu giá đất (Auction) |
| 11 | `apps/monopoly_fe/src/components/game/VoteEndGameModal.tsx` | 92 | Modal Bỏ phiếu kết thúc ván sớm (75% đồng thuận) |
| 12 | `apps/monopoly_fe/src/components/game/GameOverModal.tsx` | 127 | Modal Tổng kết ván chơi & bảng xếp hạng |

**Tổng cộng**: 12 file — 3691 dòng code.

---

## 1. `apps/monopoly_fe/src/app/game/page.tsx`

**Vai trò**: Entry page cho màn hình bàn cờ (/game)

````tsx
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const PhaserGameNoSSR = dynamic(() => import('@/components/game/PhaserGame'), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center min-h-screen bg-slate-900 text-white font-bold">
      Loading Engine...
    </div>
  ),
});

interface GameSession {
  sessionId: string;
  playerId: string;
  role: string;
}

export default function GamePage() {
  const router = useRouter();
  const [session, setSession] = useState<GameSession | null>(null);

  useEffect(() => {
    // Đọc session info được truyền từ /lobby qua sessionStorage
    const raw = sessionStorage.getItem('monopoly_session');
    if (!raw) {
      // Không có session → về lobby
      router.replace('/lobby');
      return;
    }
    try {
      setSession(JSON.parse(raw));
    } catch {
      router.replace('/lobby');
    }
  }, [router]);

  if (!session) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <main>
      <PhaserGameNoSSR
        sessionId={session.sessionId}
        playerId={session.playerId}
        role={session.role}
      />
    </main>
  );
}
````

## 2. `apps/monopoly_fe/src/app/globals.css`

**Vai trò**: Theme Vibrant Sky & Candy, CSS 3D Floating Sky Island Diorama, 4 vách chân đế & hiệu ứng

````css
@import "tailwindcss";

:root {
  --background: #38BDF8;
  --foreground: #0F172A;
  --color-primary: #10B981;
  --color-secondary: #059669;
  --color-accent: #F59E0B;
  --color-card: #FFFFFF;
  --color-muted: #F0F9FF;
  --color-border: rgba(15, 23, 42, 0.12);
  --color-destructive: #EF4444;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-plus-jakarta);
  --font-display: var(--font-outfit);
}

.font-display {
  font-family: var(--font-outfit), 'Outfit', system-ui, sans-serif;
}

.font-sans {
  font-family: var(--font-plus-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif;
}

/* Custom scrollbar */
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: rgba(224, 242, 254, 0.6);
  border-radius: 8px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(245, 158, 11, 0.6);
  border-radius: 8px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: rgba(245, 158, 11, 0.9);
}

/* ─── 3D Cartoon Candy Physical Button System ────────────────────────────── */
.btn-3d-base {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-outfit), 'Outfit', sans-serif;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-radius: 1.25rem;
  cursor: pointer;
  user-select: none;
  transition: all 0.12s cubic-bezier(0.4, 0, 0.2, 1);
}

/* Emerald 3D Candy Button */
.btn-3d-emerald {
  background: linear-gradient(180deg, #34d399 0%, #10b981 40%, #059669 100%);
  color: #ffffff;
  text-shadow: 0 1.5px 3px rgba(0, 0, 0, 0.4);
  border-top: 1.5px solid rgba(255, 255, 255, 0.7);
  border-left: 1px solid rgba(255, 255, 255, 0.4);
  border-right: 1px solid rgba(5, 150, 105, 0.5);
  border-bottom: 5px solid #047857;
  box-shadow: 0 8px 16px -2px rgba(16, 185, 129, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.btn-3d-emerald:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-2px);
  box-shadow: 0 12px 20px -2px rgba(16, 185, 129, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.6);
}
.btn-3d-emerald:active:not(:disabled) {
  transform: translateY(3px);
  border-bottom-width: 2px;
  box-shadow: 0 3px 6px rgba(16, 185, 129, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

/* Gold / Sunny Yellow 3D Button */
.btn-3d-gold {
  background: linear-gradient(180deg, #fbbf24 0%, #f59e0b 40%, #d97706 100%);
  color: #ffffff;
  text-shadow: 0 1.5px 3px rgba(120, 53, 15, 0.6);
  border-top: 1.5px solid rgba(255, 255, 255, 0.8);
  border-left: 1px solid rgba(255, 255, 255, 0.5);
  border-right: 1px solid rgba(217, 119, 6, 0.5);
  border-bottom: 5px solid #b45309;
  box-shadow: 0 8px 16px -2px rgba(245, 158, 11, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.6);
}
.btn-3d-gold:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-2px);
  box-shadow: 0 12px 20px -2px rgba(245, 158, 11, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.7);
}
.btn-3d-gold:active:not(:disabled) {
  transform: translateY(3px);
  border-bottom-width: 2px;
  box-shadow: 0 3px 6px rgba(245, 158, 11, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

/* Ruby / Red 3D Button */
.btn-3d-ruby {
  background: linear-gradient(180deg, #f87171 0%, #ef4444 40%, #dc2626 100%);
  color: #ffffff;
  text-shadow: 0 1.5px 3px rgba(0, 0, 0, 0.4);
  border-top: 1.5px solid rgba(255, 255, 255, 0.6);
  border-left: 1px solid rgba(255, 255, 255, 0.4);
  border-right: 1px solid rgba(220, 38, 38, 0.5);
  border-bottom: 5px solid #b91c1c;
  box-shadow: 0 8px 16px -2px rgba(239, 68, 68, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4);
}
.btn-3d-ruby:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-2px);
  box-shadow: 0 12px 20px -2px rgba(239, 68, 68, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.btn-3d-ruby:active:not(:disabled) {
  transform: translateY(3px);
  border-bottom-width: 2px;
  box-shadow: 0 3px 6px rgba(239, 68, 68, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

/* Slate / Crisp Light 3D Button */
.btn-3d-slate {
  background: linear-gradient(180deg, #ffffff 0%, #f1f5f9 40%, #e2e8f0 100%);
  color: #1e293b;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
  border-top: 1.5px solid #ffffff;
  border-left: 1px solid rgba(255, 255, 255, 0.8);
  border-right: 1px solid #cbd5e1;
  border-bottom: 5px solid #94a3b8;
  box-shadow: 0 8px 16px -2px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9);
}
.btn-3d-slate:hover:not(:disabled) {
  filter: brightness(0.97);
  color: #0f172a;
  transform: translateY(-2px);
  box-shadow: 0 12px 20px -2px rgba(15, 23, 42, 0.18), inset 0 1px 0 #ffffff;
}
.btn-3d-slate:active:not(:disabled) {
  transform: translateY(3px);
  border-bottom-width: 2px;
  box-shadow: 0 3px 6px rgba(15, 23, 42, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}

/* Disabled state */
.btn-3d-disabled,
button:disabled.btn-3d-emerald,
button:disabled.btn-3d-gold,
button:disabled.btn-3d-ruby,
button:disabled.btn-3d-slate {
  background: #cbd5e1 !important;
  color: #94a3b8 !important;
  text-shadow: none !important;
  border-top: 1px solid rgba(255, 255, 255, 0.4) !important;
  border-left: none !important;
  border-right: none !important;
  border-bottom: 3px solid #94a3b8 !important;
  box-shadow: none !important;
  filter: none !important;
  transform: none !important;
  cursor: not-allowed !important;
  opacity: 0.7;
}

/* ─── Dynamic Aurora Mesh Background ────────────────────────────────────── */
.bg-mesh-aurora {
  background: radial-gradient(circle at 15% 15%, rgba(56, 189, 248, 0.95) 0%, transparent 45%),
              radial-gradient(circle at 85% 20%, rgba(99, 102, 241, 0.9) 0%, transparent 50%),
              radial-gradient(circle at 50% 80%, rgba(168, 85, 247, 0.75) 0%, transparent 55%),
              radial-gradient(circle at 20% 85%, rgba(14, 165, 233, 0.9) 0%, transparent 45%),
              linear-gradient(135deg, #0284c7 0%, #3b82f6 40%, #6366f1 70%, #4f46e5 100%);
  background-size: 200% 200%;
  animation: auroraFlow 18s ease infinite alternate;
}

@keyframes auroraFlow {
  0% {
    background-position: 0% 0%;
  }
  50% {
    background-position: 100% 100%;
  }
  100% {
    background-position: 0% 100%;
  }
}

/* ─── Sky & Cloud Background Theme ───────────────────────────────────────── */
.bg-sky-island {
  background: radial-gradient(circle at 50% 20%, #7dd3fc 0%, #38bdf8 45%, #2563eb 85%, #1d4ed8 100%);
  position: relative;
  overflow: hidden;
}

@keyframes cloudDrift {
  0% {
    transform: translateX(-15%) translateY(0px);
  }
  50% {
    transform: translateX(15%) translateY(-10px);
  }
  100% {
    transform: translateX(-15%) translateY(0px);
  }
}

.cloud-particle {
  position: absolute;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.4) 60%, transparent 100%);
  border-radius: 50%;
  filter: blur(20px);
  pointer-events: none;
  animation: cloudDrift 24s ease-in-out infinite alternate;
}

/* ─── 3D Floating Island Diorama Block & Orbit Perspective ─────────────────── */
.diorama-perspective-scene {
  perspective: 1400px;
  perspective-origin: 50% 45%;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.diorama-island-block {
  position: relative;
  width: 800px;
  height: 800px;
  transform-style: preserve-3d;
  user-select: none;
}

/* 3D Extruded Block Side Walls (Pedestal depth = 85px going DOWN into -Z) */
.diorama-wall {
  position: absolute;
  border: none;
  pointer-events: none;
  transform-style: preserve-3d;
  /* Shared fine-grain soil noise tile (fractal noise), reused by every wall face
     so the grain never has to be hand-authored 4x per orientation. */
  --soil-grain: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.4 0 0 0 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

/* Edge Cap pseudo-elements base */
.diorama-wall::before,
.diorama-wall::after {
  content: '';
  position: absolute;
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.3), inset 0 -4px 8px rgba(0, 0, 0, 0.8);
  z-index: 5;
  pointer-events: none;
  transform-style: preserve-3d;
}

/* Edge caps read var(--wall-stops), set per wall below, so the 6px corner strip
   always shares the exact same gradient stops as its own face — no seam. */
.diorama-wall-top::before {
  left: 0; top: 0; width: 6px; height: 100%;
  background: linear-gradient(180deg, var(--wall-stops));
}
.diorama-wall-top::after {
  right: 0; top: 0; width: 6px; height: 100%;
  background: linear-gradient(180deg, var(--wall-stops));
}

.diorama-wall-bottom::before {
  left: 0; top: 0; width: 6px; height: 100%;
  background: linear-gradient(0deg, var(--wall-stops));
}
.diorama-wall-bottom::after {
  right: 0; top: 0; width: 6px; height: 100%;
  background: linear-gradient(0deg, var(--wall-stops));
}

.diorama-wall-left::before {
  top: 0; left: 0; width: 100%; height: 6px;
  background: linear-gradient(90deg, var(--wall-stops));
}
.diorama-wall-left::after {
  bottom: 0; left: 0; width: 100%; height: 6px;
  background: linear-gradient(90deg, var(--wall-stops));
}

.diorama-wall-right::before {
  top: 0; left: 0; width: 100%; height: 6px;
  background: linear-gradient(270deg, var(--wall-stops));
}
.diorama-wall-right::after {
  bottom: 0; left: 0; width: 100%; height: 6px;
  background: linear-gradient(270deg, #15803d 0%, #15803d 15%, #451a03 20%, #78350f 44%, #292524 66%, #1c1917 84%, #09090b 100%);
}

/* Full-size 800x85 non-repeating SVG Data-URIs with unique organic fissures per wall */
.diorama-wall-bottom {
  width: 800px;
  height: 85px;
  bottom: 0;
  left: 0;
  transform-origin: bottom;
  transform: rotateX(90deg);
  box-shadow: 
    inset 0 -3px 6px rgba(255, 255, 255, 0.45),
    inset 0 20px 30px rgba(0, 0, 0, 0.9),
    inset 0 0 12px rgba(0, 0, 0, 0.5);
  background-image: 
    radial-gradient(ellipse at 50% 0%, rgba(245, 158, 11, 0.45) 0%, rgba(217, 119, 6, 0.12) 60%, transparent 85%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='85' viewBox='0 0 800 85'%3E%3Cg fill='none' stroke='%230f0f10' stroke-width='1.8' opacity='0.75'%3E%3Cpath d='M40 0 L58 32 L48 58 L70 85 M115 0 L135 25 L118 55 L130 85 M225 0 L210 38 L235 60 L245 85 M370 0 L390 28 L372 54 L385 85 M485 0 L468 35 L495 62 L510 85 M615 0 L630 30 L610 56 L625 85 M725 0 L710 34 L738 62 L750 85'/%3E%3Cpath d='M58 32 L85 45 M210 38 L180 25 M390 28 L420 48 M468 35 L440 52 M630 30 L658 20' stroke-width='1.2' opacity='0.55'/%3E%3C/g%3E%3Cg fill='%23fff' opacity='0.2'%3E%3Ccircle cx='35' cy='15' r='1.2'/%3E%3Ccircle cx='110' cy='45' r='1'/%3E%3Ccircle cx='180' cy='22' r='1.5'/%3E%3Ccircle cx='260' cy='65' r='1.2'/%3E%3Ccircle cx='340' cy='18' r='1'/%3E%3Ccircle cx='420' cy='72' r='1.5'/%3E%3Ccircle cx='530' cy='28' r='1'/%3E%3Ccircle cx='650' cy='55' r='1.3'/%3E%3Ccircle cx='740' cy='14' r='1'/%3E%3C/g%3E%3Cg fill='%23000' opacity='0.3'%3E%3Ccircle cx='75' cy='62' r='1.2'/%3E%3Ccircle cx='150' cy='18' r='1.5'/%3E%3Ccircle cx='210' cy='52' r='1'/%3E%3Ccircle cx='295' cy='32' r='1.3'/%3E%3Ccircle cx='390' cy='42' r='1'/%3E%3Ccircle cx='470' cy='15' r='1.5'/%3E%3Ccircle cx='580' cy='68' r='1'/%3E%3Ccircle cx='690' cy='25' r='1.2'/%3E%3Ccircle cx='770' cy='60' r='1'/%3E%3C/g%3E%3C/svg%3E"),
    var(--soil-grain),
    linear-gradient(0deg, #22c55e 0%, #16a34a 10%, #15803d 16%, #451a03 22%, #78350f 34%, #92400e 46%, #451a03 58%, #3f3f46 72%, #1c1917 86%, #09090b 100%);
  background-size: 100% 100%, 100% 100%, 120px 120px, 100% 100%;
  background-repeat: no-repeat, no-repeat, repeat, no-repeat;
}

.diorama-wall-top {
  width: 800px;
  height: 85px;
  top: 0;
  left: 0;
  transform-origin: top;
  transform: rotateX(-90deg);
  box-shadow: 
    inset 0 3px 6px rgba(255, 255, 255, 0.45),
    inset 0 -20px 30px rgba(0, 0, 0, 0.9),
    inset 0 0 12px rgba(0, 0, 0, 0.5);
  background-image: 
    radial-gradient(ellipse at 50% 100%, rgba(245, 158, 11, 0.45) 0%, rgba(217, 119, 6, 0.12) 60%, transparent 85%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='85' viewBox='0 0 800 85'%3E%3Cg fill='none' stroke='%230f0f10' stroke-width='1.8' opacity='0.75'%3E%3Cpath d='M65 0 L48 30 L60 58 L40 85 M150 0 L170 35 L145 62 L165 85 M270 0 L250 28 L275 55 L260 85 M410 0 L430 38 L415 65 L440 85 M530 0 L510 32 L535 60 L520 85 M640 0 L660 40 L645 68 L670 85 M750 0 L730 30 L755 58 L740 85'/%3E%3Cpath d='M48 30 L20 45 M170 35 L200 20 M250 28 L220 48 M430 38 L460 52 M660 40 L630 25' stroke-width='1.2' opacity='0.55'/%3E%3C/g%3E%3Cg fill='%23fff' opacity='0.2'%3E%3Ccircle cx='50' cy='20' r='1.2'/%3E%3Ccircle cx='130' cy='60' r='1'/%3E%3Ccircle cx='220' cy='15' r='1.5'/%3E%3Ccircle cx='310' cy='45' r='1.2'/%3E%3Ccircle cx='400' cy='75' r='1'/%3E%3Ccircle cx='490' cy='25' r='1.5'/%3E%3Ccircle cx='580' cy='50' r='1'/%3E%3Ccircle cx='680' cy='18' r='1.3'/%3E%3Ccircle cx='760' cy='65' r='1'/%3E%3C/g%3E%3Cg fill='%23000' opacity='0.3'%3E%3Ccircle cx='90' cy='40' r='1.2'/%3E%3Ccircle cx='180' cy='12' r='1.5'/%3E%3Ccircle cx='260' cy='68' r='1'/%3E%3Ccircle cx='350' cy='28' r='1.3'/%3E%3Ccircle cx='450' cy='55' r='1'/%3E%3Ccircle cx='540' cy='18' r='1.5'/%3E%3Ccircle cx='620' cy='72' r='1'/%3E%3Ccircle cx='710' cy='35' r='1.2'/%3E%3C/g%3E%3C/svg%3E"),
    var(--soil-grain),
    linear-gradient(180deg, #22c55e 0%, #16a34a 8%, #15803d 14%, #451a03 20%, #78350f 30%, #92400e 42%, #451a03 54%, #3f3f46 68%, #1c1917 82%, #09090b 100%);
  background-size: 100% 100%, 100% 100%, 120px 120px, 100% 100%;
  background-repeat: no-repeat, no-repeat, repeat, no-repeat;
}

.diorama-wall-left {
  width: 85px;
  height: 800px;
  top: 0;
  left: 0;
  transform-origin: left;
  transform: rotateY(90deg);
  box-shadow: 
    inset 3px 0 6px rgba(255, 255, 255, 0.45),
    inset -20px 0 30px rgba(0, 0, 0, 0.9),
    inset 0 0 12px rgba(0, 0, 0, 0.5);
  background-image: 
    radial-gradient(ellipse at 100% 50%, rgba(245, 158, 11, 0.45) 0%, rgba(217, 119, 6, 0.12) 60%, transparent 85%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='85' height='800' viewBox='0 0 85 800'%3E%3Cg fill='none' stroke='%230f0f10' stroke-width='1.8' opacity='0.75'%3E%3Cpath d='M0 35 L32 50 L50 42 L85 68 M0 145 L25 125 L58 150 L85 135 M0 225 L35 240 L55 220 L85 248 M0 380 L25 365 L62 390 L85 372 M0 475 L40 500 L55 482 L85 510 M0 635 L22 615 L58 642 L85 625 M0 745 L32 760 L58 740 L85 770'/%3E%3Cpath d='M32 50 L45 78 M35 240 L20 275 M25 365 L48 335 M40 500 L52 530 M32 760 L18 730' stroke-width='1.2' opacity='0.55'/%3E%3C/g%3E%3Cg fill='%23fff' opacity='0.2'%3E%3Ccircle cx='15' cy='35' r='1.2'/%3E%3Ccircle cx='45' cy='120' r='1'/%3E%3Ccircle cx='22' cy='190' r='1.5'/%3E%3Ccircle cx='65' cy='280' r='1.2'/%3E%3Ccircle cx='18' cy='360' r='1'/%3E%3Ccircle cx='72' cy='440' r='1.5'/%3E%3Ccircle cx='28' cy='550' r='1'/%3E%3Ccircle cx='55' cy='670' r='1.3'/%3E%3Ccircle cx='14' cy='750' r='1'/%3E%3C/g%3E%3Cg fill='%23000' opacity='0.3'%3E%3Ccircle cx='62' cy='75' r='1.2'/%3E%3Ccircle cx='18' cy='160' r='1.5'/%3E%3Ccircle cx='52' cy='220' r='1'/%3E%3Ccircle cx='32' cy='310' r='1.3'/%3E%3Ccircle cx='42' cy='410' r='1'/%3E%3Ccircle cx='15' cy='480' r='1.5'/%3E%3Ccircle cx='68' cy='590' r='1'/%3E%3Ccircle cx='25' cy='700' r='1.2'/%3E%3C/g%3E%3C/svg%3E"),
    var(--soil-grain),
    linear-gradient(90deg, #22c55e 0%, #16a34a 7%, #15803d 13%, #451a03 18%, #78350f 28%, #92400e 40%, #451a03 52%, #3f3f46 65%, #1c1917 80%, #09090b 100%);
  background-size: 100% 100%, 100% 100%, 120px 120px, 100% 100%;
  background-repeat: no-repeat, no-repeat, repeat, no-repeat;
}

.diorama-wall-right {
  width: 85px;
  height: 800px;
  top: 0;
  right: 0;
  transform-origin: right;
  transform: rotateY(-90deg);
  box-shadow: 
    inset -3px 0 6px rgba(255, 255, 255, 0.45),
    inset 20px 0 30px rgba(0, 0, 0, 0.9),
    inset 0 0 12px rgba(0, 0, 0, 0.5);
  background-image: 
    radial-gradient(ellipse at 0% 50%, rgba(245, 158, 11, 0.45) 0%, rgba(217, 119, 6, 0.12) 60%, transparent 85%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='85' height='800' viewBox='0 0 85 800'%3E%3Cg fill='none' stroke='%230f0f10' stroke-width='1.8' opacity='0.75'%3E%3Cpath d='M85 65 L60 48 L28 58 L0 35 M85 155 L50 170 L22 140 L0 158 M85 265 L52 248 L28 268 L0 242 M85 395 L50 410 L22 385 L0 400 M85 515 L58 490 L32 508 L0 480 M85 645 L52 662 L28 635 L0 655 M85 755 L60 735 L30 750 L0 725'/%3E%3Cpath d='M60 48 L48 20 M52 248 L65 210 M50 410 L32 440 M58 490 L42 460 M60 735 L75 765' stroke-width='1.2' opacity='0.55'/%3E%3C/g%3E%3Cg fill='%23fff' opacity='0.2'%3E%3Ccircle cx='70' cy='45' r='1.2'/%3E%3Ccircle cx='40' cy='130' r='1'/%3E%3Ccircle cx='63' cy='200' r='1.5'/%3E%3Ccircle cx='20' cy='290' r='1.2'/%3E%3Ccircle cx='67' cy='370' r='1'/%3E%3Ccircle cx='13' cy='450' r='1.5'/%3E%3Ccircle cx='57' cy='560' r='1'/%3E%3Ccircle cx='30' cy='680' r='1.3'/%3E%3Ccircle cx='71' cy='760' r='1'/%3E%3C/g%3E%3Cg fill='%23000' opacity='0.3'%3E%3Ccircle cx='23' cy='85' r='1.2'/%3E%3Ccircle cx='67' cy='170' r='1.5'/%3E%3Ccircle cx='33' cy='230' r='1'/%3E%3Ccircle cx='53' cy='320' r='1.3'/%3E%3Ccircle cx='43' cy='420' r='1'/%3E%3Ccircle cx='70' cy='490' r='1.5'/%3E%3Ccircle cx='17' cy='600' r='1'/%3E%3Ccircle cx='60' cy='710' r='1.2'/%3E%3C/g%3E%3C/svg%3E"),
    var(--soil-grain),
    linear-gradient(270deg, #22c55e 0%, #16a34a 9%, #15803d 15%, #451a03 21%, #78350f 32%, #92400e 44%, #451a03 56%, #3f3f46 70%, #1c1917 84%, #09090b 100%);
  background-size: 100% 100%, 100% 100%, 120px 120px, 100% 100%;
  background-repeat: no-repeat, no-repeat, repeat, no-repeat;
}

/* Floating shadow under island (Offset tuned for 85px pedestal height) */
.diorama-island-shadow {
  position: absolute;
  width: 900px;
  height: 900px;
  top: 95px;
  left: -50px;
  background: radial-gradient(ellipse at center, rgba(15, 23, 42, 0.55) 0%, rgba(14, 165, 233, 0.15) 50%, transparent 70%);
  border-radius: 50%;
  transform: translateZ(-95px);
  filter: blur(25px);
  pointer-events: none;
}

/* ─── 3D Tumbling Cube Dice System ───────────────────────────────────────── */
.dice-scene {
  perspective: 800px;
}

.dice-cube {
  width: 72px;
  height: 72px;
  position: relative;
  transform-style: preserve-3d;
  transition: transform 1.2s cubic-bezier(0.2, 0.8, 0.3, 1);
}

.dice-face {
  position: absolute;
  width: 72px;
  height: 72px;
  background: radial-gradient(circle at 30% 30%, #ffffff 0%, #f1f5f9 70%, #e2e8f0 100%);
  border: 3px solid #cbd5e1;
  border-radius: 16px;
  box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.9), inset 0 -2px 4px rgba(0, 0, 0, 0.15), 0 4px 8px rgba(0, 0, 0, 0.15);
  display: grid;
  grid-template: repeat(3, 1fr) / repeat(3, 1fr);
  padding: 8px;
  box-sizing: border-box;
}

.dice-dot {
  width: 11px;
  height: 11px;
  background: radial-gradient(circle at 30% 30%, #ef4444 0%, #dc2626 60%, #991b1b 100%);
  border-radius: 50%;
  align-self: center;
  justify-self: center;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.4), 0 1px 1px rgba(255, 255, 255, 0.4);
}

.dice-dot.black {
  background: radial-gradient(circle at 30% 30%, #334155 0%, #0f172a 60%, #020617 100%);
}

/* Face positions in 3D space (cube offset = 36px) */
.dice-face-1 { transform: rotateY(0deg) translateZ(36px); }
.dice-face-2 { transform: rotateY(180deg) translateZ(36px); }
.dice-face-3 { transform: rotateY(-90deg) translateZ(36px); }
.dice-face-4 { transform: rotateY(90deg) translateZ(36px); }
.dice-face-5 { transform: rotateX(-90deg) translateZ(36px); }
.dice-face-6 { transform: rotateX(90deg) translateZ(36px); }

/* Keyframes for tumbling animation */
@keyframes diceTumble {
  0% {
    transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg) translateY(-80px) scale(0.6);
  }
  30% {
    transform: rotateX(720deg) rotateY(360deg) rotateZ(180deg) translateY(0px) scale(1.1);
  }
  60% {
    transform: rotateX(1080deg) rotateY(720deg) rotateZ(360deg) translateY(-25px) scale(1);
  }
  85% {
    transform: rotateX(1350deg) rotateY(990deg) rotateZ(450deg) translateY(0px) scale(1);
  }
}

.dice-tumbling {
  animation: diceTumble 1.2s cubic-bezier(0.25, 1, 0.5, 1) forwards;
}
````

## 3. `apps/monopoly_fe/src/game/config.ts`

**Vai trò**: Cấu hình Phaser 3 (kích thước canvas, scale mode, danh sách scenes)

````ts
import * as Phaser from 'phaser';
import BootScene from './scenes/BootScene';
import MainScene from './scenes/MainScene';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 800,
  height: 800,
  backgroundColor: '#0f172a', // Cho trùng màu với bg-slate-900 của Tailwind để mượt
  parent: 'phaser-container', // Khớp với id thẻ div bên React
  scene: [BootScene, MainScene],
  audio: {
    disableWebAudio: true,
    noAudio: true
  }
};
````

## 4. `apps/monopoly_fe/src/game/constants/board.constant.ts`

**Vai trò**: Dữ liệu 40 ô bàn cờ Monopoly (tọa độ, nhóm màu, giá đất, tiền thuê, fallback offline)

````ts
export enum CellType {
  GO = 'GO',
  PROPERTY = 'PROPERTY',
  RAILROAD = 'RAILROAD',
  UTILITY = 'UTILITY',
  CHANCE = 'CHANCE',
  COMMUNITY_CHEST = 'COMMUNITY_CHEST',
  INCOME_TAX = 'INCOME_TAX',
  LUXURY_TAX = 'LUXURY_TAX',
  JAIL = 'JAIL',
  GO_TO_JAIL = 'GO_TO_JAIL',
  FREE_PARKING = 'FREE_PARKING',
}

export enum ColorGroup {
  BROWN = 'BROWN',
  LIGHT_BLUE = 'LIGHT_BLUE',
  PINK = 'PINK',
  ORANGE = 'ORANGE',
  RED = 'RED',
  YELLOW = 'YELLOW',
  GREEN = 'GREEN',
  DARK_BLUE = 'DARK_BLUE',
}

export interface BoardCell {
  position: number;
  name: string;
  type: CellType;
  color?: ColorGroup;
  price?: number;
  baseRent?: number;
  rentWithColorSet?: number;
  rent1House?: number;
  rent2Houses?: number;
  rent3Houses?: number;
  rent4Houses?: number;
  rentHotel?: number;
  housePrice?: number;
}

export const BOARD_CELLS: BoardCell[] = [
  { position: 0, name: 'BẮT ĐẦU (GO)', type: CellType.GO },
  {
    position: 1,
    name: 'Đường Hà Nội',
    type: CellType.PROPERTY,
    color: ColorGroup.BROWN,
    price: 60,
    baseRent: 2,
    rentWithColorSet: 4,
    rent1House: 10,
    rent2Houses: 30,
    rent3Houses: 90,
    rent4Houses: 160,
    rentHotel: 250,
    housePrice: 50,
  },
  { position: 2, name: 'Khí Vận', type: CellType.COMMUNITY_CHEST },
  {
    position: 3,
    name: 'Đường Hàng Bài',
    type: CellType.PROPERTY,
    color: ColorGroup.BROWN,
    price: 60,
    baseRent: 4,
    rentWithColorSet: 8,
    rent1House: 20,
    rent2Houses: 60,
    rent3Houses: 180,
    rent4Houses: 320,
    rentHotel: 450,
    housePrice: 50,
  },
  { position: 4, name: 'Thuế Thu Nhập', type: CellType.INCOME_TAX, price: 200 },
  {
    position: 5,
    name: 'Bến Xe Miền Bắc',
    type: CellType.RAILROAD,
    price: 200,
    baseRent: 25,
  },
  {
    position: 6,
    name: 'Đường Đinh Tiên Hoàng',
    type: CellType.PROPERTY,
    color: ColorGroup.LIGHT_BLUE,
    price: 100,
    baseRent: 6,
    rentWithColorSet: 12,
    rent1House: 30,
    rent2Houses: 90,
    rent3Houses: 270,
    rent4Houses: 400,
    rentHotel: 550,
    housePrice: 50,
  },
  { position: 7, name: 'Cơ Hội', type: CellType.CHANCE },
  {
    position: 8,
    name: 'Đường Cầu Gỗ',
    type: CellType.PROPERTY,
    color: ColorGroup.LIGHT_BLUE,
    price: 100,
    baseRent: 6,
    rentWithColorSet: 12,
    rent1House: 30,
    rent2Houses: 90,
    rent3Houses: 270,
    rent4Houses: 400,
    rentHotel: 550,
    housePrice: 50,
  },
  {
    position: 9,
    name: 'Đường Lò Sũ',
    type: CellType.PROPERTY,
    color: ColorGroup.LIGHT_BLUE,
    price: 120,
    baseRent: 8,
    rentWithColorSet: 16,
    rent1House: 40,
    rent2Houses: 100,
    rent3Houses: 300,
    rent4Houses: 450,
    rentHotel: 600,
    housePrice: 50,
  },
  { position: 10, name: 'Thăm Tù', type: CellType.JAIL },
  {
    position: 11,
    name: 'Đường Bà Triệu',
    type: CellType.PROPERTY,
    color: ColorGroup.PINK,
    price: 140,
    baseRent: 10,
    rentWithColorSet: 20,
    rent1House: 50,
    rent2Houses: 150,
    rent3Houses: 450,
    rent4Houses: 625,
    rentHotel: 750,
    housePrice: 100,
  },
  {
    position: 12,
    name: 'Công Ty Điện Lực',
    type: CellType.UTILITY,
    price: 150,
  },
  {
    position: 13,
    name: 'Đường Phố Huế',
    type: CellType.PROPERTY,
    color: ColorGroup.PINK,
    price: 140,
    baseRent: 10,
    rentWithColorSet: 20,
    rent1House: 50,
    rent2Houses: 150,
    rent3Houses: 450,
    rent4Houses: 625,
    rentHotel: 750,
    housePrice: 100,
  },
  {
    position: 14,
    name: 'Đường Hàng Khay',
    type: CellType.PROPERTY,
    color: ColorGroup.PINK,
    price: 160,
    baseRent: 12,
    rentWithColorSet: 24,
    rent1House: 60,
    rent2Houses: 180,
    rent3Houses: 500,
    rent4Houses: 700,
    rentHotel: 900,
    housePrice: 100,
  },
  {
    position: 15,
    name: 'Bến Xe Miền Nam',
    type: CellType.RAILROAD,
    price: 200,
    baseRent: 25,
  },
  {
    position: 16,
    name: 'Đường Lý Thường Kiệt',
    type: CellType.PROPERTY,
    color: ColorGroup.ORANGE,
    price: 180,
    baseRent: 14,
    rentWithColorSet: 28,
    rent1House: 70,
    rent2Houses: 200,
    rent3Houses: 550,
    rent4Houses: 750,
    rentHotel: 950,
    housePrice: 100,
  },
  { position: 17, name: 'Khí Vận', type: CellType.COMMUNITY_CHEST },
  {
    position: 18,
    name: 'Đường Trần Hưng Đạo',
    type: CellType.PROPERTY,
    color: ColorGroup.ORANGE,
    price: 180,
    baseRent: 14,
    rentWithColorSet: 28,
    rent1House: 70,
    rent2Houses: 200,
    rent3Houses: 550,
    rent4Houses: 750,
    rentHotel: 950,
    housePrice: 100,
  },
  {
    position: 19,
    name: 'Đường Hai Bà Trưng',
    type: CellType.PROPERTY,
    color: ColorGroup.ORANGE,
    price: 200,
    baseRent: 16,
    rentWithColorSet: 32,
    rent1House: 80,
    rent2Houses: 220,
    rent3Houses: 600,
    rent4Houses: 800,
    rentHotel: 1000,
    housePrice: 100,
  },
  { position: 20, name: 'Bãi Đậu Xe', type: CellType.FREE_PARKING },
  {
    position: 21,
    name: 'Đường Nguyễn Du',
    type: CellType.PROPERTY,
    color: ColorGroup.RED,
    price: 220,
    baseRent: 18,
    rentWithColorSet: 36,
    rent1House: 90,
    rent2Houses: 250,
    rent3Houses: 700,
    rent4Houses: 875,
    rentHotel: 1050,
    housePrice: 150,
  },
  { position: 22, name: 'Cơ Hội', type: CellType.CHANCE },
  {
    position: 23,
    name: 'Đường Trần Phú',
    type: CellType.PROPERTY,
    color: ColorGroup.RED,
    price: 220,
    baseRent: 18,
    rentWithColorSet: 36,
    rent1House: 90,
    rent2Houses: 250,
    rent3Houses: 700,
    rent4Houses: 875,
    rentHotel: 1050,
    housePrice: 150,
  },
  {
    position: 24,
    name: 'Đường Điện Biên Phủ',
    type: CellType.PROPERTY,
    color: ColorGroup.RED,
    price: 240,
    baseRent: 20,
    rentWithColorSet: 40,
    rent1House: 100,
    rent2Houses: 300,
    rent3Houses: 750,
    rent4Houses: 925,
    rentHotel: 1100,
    housePrice: 150,
  },
  {
    position: 25,
    name: 'Bến Xe Miền Đông',
    type: CellType.RAILROAD,
    price: 200,
    baseRent: 25,
  },
  {
    position: 26,
    name: 'Đường Nguyễn Đình Chiểu',
    type: CellType.PROPERTY,
    color: ColorGroup.YELLOW,
    price: 260,
    baseRent: 22,
    rentWithColorSet: 44,
    rent1House: 110,
    rent2Houses: 330,
    rent3Houses: 800,
    rent4Houses: 975,
    rentHotel: 1150,
    housePrice: 150,
  },
  {
    position: 27,
    name: 'Đường Võ Văn Tần',
    type: CellType.PROPERTY,
    color: ColorGroup.YELLOW,
    price: 260,
    baseRent: 22,
    rentWithColorSet: 44,
    rent1House: 110,
    rent2Houses: 330,
    rent3Houses: 800,
    rent4Houses: 975,
    rentHotel: 1150,
    housePrice: 150,
  },
  {
    position: 28,
    name: 'Công Ty Cấp Nước',
    type: CellType.UTILITY,
    price: 150,
  },
  {
    position: 29,
    name: 'Đường N.T.Minh Khai',
    type: CellType.PROPERTY,
    color: ColorGroup.YELLOW,
    price: 280,
    baseRent: 24,
    rentWithColorSet: 48,
    rent1House: 120,
    rent2Houses: 360,
    rent3Houses: 850,
    rent4Houses: 1025,
    rentHotel: 1200,
    housePrice: 150,
  },
  { position: 30, name: 'VÀO TÙ', type: CellType.GO_TO_JAIL },
  {
    position: 31,
    name: 'Đường Lê Lợi',
    type: CellType.PROPERTY,
    color: ColorGroup.GREEN,
    price: 300,
    baseRent: 26,
    rentWithColorSet: 52,
    rent1House: 130,
    rent2Houses: 390,
    rent3Houses: 900,
    rent4Houses: 1100,
    rentHotel: 1275,
    housePrice: 200,
  },
  {
    position: 32,
    name: 'Đường Lê Duẩn',
    type: CellType.PROPERTY,
    color: ColorGroup.GREEN,
    price: 300,
    baseRent: 26,
    rentWithColorSet: 52,
    rent1House: 130,
    rent2Houses: 390,
    rent3Houses: 900,
    rent4Houses: 1100,
    rentHotel: 1275,
    housePrice: 200,
  },
  { position: 33, name: 'Khí Vận', type: CellType.COMMUNITY_CHEST },
  {
    position: 34,
    name: 'Đường Nam Kỳ Khởi Nghĩa',
    type: CellType.PROPERTY,
    color: ColorGroup.GREEN,
    price: 320,
    baseRent: 28,
    rentWithColorSet: 56,
    rent1House: 150,
    rent2Houses: 450,
    rent3Houses: 1000,
    rent4Houses: 1200,
    rentHotel: 1400,
    housePrice: 200,
  },
  {
    position: 35,
    name: 'Bến Xe Miền Tây',
    type: CellType.RAILROAD,
    price: 200,
    baseRent: 25,
  },
  { position: 36, name: 'Cơ Hội', type: CellType.CHANCE },
  {
    position: 37,
    name: 'Đường Nguyễn Huệ',
    type: CellType.PROPERTY,
    color: ColorGroup.DARK_BLUE,
    price: 350,
    baseRent: 35,
    rentWithColorSet: 70,
    rent1House: 175,
    rent2Houses: 500,
    rent3Houses: 1100,
    rent4Houses: 1300,
    rentHotel: 1500,
    housePrice: 200,
  },
  { position: 38, name: 'Thuế Xa Xỉ', type: CellType.LUXURY_TAX, price: 100 },
  {
    position: 39,
    name: 'Đường Đồng Khởi',
    type: CellType.PROPERTY,
    color: ColorGroup.DARK_BLUE,
    price: 400,
    baseRent: 50,
    rentWithColorSet: 100,
    rent1House: 200,
    rent2Houses: 600,
    rent3Houses: 1400,
    rent4Houses: 1700,
    rentHotel: 2000,
    housePrice: 200,
  },
];
````

## 5. `apps/monopoly_fe/src/game/scenes/BootScene.ts`

**Vai trò**: Phaser BootScene: nạp dữ liệu bàn cờ & khởi tạo MainScene

````ts
import * as Phaser from 'phaser';
import { BOARD_CELLS } from '../constants/board.constant';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    this.load.json('boardData', `${apiUrl}/game/board`);
  }

  create() {
    // Nếu load từ API thất bại (hoặc server offline), sử dụng BOARD_CELLS dự phòng
    const loadedData = this.cache.json.get('boardData');
    if (!loadedData || !Array.isArray(loadedData)) {
      console.warn('Không thể tải boardData từ server, dùng dữ liệu bàn cờ mặc định (fallback)');
      this.cache.json.add('boardData', BOARD_CELLS);
    }

    // Lấy dữ liệu từ registry (được set lúc khởi tạo game)
    const sessionId = this.registry.get('sessionId');
    const playerId = this.registry.get('playerId');

    // Sau khi load xong, chuyển thẳng sang MainScene kèm tham số
    this.scene.start('MainScene', { sessionId, playerId });
  }
}
````

## 6. `apps/monopoly_fe/src/game/scenes/MainScene.ts`

**Vai trò**: Phaser MainScene: render 40 ô đất, logo MONOPOLY 3D, nhà/khách sạn, quân cờ & tween di chuyển

````ts
import * as Phaser from 'phaser';
import { socketService } from '../services/socket.service';
import { apiService } from '../services/api.service';
import { BOARD_CELLS } from '../constants/board.constant';

const colorMap: Record<string, number> = {
  BROWN: 0x8b4513,
  LIGHT_BLUE: 0x87ceeb,
  PINK: 0xff69b4,
  ORANGE: 0xffa500,
  RED: 0xff0000,
  YELLOW: 0xffff00,
  GREEN: 0x008000,
  DARK_BLUE: 0x00008b,
};

export default class MainScene extends Phaser.Scene {
  private tokens: Map<string, Phaser.GameObjects.Graphics> = new Map();
  private positions: Map<string, number> = new Map();
  private housesMap: Map<number, Phaser.GameObjects.Graphics> = new Map();
  private dimMap: Map<number, Phaser.GameObjects.Graphics> = new Map();
  private isMoving: boolean = false;

  private readonly boardSize = 800;
  private readonly cornerSize = 100;
  private readonly cellWidth = (800 - 2 * 100) / 9;

  constructor() {
    super('MainScene');
  }

  private sessionId: string = '';
  private playerId: string = '';

  init(data: { sessionId: string; playerId: string }) {
    this.sessionId = data.sessionId;
    this.playerId = data.playerId;
  }

  private getCellBounds(position: number) {
    let x = 0, y = 0, w = 0, h = 0;
    const p = position % 40;

    if (p === 0) { x = this.boardSize - this.cornerSize; y = this.boardSize - this.cornerSize; w = this.cornerSize; h = this.cornerSize; }
    else if (p >= 1 && p <= 9) { x = this.boardSize - this.cornerSize - p * this.cellWidth; y = this.boardSize - this.cornerSize; w = this.cellWidth; h = this.cornerSize; }
    else if (p === 10) { x = 0; y = this.boardSize - this.cornerSize; w = this.cornerSize; h = this.cornerSize; }
    else if (p >= 11 && p <= 19) { x = 0; y = this.boardSize - this.cornerSize - (p - 10) * this.cellWidth; w = this.cornerSize; h = this.cellWidth; }
    else if (p === 20) { x = 0; y = 0; w = this.cornerSize; h = this.cornerSize; }
    else if (p >= 21 && p <= 29) { x = this.cornerSize + (p - 20 - 1) * this.cellWidth; y = 0; w = this.cellWidth; h = this.cornerSize; }
    else if (p === 30) { x = this.boardSize - this.cornerSize; y = 0; w = this.cornerSize; h = this.cornerSize; }
    else if (p >= 31 && p <= 39) { x = this.boardSize - this.cornerSize; y = this.cornerSize + (p - 30 - 1) * this.cellWidth; w = this.cornerSize; h = this.cellWidth; }

    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  create() {
    let boardData = this.cache.json.get('boardData');
    if (!boardData || !Array.isArray(boardData)) {
      console.warn('Không tìm thấy dữ liệu bàn cờ trong cache, sử dụng BOARD_CELLS mặc định!');
      boardData = BOARD_CELLS;
    }

    // Nền bàn cờ (Deep Casino Felt Green #0f5132)
    const graphics = this.add.graphics();
    graphics.fillStyle(0x0f5132, 1);
    graphics.fillRect(0, 0, this.boardSize, this.boardSize);

    // Dynamic 3D Embossed Metallic Logo (Dual-layer bevel effect)
    // Layer 1: Outer metallic gold bevel & deep drop shadow
    this.add.text(this.boardSize / 2, this.boardSize / 2 + 2, 'MONOPOLY', {
      fontFamily: 'Outfit, Arial, sans-serif',
      fontSize: '66px',
      color: '#78350f',
      fontStyle: 'bold',
      stroke: '#fbbf24',
      strokeThickness: 8,
      shadow: { offsetX: 3, offsetY: 5, color: 'rgba(0,0,0,0.7)', blur: 8, fill: true }
    }).setOrigin(0.5);

    // Layer 2: Inner vibrant crimson core with highlight stroke
    this.add.text(this.boardSize / 2, this.boardSize / 2, 'MONOPOLY', {
      fontFamily: 'Outfit, Arial, sans-serif',
      fontSize: '66px',
      color: '#dc2626',
      fontStyle: 'bold',
      stroke: '#fef08a',
      strokeThickness: 2
    }).setOrigin(0.5);

    const createCell = (p: number, x: number, y: number, w: number, h: number, cell: any) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const container = this.add.container(cx, cy);

      let angle = 0;
      let cellW = w;
      let cellH = h;
      
      if (p >= 1 && p <= 9) {
        angle = 0;
        cellW = w; cellH = h;
      } else if (p >= 11 && p <= 19) {
        angle = 90; 
        cellW = h; cellH = w;
      } else if (p >= 21 && p <= 29) {
        angle = 180;
        cellW = w; cellH = h;
      } else if (p >= 31 && p <= 39) {
        angle = -90;
        cellW = h; cellH = w;
      } else {
        cellW = w; cellH = h;
        if (p === 0) angle = 0;
        if (p === 10) angle = 90;
        if (p === 20) angle = 180;
        if (p === 30) angle = -90;
      }

      container.setAngle(angle);

      const bg = this.add.graphics();
      bg.lineStyle(2, 0x000000, 1);
      bg.fillStyle(0xffffff, 1);
      bg.fillRect(-cellW/2, -cellH/2, cellW, cellH);
      bg.strokeRect(-cellW/2, -cellH/2, cellW, cellH);
      container.add(bg);

      if (cell.color && colorMap[cell.color] !== undefined) {
        const colorHex = colorMap[cell.color];
        const barSize = 20;
        const colorBar = this.add.graphics();
        colorBar.fillStyle(colorHex, 1);
        colorBar.fillRect(-cellW/2, -cellH/2, cellW, barSize);
        colorBar.lineStyle(2, 0x000000, 1);
        colorBar.strokeRect(-cellW/2, -cellH/2, cellW, barSize);
        container.add(colorBar);
      }

      let displayName = cell.name.replace(/^Đường\s+/i, '');
      if (p % 10 !== 0) {
          const words = displayName.split(' ');
          if (words.length > 2) {
            displayName = words.slice(0, 2).join(' ') + '\n' + words.slice(2).join(' ');
          }
      }

      const textY = cell.color ? -cellH/2 + 35 : -cellH/2 + 25;
      const nameText = this.add.text(0, textY, displayName, {
        fontFamily: 'Arial',
        fontSize: p % 10 === 0 ? '16px' : '10px',
        color: '#000000',
        align: 'center',
        wordWrap: { width: cellW - 4 }
      }).setOrigin(0.5, 0);
      container.add(nameText);

      if (cell.price && p % 10 !== 0) {
        const priceText = this.add.text(0, cellH/2 - 10, `$${cell.price}`, {
          fontFamily: 'Arial',
          fontSize: '11px',
          color: '#000000',
          fontStyle: 'bold'
        }).setOrigin(0.5, 0.5);
        container.add(priceText);
      }
      
      if (p % 10 === 0) {
         nameText.setY(0);
         nameText.setOrigin(0.5, 0.5);
         nameText.setAngle(-45);
         nameText.setFontStyle('bold');
      }
    };

    // Lặp qua mảng data 40 ô
    boardData.forEach((cell: any) => {
      const p = cell.position;
      const bounds = this.getCellBounds(p);
      createCell(p, bounds.x, bounds.y, bounds.w, bounds.h, cell);
    });

    // Cấu hình Offset cho 4 góc trong 1 ô
    const getOffset = (index: number) => {
      return {
        x: index % 2 === 0 ? -15 : 15,
        y: index < 2 ? -15 : 15
      };
    };

    // Gọi API lấy vị trí thực tế của người chơi từ Server để đồng bộ
    if (this.sessionId) {
      apiService.getPlayersInSession(this.sessionId).then((data) => {
        if (!data || !Array.isArray(data.players)) return;
        const colors = [0xff0000, 0x0000ff, 0x00ff00, 0xffff00]; // Đỏ, Xanh Dương, Xanh Lá, Vàng
        
        data.players.forEach((p: any, index: number) => {
          const pos = p.position || 0;
          this.positions.set(p.id, pos);
          
          const bounds = this.getCellBounds(pos);
          const token = this.add.graphics();
          token.fillStyle(colors[index % colors.length], 1);
          token.lineStyle(2, 0xffffff, 1);
          token.fillCircle(0, 0, 15);
          token.strokeCircle(0, 0, 15);
          
          const offset = getOffset(index);
          token.setPosition(bounds.cx + offset.x, bounds.cy + offset.y);
          token.setDepth(10);
          
          this.tokens.set(p.id, token);
        });
      }).catch(err => console.error("Lỗi lấy vị trí ban đầu:", err));
    }

    // Kết nối Socket và Lắng nghe di chuyển
    socketService.connect();
    
    // Đăng ký event socket
    // LƯU Ý: Phaser KHÔNG lắng nghe trực tiếp PLAYER_MOVED nữa.
    // Thay vào đó, React (PhaserGame.tsx) sẽ dispatch custom event 'startPlayerMove'
    // sau khi hoàn thành animation lắc/hiện số xúc xắc.
    window.addEventListener('startPlayerMove', this.handleStartPlayerMove);
    socketService.on('PROPERTY_UPGRADED', this.handlePropertyUpgraded);
    socketService.on('PROPERTY_MORTGAGED', this.handlePropertyMortgaged);
    socketService.on('PROPERTY_UNMORTGAGED', this.handlePropertyUnmortgaged);

    // Hủy đăng ký khi Scene bị tắt
    this.events.on('shutdown', () => {
      window.removeEventListener('startPlayerMove', this.handleStartPlayerMove);
      socketService.off('PROPERTY_UPGRADED', this.handlePropertyUpgraded);
      socketService.off('PROPERTY_MORTGAGED', this.handlePropertyMortgaged);
      socketService.off('PROPERTY_UNMORTGAGED', this.handlePropertyUnmortgaged);
    });
  }

  private handleStartPlayerMove = (event: Event) => {
    const data = (event as CustomEvent).detail;
    this.handlePlayerMove(data);
  }

  private handlePlayerMove = (data: any) => {
    const playerId = data.playerId;
    const token = this.tokens.get(playerId);
    if (!token) return;

    const dispatchDone = () => {
      window.dispatchEvent(new CustomEvent('playerAnimationDone', { detail: { playerId } }));
    };

    const isGoToJail = data.landedCell?.type === 'GO_TO_JAIL';
    const fromPos = this.positions.get(playerId) || 0;

    // Tìm playerIndex để biết Offset
    const playerIds = Array.from(this.tokens.keys());
    const playerIndex = playerIds.indexOf(playerId);
    const offsetX = playerIndex % 2 === 0 ? -15 : 15;
    const offsetY = playerIndex < 2 ? -15 : 15;

    const buildPath = (from: number, to: number) => {
      const path: {cx: number, cy: number}[] = [];
      let steps = to - from;
      if (steps < 0) steps += 40;
      if (steps === 0) return path;
      for (let i = 1; i <= steps; i++) {
        const p = (from + i) % 40;
        const bounds = this.getCellBounds(p);
        path.push({ cx: bounds.cx + offsetX, cy: bounds.cy + offsetY });
      }
      return path;
    };

    if (isGoToJail) {
      // Bước 1: Di chuyển bình thường đến ô 30 (VÀO TÙ)
      const pathTo30 = buildPath(fromPos, 30);

      const tweensTo30: Phaser.Types.Tweens.TweenBuilderConfig[] = pathTo30.map((point) => ({
        targets: token,
        x: point.cx,
        y: point.cy,
        duration: 400,
        ease: 'Sine.easeInOut'
      }));

      this.isMoving = true;
      this.tweens.chain({
        tweens: tweensTo30,
        onComplete: () => {
          this.positions.set(playerId, 30);

          // Bước 2: Nhảy thẳng về ô 10 (Thăm Tù) - không qua GO
          const jailBounds = this.getCellBounds(10);
          const jailX = jailBounds.cx + offsetX;
          const jailY = jailBounds.cy + offsetY;

          this.tweens.add({
            targets: token,
            x: jailX,
            y: jailY,
            duration: 400,
            ease: 'Back.easeIn',
            onComplete: () => {
              this.positions.set(playerId, 10);
              this.isMoving = false;
              // Hiệu ứng flash đỏ nhấn mạnh vào tù (không chờ flash xong mới dispatch)
              this.tweens.add({
                targets: token,
                alpha: 0.2,
                duration: 150,
                yoyo: true,
                repeat: 3,
              });
              // Kích hoạt event liền không cần đợi timeout
              dispatchDone();
            }
          });
        }
      });
    } else {
      // Di chuyển bình thường
      const naturalPos = data.naturalPosition ?? data.newPosition;
      const finalPos = data.newPosition;
      const path1 = buildPath(fromPos, naturalPos);

      const tweens1: Phaser.Types.Tweens.TweenBuilderConfig[] = path1.map((point) => ({
        targets: token,
        x: point.cx,
        y: point.cy,
        duration: 400,
        ease: 'Sine.easeInOut'
      }));

      // Xây dựng đường đi lần 2 nếu có thẻ Cơ Hội/Khí Vận di chuyển
      let tweens2: Phaser.Types.Tweens.TweenBuilderConfig[] = [];
      if (naturalPos !== finalPos && !isGoToJail) {
        let isMoveBack = false;
        if (data.chanceCard?.action === 'MOVE_BY' && data.chanceCard.value < 0) {
           isMoveBack = true;
        } else if (data.communityChestCard?.action === 'MOVE_BY' && data.communityChestCard.value < 0) {
           isMoveBack = true;
        }

        const buildPath2 = (from: number, to: number, back: boolean) => {
           const path: {cx: number, cy: number}[] = [];
           if (back) {
               let steps = from - to;
               if (steps < 0) steps += 40;
               if (steps === 0) return path;
               for (let i = 1; i <= steps; i++) {
                   let p = from - i;
                   if (p < 0) p += 40;
                   const bounds = this.getCellBounds(p);
                   path.push({ cx: bounds.cx + offsetX, cy: bounds.cy + offsetY });
               }
           } else {
               let steps = to - from;
               if (steps < 0) steps += 40;
               if (steps === 0) return path;
               for (let i = 1; i <= steps; i++) {
                   const p = (from + i) % 40;
                   const bounds = this.getCellBounds(p);
                   path.push({ cx: bounds.cx + offsetX, cy: bounds.cy + offsetY });
               }
           }
           return path;
        };

        const path2 = buildPath2(naturalPos, finalPos, isMoveBack);
        tweens2 = path2.map((point) => ({
          targets: token,
          x: point.cx,
          y: point.cy,
          duration: 400,
          ease: 'Sine.easeInOut'
        }));
      }

      const allTweens = [...tweens1, ...tweens2];

      if (allTweens.length === 0) {
        // Kích hoạt event liền không cần đợi timeout
        dispatchDone();
        return;
      }

      this.isMoving = true;

      this.tweens.chain({
        tweens: allTweens,
        onComplete: () => {
          this.positions.set(playerId, finalPos);
          this.isMoving = false;

          // Hiển thị thông báo +$200 nếu đi qua hoặc đứng đúng ô GO
          if (data.passedGo) {
            this.showPassGoNotification(token.x, token.y);
          }

          // Kích hoạt event liền không cần đợi timeout
          dispatchDone();
        }
      });
    }
  }

  /**
   * Hiện toast "+$200 — Qua ô GO!" nổi lên và mờ dần
   */
  private showPassGoNotification(x: number, y: number) {
    const toast = this.add.text(x, y - 20, '+$200\nQua ô GO! 🎉', {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#1a6b00',
      strokeThickness: 4,
      align: 'center',
      backgroundColor: '#27ae60',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5, 1).setDepth(20);

    this.tweens.add({
      targets: toast,
      y: y - 90,
      alpha: 0,
      duration: 2000,
      ease: 'Cubic.easeOut',
      onComplete: () => toast.destroy(),
    });
  }

  private handlePropertyUpgraded = (data: any) => {
    const position = data.position;
    const details = data.propertyDetails;
    
    // Xóa đồ họa nhà cũ nếu có
    if (this.housesMap.has(position)) {
      this.housesMap.get(position)?.destroy();
    }
    
    const bounds = this.getCellBounds(position);
    const houseContainer = this.add.graphics();
    houseContainer.setDepth(5);
    
    // Vẽ tương đối so với center của ô
    // Xác định góc của ô
    let angle = 0;
    if (position >= 1 && position <= 9) angle = 0;
    else if (position >= 11 && position <= 19) angle = 90;
    else if (position >= 21 && position <= 29) angle = 180;
    else if (position >= 31 && position <= 39) angle = -90;

    // Dịch chuyển đến center ô, xoay
    // Vì Graphics không xoay quanh center dễ như Container, ta dùng transform
    houseContainer.translateCanvas(bounds.cx, bounds.cy);
    houseContainer.rotateCanvas((angle * Math.PI) / 180);

    const cellH = position % 10 === 0 ? this.cornerSize : this.cornerSize;
    const startY = -cellH / 2 + 10; // Giữa thanh màu

    if (details.hotels > 0) {
      // Vẽ khách sạn (Khối vuông to màu đỏ)
      houseContainer.fillStyle(0xff0000, 1);
      houseContainer.lineStyle(1, 0x000000, 1);
      houseContainer.fillRect(-10, startY - 5, 20, 10);
      houseContainer.strokeRect(-10, startY - 5, 20, 10);
    } else {
      // Vẽ nhà (Khối vuông nhỏ màu xanh lá)
      const houseCount = details.houses || 0;
      const spacing = 12;
      const totalWidth = houseCount * spacing;
      const startX = -totalWidth / 2 + spacing / 2;

      houseContainer.fillStyle(0x00ff00, 1);
      houseContainer.lineStyle(1, 0x000000, 1);
      for (let i = 0; i < houseCount; i++) {
        houseContainer.fillRect(startX + i * spacing - 4, startY - 4, 8, 8);
        houseContainer.strokeRect(startX + i * spacing - 4, startY - 4, 8, 8);
      }
    }

    // Reset transform để không ảnh hưởng
    // Nhưng Graphics method lưu transform vào lệnh vẽ, nên an toàn
    
    // Gắn trở lại toạ độ gốc (undo translate) => KHÔNG CẦN VÌ Graphic transform apply cho từng shape.
    // LƯU Ý: translateCanvas là stateful, phải undo
    houseContainer.rotateCanvas((-angle * Math.PI) / 180);
    houseContainer.translateCanvas(-bounds.cx, -bounds.cy);

    this.housesMap.set(position, houseContainer);
  }

  private handlePropertyMortgaged = (data: any) => {
    const position = data.position;
    if (this.dimMap.has(position)) return; // Already dimmed

    const bounds = this.getCellBounds(position);
    const dimGraphics = this.add.graphics();
    dimGraphics.setDepth(4); // Under houses/tokens, above cell background
    
    dimGraphics.fillStyle(0x000000, 0.6); // 60% black
    dimGraphics.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    
    this.dimMap.set(position, dimGraphics);
  };

  private handlePropertyUnmortgaged = (data: any) => {
    const position = data.position;
    if (this.dimMap.has(position)) {
      this.dimMap.get(position)?.destroy();
      this.dimMap.delete(position);
    }
  };

}
````

## 7. `apps/monopoly_fe/src/components/game/PhaserGame.tsx`

**Vai trò**: Component chính bọc Phaser canvas: khung 3D Diorama, xoay 360° orbit drag, camera presets, HUD, hành động & overlay

````tsx
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as Phaser from 'phaser';
import { gameConfig } from '@/game/config';
import { socketService } from '@/game/services/socket.service';
import PlayerScoreboard from './PlayerScoreboard';
import { AuctionModal } from './AuctionModal';
import { GameOverModal } from './GameOverModal';
import { VoteEndGameModal } from './VoteEndGameModal';
import { Dice3DModal } from './Dice3DModal';
import {
  Dices,
  Briefcase,
  Lock,
  Home,
  Hotel,
  RotateCcw,
  Trash2,
  Siren,
  Zap,
  Sparkles,
  Gift,
  ShieldAlert,
  Coins,
  Train,
  Building2,
  ShoppingCart,
  Flag,
  LogOut,
  RotateCw,
  Compass,
  Eye,
  Flame,
  Check,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react';

export default function PhaserGame({ sessionId, playerId, role = 'PLAYER' }: { sessionId: string; playerId: string, role?: string }) {
  const isSpectator = role === 'SPECTATOR';
  const gameRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [boardData, setBoardData] = useState<any[]>([]);
  const boardDataRef = useRef<any[]>([]);
  useEffect(() => { boardDataRef.current = boardData; }, [boardData]);
  const [myProperties, setMyProperties] = useState<any[]>([]);
  const [diceResult, setDiceResult] = useState<number[] | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [players, setPlayers] = useState<any[]>([]);
  const [currentTurnId, setCurrentTurnId] = useState<string | null>(null);

  const [pendingNextTurnId, setPendingNextTurnId] = useState<string | null>(null);

  const [currentLandedCell, setCurrentLandedCell] = useState<any>(null);
  const [currentPropertyOwnerId, setCurrentPropertyOwnerId] = useState<string | null>(null);
  const [currentPropertyDetails, setCurrentPropertyDetails] = useState<any>(null);
  const [showPropertyDetails, setShowPropertyDetails] = useState(false);

  const [rentToast, setRentToast] = useState<{ amount: number } | null>(null);
  const [rentPaidThisTurn, setRentPaidThisTurn] = useState<number>(0);
  const [passGoToast, setPassGoToast] = useState<boolean>(false);
  const [waitingForAction, setWaitingForAction] = useState(false);

  // Ref lưu data từ PLAYER_MOVED để xử lý khi animation xong
  const pendingMoveDataRef = useRef<any>(null);

  // New state for Task 10
  const [activeCard, setActiveCard] = useState<any>(null);
  const [showJailOptions, setShowJailOptions] = useState(false);

  const [utilityRollPending, setUtilityRollPending] = useState<{ multiplier: number; position: number } | null>(null);
  const [utilityRollResult, setUtilityRollResult] = useState<{ dice1: number; dice2: number; total: number; amount: number } | null>(null);

  const [isAuctionModalOpen, setIsAuctionModalOpen] = useState(false);
  const [auctionData, setAuctionData] = useState<any>(null);

  const [isGameOver, setIsGameOver] = useState(false);
  const [rankingData, setRankingData] = useState<any[]>([]);
  const [voteEndData, setVoteEndData] = useState<{ isOpen: boolean; votes: string[]; threshold: number; proposerId: string } | null>(null);

  const [dice3DData, setDice3DData] = useState<{ isOpen: boolean; dice1: number; dice2: number; moveData: any } | null>(null);

  // 3D Orbit & Rotation state
  const [rotX, setRotX] = useState<number>(58); // pitch angle (isometric default = 58deg)
  const [rotZ, setRotZ] = useState<number>(-45); // yaw angle (isometric default = -45deg)
  const [isDraggingBoard, setIsDraggingBoard] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; startX: number; startZ: number }>({ x: 0, y: 0, startX: 58, startZ: -45 });

  const handleBoardMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'BUTTON' || target.closest('button') || target.closest('input')) return;
    setIsDraggingBoard(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: rotX,
      startZ: rotZ,
    };
  };

  const handleBoardMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingBoard) return;
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;

    const newRotZ = dragStartRef.current.startZ + deltaX * 0.45;
    const newRotX = Math.max(15, Math.min(75, dragStartRef.current.startX - deltaY * 0.35));

    setRotZ(newRotZ);
    setRotX(newRotX);
  };

  const handleBoardMouseUp = () => {
    setIsDraggingBoard(false);
  };

  const [actionToasts, setActionToasts] = useState<Array<{ id: string, message: string, type: 'info' | 'success' | 'warning' | 'error' }>>([]);
  const showActionToast = (message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setActionToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setActionToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const testSessionId = sessionId;
  const currentPlayerId = playerId;

  const playersRef = useRef(players);
  useEffect(() => { playersRef.current = players; }, [players]);

  const commitTurn = useCallback(
    (nextId?: string | null) => {
      const next = nextId ?? pendingNextTurnId;

      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setWaitingForAction(false);
      setActiveCard(null);
      setShowJailOptions(false);
      setUtilityRollPending(null);
      setUtilityRollResult(null);

      if (next) {
        socketService.endTurn(testSessionId, next);
        setPendingNextTurnId(null);
      }
    },
    [pendingNextTurnId, testSessionId],
  );

  const handleDice3DComplete = useCallback(() => {
    if (!dice3DData) return;
    const data = dice3DData.moveData;
    setDice3DData(null);

    if (data.forceStayInJail) {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      showActionToast(`${playerName} không đổ ra đôi. Ở lại tù!`, 'error');
    } else {
      let total = 0;
      if (data.diceResult && data.diceResult.dice1 !== undefined) {
        total = data.diceResult.dice1 + data.diceResult.dice2;
      } else if (Array.isArray(data.diceResult)) {
        total = data.diceResult[0] + data.diceResult[1];
      }
      if (total > 0) {
        const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
        showActionToast(`${playerName} đổ được ${total} - Di chuyển ${total} bước`, 'info');
      }
    }

    setPlayers(prev => prev.map(p =>
      p.id === data.playerId ? { ...p, balance: data.balance, jailTurns: data.jailTurns, ...(data.getOutOfJailFreeCards !== undefined ? { getOutOfJailFreeCards: data.getOutOfJailFreeCards } : {}) } : p
    ));

    window.dispatchEvent(new CustomEvent('startPlayerMove', { detail: data }));

    if (data.passedGo) {
      setPassGoToast(true);
      setTimeout(() => setPassGoToast(false), 3000);
    }
  }, [dice3DData]);

  useEffect(() => {
    if (!gameRef.current) {
      const game = new Phaser.Game(gameConfig);
      game.registry.set('sessionId', testSessionId);
      game.registry.set('playerId', currentPlayerId);
      gameRef.current = game;
      setIsReady(true);
    }
    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, [testSessionId, currentPlayerId]);

  useEffect(() => {
    if (typeof window === 'undefined') return; // chỉ chạy phía client

    const loadData = (retries = 3, delay = 1000) => {
      import('@/game/services/api.service').then(({ apiService }) => {
        const retry = (fn: () => Promise<any>, fallback?: () => void) =>
          fn().catch(() => {
            if (retries > 0) setTimeout(() => loadData(retries - 1, delay * 1.5), delay);
            else fallback?.();
          });

        retry(() => apiService.getBoardData().then(data => setBoardData(data)));

        retry(() => apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          const turnId = data.boardState?.currentTurnId || null;
          setCurrentTurnId(turnId);

          // Phục hồi popup Vote Nghỉ Game
          if (data.boardState && data.boardState.endGameVotes && data.boardState.endGameVotes.length > 0) {
            const activePlayers = (data.players || []).filter((p: any) => p.role === 'PLAYER' && !p.isBankrupt).length;
            const threshold = Math.ceil(activePlayers * 0.75);
            const proposer = (data.players || []).find((p: any) => p.id === data.boardState.endGameVotes[0])?.user?.username || 'Ai đó';
            setVoteEndData({
              isOpen: true,
              votes: data.boardState.endGameVotes,
              threshold,
              proposerId: proposer
            });
          }

          // Phục hồi GAME_OVER
          if (data.boardState && data.boardState.state === 'GAME_OVER' && data.matchHistory) {
            try {
              const ranking = JSON.parse(data.matchHistory.ranking);
              setRankingData(ranking);
              setIsGameOver(true);
            } catch (e) {
              console.error('Failed to parse ranking data on F5', e);
            }
          }

          // Phục hồi popup dựa trên boardState.state
          if (data.boardState && data.boardState.state !== 'WAITING_ROLL' && data.boardState.state !== 'GAME_OVER') {
            if (data.boardState.pendingActionData) {
              try {
                const actionData = JSON.parse(data.boardState.pendingActionData);
                setPendingNextTurnId(actionData.nextTurnId || null);

                if (data.boardState.state === 'WAITING_AUCTION') {
                  setAuctionData(actionData);
                  setIsAuctionModalOpen(true);
                  setWaitingForAction(true); // Để ẩn nút lắc xúc xắc
                } else if (turnId === currentPlayerId) {
                  setWaitingForAction(true);
                  apiService.getBoardData().then(bData => {
                    if (actionData.type === 'BUY_PROPERTY') {
                      const cell = bData.find((c: any) => c.position === actionData.position);
                      setCurrentLandedCell(cell);
                      setCurrentPropertyOwnerId(null);
                    } else if (actionData.type === 'PAY_RENT') {
                      const cell = bData.find((c: any) => c.position === actionData.position);
                      setCurrentLandedCell(cell);
                      setCurrentPropertyOwnerId(actionData.ownerId);
                      setRentPaidThisTurn(actionData.amount);
                    } else if (actionData.type === 'CARD') {
                      setActiveCard(actionData.card);
                    } else if (actionData.type === 'UTILITY_ROLL') {
                      setUtilityRollPending({
                        multiplier: actionData.multiplier,
                        position: actionData.position,
                      });
                      setCurrentPropertyOwnerId(actionData.ownerId);
                    }
                  });
                }
              } catch (e) {
                console.error("Lỗi parse pendingActionData", e);
              }
            }
          } else {
             // Logic trong tù
             const active = data.players.find((p: any) => p.id === turnId);
             if (active && active.jailTurns > 0) {
               setShowJailOptions(true);
               setWaitingForAction(true);
             }
          }
        }));

        retry(() => apiService.getMyProperties(testSessionId, currentPlayerId)
          .then(props => setMyProperties(props)));
      });
    };

    socketService.connect();
    socketService.joinRoom(testSessionId, currentPlayerId);
    loadData();

    return () => {
      socketService.disconnect();
    };
  }, [testSessionId, currentPlayerId]);

  useEffect(() => {
    const handlePlayerMoved = (data: any) => {
      // Lưu data vào ref — sẽ xử lý khi Phaser báo animation xong
      pendingMoveDataRef.current = data;

      // Nếu là di chuyển do thẻ bài hoặc không có xúc xắc thì không chạy animation xúc xắc
      if (data.isCardEffect || (!data.diceResult && !data.forceStayInJail)) {
        setPlayers(prev => prev.map(p =>
          p.id === data.playerId ? { ...p, balance: data.balance, jailTurns: data.jailTurns, ...(data.getOutOfJailFreeCards !== undefined ? { getOutOfJailFreeCards: data.getOutOfJailFreeCards } : {}) } : p
        ));
        window.dispatchEvent(new CustomEvent('startPlayerMove', { detail: data }));
        if (data.passedGo) {
          setPassGoToast(true);
          setTimeout(() => setPassGoToast(false), 3000);
        }
        return;
      }

      let d1 = 1, d2 = 1;
      if (data.diceResult && data.diceResult.dice1 !== undefined) {
        d1 = data.diceResult.dice1;
        d2 = data.diceResult.dice2;
      } else if (Array.isArray(data.diceResult)) {
        d1 = data.diceResult[0] || 1;
        d2 = data.diceResult[1] || 1;
      }

      setIsRolling(false);
      setDice3DData({
        isOpen: true,
        dice1: d1,
        dice2: d2,
        moveData: data,
      });
    };

    const handlePropertyBought = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa mua ${cellName}!`, 'success');

      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? {
          ...p,
          balance: data.newBalance,
          properties: [...(p.properties || []), { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]
        } : p
      ));
      // If I bought it, add to my properties
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => [...prev, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]);
      }
    };

    const handlePropertyUpgraded = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa nâng cấp ${cellName}!`, 'success');

      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? {
          ...p,
          balance: data.newBalance,
          properties: (p.properties || []).map((prop: any) => prop.position === data.position ? { ...prop, houses: data.propertyDetails.houses, hotels: data.propertyDetails.hotels } : prop)
        } : p
      ));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => prev.map(prop => prop.position === data.position ? { ...prop, houses: data.propertyDetails.houses, hotels: data.propertyDetails.hotels } : prop));
      }
    };

    const handleJailFinePaid = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa trả $50 để ra tù!`, 'info');

      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, balance: data.newBalance, jailTurns: 0 } : p
      ));
      // Reset toàn bộ trạng thái tù — cho phép player roll ngay
      setShowJailOptions(false);
      setWaitingForAction(false);
      setPendingNextTurnId(null);
      setCurrentLandedCell(null);
    };

    const handleRentPaid = (data: any) => {
      const payerName = playersRef.current.find(p => p.id === data.payerId)?.user?.username || 'Ai đó';
      const ownerName = playersRef.current.find(p => p.id === data.ownerId)?.user?.username || 'Ai đó';
      if (data.payerId !== currentPlayerId && data.ownerId !== currentPlayerId) {
        showActionToast(`${payerName} vừa nộp tô cho ${ownerName}!`, 'error');
      } else if (data.ownerId === currentPlayerId) {
        showActionToast(`${payerName} vừa nộp tô cho bạn!`, 'success');
      }

      // Cập nhật balance cả người trả lẫn người nhận
      setPlayers(prev => prev.map(p => {
        if (p.id === data.payerId) return { ...p, balance: data.payerNewBalance };
        if (p.id === data.ownerId) return { ...p, balance: data.ownerNewBalance };
        return p;
      }));
      // Dùng nextTurnId từ server — tránh stale closure của pendingNextTurnId
      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setWaitingForAction(false);
      
      if (data.nextTurnId) {
        setCurrentTurnId(data.nextTurnId);
        if (data.payerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
          socketService.endTurn(testSessionId, data.nextTurnId);
        }
      }
    };

    const handleUtilityRentResolved = (data: any) => {
      const payerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const ownerName = playersRef.current.find(p => p.id === data.ownerId)?.user?.username || 'Ai đó';
      
      if (data.playerId !== currentPlayerId && data.ownerId !== currentPlayerId) {
        showActionToast(`${payerName} vừa trả $${data.rentAmount} tiền dịch vụ cho ${ownerName}!`, 'error');
      } else if (data.ownerId === currentPlayerId) {
        showActionToast(`${payerName} vừa trả $${data.rentAmount} tiền dịch vụ cho bạn!`, 'success');
      }

      // Cập nhật balance
      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, balance: data.newBalance } : p
      ));
      // Hiển thị kết quả tung xúc xắc
      setUtilityRollResult({
        dice1: data.utilityDice.dice1,
        dice2: data.utilityDice.dice2,
        total: data.utilityDice.total,
        amount: data.rentAmount,
      });
      setUtilityRollPending(null);
      // Auto-close sau 3s và chuyển lượt
      setTimeout(() => {
        setUtilityRollResult(null);
        commitTurn();
      }, 3000);
    };

    const handlePropertyMortgaged = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      
      if (data.playerId !== currentPlayerId) {
        showActionToast(`${playerName} đã thế chấp ${cellName}!`, 'warning');
      } else {
        showActionToast(`Bạn đã thế chấp ${cellName} và nhận được $${data.mortgageValue}!`, 'success');
      }

      setPlayers(prev => prev.map(p => p.id === data.playerId ? {
        ...p,
        balance: data.newBalance,
        properties: (p.properties || []).map((prop: any) => prop.position === data.position ? { ...prop, isMortgaged: true } : prop)
      } : p));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => prev.map(prop => prop.position === data.position ? { ...prop, isMortgaged: true } : prop));
      }
      setCurrentPropertyDetails((prev: any) => prev ? { ...prev, isMortgaged: true } : prev);
    };

    const handlePropertyUnmortgaged = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} đã chuộc lại ${cellName}!`, 'info');

      setPlayers(prev => prev.map(p => p.id === data.playerId ? {
        ...p,
        balance: data.newBalance,
        properties: (p.properties || []).map((prop: any) => prop.position === data.position ? { ...prop, isMortgaged: false } : prop)
      } : p));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => prev.map(prop => prop.position === data.position ? { ...prop, isMortgaged: false } : prop));
      }
      setCurrentPropertyDetails((prev: any) => prev ? { ...prev, isMortgaged: false } : prev);
    };

    const handleJailCardUsed = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa dùng thẻ ra tù!`, 'info');

      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, getOutOfJailFreeCards: data.getOutOfJailFreeCards, jailTurns: 0 } : p));
      setShowJailOptions(false);
      setWaitingForAction(false);
      setPendingNextTurnId(null);
      setCurrentLandedCell(null);
    };

    const handleGameReset = () => { 
      // Re-fetch React state
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          setCurrentTurnId(data.boardState?.currentTurnId || null);
        });
        apiService.getMyProperties(testSessionId, currentPlayerId).then(props => {
          setMyProperties(props);
        });
      });
      // Restart Phaser Scene
      if (gameRef.current) {
        gameRef.current.scene.keys.MainScene.scene.restart({ sessionId: testSessionId, playerId: currentPlayerId });
      }
    };

    const handleRoomDeleted = () => {
      localStorage.removeItem('monopoly_roomId');
      alert('Phòng đã bị xóa bởi một người chơi khác!');
      window.location.reload();
    };

    const handlePlayerJoined = () => {
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          setCurrentTurnId(data.boardState?.currentTurnId || null);
        });
      });
    };

    const handleTurnEnded = (data: any) => {
      setCurrentTurnId(data.nextTurnId);
      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setActiveCard(null);
      setUtilityRollPending(null);
      setUtilityRollResult(null);

      // Nếu người chơi sắp tới lượt đang ở tù, mở luôn modal ở đây thay vì
      // chỉ dựa vào effect riêng (tránh race khiến modal không hiện ở lượt tù đầu tiên)
      const nextPlayer = playersRef.current.find(p => p.id === data.nextTurnId);
      if (nextPlayer && nextPlayer.jailTurns > 0) {
        setShowJailOptions(true);
        setWaitingForAction(true);
      } else {
        setShowJailOptions(false);
        setWaitingForAction(false);
      }

      pendingMoveDataRef.current = null; // Clear pending move to prevent stale popups if animation finishes late
    };

    const handleAuctionStarted = (data: any) => {
      setAuctionData(data);
      setIsAuctionModalOpen(true);
      setCurrentLandedCell(null); 
      setWaitingForAction(true);
    };

    const handleAuctionUpdated = (data: any) => {
      setAuctionData(data);
    };

    const handleAuctionEnded = (data: any) => {
      setAuctionData(null);
      setIsAuctionModalOpen(false);
      
      if (data.winnerId !== null) {
        const winnerName = playersRef.current.find(p => p.id === data.winnerId)?.user?.username || 'Ai đó';
        const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
        showActionToast(`${winnerName} đã trúng đấu giá ${cellName} với giá $${data.finalPrice}!`, 'success');
        
        setPlayers(prev => prev.map(p =>
          p.id === data.winnerId ? {
            ...p,
            balance: p.balance - data.finalPrice,
            properties: [...(p.properties || []), { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]
          } : p
        ));
        if (data.winnerId === currentPlayerId) {
          setMyProperties(prev => [...prev, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]);
        }
      } else {
        showActionToast('Phiên đấu giá kết thúc, không ai mua.', 'info');
      }

      setPendingNextTurnId(data.nextTurnId);
      commitTurn(data.nextTurnId);
    };

    const handlePlayerBankrupt = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      showActionToast(`${playerName} ĐÃ PHÁ SẢN!`, 'error');
      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, isBankrupt: true } : p));
      
      // Clear their properties locally
      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, properties: [] } : p));
    };

    const handlePlayerLeft = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      showActionToast(`${playerName} đã rời phòng.`, 'warning');
    };

    const handleVoteEndUpdated = (data: any) => {
      setVoteEndData({
        isOpen: true,
        votes: data.votes,
        threshold: data.threshold,
        proposerId: data.votes[0],
      });
    };

    const handleVoteEndCancelled = () => {
      setVoteEndData(null);
      showActionToast('Đề xuất nghỉ game đã bị từ chối. Trò chơi vẫn tiếp tục!', 'info');
    };

    const handleGameOver = (data: any) => {
      setRankingData(data.ranking);
      setIsGameOver(true);
      setVoteEndData(null); // Close voting modal if open
    };

    const handleRollError = (msg: string) => {
      setIsRolling(false);
      showActionToast(`Lỗi tung xúc xắc: ${msg}`, 'error');
    };

    socketService.on('PLAYER_MOVED', handlePlayerMoved);
    socketService.on('PROPERTY_BOUGHT', handlePropertyBought);
    socketService.on('PROPERTY_UPGRADED', handlePropertyUpgraded);
    socketService.on('JAIL_FINE_PAID', handleJailFinePaid);
    socketService.on('RENT_PAID', handleRentPaid);
    socketService.on('UTILITY_RENT_RESOLVED', handleUtilityRentResolved);
    socketService.on('PROPERTY_MORTGAGED', handlePropertyMortgaged);
    socketService.on('PROPERTY_UNMORTGAGED', handlePropertyUnmortgaged);
    socketService.on('JAIL_CARD_USED', handleJailCardUsed);
    socketService.on('GAME_RESET', handleGameReset);
    socketService.on('ROOM_DELETED', handleRoomDeleted);
    socketService.on('PLAYER_JOINED', handlePlayerJoined);
    socketService.on('TURN_ENDED', handleTurnEnded);
    socketService.on('AUCTION_STARTED', handleAuctionStarted);
    socketService.on('AUCTION_UPDATED', handleAuctionUpdated);
    socketService.on('AUCTION_ENDED', handleAuctionEnded);
    socketService.on('PLAYER_BANKRUPT', handlePlayerBankrupt);
    socketService.on('PLAYER_LEFT', handlePlayerLeft);
    socketService.on('VOTE_END_UPDATED', handleVoteEndUpdated);
    socketService.on('VOTE_END_CANCELLED', handleVoteEndCancelled);
    socketService.on('GAME_OVER', handleGameOver);
    socketService.on('ROLL_ERROR', handleRollError);

    return () => {
      socketService.off('PLAYER_MOVED', handlePlayerMoved);
      socketService.off('PROPERTY_BOUGHT', handlePropertyBought);
      socketService.off('PROPERTY_UPGRADED', handlePropertyUpgraded);
      socketService.off('JAIL_FINE_PAID', handleJailFinePaid);
      socketService.off('RENT_PAID', handleRentPaid);
      socketService.off('UTILITY_RENT_RESOLVED', handleUtilityRentResolved);
      socketService.off('PROPERTY_MORTGAGED', handlePropertyMortgaged);
      socketService.off('PROPERTY_UNMORTGAGED', handlePropertyUnmortgaged);
      socketService.off('JAIL_CARD_USED', handleJailCardUsed);
      socketService.off('GAME_RESET', handleGameReset);
      socketService.off('ROOM_DELETED', handleRoomDeleted);
      socketService.off('PLAYER_JOINED', handlePlayerJoined);
      socketService.off('TURN_ENDED', handleTurnEnded);
      socketService.off('AUCTION_STARTED', handleAuctionStarted);
      socketService.off('AUCTION_UPDATED', handleAuctionUpdated);
      socketService.off('AUCTION_ENDED', handleAuctionEnded);
      socketService.off('PLAYER_BANKRUPT', handlePlayerBankrupt);
      socketService.off('PLAYER_LEFT', handlePlayerLeft);
      socketService.off('VOTE_END_UPDATED', handleVoteEndUpdated);
      socketService.off('VOTE_END_CANCELLED', handleVoteEndCancelled);
      socketService.off('GAME_OVER', handleGameOver);
      socketService.off('ROLL_ERROR', handleRollError);
    };
  }, [currentTurnId, testSessionId, currentPlayerId, commitTurn]);

  // ─── Xử lý sau khi animation Phaser hoàn thành ────────────────────────────
  useEffect(() => {
    const onAnimationDone = () => {
      const data = pendingMoveDataRef.current;
      if (!data) return;
      pendingMoveDataRef.current = null;

      // Tắt popup xúc xắc ngay và hiện logic ô đất
      setDiceResult(null);

      // Cập nhật position của player sau khi animation xong
      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, position: data.newPosition } : p
      ));

      const isPropertyCell =
        data.landedCell &&
        ['PROPERTY', 'RAILROAD', 'UTILITY'].includes(data.landedCell.type);

      const isSpecialCell =
        data.landedCell &&
        ['CHANCE', 'COMMUNITY_CHEST', 'INCOME_TAX', 'LUXURY_TAX', 'GO_TO_JAIL'].includes(data.landedCell.type);

      if (isPropertyCell) {
        if (data.landedCell.type === 'UTILITY' && data.needsUtilityRoll) {
          setUtilityRollPending({
            multiplier: data.utilityMultiplier,
            position: data.landedCell.position,
          });
          setCurrentPropertyOwnerId(data.propertyOwnerId ?? null);
          setWaitingForAction(true);
          setPendingNextTurnId(data.nextTurnId ?? null);
        } else {
          setCurrentLandedCell(data.landedCell);
          setCurrentPropertyOwnerId(data.propertyOwnerId ?? null);
          setCurrentPropertyDetails(data.propertyDetails ?? null);
          setShowPropertyDetails(false);
          setWaitingForAction(true);
          if (data.rentPaid > 0) {
            setRentPaidThisTurn(data.rentPaid);
            setRentToast({ amount: data.rentPaid });
            setTimeout(() => setRentToast(null), 4000);
          }
          setPendingNextTurnId(data.nextTurnId ?? null);
        }
      } else if (isSpecialCell) {
        if ((data.chanceCard || data.communityChestCard) && !data.isCardEffect) {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          showActionToast(`${playerName} vừa rút thẻ ${data.chanceCard ? 'Cơ Hội' : 'Khí Vận'}!`, 'info');
          setActiveCard(data.chanceCard || data.communityChestCard);
          setWaitingForAction(true);
          setPendingNextTurnId(data.nextTurnId ?? null);
        } else if (data.landedCell.type === 'GO_TO_JAIL') {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          showActionToast(`${playerName} vừa bị bắt vào tù!`, 'error');
          if (data.nextTurnId) setCurrentTurnId(data.nextTurnId);
        } else {
          if (data.landedCell.type === 'INCOME_TAX' || data.landedCell.type === 'LUXURY_TAX') {
            const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
            const taxAmount = data.landedCell.price || 0;
            showActionToast(`${playerName} vừa bị nộp thuế $${taxAmount}!`, 'warning');
          }
          if (data.nextTurnId) {
            setCurrentTurnId(data.nextTurnId);
            setWaitingForAction(false); // Quan trọng để mở khóa nút tung xúc xắc hoặc cho phép chuyển turn
            if (data.playerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
              socketService.endTurn(testSessionId, data.nextTurnId);
            }
          }
        }
      } else {
        if (data.nextTurnId) {
          setCurrentTurnId(data.nextTurnId);
          setWaitingForAction(false);
          if (data.playerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
            socketService.endTurn(testSessionId, data.nextTurnId);
          }
        }
      }
    };

    window.addEventListener('playerAnimationDone', onAnimationDone);
    return () =>
      window.removeEventListener('playerAnimationDone', onAnimationDone);
  }, [currentPlayerId, testSessionId]);

  useEffect(() => {
    // If turn changed and player is in jail, show options (only if it's MY turn)
    if (currentTurnId && currentTurnId === currentPlayerId && !pendingMoveDataRef.current) {
      const p = players.find(p => p.id === currentTurnId);
      if (p && p.jailTurns > 0) {
        setShowJailOptions(true);
        setWaitingForAction(true);
      }
    }
  }, [currentTurnId, players, currentPlayerId]);

  const handleRollDice = () => {
    if (isRolling || waitingForAction || !currentTurnId) return;
    setIsRolling(true);
    setCurrentLandedCell(null);
    socketService.rollDice(testSessionId, currentTurnId);
  };

  const handleBuyProperty = () => {
    if (!currentTurnId || !currentLandedCell) return;
    socketService.buyProperty(testSessionId, currentTurnId, currentLandedCell.position);
    commitTurn();
  };

  const handleSkipProperty = () => {
    if (pendingNextTurnId && currentLandedCell) {
      socketService.declineProperty(testSessionId, currentLandedCell.position, pendingNextTurnId);
    }
    setCurrentLandedCell(null);
  };

  const handleUpgradeProperty = () => {
    if (!currentTurnId || !currentLandedCell) return;
    socketService.upgradeProperty(testSessionId, currentTurnId, currentLandedCell.position);
    commitTurn();
  };

  const handleSkipUpgrade = () => commitTurn();
  const handleAcknowledgeRent = () => {
    // Gọi PAY_RENT — server sẽ trừ tiền thực sự và broadcast RENT_PAID
    if (!currentTurnId || !currentLandedCell) return;
    socketService.payRent(testSessionId, currentTurnId, currentLandedCell.position);
    // commitTurn sẽ chạy sau khi nhận RENT_PAID
  };
  const handleAcknowledgeCard = () => {
    if (!currentTurnId || !activeCard) return;
    socketService.applyCardEffect(testSessionId, currentTurnId, activeCard);
    setActiveCard(null); // Đóng modal và chờ hiệu ứng di chuyển/trừ tiền từ backend
  };

  const handlePayJailFine = () => {
    if (!currentTurnId) return;
    socketService.payJailFine(testSessionId, currentTurnId);
  };

  const handleUseJailCard = () => {
    if (!currentTurnId) return;
    socketService.useJailCard(testSessionId, currentTurnId);
  };

  const handleRollForJail = () => {
    // Bypass waitingForAction guard — gọi thẳng socket vì jail modal đang giữ waitingForAction=true
    if (isRolling || !currentTurnId) return;
    setShowJailOptions(false);
    setWaitingForAction(false);
    setIsRolling(true);
    setCurrentLandedCell(null);
    socketService.rollDice(testSessionId, currentTurnId);
  };

  const handleRollUtility = () => {
    if (!currentTurnId || !utilityRollPending) return;
    socketService.rollUtility(testSessionId, currentTurnId, utilityRollPending.position);
  };

  const handleResetGame = () => socketService.resetGame(testSessionId);

  const handleUnmortgageProperty = () => {
    if (!currentTurnId || !currentLandedCell) return;
    socketService.unmortgageProperty(
      testSessionId,
      currentTurnId,
      currentLandedCell.position,
    );
  };

  const currentTurnPlayer = players.find((p) => p.id === currentTurnId) ?? null;
  const currentTurnName = currentTurnPlayer?.user?.username ?? null;
  const currentTurnBalance: number = currentTurnPlayer?.balance ?? 0;
  const currentPlayerProperties = myProperties;
  const canRoll = isReady && !isRolling && !waitingForAction && !!currentTurnId && currentTurnId === currentPlayerId;

  return (
    <div className="flex items-center justify-center min-h-screen bg-sky-island w-full overflow-hidden relative text-slate-900 font-sans select-none">
      {/* Drifting Sky Clouds backdrop */}
      <div className="cloud-particle w-96 h-96 -top-20 -left-20" />
      <div className="cloud-particle w-[500px] h-[500px] top-1/3 -right-32" style={{ animationDelay: '-8s' }} />
      <div className="cloud-particle w-80 h-80 -bottom-20 left-1/4" style={{ animationDelay: '-16s' }} />

      <PlayerScoreboard
        sessionId={testSessionId}
        currentPlayerId={currentPlayerId}
        players={players}
        currentTurnId={currentTurnId}
      />

      {/* 3D Diorama Orbit Scene */}
      <div 
        className="diorama-perspective-scene z-10 cursor-grab active:cursor-grabbing"
        onMouseDown={handleBoardMouseDown}
        onMouseMove={handleBoardMouseMove}
        onMouseUp={handleBoardMouseUp}
        onMouseLeave={handleBoardMouseUp}
      >
        {/* Island Shadow */}
        <div 
          className="diorama-island-shadow"
          style={{
            transform: `rotateX(${rotX}deg) rotateZ(${rotZ}deg) translateZ(-60px)`,
            transition: isDraggingBoard ? 'none' : 'transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        />

        {/* 3D Floating Island Block Container */}
        <div
          className="diorama-island-block shadow-2xl rounded-2xl"
          style={{
            transform: `rotateX(${rotX}deg) rotateZ(${rotZ}deg) scale(0.9)`,
            transition: isDraggingBoard ? 'none' : 'transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          {/* Top Board surface (Phaser Canvas) */}
          <div
            id="phaser-container"
            className="w-[800px] h-[800px] rounded-xl overflow-hidden shadow-inner border-4 border-amber-300/80 bg-white"
          />

          {/* 3D Extruded Pedestal Side Walls */}
          <div className="diorama-wall diorama-wall-bottom rounded-b-lg" />
          <div className="diorama-wall diorama-wall-right rounded-r-lg" />
          <div className="diorama-wall diorama-wall-left rounded-l-lg" />
          <div className="diorama-wall diorama-wall-top rounded-t-lg" />
        </div>
      </div>

      {/* Floating 3D Orbit Control Bar */}
      <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-50 bg-white/95 backdrop-blur-md px-5 py-3 rounded-full shadow-2xl border-4 border-white/60 flex items-center gap-3">
        <button
          onClick={() => setRotZ(prev => prev - 90)}
          className="btn-3d-base btn-3d-slate p-2.5 text-xs rounded-full flex items-center justify-center"
          title="Xoay Trái 90°"
        >
          <RotateCcw className="w-4 h-4 text-slate-700" />
        </button>
        <button
          onClick={() => setRotZ(prev => prev + 90)}
          className="btn-3d-base btn-3d-slate p-2.5 text-xs rounded-full flex items-center justify-center"
          title="Xoay Phải 90°"
        >
          <RotateCw className="w-4 h-4 text-slate-700" />
        </button>

        <div className="h-6 w-[2px] bg-slate-200 mx-1" />

        <button
          onClick={() => { setRotX(58); setRotZ(-45); }}
          className={`btn-3d-base px-3.5 py-2 text-xs flex items-center gap-1.5 ${rotX === 58 && rotZ === -45 ? 'btn-3d-emerald' : 'btn-3d-slate'}`}
        >
          <Compass className="w-4 h-4" /> 🎲 ISOMETRIC 3D
        </button>

        <button
          onClick={() => { setRotX(0); setRotZ(0); }}
          className={`btn-3d-base px-3.5 py-2 text-xs flex items-center gap-1.5 ${rotX === 0 && rotZ === 0 ? 'btn-3d-emerald' : 'btn-3d-slate'}`}
        >
          <Eye className="w-4 h-4" /> 📐 PHẲNG TOP-DOWN
        </button>
      </div>

      <div className="absolute top-10 right-10 z-50 flex gap-2">
        <button onClick={() => currentTurnId && socketService.forceGoToJail(testSessionId, currentTurnId)} className="btn-3d-base btn-3d-slate py-2 px-3 text-xs flex items-center gap-1"><Siren className="w-3.5 h-3.5 text-red-500" /> TEST VÀO TÙ</button>
        <button onClick={handleResetGame} className="btn-3d-base btn-3d-gold py-2 px-3 text-xs flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5 text-amber-100" /> RESET DATA</button>
        <button onClick={() => { if(confirm('Bạn có chắc muốn xóa phòng này? Tất cả người chơi sẽ bị đuổi ra sảnh.')) socketService.deleteRoom(testSessionId); }} className="btn-3d-base btn-3d-ruby py-2 px-3 text-xs flex items-center gap-1"><Trash2 className="w-3.5 h-3.5 text-white" /> XÓA PHÒNG</button>
      </div>

      {/* ── Inventory Panel ─────────────────────────────────────────────────── */}
      {!isSpectator && (
        <div className="absolute top-24 right-10 w-80 bg-white/95 text-slate-900 backdrop-blur-md rounded-3xl p-5 shadow-2xl border-4 border-white/60 flex flex-col z-50 max-h-[72vh]">
        <div className="text-slate-900 font-display font-black text-lg mb-3 border-b-2 border-sky-100 pb-2.5 flex justify-between items-center tracking-wider">
          <span className="flex items-center gap-1.5"><Briefcase className="w-4 h-4 text-emerald-600" /> TÀI SẢN CỦA BẠN</span>
          <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 font-display text-xs px-2.5 py-0.5 rounded-full font-bold">{currentPlayerProperties.length}</span>
        </div>
        <div className="overflow-y-auto flex flex-col gap-2.5 pr-1.5 custom-scrollbar">
          {currentPlayerProperties.length === 0 ? (
            <div className="text-slate-400 text-xs text-center py-8 italic border-2 border-dashed border-sky-200 rounded-2xl font-medium">Chưa sở hữu tài sản nào</div>
          ) : (
            currentPlayerProperties.map((prop: any) => {
              const cellDef = boardData.find(c => c.position === prop.position);
              if (!cellDef) return null;
              const isMortgaged = prop.isMortgaged;
              const hasHouses = prop.houses > 0 || prop.hotels > 0;
              const mortgageValue = (cellDef.price || 0) / 2;
              const unmortgageCost = Math.ceil(mortgageValue * 1.1);
              const isMyTurn = currentTurnId === currentPlayerId;

              return (
                <div key={prop.position} className={`bg-sky-50 rounded-2xl p-3 flex flex-col gap-2.5 border-l-4 shadow-sm ${isMortgaged ? 'border-red-500 opacity-70' : 'border-emerald-500'}`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-slate-900 font-bold text-sm leading-tight">{cellDef.name}</div>
                      <div className="text-slate-500 text-xs mt-1 font-semibold flex items-center gap-1">
                        {isMortgaged ? (
                          <><Lock className="w-3.5 h-3.5 text-red-500 inline" /> Đang thế chấp</>
                        ) : hasHouses ? (
                          <><Home className="w-3.5 h-3.5 text-emerald-600 inline" /> {prop.houses} Nhà, <Hotel className="w-3.5 h-3.5 text-amber-600 inline ml-1" /> {prop.hotels} KS</>
                        ) : (
                          <><Sparkles className="w-3.5 h-3.5 text-slate-400 inline" /> Chưa xây nhà</>
                        )}
                      </div>
                    </div>
                    {isMortgaged ? (
                      <button
                        onClick={() => socketService.unmortgageProperty(testSessionId, currentPlayerId, prop.position)}
                        disabled={currentTurnBalance < unmortgageCost || !isMyTurn}
                        className="btn-3d-base btn-3d-emerald text-xs py-1.5 px-3 ml-2"
                      >
                        CHUỘC ${unmortgageCost}
                      </button>
                    ) : (
                      <button
                        onClick={() => socketService.mortgageProperty(testSessionId, currentPlayerId, prop.position)}
                        disabled={hasHouses || !isMyTurn}
                        className="btn-3d-base btn-3d-ruby text-xs py-1.5 px-3 ml-2"
                        title={hasHouses ? 'Cần bán nhà/khách sạn trước' : 'Thế chấp nhận nửa giá'}
                      >
                        THẾ CHẤP +${mortgageValue}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}

      {/* ── Unified Dice Modal ──────────────────────────────────────────────── */}
      {(isRolling || diceResult || utilityRollPending || utilityRollResult) && (
        <div className="absolute inset-0 z-[110] flex items-center justify-center bg-slate-900/60 backdrop-blur-md pointer-events-auto">
          <div className="bg-white text-slate-900 border-4 border-emerald-400 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.25)] p-8 max-w-sm w-full text-center relative">
            <div className="text-emerald-600 font-display font-black text-xl mb-4 uppercase tracking-wider drop-shadow-sm flex items-center justify-center gap-2">
              {utilityRollPending || utilityRollResult ? <><Zap className="w-5 h-5 text-amber-500" /> TIỀN ĐIỆN / NƯỚC</> : <><Dices className="w-5 h-5 text-amber-500" /> TUNG XÚC XẮC</>}
            </div>

            {/* Icon xúc xắc — xoay khi lắc, đứng yên khi hiện số */}
            {!utilityRollPending && !utilityRollResult && (
              <div className="flex flex-col items-center mb-4">
                <div className={`mb-3 transition-all ${isRolling ? 'animate-spin text-amber-500' : 'text-amber-500 drop-shadow-md'}`}>
                  <Dices className="w-16 h-16" />
                </div>
                {isRolling && (
                  <div className="text-slate-500 font-display font-black animate-pulse tracking-widest text-xs">ĐANG LẮC...</div>
                )}

                {/* Hiện số bên dưới khi lắc xong */}
                {diceResult && !isRolling && (
                  <div className="mt-3 flex flex-col items-center gap-3">
                    <div className="flex gap-4">
                      <div className="bg-sky-50 w-20 h-20 flex items-center justify-center rounded-2xl border-2 border-amber-400 text-amber-600 font-display font-black text-4xl shadow-inner">
                        {Array.isArray(diceResult) ? diceResult[0] : ((diceResult as any)?.dice1 || '?')}
                      </div>
                      <div className="bg-sky-50 w-20 h-20 flex items-center justify-center rounded-2xl border-2 border-amber-400 text-amber-600 font-display font-black text-4xl shadow-inner">
                        {Array.isArray(diceResult) ? diceResult[1] : ((diceResult as any)?.dice2 || '?')}
                      </div>
                    </div>
                    <div className="text-slate-600 text-sm font-bold">
                      Tổng bước: <span className="text-emerald-600 font-display font-black text-2xl">
                        {Array.isArray(diceResult) ? diceResult[0] + diceResult[1] : (diceResult as any)?.total}
                      </span>
                    </div>
                    {Array.isArray(diceResult) && diceResult[0] === diceResult[1] && (
                      <div className="text-amber-600 font-display font-black text-lg animate-bounce flex items-center gap-1">
                        <Sparkles className="w-5 h-5 text-amber-500" /> TUNG ĐÚP! ĐI TIẾP!
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Utility Roll — section riêng */}
            {utilityRollPending && !utilityRollResult && (
              <>
                <div className="text-slate-700 text-base mb-2 font-bold">
                  Nhân hệ số: <span className="text-amber-600 font-display font-black text-3xl">&times;{utilityRollPending.multiplier}</span>
                </div>
                <div className="text-slate-500 text-xs mb-6 font-semibold">Tung xúc xắc để xác định tiền phải trả!</div>
                {currentTurnId === currentPlayerId ? (
                  <button
                    onClick={handleRollUtility}
                    className="btn-3d-base btn-3d-gold w-full py-4 text-lg flex items-center justify-center gap-2"
                  >
                    <Dices className="w-5 h-5" /> TUNG NGAY
                  </button>
                ) : (
                  <div className="text-amber-600 italic font-black text-base animate-pulse mt-4">Đang chờ {currentTurnName} tung xúc xắc...</div>
                )}
              </>
            )}

            {/* Utility Roll Result */}
            {utilityRollResult && (
              <div className="flex flex-col items-center gap-3">
                <div className="flex gap-4">
                  <div className="bg-sky-50 w-20 h-20 flex items-center justify-center rounded-2xl border-2 border-amber-400 text-amber-600 font-display font-black text-4xl shadow-inner">
                    {utilityRollResult.dice1 || '?'}
                  </div>
                  <div className="bg-sky-50 w-20 h-20 flex items-center justify-center rounded-2xl border-2 border-amber-400 text-amber-600 font-display font-black text-4xl shadow-inner">
                    {utilityRollResult.dice2 || '?'}
                  </div>
                </div>
                <div className="text-slate-600 text-base font-bold">=&nbsp;{utilityRollResult.total} &times; hệ số</div>
                <div className="text-red-600 font-display font-black text-3xl">-${utilityRollResult.amount}</div>
                <div className="text-slate-400 text-xs animate-pulse font-medium">Tự đóng sau 3 giây...</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Card Modal ────────────────────────────────────────────────────── */}
      {activeCard && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md">
          <div className={`bg-white text-slate-900 border-4 ${activeCard.type === 'CHANCE' ? 'border-amber-400' : 'border-emerald-400'} rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.25)] p-8 max-w-sm w-full text-center relative`}>
            <div className={`font-display font-black text-xl uppercase tracking-wider mb-3 drop-shadow-sm flex items-center justify-center gap-2 ${activeCard.type === 'CHANCE' ? 'text-amber-600' : 'text-emerald-600'}`}>
              {activeCard.type === 'CHANCE' ? <><Sparkles className="w-5 h-5 text-amber-500" /> THẺ CƠ HỘI</> : <><Gift className="w-5 h-5 text-emerald-500" /> THẺ KHÍ VẬN</>}
            </div>
            <div className="bg-sky-50 p-5 rounded-2xl border-2 border-sky-200 text-lg font-extrabold leading-relaxed mb-6 text-slate-800 italic shadow-inner">
              "{activeCard.text}"
            </div>
            {currentTurnId === currentPlayerId && !isSpectator ? (
              <button onClick={handleAcknowledgeCard} className="btn-3d-base btn-3d-emerald w-full py-4 text-base flex items-center justify-center gap-2">
                <Check className="w-5 h-5" /> ĐÃ HIỂU
              </button>
            ) : (
              <div className="text-slate-500 italic text-sm font-extrabold animate-pulse">Đang chờ {currentTurnName} đọc thẻ...</div>
            )}
          </div>
        </div>
      )}

      {/* ── Jail Options Modal ────────────────────────────────────────────── */}
      {showJailOptions && currentTurnId && !isSpectator && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md">
          <div className="bg-white text-slate-900 border-4 border-red-400 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.25)] p-8 max-w-sm w-full text-center relative">
            <div className="text-red-600 font-display font-black text-3xl mb-2 uppercase tracking-wide flex items-center justify-center gap-2">
              <ShieldAlert className="w-8 h-8 text-red-500" /> ĐANG Ở TÙ!
            </div>
            <div className="text-slate-500 text-xs font-semibold mb-6">Bạn muốn thoát tù bằng cách nào?</div>
            <div className="flex flex-col gap-3.5">
              <button onClick={handlePayJailFine} disabled={currentTurnBalance < 50} className="btn-3d-base btn-3d-emerald w-full py-3.5 text-base flex items-center justify-center gap-2">
                <Coins className="w-5 h-5 text-white" /> ĐÓNG PHẠT $50
              </button>
              {currentTurnPlayer?.getOutOfJailFreeCards > 0 && (
                <button onClick={handleUseJailCard} className="btn-3d-base btn-3d-gold w-full py-3.5 text-base flex items-center justify-center gap-2">
                  <Sparkles className="w-5 h-5 text-white" /> DÙNG THẺ MIỄN VÀO TÙ
                </button>
              )}
              <button onClick={handleRollForJail} className="btn-3d-base btn-3d-slate w-full py-3.5 text-base flex items-center justify-center gap-2">
                <Dices className="w-5 h-5 text-slate-700" /> TUNG XÚC XẮC ĐÔI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Property Modal ─────────────────────────────────────────────────── */}
      {currentLandedCell && (() => {
        const cell = currentLandedCell;
        const ownerId = currentPropertyOwnerId;
        const details = currentPropertyDetails;
        const ownerName = ownerId ? (players.find(p => p.id === ownerId)?.user?.username || 'Ai đó') : null;
        const isMyLand = ownerId === currentTurnId;
        const isOpponentLand = ownerId !== null && ownerId !== currentTurnId;
        const isForSale = ownerId === null;

        const colorMap: Record<string, string> = {
          BROWN: 'bg-amber-800', LIGHT_BLUE: 'bg-cyan-400', PINK: 'bg-pink-400',
          ORANGE: 'bg-orange-500', RED: 'bg-red-600', YELLOW: 'bg-yellow-400',
          GREEN: 'bg-emerald-600', DARK_BLUE: 'bg-blue-700',
        };
        const colorBar = cell.color ? colorMap[cell.color] || 'bg-slate-500' : null;

        const mortgageValue = Math.floor((cell.price || 0) / 2);
        const unmortgageCost = Math.ceil(mortgageValue * 1.1);

        return (
          <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md">
            <div className="bg-white text-slate-900 border-4 border-sky-300 rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)] max-w-sm w-full overflow-hidden relative">
              {/* Color bar */}
              {colorBar && <div className={`h-4 w-full ${colorBar} shadow-md`} />}

              <div className="p-6 space-y-4">
                {/* Header */}
                <div>
                  <div className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-1 flex items-center gap-1">
                    {cell.type === 'UTILITY' ? <><Zap className="w-3.5 h-3.5 text-amber-500 inline" /> Công Ty Tiện Ích</> : cell.type === 'RAILROAD' ? <><Train className="w-3.5 h-3.5 text-cyan-600 inline" /> Ga Tàu</> : <><Building2 className="w-3.5 h-3.5 text-emerald-600 inline" /> Khu Đất</>}
                    {cell.color && <span className="ml-2 text-slate-400">· {cell.color}</span>}
                  </div>
                  <div className="font-display font-black text-2xl text-amber-600 drop-shadow-sm">{cell.name}</div>
                </div>

                {/* Owner */}
                {ownerName && (
                  <div className={`text-xs font-bold flex items-center gap-1 ${isMyLand ? 'text-emerald-600' : 'text-red-600'}`}>
                    <Home className="w-3.5 h-3.5 inline" />
                    {isMyLand
                      ? (ownerId === currentPlayerId ? 'Đất của bạn' : `Đất của ${ownerName}`)
                      : `Chủ sở hữu: ${ownerName}`}
                  </div>
                )}
                {details?.isMortgaged && (
                  <div className="text-xs font-bold text-red-600 bg-red-100 border border-red-300 rounded-xl px-3 py-1 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-red-500" /> ĐANG THẾ CHẤP
                  </div>
                )}

                <div className="border-t border-sky-100 pt-3">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Giá niêm yết</span>
                    <span className="font-display font-black text-emerald-600 text-2xl">${cell.price}</span>
                  </div>

                  <button 
                    onClick={() => setShowPropertyDetails(!showPropertyDetails)}
                    className="w-full py-2 bg-sky-50 hover:bg-sky-100 rounded-xl text-slate-600 text-xs font-bold transition-colors border border-sky-200 flex justify-center items-center gap-1.5 mb-2 cursor-pointer"
                  >
                    {(showPropertyDetails || (isOpponentLand && rentPaidThisTurn > 0)) ? <><ChevronUp className="w-3.5 h-3.5" /> Ẩn chi tiết</> : <><ChevronDown className="w-3.5 h-3.5" /> Xem bảng giá tô</>}
                  </button>

                  {(showPropertyDetails || (isOpponentLand && rentPaidThisTurn > 0)) && (
                    <div className="space-y-1.5 text-xs bg-sky-50/80 p-3.5 rounded-2xl border border-sky-200 mt-2">
                      {/* PROPERTY rent table */}
                      {cell.type === 'PROPERTY' && (() => {
                        const getRowClass = (val: number | undefined) => {
                          if (isOpponentLand && rentPaidThisTurn > 0 && val === rentPaidThisTurn) {
                            return "flex justify-between bg-red-100 text-red-600 font-bold px-2 py-1 -mx-2 rounded-xl border border-red-300 animate-pulse";
                          }
                          return "flex justify-between text-slate-700";
                        };
                        return (
                          <>
                            <div className={getRowClass(cell.baseRent)}><span className="text-slate-500">Tô gốc</span><span className="font-bold">${cell.baseRent}</span></div>
                            {cell.rentWithColorSet && <div className={getRowClass(cell.rentWithColorSet)}><span className="text-slate-500">Tô bộ màu</span><span className="font-bold text-amber-600">${cell.rentWithColorSet}</span></div>}
                            {cell.rent1House && <div className={getRowClass(cell.rent1House)}><span className="text-slate-500">Tô (1 nhà)</span><span className="font-bold">${cell.rent1House}</span></div>}
                            {cell.rent2Houses && <div className={getRowClass(cell.rent2Houses)}><span className="text-slate-500">Tô (2 nhà)</span><span className="font-bold">${cell.rent2Houses}</span></div>}
                            {cell.rent3Houses && <div className={getRowClass(cell.rent3Houses)}><span className="text-slate-500">Tô (3 nhà)</span><span className="font-bold">${cell.rent3Houses}</span></div>}
                            {cell.rent4Houses && <div className={getRowClass(cell.rent4Houses)}><span className="text-slate-500">Tô (4 nhà)</span><span className="font-bold">${cell.rent4Houses}</span></div>}
                            {cell.rentHotel && <div className={getRowClass(cell.rentHotel)}><span>Tô (Khách sạn)</span><span className="font-bold text-amber-600">${cell.rentHotel}</span></div>}
                            <div className="flex justify-between border-t border-sky-200 pt-1 mt-1"><span className="text-slate-500">Giá xây nhà</span><span className="font-bold text-amber-600">${cell.housePrice || 50}</span></div>
                            <div className="flex justify-between"><span className="text-slate-500">Thế chấp</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                          </>
                        );
                      })()}

                      {/* RAILROAD rent table */}
                      {cell.type === 'RAILROAD' && (() => {
                        const getRowClass = (val: number) => {
                          if (isOpponentLand && rentPaidThisTurn > 0 && val === rentPaidThisTurn) {
                            return "flex justify-between bg-red-100 text-red-600 font-bold px-2 py-1 -mx-2 rounded-xl border border-red-300 animate-pulse";
                          }
                          return "flex justify-between text-slate-700";
                        };
                        return (
                          <>
                            <div className={getRowClass(25)}><span className="text-slate-500">Tô (1 ga)</span><span className="font-bold">$25</span></div>
                            <div className={getRowClass(50)}><span className="text-slate-500">Tô (2 ga)</span><span className="font-bold">$50</span></div>
                            <div className={getRowClass(100)}><span className="text-slate-500">Tô (3 ga)</span><span className="font-bold">$100</span></div>
                            <div className={getRowClass(200)}><span>Tô (4 ga)</span><span className="font-bold text-amber-600">$200</span></div>
                            <div className="flex justify-between border-t border-sky-200 pt-1 mt-1"><span className="text-slate-500">Thế chấp</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                          </>
                        );
                      })()}

                      {/* UTILITY rent table */}
                      {cell.type === 'UTILITY' && (() => {
                        const getRowClass = (mult: number) => {
                          if (isOpponentLand && (utilityRollPending?.multiplier === mult || utilityRollResult?.total && (utilityRollResult.amount / utilityRollResult.total) === mult)) {
                            return "flex justify-between bg-red-100 text-red-600 font-bold px-2 py-1 -mx-2 rounded-xl border border-red-300 animate-pulse";
                          }
                          return "flex justify-between text-slate-700";
                        };
                        return (
                          <>
                            <div className={getRowClass(4)}><span className="text-slate-500">Tô (1 công ty)</span><span className="font-bold">xúc xắc × 4</span></div>
                            <div className={getRowClass(10)}><span>Tô (2 công ty)</span><span className="font-bold text-amber-600">xúc xắc × 10</span></div>
                            <div className="flex justify-between border-t border-sky-200 pt-1 mt-1"><span className="text-slate-500">Thế chấp</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* HOUSES display for own PROPERTY */}
                {isMyLand && cell.type === 'PROPERTY' && !details?.isMortgaged && (
                  <div className="flex justify-center gap-2 py-1">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className={`w-5 h-5 rounded-md border ${i < (details?.houses || 0) ? 'bg-emerald-500 border-emerald-400 shadow-md' : 'bg-slate-200 border-slate-300'}`} />
                    ))}
                    <div className={`w-5 h-5 rounded-md border ${(details?.hotels || 0) > 0 ? 'bg-red-500 border-red-400 shadow-md' : 'bg-slate-200 border-slate-300'}`} />
                  </div>
                )}

                {/* Rent paid (opponent's land) */}
                {isOpponentLand && rentPaidThisTurn > 0 && (
                  <div className="bg-red-100 border-2 border-red-400 rounded-2xl p-4 text-center shadow-inner">
                    <div className="text-red-700 text-xs font-bold uppercase tracking-wider mb-1">Tiền tô phải nộp</div>
                    <div className="text-red-600 font-display font-black text-3xl">-${rentPaidThisTurn}</div>
                  </div>
                )}

                {/* === ACTIONS === */}
                {/* For sale */}
                {isForSale && currentTurnId === currentPlayerId && !isSpectator && (
                  <div className="flex gap-3 pt-2">
                    <button onClick={handleSkipProperty} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm">BỎ QUA</button>
                    <button
                      onClick={handleBuyProperty}
                      disabled={currentTurnBalance < (cell.price ?? 0)}
                      className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm flex items-center justify-center gap-1.5"
                    >{currentTurnBalance < (cell.price ?? 0) ? 'KHÔNG ĐỦ TIỀN' : <><ShoppingCart className="w-4 h-4" /> MUA NGAY</>}</button>
                  </div>
                )}
                {isForSale && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} quyết định...</div>
                )}

                {/* Own PROPERTY — upgrade/unmortgage */}
                {isMyLand && cell.type === 'PROPERTY' && currentTurnId === currentPlayerId && !isSpectator && (
                  details?.isMortgaged ? (
                    <div className="flex gap-3 pt-2">
                      <button onClick={handleSkipUpgrade} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm">BỎ QUA</button>
                      <button onClick={handleUnmortgageProperty} disabled={currentTurnBalance < unmortgageCost} className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm">CHUỘC ${unmortgageCost}</button>
                    </div>
                  ) : (
                    <div className="flex gap-3 pt-2">
                      <button onClick={handleSkipUpgrade} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm">BỎ QUA</button>
                      <button onClick={handleUpgradeProperty} disabled={currentTurnBalance < (cell.housePrice || 50) || (details?.hotels || 0) > 0} className="btn-3d-base btn-3d-gold flex-1 py-3.5 text-sm flex items-center justify-center gap-1 font-bold">
                        {(details?.hotels || 0) > 0 ? 'ĐÃ TỐI ĐA' : currentTurnBalance < (cell.housePrice || 50) ? 'KHÔNG ĐỦ TIỀN' : <><Home className="w-4 h-4 inline" /> XÂY NHÀ</>}
                      </button>
                    </div>
                  )
                )}
                {isMyLand && cell.type === 'PROPERTY' && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} quyết định...</div>
                )}

                {/* Own RAILROAD / UTILITY */}
                {isMyLand && ['RAILROAD', 'UTILITY'].includes(cell.type) && currentTurnId === currentPlayerId && !isSpectator && (
                  <button onClick={handleSkipUpgrade} className="btn-3d-base btn-3d-emerald w-full py-3.5 text-sm mt-2">TIẾP TỤC</button>
                )}
                {isMyLand && ['RAILROAD', 'UTILITY'].includes(cell.type) && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} tiếp tục...</div>
                )}

                {/* Opponent's land — pay rent */}
                {isOpponentLand && currentTurnId === currentPlayerId && !isSpectator && (
                  <button onClick={handleAcknowledgeRent} className="btn-3d-base btn-3d-ruby w-full py-4 text-base mt-2 flex items-center justify-center gap-2">
                    <Coins className="w-5 h-5 text-white" /> ĐÃ HIỂU, ĐÓNG LƯỢT
                  </button>
                )}
                {isOpponentLand && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} trả tiền...</div>
                )}
              </div>
            </div>
          </div>
        );
      })()}


      {rentToast && (
        <div className="absolute top-20 left-1/2 transform -translate-x-1/2 z-[110] bg-gradient-to-r from-red-600 to-red-500 text-white px-8 py-4 rounded-3xl shadow-2xl border-2 border-white animate-bounce flex items-center gap-4">
          <Coins className="w-8 h-8 text-white" />
          <div><div className="font-display font-black text-xl tracking-widest uppercase">Bị thu tô!</div><div className="font-bold text-base text-red-100">Mất ${rentToast.amount}</div></div>
        </div>
      )}

      {passGoToast && (
        <div className="absolute top-40 left-1/2 transform -translate-x-1/2 z-[110] bg-gradient-to-r from-emerald-500 to-emerald-400 text-white px-8 py-4 rounded-3xl shadow-2xl border-2 border-white animate-bounce flex items-center gap-4">
          <Coins className="w-8 h-8 text-white" />
          <div><div className="font-display font-black text-xl tracking-widest uppercase">Qua Ô Bắt Đầu!</div><div className="font-bold text-base text-emerald-100">Nhận $200 thưởng</div></div>
        </div>
      )}

      {actionToasts.length > 0 && (
        <div className="absolute top-6 left-1/2 transform -translate-x-1/2 z-[120] flex flex-col gap-2 items-center pointer-events-none">
          {actionToasts.map((toast) => (
            <div key={toast.id} className={`px-6 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-fade-in-down transition-all border-2 font-bold text-sm whitespace-nowrap ${toast.type === 'success' ? 'bg-emerald-500 text-white border-white' : toast.type === 'warning' ? 'bg-amber-400 text-amber-950 border-white' : toast.type === 'error' ? 'bg-red-500 text-white border-white' : 'bg-sky-500 text-white border-white'}`}>
              <span className="text-xl">
                {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-white" /> : toast.type === 'warning' ? <AlertTriangle className="w-5 h-5 text-amber-950" /> : toast.type === 'error' ? <XCircle className="w-5 h-5 text-white" /> : <Info className="w-5 h-5 text-white" />}
              </span>
              <div>{toast.message}</div>
            </div>
          ))}
        </div>
      )}

      <div className="absolute bottom-8 right-10 flex flex-col items-end gap-3.5 z-50">
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-5 shadow-2xl border-4 border-white/60 flex flex-col items-end mb-1 text-slate-900">
          <div className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-1 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-sm" />
            {currentTurnName ? `Lượt: ${currentTurnName}` : 'Tiền hiện tại'}
          </div>
          <div className="text-emerald-600 font-display font-black text-4xl tracking-tight drop-shadow-sm">${currentTurnBalance.toLocaleString()}</div>
          {waitingForAction && (<div className="text-amber-600 text-xs font-black mt-1 uppercase tracking-widest animate-pulse">⏳ Chờ hành động...</div>)}
        </div>

        {!isSpectator && currentTurnId === currentPlayerId && currentTurnBalance < 0 && (
          <button 
            onClick={() => {
              if (window.confirm('Bạn có chắc chắn muốn Tuyên bố Phá sản? Tất cả tài sản của bạn sẽ bị mất trắng.')) {
                socketService.declareBankruptcy(testSessionId, currentPlayerId);
              }
            }} 
            className="btn-3d-base btn-3d-ruby w-full py-4 text-lg animate-pulse flex items-center justify-center gap-2"
          >
            <Flame className="w-5 h-5 text-white" /> TUYÊN BỐ PHÁ SẢN
          </button>
        )}

        {!isSpectator && (
          <button onClick={handleRollDice} disabled={!canRoll || (currentTurnId === currentPlayerId && currentTurnBalance < 0)} className={`btn-3d-base px-10 py-5 text-xl tracking-wider flex items-center justify-center gap-2 ${!canRoll || (currentTurnId === currentPlayerId && currentTurnBalance < 0) ? 'btn-3d-disabled' : 'btn-3d-emerald'}`}>
            {currentTurnId !== currentPlayerId ? `⏳ ĐỜI ${currentTurnName ? currentTurnName.toUpperCase() : 'ĐỐI THỦ'}...` : isRolling ? <><Dices className="w-6 h-6 text-white animate-spin" /> ĐANG LẮC...</> : waitingForAction ? '⏳ CHỜ QUYẾT ĐỊNH' : (currentTurnBalance < 0 ? '⚠️ HÃY TRẢ NỢ / PHÁ SẢN' : <><Dices className="w-6 h-6 text-white" /> LẮC XÚC XẮC</>)}
          </button>
        )}
      </div>

      <div className="absolute top-6 right-10 flex gap-3 z-50">
        {!isSpectator && (
          <button 
            onClick={() => {
              if (window.confirm('Bạn muốn đề xuất kết thúc game ngay bây giờ và tính bảng xếp hạng?')) {
                socketService.voteEndGame(testSessionId, currentPlayerId);
              }
            }} 
            className="btn-3d-base btn-3d-gold py-2 px-3.5 text-xs flex items-center gap-1.5"
          >
            <Flag className="w-3.5 h-3.5 text-white" /> Đề xuất Nghỉ Game
          </button>
        )}
        <button 
          onClick={() => {
            if (window.confirm('Bạn có chắc chắn muốn rời phòng? Nếu chưa phá sản, bạn sẽ bị xử thua ngay lập tức!')) {
              socketService.leaveRoom(testSessionId, currentPlayerId);
              window.location.href = '/';
            }
          }} 
          className="btn-3d-base btn-3d-slate py-2 px-3.5 text-xs flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-700" /> Rời Phòng
        </button>
      </div>

      <AuctionModal 
        isOpen={isAuctionModalOpen}
        auctionData={auctionData}
        currentPlayerId={currentPlayerId}
        players={players}
        testSessionId={testSessionId}
      />

      <GameOverModal isOpen={isGameOver} ranking={rankingData} />
      
      {voteEndData && (
        <VoteEndGameModal
          isOpen={voteEndData.isOpen}
          votes={voteEndData.votes}
          threshold={voteEndData.threshold}
          proposerName={voteEndData.proposerId}
          currentPlayerId={currentPlayerId}
          testSessionId={testSessionId}
          onClose={() => {
            // Đóng modal ngay lập tức (optimistic)
            setVoteEndData(null);
            // Gửi lệnh từ chối về server (server broadcast VOTE_END_CANCELLED cho tất cả)
            socketService.declineEndGame(testSessionId);
          }}
        />
      )}

      {dice3DData && (
        <Dice3DModal
          isOpen={dice3DData.isOpen}
          dice1={dice3DData.dice1}
          dice2={dice3DData.dice2}
          onComplete={handleDice3DComplete}
        />
      )}

      {!isReady && <div className="absolute text-emerald-400 text-xl font-display font-bold animate-pulse">Summoning Monopoly Board...</div>}
    </div>
  );
}
````

## 8. `apps/monopoly_fe/src/components/game/PlayerScoreboard.tsx`

**Vai trò**: Bảng điểm & danh sách người chơi (số dư, trạng thái online/phá sản, lượt hiện tại)

````tsx
import { Users, Eye, Crown, Skull } from 'lucide-react';

export default function PlayerScoreboard({
  currentPlayerId,
  players,
  currentTurnId,
}: {
  sessionId?: string;
  currentPlayerId: string;
  players: any[];
  currentTurnId: string | null;
}) {
  const activePlayers = players.filter((p) => p.role === 'PLAYER');
  const spectators = players.filter((p) => p.role === 'SPECTATOR');

  return (
    <div className="absolute top-10 left-10 flex flex-col gap-3 z-50 max-h-[85vh] overflow-y-auto custom-scrollbar pr-2 pb-10">
      {/* Danh sách người chơi */}
      <div className="text-slate-900 font-display font-extrabold text-xs tracking-widest uppercase mb-1 drop-shadow-sm flex items-center gap-2">
        <Users className="w-4 h-4 text-emerald-600" />
        <span>Người chơi ({activePlayers.length}/8)</span>
      </div>
      {activePlayers.map((player, index) => {
        const colors = [
          'bg-emerald-500',
          'bg-blue-500',
          'bg-amber-500',
          'bg-purple-500',
          'bg-pink-500',
          'bg-rose-500',
          'bg-teal-500',
          'bg-indigo-500',
        ];
        const avatarColor = colors[index % colors.length];

        const isMe = player.id === currentPlayerId;
        const isMyTurn = player.id === currentTurnId;
        const isBankrupt = player.isBankrupt;

        return (
          <div
            key={player.id}
            className={`bg-white/95 backdrop-blur-md rounded-3xl p-4 shadow-xl border-2 w-64 flex items-center gap-4 transition-all duration-300 ${
              isBankrupt
                ? 'border-red-300 opacity-60 grayscale'
                : isMyTurn
                  ? 'border-amber-400 shadow-amber-400/40 shadow-2xl scale-105 ring-4 ring-amber-300/80 bg-amber-50/95'
                  : 'border-white/80 opacity-95 hover:opacity-100'
            }`}
          >
            {/* Avatar */}
            <div
              className={`w-12 h-12 rounded-2xl ${avatarColor} border-2 ${
                isMyTurn ? 'border-amber-300 shadow-amber-500/50' : 'border-white'
              } shadow-md flex-shrink-0 flex items-center justify-center relative font-display`}
            >
              <span className="text-white font-black text-xl uppercase">
                {player.user?.username?.charAt(0) || '?'}
              </span>
              {isMyTurn && !isBankrupt && (
                <Crown className="w-5 h-5 text-amber-500 absolute -top-3 -right-2 drop-shadow-md animate-bounce" />
              )}
            </div>

            {/* Info */}
            <div className="flex-1 overflow-hidden">
              <div className="text-slate-900 font-extrabold text-sm truncate flex items-center gap-1.5">
                <span>{player.user?.username || 'Unknown'}</span>
                {isMe && (
                  <span className="text-[10px] bg-amber-100 border border-amber-300 text-amber-800 font-black px-1.5 py-0.2 rounded-md">
                    BẠN
                  </span>
                )}
              </div>

              {/* Balance */}
              <div
                className={`font-display text-lg tracking-wide ${
                  isBankrupt
                    ? 'text-red-500 line-through'
                    : isMyTurn
                      ? 'text-amber-600 font-black'
                      : 'text-emerald-600 font-extrabold'
                }`}
              >
                ${(player.balance ?? 0).toLocaleString()}
              </div>

              {isBankrupt ? (
                <div className="text-[10px] text-red-600 uppercase font-black tracking-widest mt-0.5 flex items-center gap-1">
                  <Skull className="w-3 h-3 text-red-500" /> ĐÃ PHÁ SẢN
                </div>
              ) : (
                isMyTurn && (
                  <div className="text-[10px] text-amber-600 uppercase font-extrabold tracking-widest mt-0.5 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping inline-block" />
                    Lượt chơi hiện tại
                  </div>
                )
              )}
            </div>
          </div>
        );
      })}

      {/* Danh sách khán giả */}
      {spectators.length > 0 && (
        <>
          <div className="text-slate-700 font-extrabold text-xs tracking-widest uppercase mt-4 mb-1 flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-slate-600" />
            <span>Khán giả ({spectators.length})</span>
          </div>
          <div className="flex flex-col gap-2">
            {spectators.map((spec) => (
              <div
                key={spec.id}
                className="bg-white/90 backdrop-blur-sm rounded-2xl p-2.5 px-3.5 border-2 border-white flex items-center gap-2.5 w-64 shadow-md text-slate-900"
              >
                <div className="w-7 h-7 rounded-xl bg-slate-200 flex items-center justify-center text-xs font-black text-slate-700 uppercase font-display">
                  {spec.user?.username?.charAt(0) || '?'}
                </div>
                <div className="text-slate-800 text-xs font-bold truncate">
                  {spec.user?.username || 'Unknown'}
                  {spec.id === currentPlayerId && (
                    <span className="text-[10px] text-amber-600 ml-1 font-extrabold">
                      (Bạn)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
````

## 9. `apps/monopoly_fe/src/components/game/Dice3DModal.tsx`

**Vai trò**: Modal hiệu ứng xúc xắc 3D Tumbling Cube

````tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface Dice3DModalProps {
  isOpen: boolean;
  dice1: number;
  dice2: number;
  onComplete?: () => void;
}

// Maps die value 1..6 to the required 3D cube rotation so that face shows in front
const getFaceRotation = (val: number): { x: number; y: number } => {
  switch (val) {
    case 1:
      return { x: 0, y: 0 };
    case 2:
      return { x: 0, y: 180 };
    case 3:
      return { x: 0, y: 90 };
    case 4:
      return { x: 0, y: -90 };
    case 5:
      return { x: 90, y: 0 };
    case 6:
      return { x: -90, y: 0 };
    default:
      return { x: 0, y: 0 };
  }
};

const renderDots = (value: number) => {
  const isRed = value === 1;
  const dotClass = `dice-dot ${isRed ? 'bg-red-600' : 'black'}`;

  // Grid index matrix for 3x3 layout (1..9)
  // 1: center (5)
  // 2: top-left(1), bottom-right(9)
  // 3: top-left(1), center(5), bottom-right(9)
  // 4: top-left(1), top-right(3), bottom-left(7), bottom-right(9)
  // 5: top-left(1), top-right(3), center(5), bottom-left(7), bottom-right(9)
  // 6: top-left(1), top-right(3), mid-left(4), mid-right(6), bottom-left(7), bottom-right(9)
  const activeIndices: Record<number, number[]> = {
    1: [5],
    2: [1, 9],
    3: [1, 5, 9],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
  };

  const active = activeIndices[value] || [5];

  return Array.from({ length: 9 }).map((_, i) => (
    <div key={i} className="flex items-center justify-center">
      {active.includes(i + 1) ? <div className={dotClass} /> : null}
    </div>
  ));
};

export const Dice3DModal: React.FC<Dice3DModalProps> = ({
  isOpen,
  dice1,
  dice2,
  onComplete,
}) => {
  const [animating, setAnimating] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAnimating(true);
      setSettled(false);

      const animTimer = setTimeout(() => {
        setAnimating(false);
        setSettled(true);
      }, 1200);

      const closeTimer = setTimeout(() => {
        if (onComplete) onComplete();
      }, 2200);

      return () => {
        clearTimeout(animTimer);
        clearTimeout(closeTimer);
      };
    }
  }, [isOpen, dice1, dice2, onComplete]);

  if (!isOpen) return null;

  const rot1 = getFaceRotation(dice1 || 1);
  const rot2 = getFaceRotation(dice2 || 1);

  // Extra full rotations during tumbling so cube settles gracefully
  const transform1 = animating
    ? `rotateX(${rot1.x + 1440}deg) rotateY(${rot1.y + 1080}deg) rotateZ(360deg)`
    : `rotateX(${rot1.x}deg) rotateY(${rot1.y}deg)`;

  const transform2 = animating
    ? `rotateX(${rot2.x + 1080}deg) rotateY(${rot2.y + 1440}deg) rotateZ(-360deg)`
    : `rotateX(${rot2.x}deg) rotateY(${rot2.y}deg)`;

  const total = (dice1 || 1) + (dice2 || 1);
  const isDouble = dice1 > 0 && dice1 === dice2;

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-[200] flex flex-col items-center justify-center p-4 transition-all duration-300">
      <div className="bg-white/95 text-slate-900 border-4 border-white/60 rounded-3xl p-8 max-w-sm w-full shadow-2xl flex flex-col items-center gap-6 relative overflow-hidden">
        {/* Glow overlay */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-sky-400/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-amber-400/20 rounded-full blur-3xl" />

        <h3 className="font-display font-black text-xl uppercase tracking-wider text-slate-900 flex items-center gap-2 drop-shadow-sm">
          <Sparkles className="w-6 h-6 text-amber-500 animate-pulse" />
          <span>TUNG XÚC XẮC 3D</span>
        </h3>

        {/* 3D Dice Container */}
        <div className="dice-scene flex items-center justify-center gap-10 py-6 min-h-[120px]">
          {/* Die 1 */}
          <div
            className={`dice-cube ${animating ? 'dice-tumbling' : ''}`}
            style={{ transform: transform1 }}
          >
            {[1, 2, 3, 4, 5, 6].map((faceNum) => (
              <div key={faceNum} className={`dice-face dice-face-${faceNum}`}>
                {renderDots(faceNum)}
              </div>
            ))}
          </div>

          {/* Die 2 */}
          <div
            className={`dice-cube ${animating ? 'dice-tumbling' : ''}`}
            style={{ transform: transform2 }}
          >
            {[1, 2, 3, 4, 5, 6].map((faceNum) => (
              <div key={faceNum} className={`dice-face dice-face-${faceNum}`}>
                {renderDots(faceNum)}
              </div>
            ))}
          </div>
        </div>

        {/* Result summary banner */}
        <div
          className={`transition-all duration-300 transform flex flex-col items-center gap-1 ${
            settled ? 'opacity-100 scale-100' : 'opacity-40 scale-95'
          }`}
        >
          <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-slate-950 font-display font-black text-2xl px-6 py-2 rounded-2xl border-2 border-amber-300 shadow-md tracking-wider flex items-center gap-2">
            <span>TỔNG ĐIỂM: {total}</span>
          </div>
          {isDouble && settled && (
            <span className="text-emerald-600 font-black text-sm uppercase tracking-wide animate-bounce mt-1">
              🎉 DOUBLE! BẠN ĐƯỢC TUNG TIẾP
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
````

## 10. `apps/monopoly_fe/src/components/game/AuctionModal.tsx`

**Vai trò**: Modal Đấu giá đất (Auction)

````tsx
import React, { useState, useEffect } from 'react';
import { socketService } from '@/game/services/socket.service';
import { Gavel, Tag, Coins, UserCheck, Zap, TrendingUp, Flag, AlertCircle } from 'lucide-react';

interface AuctionModalProps {
  isOpen: boolean;
  auctionData: any;
  currentPlayerId: string;
  players: any[];
  testSessionId: string;
}

export const AuctionModal: React.FC<AuctionModalProps> = ({
  isOpen,
  auctionData,
  currentPlayerId,
  players,
  testSessionId,
}) => {
  const [bidAmount, setBidAmount] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Lắng nghe lỗi từ socketService (khi check balance failed)
  useEffect(() => {
    const handleError = (msg: string) => {
      if (msg === 'INSUFFICIENT_FUNDS') {
        setErrorMsg('Bạn không đủ tiền để ra giá này!');
      } else {
        setErrorMsg(msg);
      }
    };
    socketService.on('AUCTION_ERROR', handleError);
    return () => {
      socketService.off('AUCTION_ERROR', handleError);
    };
  }, []);

  useEffect(() => {
    if (auctionData) {
      const minValid = auctionData.highestBidderId
        ? auctionData.highestBid + 10
        : auctionData.minBid;
      setBidAmount(minValid);
      setErrorMsg(''); // Reset error when auction updates
    }
  }, [auctionData]);

  if (!isOpen || !auctionData) return null;

  const currentBidderId =
    auctionData.activeBidders[auctionData.currentBidderIndex];
  const isMyTurn = currentBidderId === currentPlayerId;
  const minValidBid = auctionData.highestBidderId
    ? auctionData.highestBid + 1
    : auctionData.minBid;

  const currentBidderName =
    players.find((p) => p.id === currentBidderId)?.user?.username || 'Ai đó';
  const highestBidderName = auctionData.highestBidderId
    ? players.find((p) => p.id === auctionData.highestBidderId)?.user?.username
    : 'Chưa có ai';

  const handlePlaceBid = () => {
    if (bidAmount < minValidBid) {
      setErrorMsg(`Giá phải từ $${minValidBid} trở lên`);
      return;
    }
    socketService.placeBid(testSessionId, currentPlayerId, bidAmount);
  };

  const handlePass = () => {
    socketService.passBid(testSessionId, currentPlayerId);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-md">
      <div className="bg-white text-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border-4 border-amber-400 relative">
        <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 p-4 text-center border-b-2 border-amber-300">
          <h3 className="text-xl font-display font-black text-slate-950 uppercase tracking-wide flex items-center justify-center gap-2">
            <Gavel className="w-6 h-6 text-slate-950 drop-shadow-sm" />
            <span>PHIÊN ĐẤU GIÁ</span>
          </h3>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-center text-slate-700">
            <p className="text-sm font-bold flex items-center justify-center gap-1.5">
              <Tag className="w-4 h-4 text-amber-600" />
              <span>Đang đấu giá ô đất:</span>{' '}
              <span className="font-display font-black text-amber-600 text-base">
                Ô số {auctionData.position}
              </span>
            </p>
          </div>

          <div className="bg-sky-50 p-4 rounded-2xl flex justify-between items-center border-2 border-sky-200 shadow-inner">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-emerald-600" />
                {auctionData.highestBidderId
                  ? 'Giá cao nhất'
                  : 'Giá khởi điểm'}
              </p>
              <p className="text-2xl font-display font-black text-emerald-600 mt-0.5">
                $
                {auctionData.highestBidderId
                  ? auctionData.highestBid
                  : auctionData.minBid}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-end gap-1">
                <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                Người giữ giá
              </p>
              <p className="font-extrabold text-slate-900 text-base mt-0.5">{highestBidderName}</p>
            </div>
          </div>

          <div className="text-center py-1">
            {isMyTurn ? (
              <p className="text-amber-600 font-black animate-pulse text-sm flex items-center justify-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" /> Đến lượt bạn ra giá!
              </p>
            ) : (
              <p className="text-slate-500 font-semibold text-sm">
                Đang chờ{' '}
                <span className="font-black text-slate-900">{currentBidderName}</span>{' '}
                quyết định...
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="bg-red-100 text-red-700 p-3 rounded-2xl text-sm text-center font-bold border-2 border-red-300 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-3 border-t-2 border-sky-100 space-y-3">
            <div className="flex gap-3">
              <div className="flex-1 relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-600 font-display font-black">
                  $
                </span>
                <input
                  type="number"
                  value={bidAmount}
                  onChange={(e) => setBidAmount(Number(e.target.value))}
                  disabled={!isMyTurn}
                  className="w-full bg-sky-50 text-amber-600 font-display font-black text-xl rounded-2xl pl-8 pr-3 py-3 outline-none border-2 border-sky-200 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20 transition disabled:opacity-50"
                  min={minValidBid}
                />
              </div>
              <button
                onClick={handlePlaceBid}
                disabled={!isMyTurn}
                className="btn-3d-base btn-3d-emerald px-6 py-3 text-base flex-1 gap-1.5"
              >
                <TrendingUp className="w-4 h-4" />
                ĐẶT GIÁ
              </button>
            </div>

            <button
              onClick={handlePass}
              disabled={!isMyTurn}
              className="btn-3d-base btn-3d-ruby w-full py-3 text-base gap-1.5"
            >
              <Flag className="w-4 h-4" />
              RÚT LUI (PASS)
            </button>
          </div>

          <div className="text-center">
            <p className="text-xs text-slate-500 mt-1 font-semibold">
              Số người còn trụ lại: {auctionData.activeBidders.length}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
````

## 11. `apps/monopoly_fe/src/components/game/VoteEndGameModal.tsx`

**Vai trò**: Modal Bỏ phiếu kết thúc ván sớm (75% đồng thuận)

````tsx
import React from 'react';
import { socketService } from '@/game/services/socket.service';
import { AlertTriangle, Check, X, Users } from 'lucide-react';

interface VoteEndGameModalProps {
  isOpen: boolean;
  votes: string[];
  threshold: number;
  proposerName: string;
  currentPlayerId: string;
  testSessionId: string;
  onClose: () => void;
}

export const VoteEndGameModal: React.FC<VoteEndGameModalProps> = ({
  isOpen,
  votes,
  threshold,
  proposerName,
  currentPlayerId,
  testSessionId,
  onClose,
}) => {
  if (!isOpen) return null;

  const hasVoted = votes.includes(currentPlayerId);

  const handleVoteYes = () => {
    socketService.voteEndGame(testSessionId, currentPlayerId);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[150] flex items-center justify-center p-4 backdrop-blur-md">
      <div className="bg-white text-slate-900 border-4 border-amber-400 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl relative">
        <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 p-4 text-center border-b-2 border-amber-300">
          <h3 className="text-lg font-display font-black text-slate-950 uppercase tracking-wider flex items-center justify-center gap-2">
            <AlertTriangle className="w-5 h-5 text-slate-950" />
            <span>BỎ PHIẾU KẾT THÚC GAME</span>
          </h3>
        </div>

        <div className="p-6 space-y-5 text-center">
          <p className="text-slate-700 text-sm leading-relaxed font-semibold">
            Người chơi{' '}
            <span className="font-extrabold text-slate-900 text-base">
              {proposerName}
            </span>{' '}
            vừa đề xuất nghỉ game và tính điểm xếp hạng ngay lập tức.
          </p>

          <div className="bg-sky-50 rounded-2xl p-4 border-2 border-sky-200 shadow-inner">
            <p className="text-slate-500 text-xs font-extrabold uppercase tracking-widest mb-1.5 flex items-center justify-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-500" />
              Tiến độ đồng thuận
            </p>
            <div className="text-3xl font-display font-black text-amber-600">
              {votes.length} / {threshold}
            </div>
            <p className="text-xs text-slate-500 mt-1.5 font-bold">
              Cần {threshold} phiếu đồng ý để tự động kết thúc trận đấu
            </p>
          </div>

          {!hasVoted ? (
            <div className="flex gap-3 pt-2">
              <button
                onClick={onClose}
                className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm gap-1.5"
              >
                <X className="w-4 h-4 text-red-500" />
                TỪ CHỐI
              </button>
              <button
                onClick={handleVoteYes}
                className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm gap-1.5"
              >
                <Check className="w-4 h-4 text-white" />
                ĐỒNG Ý NGHỈ
              </button>
            </div>
          ) : (
            <div className="bg-emerald-100 text-emerald-800 py-3.5 rounded-2xl font-extrabold text-sm border-2 border-emerald-300 flex items-center justify-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>Bạn đã bỏ phiếu Đồng ý. Đang chờ phản hồi...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
````

## 12. `apps/monopoly_fe/src/components/game/GameOverModal.tsx`

**Vai trò**: Modal Tổng kết ván chơi & bảng xếp hạng

````tsx
import React from 'react';
import { Trophy, Crown, Medal, Skull, Home, BarChart2 } from 'lucide-react';

interface GameOverModalProps {
  isOpen: boolean;
  ranking: any[];
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  isOpen,
  ranking,
}) => {
  if (!isOpen || !ranking) return null;

  const winner = ranking.find((r) => r.rank === 1);

  const handleReturnToLobby = () => {
    window.location.href = '/';
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[200] flex items-center justify-center p-4 backdrop-blur-md">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-amber-400/30 rounded-full blur-[120px]" />
      </div>

      <div className="bg-white text-slate-900 border-4 border-amber-400 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl relative z-10 animate-fade-in-down backdrop-blur-md">
        <div className="p-8 text-center space-y-6">
          <div className="inline-block bg-amber-100 border-2 border-amber-300 text-amber-800 font-extrabold text-xs uppercase tracking-[0.3em] px-4 py-2 rounded-full mb-1">
            Game Over
          </div>

          <h2 className="text-4xl font-display font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 uppercase drop-shadow-sm tracking-wide flex items-center justify-center gap-3">
            <Trophy className="w-9 h-9 text-amber-500 drop-shadow-md" />
            <span>NGƯỜI CHIẾN THẮNG</span>
            <Trophy className="w-9 h-9 text-amber-500 drop-shadow-md" />
          </h2>

          <div className="text-5xl font-display font-black text-slate-900 mt-2 tracking-tight flex items-center justify-center gap-3">
            <Crown className="w-10 h-10 text-amber-500" />
            <span>{winner?.username}</span>
          </div>

          <div className="mt-8 bg-sky-50 rounded-2xl p-6 border-2 border-sky-200 shadow-inner">
            <h3 className="text-slate-600 font-extrabold uppercase tracking-widest text-xs mb-4 text-left border-b-2 border-sky-200 pb-3 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-amber-500" />
              <span>Bảng Xếp Hạng Chung Cuộc</span>
            </h3>

            <div className="space-y-3">
              {ranking.map((player) => (
                <div
                  key={player.playerId}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border-2 transition-all ${
                    player.rank === 1
                      ? 'bg-amber-100/90 border-amber-400 shadow-md'
                      : 'bg-white border-sky-200'
                  } ${player.isBankrupt ? 'opacity-60 grayscale' : ''}`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center font-display font-black text-lg ${
                        player.rank === 1
                          ? 'bg-gradient-to-tr from-amber-400 to-amber-300 text-slate-950 shadow-md'
                          : player.rank === 2
                            ? 'bg-slate-200 text-slate-900'
                            : player.rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-300 text-slate-600'
                      }`}
                    >
                      {player.rank === 1 ? (
                        <Crown className="w-5 h-5 text-slate-950" />
                      ) : player.rank === 2 ? (
                        <Medal className="w-5 h-5 text-slate-800" />
                      ) : player.rank === 3 ? (
                        <Medal className="w-5 h-5 text-white" />
                      ) : (
                        `#${player.rank}`
                      )}
                    </div>
                    <div className="text-left">
                      <div className="font-extrabold text-slate-900 text-base">
                        {player.username}
                      </div>
                      {player.isBankrupt && (
                        <div className="text-red-600 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                          <Skull className="w-3 h-3" /> Phá sản
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-0.5 font-bold">
                      Tổng tài sản
                    </div>
                    <div
                      className={`font-display font-black text-xl ${
                        player.rank === 1 ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    >
                      $
                      {player.totalAssets > 0
                        ? player.totalAssets.toLocaleString()
                        : 0}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={handleReturnToLobby}
            className="btn-3d-base btn-3d-emerald mt-6 w-full py-4 text-lg gap-2"
          >
            <Home className="w-5 h-5" />
            QUAY VỀ SẢNH CHỜ
          </button>
        </div>
      </div>
    </div>
  );
};
````


# Monopoly UI/UX Pro Max Refactoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the Monopoly Frontend UI/UX using the UI/UX Pro Max 3D & Hyperrealism Design System (Felt Green `#15803D`, Gold `#D97706`, Dark Slate `#0F172A`, `Righteous` + `Poppins` typography, 3D tactile buttons, and accessibility WCAG standards).

**Architecture:** 
- Configure Google Fonts (`Righteous` and `Poppins`) and CSS tokens in `layout.tsx` & `globals.css`.
- Refactor Auth (`/auth`) and Lobby (`/lobby`) pages with glassmorphism, 3D interactive elements, clean SVG icons, and focus rings.
- Refactor Game UI components (`PlayerScoreboard`, `PhaserGame`, `AuctionModal`, `GameOverModal`, `VoteEndGameModal`) with tactile controls, animated gold active turn indicators, and responsive layouts.

**Tech Stack:** Next.js (App Router), Tailwind CSS, TypeScript, `next/font/google`, Lucide/SVG icons.

**Spec:** UI/UX Pro Max Design System Recommendation for Monopoly Game.

## Global Constraints
- Target color palette: Primary `#15803D`, Secondary `#166534`, Accent `#D97706`, Background `#0F172A`, Card `#192134`, Border `rgba(255,255,255,0.08)`, Destructive `#DC2626`.
- Typography: Display/Currency uses `Righteous`, Body/UI uses `Poppins`.
- Accessibility: Focus ring `focus:ring-2 focus:ring-emerald-500`, contrast ratio ≥ 4.5:1, `cursor-pointer` on interactive elements.
- Motion: Smooth 150-300ms transitions (`transition-all duration-200`).

---

### Task 1: Setup Fonts and CSS Tokens (`layout.tsx` & `globals.css`)

**Files:**
- Modify: `apps/monopoly_fe/src/app/layout.tsx`
- Modify: `apps/monopoly_fe/src/app/globals.css`

**Interfaces:**
- Produces: Global CSS variables `--font-righteous`, `--font-poppins`, `--color-primary`, `--color-accent`, `--color-card-bg`, `--color-background-bg` used across all pages.

- [ ] **Step 1: Update layout.tsx to import Righteous and Poppins Google Fonts**

Import `Righteous` and `Poppins` from `next/font/google` in `layout.tsx` and expose them as CSS variables `--font-righteous` and `--font-poppins`.

```tsx
import { Righteous, Poppins } from "next/font/google";

const righteous = Righteous({
  weight: "400",
  variable: "--font-righteous",
  subsets: ["latin"],
});

const poppins = Poppins({
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  subsets: ["latin"],
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${righteous.variable} ${poppins.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-[#0F172A] text-white">{children}</body>
    </html>
  );
}
```

- [ ] **Step 2: Update globals.css to define theme variables and utility classes**

Configure `@theme` or CSS root variables for font families and colors in `globals.css`:

```css
@import "tailwindcss";

@layer base {
  :root {
    --font-righteous: 'Righteous', cursive;
    --font-poppins: 'Poppins', sans-serif;
  }
}

.font-display {
  font-family: var(--font-righteous), sans-serif;
}

.font-sans {
  font-family: var(--font-poppins), sans-serif;
}

.bg-slate-card {
  background-color: #192134;
}

.border-card-subtle {
  border-color: rgba(255, 255, 255, 0.08);
}
```

- [ ] **Step 3: Run build to verify font setup**

Run: `npm run build` in `apps/monopoly_fe`
Expected: `✓ Compiled successfully`

- [ ] **Step 4: Commit**

```bash
git add apps/monopoly_fe/src/app/layout.tsx apps/monopoly_fe/src/app/globals.css
git commit -m "style: add Righteous and Poppins Google Fonts and design tokens"
```

---

### Task 2: Refactor Auth Page (`src/app/auth/page.tsx`)

**Files:**
- Modify: `apps/monopoly_fe/src/app/auth/page.tsx`

**Interfaces:**
- Consumes: CSS variables and theme classes from Task 1.

- [ ] **Step 1: Refactor auth page UI with 3D tactile card and felt-green/gold styling**

Update `apps/monopoly_fe/src/app/auth/page.tsx`:
- Card container with `bg-[#192134]`, `border border-white/10`, `shadow-2xl shadow-black/50`.
- Display title in `font-display` (`Righteous`).
- Input fields with `focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500`.
- 3D tactile submit button (`bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 active:scale-95 transition-all duration-200 shadow-lg shadow-emerald-900/40`).

- [ ] **Step 2: Run lint to verify clean code**

Run: `npm run lint` in `apps/monopoly_fe`
Expected: `0 errors / 0 warnings`

- [ ] **Step 3: Commit**

```bash
git add apps/monopoly_fe/src/app/auth/page.tsx
git commit -m "style: apply 3D Hyperrealism design system to Auth page"
```

---

### Task 3: Refactor Lobby Page (`src/app/lobby/page.tsx`)

**Files:**
- Modify: `apps/monopoly_fe/src/app/lobby/page.tsx`

**Interfaces:**
- Consumes: CSS variables, `apiService` for user profile and history.

- [ ] **Step 1: Upgrade Lobby page layout, user card, room entry, and match history table**

Update `apps/monopoly_fe/src/app/lobby/page.tsx`:
- Header banner with `Righteous` typography and gold accent badges.
- Buttons with 3D tactile styling (`PLAYER` in Emerald `#15803D`, `SPECTATOR` in Gold `#D97706`).
- Match History cards with gold highlight borders for WIN (`border-amber-500/50 bg-amber-950/20`), rank badges (`🥇`, `🥈`, `🥉`) formatted cleanly with responsive layouts.

- [ ] **Step 2: Run lint to verify clean code**

Run: `npm run lint` in `apps/monopoly_fe`
Expected: `0 errors / 0 warnings`

- [ ] **Step 3: Commit**

```bash
git add apps/monopoly_fe/src/app/lobby/page.tsx
git commit -m "style: apply 3D design system and gold accents to Lobby page"
```

---

### Task 4: Refactor Player Scoreboard (`src/components/game/PlayerScoreboard.tsx`)

**Files:**
- Modify: `apps/monopoly_fe/src/components/game/PlayerScoreboard.tsx`

**Interfaces:**
- Consumes: `players`, `currentTurnId`, `currentPlayerId`.

- [ ] **Step 1: Update PlayerScoreboard card design and currency formatting**

Update `apps/monopoly_fe/src/components/game/PlayerScoreboard.tsx`:
- Background `#192134` dark glass card with `border border-white/10`.
- Active turn player card highlighted with gold glow (`border-amber-400 shadow-amber-500/30 shadow-xl scale-105`).
- Balance display formatted using `font-display` (`Righteous`) in gold/emerald text.

- [ ] **Step 2: Run lint to verify clean code**

Run: `npm run lint` in `apps/monopoly_fe`
Expected: `0 errors / 0 warnings`

- [ ] **Step 3: Commit**

```bash
git add apps/monopoly_fe/src/components/game/PlayerScoreboard.tsx
git commit -m "style: polish PlayerScoreboard with gold active turn glow and Righteous font"
```

---

### Task 5: Refactor PhaserGame Overlay and Game Modals (`PhaserGame.tsx`, `AuctionModal.tsx`, `GameOverModal.tsx`, `VoteEndGameModal.tsx`)

**Files:**
- Modify: `apps/monopoly_fe/src/components/game/PhaserGame.tsx`
- Modify: `apps/monopoly_fe/src/components/game/AuctionModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/GameOverModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/VoteEndGameModal.tsx`

**Interfaces:**
- Consumes: Socket events, state setters, modal props.

- [ ] **Step 1: Refactor PhaserGame inventory panel, dice modal, and action buttons**

Update `PhaserGame.tsx`:
- Inventory panel using `#192134` glassmorphic card with gold section header.
- Action buttons with 3D tactile effects (`active:scale-95 transition-all duration-200`).
- Dice modal with felt green border and smooth animation feedback.

- [ ] **Step 2: Refactor Modals (Auction, GameOver, VoteEndGame)**

Update `AuctionModal.tsx`, `GameOverModal.tsx`, `VoteEndGameModal.tsx`:
- Align card backgrounds to `#192134`, borders to `border-white/10`, titles to `Righteous` font.
- CTA buttons in Emerald `#15803D`, Gold `#D97706`, and Destructive Red `#DC2626`.

- [ ] **Step 3: Run full lint and production build verification**

Run: `npm run lint` and `npm run build` in `apps/monopoly_fe`
Expected: `0 errors / 0 warnings` and `✓ Compiled successfully`.

- [ ] **Step 4: Commit**

```bash
git add apps/monopoly_fe/src/components/game/
git commit -m "style: complete 3D Hyperrealism UI overhaul across game view and modals"
```

---

## Verification Plan

### Automated Verification
- Run `npm run lint` in `apps/monopoly_fe` -> MUST pass with 0 errors / 0 warnings.
- Run `npm run build` in `apps/monopoly_fe` -> MUST compile successfully with Next.js type check.

### Manual Verification
- Test Auth login/register UI appearance.
- Test Lobby UI, match history badges, and room creation/joining.
- Test Game UI board overlay, PlayerScoreboard turn animations, and action modals in browser.

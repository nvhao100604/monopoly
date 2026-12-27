# Mobile Landscape & Tablet Responsive UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tối ưu toàn bộ giao diện Frontend (`apps/monopoly_fe` — `/auth`, `/lobby`, `/game`, cảm ứng bàn cờ 3D và toàn bộ HUD/Modal) cho điện thoại nằm ngang (`mobile-landscape`) và máy tính bảng (`tablet`), kèm chế độ nhắc xoay ngang có tùy chọn chơi dọc trên điện thoại dọc (`mobile-portrait`), giữ nguyên 100% trải nghiệm Desktop.

**Architecture:** Xây dựng hook SSR-safe `useViewportMode()` phân loại 4 chế độ (`desktop`, `tablet`, `mobile-landscape`, `mobile-portrait`) ổn định cả khi mở bàn phím ảo; cấu hình `viewportFit: 'cover'` và CSS safe-area tokens; nâng cấp điều khiển bàn cờ 3D sang Pointer Events (1 ngón kéo xoay, 2 ngón pinch-to-zoom, tap `< 8px` trên ô đất/quân cờ); thích ứng HUD `/game` theo chế độ tinh gọn + ngăn kéo trượt cho Tài sản & Chat, đồng thời chuẩn hóa cuộn an toàn cho toàn bộ Modal và bố cục 2 cột ngang cho `/lobby`.

**Tech Stack:** Next.js App Router (React 19, TypeScript), Tailwind CSS v4, Lucide React, Phaser 3 + CSS 3D Diorama.

**Spec:** `.docs/specs/2026-12-27-mobile-landscape-tablet-ui-design.md`

## Global Constraints

- Không sửa bất kỳ file nào trong `apps/monopoly_be`.
- Giữ nguyên 100% giao diện & hành vi trên `desktop` (`width >= 1280 && height >= 700`).
- SSR-safe: `useViewportMode()` luôn khởi tạo ở trạng thái `'desktop'` trên lần render đầu tiên để tránh hydration mismatch trên Next.js.
- Chỉ chạy ESLint đúng phạm vi các file vừa tạo/sửa (`pnpm exec eslint <files>`), không chạy `--fix` toàn project.
- Không tự động `git commit` / `git push` khi người dùng chưa yêu cầu.

---

### Task 1: Cấu hình Viewport, Safe-Area CSS Tokens & Hook `useViewportMode`

**Files:**
- Modify: `apps/monopoly_fe/src/app/layout.tsx`
- Modify: `apps/monopoly_fe/src/app/globals.css`
- Create: `apps/monopoly_fe/src/game/hooks/useViewportMode.ts`

**Interfaces:**
- Produces:
  - `export type ViewportMode = 'desktop' | 'tablet' | 'mobile-landscape' | 'mobile-portrait'`
  - `export interface ViewportState { mode: ViewportMode; width: number; height: number; isTouch: boolean; isMobileLandscape: boolean; isMobilePortrait: boolean; isTablet: boolean; isDesktop: boolean; }`
  - `export function classifyViewportMode(width: number, height: number): ViewportMode`
  - `export function useViewportMode(): ViewportState`

- [ ] **Step 1: Thêm `export const viewport: Viewport` trong `layout.tsx` và biến `--safe-*` trong `globals.css`**
  - Xuất `viewport` với `width: 'device-width'`, `initialScale: 1`, `maximumScale: 1`, `viewportFit: 'cover'`.
  - Khai báo `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left` bằng `env(safe-area-inset-*, 0px)` trong `:root` của `globals.css`.

- [ ] **Step 2: Viết hook `useViewportMode.ts` SSR-safe và chống nhảy mode khi mở bàn phím ảo**
  - Khởi tạo mặc định `{ mode: 'desktop', width: 1280, height: 800, isTouch: false, ... }`.
  - Trong `useEffect`, đọc `window.innerWidth`, `window.innerHeight` và `window.matchMedia('(pointer: coarse)').matches`; nếu trên thiết bị cảm ứng đang focus `INPUT` hoặc `TEXTAREA` và độ lệch `width` `< 80px`, giữ nguyên `prev.mode`.

- [ ] **Step 3: Kiểm tra TypeScript & ESLint cho Task 1**
  - Run: `pnpm exec tsc --noEmit` và `pnpm exec eslint src/app/layout.tsx src/game/hooks/useViewportMode.ts`

---

### Task 2: Tối ưu Responsive cho Trang Đăng nhập (`/auth`) và Sảnh chờ (`/lobby`)

**Files:**
- Modify: `apps/monopoly_fe/src/app/auth/page.tsx`
- Modify: `apps/monopoly_fe/src/app/lobby/page.tsx`

**Interfaces:**
- Consumes: `useViewportMode()` từ `src/game/hooks/useViewportMode.ts`.

- [ ] **Step 1: Cập nhật `/auth/page.tsx` hỗ trợ cuộn an toàn, safe-area và bố cục gọn cho `mobile-landscape`**
  - Đổi container ngoài sang `overflow-y-auto` với `safe-area` padding và `min-h-dvh`.
  - Trên `isMobileLandscape`: xếp Logo + Tiêu đề `MONOPOLY` thành 1 hàng ngang gọn, giảm padding thẻ từ `p-8` xuống `p-4`, giảm chiều cao nút còn `py-3` để thấy trọn form trên màn cao `375px`; chỉ bật `autoFocus` khi `!isTouch`.

- [ ] **Step 2: Cập nhật `/lobby/page.tsx` sang lưới 2 cột ngang cho `mobile-landscape` & `tablet` ngang**
  - Đổi `<main>` sang `overflow-y-auto` kèm padding `safe-area`, nút Hướng dẫn & Cài đặt neo theo `--safe-top` / `--safe-right`.
  - Khi `isMobileLandscape || (isTablet && width > height)`: dùng lưới 2 cột (`max-w-4xl grid grid-cols-12 gap-3`):
    - Cột trái (`col-span-7`): Thẻ tài khoản gọn + Thẻ vào phòng (3 nút chọn nhân vật, ô mã phòng, 2 nút `VÀO CHƠI` và `VÀO XEM` xếp 2 cột trên cùng 1 hàng).
    - Cột phải (`col-span-5`): Thẻ `Lịch Sử Trận Đấu` cuộn độc lập.
  - Khi `desktop` hoặc màn hình dọc: giữ nguyên bố cục 1 cột `max-w-md` quen thuộc.

- [ ] **Step 3: Kiểm tra TypeScript & ESLint cho Task 2**
  - Run: `pnpm exec tsc --noEmit` và `pnpm exec eslint src/app/auth/page.tsx src/app/lobby/page.tsx`

---

### Task 3: Nâng cấp các Component HUD con (`PlayerScoreboard`, `ActivityLogPanel`, `SocialInteractionBar`, `TutorToggleButton`)

**Files:**
- Modify: `apps/monopoly_fe/src/components/game/PlayerScoreboard.tsx`
- Modify: `apps/monopoly_fe/src/components/game/ActivityLogPanel.tsx`
- Modify: `apps/monopoly_fe/src/components/game/SocialInteractionBar.tsx`
- Modify: `apps/monopoly_fe/src/components/game/TutorialPanel.tsx`

**Interfaces:**
- Produces:
  - `PlayerScoreboard` prop `layoutMode?: 'desktop' | 'tablet' | 'compact' | 'strip'`
  - `ActivityLogPanel` prop `compact?: boolean`
  - `SocialInteractionBar` prop `compact?: boolean`
  - `TutorToggleButton` prop `compact?: boolean`

- [ ] **Step 1: Thêm 4 biến thể `layoutMode` cho `PlayerScoreboard.tsx`**
  - `desktop`: giữ nguyên `w-64` hiện tại.
  - `tablet`: `w-52` (208px), padding `p-2.5`, avatar `w-9 h-9`.
  - `compact` (`mobile-landscape`): đặt tại `top-2` + `left: max(8px, var(--safe-left))`, `w-[146px]`, `max-h-[calc(100dvh-56px)]`; chip mã phòng 1 dòng gọn; mỗi thẻ người chơi cao ~44px (`p-2`, avatar `w-7 h-7`, tên `text-[11px] truncate`, số dư `text-xs`, dải đổi nhân vật rút gọn khi `canChangeCharacter`).
  - `strip` (`mobile-portrait` dự phòng): thanh ngang cuộn `overflow-x-auto` ở đầu màn hình chứa chip mã phòng + các thẻ pill ngang của người chơi.

- [ ] **Step 2: Thêm chế độ `compact` cho `ActivityLogPanel.tsx`**
  - Khi `compact`: neo theo `bottom: max(8px, var(--safe-bottom))` và `left: max(8px, var(--safe-left))`; nút đóng/mở gọn `px-2.5 py-1.5` nhãn `Chat`; khi mở hiển thị ngăn kéo nổi `w-[min(320px,calc(100vw-24px))] h-[min(300px,calc(100dvh-20px))]` kèm lớp backdrop nhẹ chạm-ngoài-để-đóng.

- [ ] **Step 3: Thêm chế độ `compact` cho `SocialInteractionBar.tsx` và `TutorToggleButton`**
  - Trong `SocialInteractionBar.tsx`: khi `compact`, đặt `relative`, khay chọn 5 vật phẩm (`mode === 'throw'`) và banner nhắc dán bùa (`mode === 'talisman'`) hiển thị dạng `absolute bottom-full right-0 mb-1.5 w-[256px]` nổi lên phía trên để không đẩy cụm Số dư/Lắc xúc xắc tràn khung dọc; thu gọn padding 2 nút `Dán bùa` / `Ném đồ`.
  - Trong `TutorialPanel.tsx`: hỗ trợ `compact` trên `TutorToggleButton` (chỉ hiển thị icon `?` gọn `w-8 h-8` trên HUD điện thoại).

- [ ] **Step 4: Kiểm tra TypeScript & ESLint cho Task 3**
  - Run: `pnpm exec tsc --noEmit` và `pnpm exec eslint src/components/game/PlayerScoreboard.tsx src/components/game/ActivityLogPanel.tsx src/components/game/SocialInteractionBar.tsx src/components/game/TutorialPanel.tsx`

---

### Task 4: Cảm ứng Pointer Events / Pinch-to-Zoom & Bố cục HUD Thích ứng trong `Board3DPiecesLayer.tsx` và `PhaserGame.tsx`

**Files:**
- Modify: `apps/monopoly_fe/src/components/game/Board3DPiecesLayer.tsx`
- Modify: `apps/monopoly_fe/src/components/game/PhaserGame.tsx`

**Interfaces:**
- Consumes: `useViewportMode()`, `PlayerScoreboard` (`layoutMode`), `ActivityLogPanel` (`compact`), `SocialInteractionBar` (`compact`), `TutorToggleButton` (`compact`).

- [ ] **Step 1: Chuyển tương tác ô đất và quân cờ trong `Board3DPiecesLayer.tsx` sang Pointer Events**
  - Trên 40 ô hitbox: dùng `onPointerEnter` / `onPointerMove` / `onPointerLeave` chỉ gọi `onCellHover` khi `e.pointerType === 'mouse'`; dùng `onPointerDown` + `onPointerUp` với ngưỡng dịch chuyển `< 8px` để phát `onCellClick(pos)`.
  - Trên `.pawn-throw-hitbox`: thêm `onPointerDown` / `onPointerUp` `stopPropagation()` để chạm ném đồ vào quân cờ không kích hoạt xoay bàn cờ.

- [ ] **Step 2: Thêm Pointer Events 1 ngón xoay + 2 ngón Pinch-to-Zoom và công thức `boardScale` theo `ViewportMode` trong `PhaserGame.tsx`**
  - Cập nhật `boardScale` theo đúng bảng kích thước của `desktop` / `tablet` (ngang & dọc) / `mobile-landscape` / `mobile-portrait`.
  - Thêm `touch-none` lên `.diorama-perspective-scene` và thay bộ `onMouseDown/Move/Up` bằng `onPointerDown/Move/Up/Cancel` quản lý `activePointersRef` (1 pointer kéo xoay `rotZ`/`rotX`, 2 pointers tính tỷ lệ khoảng cách cập nhật `zoomLevel`).

- [ ] **Step 3: Tổ chức lại HUD, Ngăn kéo Tài sản, Thanh Camera gọn, Hành vi Chat và Overlay nhắc xoay ngang trong `PhaserGame.tsx`**
  - Trên `mobile-landscape` & `mobile-portrait`: không tự mở `isLogOpen` khi có `CHAT_MESSAGE` mới (chỉ tăng `unreadChatCount` / `hasUnreadMention` + âm `"ting"` + bong bóng thoại 3D).
  - Thêm ngăn kéo Tài sản trượt từ phải (`isAssetDrawerOpen`) và menu phòng gọn (`⋯` chứa `Nghỉ Game` & `Rời Phòng`) cho chế độ compact (`mobile-landscape` & `mobile-portrait`), tách hàm render nội dung danh sách tài sản dùng chung giữa cột phải (`desktop`/`tablet`) và ngăn kéo (`compact`) để không lặp logic.
  - Rút gọn thanh Camera ở cạnh dưới giữa trên chế độ compact (`↺`, `↻`, nút chuyển vòng `3D / ISO / TOP`, nút `100%`) và rút nhãn ngắn trên `tablet`.
  - Thêm overlay nhắc xoay ngang khi `isMobilePortrait && !portraitDismissed` kèm nút **"Vẫn chơi ở màn hình dọc"**.

---

### Task 5: Chống tràn Chiều cao cho Toàn bộ Modals & Kiểm chứng Toàn diện

**Files:**
- Modify: `apps/monopoly_fe/src/components/game/PhaserGame.tsx` (Property / Rent / Jail / Tax / InspectedCell modals)
- Modify: `apps/monopoly_fe/src/components/game/FlyingCardModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/AuctionModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/UtilityRollModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/VoteEndGameModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/GameOverModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/SettingsModal.tsx`
- Modify: `apps/monopoly_fe/src/components/game/TutorialPanel.tsx`
- Modify: `.docs/FEATURES_DONE.md`
- Modify: `.agent/memory/global.md`

- [ ] **Step 1: Chuẩn hóa khung `max-h-[calc(100dvh-16px)] flex flex-col` + cuộn thân modal trên tất cả Modal**
  - Header và vùng nút hành động đáy đặt `shrink-0`, thân giữa `overflow-y-auto custom-scrollbar`.
  - Tối ưu hiển thị trên màn hình thấp (`mobile-landscape`): giảm padding và thu gọn khối ảnh meme trong popup Nộp tô, Thuế, Ở tù, Thẻ bài (`FlyingCardModal` mặt lưng `min-h-[190px]` trên màn thấp), Đấu giá, Điện/Nước, Kết thúc ván, Cài đặt, Hướng dẫn để nút bấm chính luôn nằm trọn trong khung nhìn.

- [ ] **Step 2: Chạy kiểm chứng TypeScript & ESLint toàn bộ file đã sửa và cập nhật tài liệu tiến độ**
  - Run: `pnpm exec tsc --noEmit` và `pnpm exec eslint` trên tất cả file đã tạo/sửa trong `apps/monopoly_fe` đảm bảo **0 lỗi, 0 warning**.
  - Cập nhật `.docs/FEATURES_DONE.md` và `.agent/memory/global.md`.

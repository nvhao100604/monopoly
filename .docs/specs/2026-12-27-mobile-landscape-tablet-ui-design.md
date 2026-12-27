# Thiết kế Giao diện Tối ưu cho Điện thoại nằm ngang & Máy tính bảng (`apps/monopoly_fe`)

**Ngày:** 2026-12-27  
**Phạm vi:** Frontend (`apps/monopoly_fe` — `/auth`, `/lobby`, `/game` và toàn bộ HUD/Modal/Touch 3D)  
**Ràng buộc cứng:** Không sửa Backend (`apps/monopoly_be`), giữ nguyên 100% giao diện & trải nghiệm trên Desktop (`width >= 1280 && height >= 700`).

---

## 1. Mục tiêu & Tiêu chí hoàn thành

1. **Phone nằm ngang (`mobile-landscape`, `height < 540 && width > height`)**: chơi trọn vẹn không bị cắt nút, không chồng đè giữa cột người chơi, bàn cờ 3D, nút Chat, thanh Camera và cụm Số dư/Lắc xúc xắc; hỗ trợ `safe-area-inset` tránh tai thỏ / Dynamic Island / Home Indicator.
2. **Tablet (`tablet`, ngang & dọc như `1024×768`, `1180×820`, `768×1024`)**: giữ bố cục 2 cột trực quan nhưng tinh gọn độ rộng và chiều cao danh sách tài sản để bàn cờ 3D rộng thoáng.
3. **Phone cầm dọc (`mobile-portrait`, `width < 640 && height >= width`)**:
   - `/auth` và `/lobby` hiển thị dọc tự nhiên, cuộn mượt khi mở bàn phím ảo.
   - `/game` hiển thị overlay nhắc xoay ngang kèm nút **"Vẫn chơi ở màn hình dọc"** chuyển sang bố cục dọc dự phòng (dải người chơi cuộn ngang ở trên + thanh hành động dưới đáy).
4. **Cảm ứng Bàn cờ 3D**: kéo 1 ngón xoay góc 3D (`rotZ`, `rotX`), chụm/tách 2 ngón pinch-to-zoom (`0.65..1.8`), chạm (tap `< 8px`) ô đất / quân cờ chính xác cho tra cứu ô, dán bùa và ném vật phẩm; không bị dính floating hover tooltip sau khi chạm.
5. **Toàn bộ Modals**: không bao giờ tràn mất nút hành động chính trên màn hình thấp `360–430px`.

---

## 2. Kiến trúc Nhận diện Viewport & Safe-Area

### 2.1. Cấu hình Viewport (`src/app/layout.tsx` & `src/app/globals.css`)
- Xuất `export const viewport: Viewport` trong `src/app/layout.tsx`:
  - `width: 'device-width'`, `initialScale: 1`, `maximumScale: 1`, `viewportFit: 'cover'`.
- Định nghĩa biến CSS safe-area trong `:root` của `src/app/globals.css`:
  - `--safe-top: env(safe-area-inset-top, 0px);`
  - `--safe-right: env(safe-area-inset-right, 0px);`
  - `--safe-bottom: env(safe-area-inset-bottom, 0px);`
  - `--safe-left: env(safe-area-inset-left, 0px);`

### 2.2. Hook `useViewportMode` (`src/game/hooks/useViewportMode.ts`)
- Kiểu dữ liệu:
  ```ts
  export type ViewportMode =
    | 'desktop'
    | 'tablet'
    | 'mobile-landscape'
    | 'mobile-portrait';

  export interface ViewportState {
    mode: ViewportMode;
    width: number;
    height: number;
    isTouch: boolean;
    isMobileLandscape: boolean;
    isMobilePortrait: boolean;
    isTablet: boolean;
    isDesktop: boolean;
  }
  ```
- **SSR-safe**: khởi tạo `{ mode: 'desktop', width: 1280, height: 800, isTouch: false, ... }` ở lần render đầu tiên để khớp HTML từ Next.js Server, chỉ cập nhật trong `useEffect` sau khi mount.
- **Quy tắc phân loại**:
  1. `width < 640 && height >= width` → `'mobile-portrait'`
  2. `height < 540 && width > height` → `'mobile-landscape'`
  3. `width >= 1280 && height >= 700` → `'desktop'`
  4. Còn lại → `'tablet'`
- **Ổn định khi mở bàn phím ảo**: trên thiết bị cảm ứng (`matchMedia('(pointer: coarse)').matches`), nếu `document.activeElement` là `INPUT` hoặc `TEXTAREA` và hướng xoay ngang/dọc không đổi mạnh về chiều rộng (`Math.abs(nextWidth - prevWidth) < 80`), giữ nguyên `mode` hiện tại để bàn phím ảo bật lên khi chat không làm giật đổi layout.

---

## 3. Cảm ứng Bàn cờ 3D & Tỷ lệ `boardScale`

### 3.1. Công thức `boardScale` theo `ViewportMode` (`src/components/game/PhaserGame.tsx`)
- `desktop`: `availW = Math.max(320, width - 620)`, `availH = Math.max(280, height - 125)`, clamp `[0.42, 0.92]` (giữ nguyên 100%).
- `tablet`:
  - Ngang (`width >= height`): `availW = Math.max(320, width - 480)`, `availH = Math.max(280, height - 110)`, clamp `[0.42, 0.90]`.
  - Dọc (`width < height`): `availW = Math.max(300, width - 64)`, `availH = Math.max(300, height - 250)`, clamp `[0.40, 0.85]`.
- `mobile-landscape`: `availW = Math.max(240, width - 340)`, `availH = Math.max(220, height - 58)`, clamp `[0.34, 0.65]`.
- `mobile-portrait` (khi người chơi chọn *"Vẫn chơi ở màn hình dọc"*): `availW = Math.max(240, width - 24)`, `availH = Math.max(240, height - 220)`, clamp `[0.34, 0.56]`.

### 3.2. Điều khiển Pointer Events & Pinch-to-Zoom (`PhaserGame.tsx` & `Board3DPiecesLayer.tsx`)
- Thêm `touch-none` (`touch-action: none`) lên `.diorama-perspective-scene`.
- Quản lý các điểm chạm đang hoạt động qua `activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())`:
  - **1 điểm chạm / chuột trái**: kéo xoay `rotZ` (`deltaX * 0.45`) và `rotX` (`clamp(0..72, startX - deltaY * 0.35)`).
  - **2 điểm chạm**: tính khoảng cách ban đầu `pinchStartDist` và `pinchStartZoom`; khi di chuyển 2 ngón cập nhật `zoomLevel = clampZoom(pinchStartZoom * (currentDist / pinchStartDist))`, đồng thời ngắt cờ drag 1 ngón để không làm nhảy góc xoay lúc nhấc 1 ngón ra.
- Trong `Board3DPiecesLayer.tsx`:
  - Đổi xử lý tương tác trên 40 ô hitbox và quân cờ mục tiêu ném đồ sang Pointer Events (`onPointerDown` / `onPointerUp`) với ngưỡng dịch chuyển `< 8px` tính là tap.
  - Chỉ phát `onCellHover` khi `e.pointerType === 'mouse'` để thiết bị cảm ứng không bị lưu floating tooltip che bàn cờ sau khi chạm.

---

## 4. Bố cục HUD `/game` theo từng chế độ

### 4.1. `PlayerScoreboard.tsx`
Nhận thêm prop `layoutMode?: 'desktop' | 'tablet' | 'compact' | 'strip'`:
- `desktop`: giữ nguyên `w-64` hiện tại.
- `tablet`: thu chiều rộng còn `w-52` (208px), padding `p-2.5`, avatar `w-9 h-9`, giữ đầy đủ nhãn nhân vật và trạng thái.
- `compact` (dùng cho `mobile-landscape`):
  - Đặt tại `top-2`, cách mép trái `max(8px, var(--safe-left))`, rộng `w-[146px]`, `max-h-[calc(100dvh-56px)]`.
  - Thanh mã phòng gọn 1 dòng (`Phòng` + mã rút gọn + nút icon Copy).
  - Mỗi thẻ người chơi gọn 1 hàng (`p-2`, avatar `w-7 h-7`, tên `text-[11px] truncate`, tiền `text-xs font-extrabold`, vương miện lượt đi, badge `OFF`/phá sản; dải đổi nhân vật `Nam/Nữ/Y` rút gọn khi chưa lắc lượt đầu).
- `strip` (dùng cho `mobile-portrait` khi bấm *"Vẫn chơi dọc"*):
  - Dải cuộn ngang 1 hàng ở đầu màn hình (`top-2`, trải ngang từ trái sang cụm nút góc phải), mỗi người chơi là 1 thẻ pill ngang gọn.

### 4.2. `ActivityLogPanel.tsx` & Hành vi Chat trên màn hình nhỏ
Nhận thêm prop `compact?: boolean`:
- Trên `mobile-landscape` và `mobile-portrait`:
  - Nút mở đóng thu gọn ở góc dưới trái (`bottom-2`, `left: max(8px, var(--safe-left))`) hiển thị icon + nhãn ngắn `Chat` + badge số tin chưa đọc / `@`.
  - **Tắt tự động mở drawer** khi nhận `CHAT_MESSAGE` mới từ người chơi khác trong `PhaserGame.tsx` (chỉ tăng `unreadChatCount` / `hasUnreadMention`, phát âm `"ting"` nếu bị tag và hiện bong bóng thoại 3D trên bàn cờ). Desktop và Tablet vẫn tự mở như cũ.
  - Khi người chơi chủ động bấm mở, panel hiển thị dạng ngăn kéo nổi kích thước `w-[min(320px,calc(100vw-24px))] h-[min(300px,calc(100dvh-20px))]` kèm lớp nền chạm-ngoài-để-đóng.

### 4.3. Cột Phải, Ngăn kéo Tài sản, `SocialInteractionBar` & Thanh Camera (`PhaserGame.tsx`)
- **Trên `mobile-landscape` (và `mobile-portrait` đã bỏ qua overlay)**:
  - **Góc trên phải** (`top-2`, `right: max(8px, var(--safe-right))`): hàng nút gọn gồm:
    - Nút **Tài sản** (`Briefcase` + badge số tài sản đang sở hữu) mở ngăn kéo Tài sản trượt từ bên phải (`w-[min(300px,84vw)] max-h-[calc(100dvh-16px)]`, tái sử dụng cùng danh sách & 4 tab lọc `Tất cả | Đất | Khác | Thế chấp`).
    - Nút **Hướng dẫn (`?`)** (bản icon gọn), **Cài đặt**, và nút **Menu phòng (`⋯`)** mở popover chứa `Nghỉ Game` và `Rời Phòng`.
  - **Góc dưới phải** (`bottom-2`, `right: max(8px, var(--safe-right))`, rộng `w-[172px]`):
    - Hàng 2 nút **Dán bùa** & **Ném đồ** (`SocialInteractionBar` với prop `compact` để khay chọn 5 vật phẩm + đối thủ bung dạng popover nổi lên phía trên, không làm giãn chiều cao cột).
    - Khối **Số dư + Nút `LẮC XÚC XẮC` / `MỞ LẠI`** gọn chắc, ưu tiên vùng bấm ngón cái.
  - **Cạnh dưới giữa — Thanh Camera gọn**:
    - Đặt tại `bottom-2 left-1/2 -translate-x-1/2`, gồm `↺`, `↻`, 1 nút chuyển vòng góc nhìn (`3D` → `ISO` → `TOP`), và nút `100%` đặt lại zoom.
- **Trên `tablet`**:
  - Cột phải rộng `w-64` (ngang) hoặc `w-60` (dọc), giữ nguyên cấu trúc 4 khối trên cột phải như Desktop nhưng giảm nhẹ padding và mặc định thu gọn `isInventoryOpen` nếu `height < 700` để không ép chật cột phải.
  - Thanh camera giữ đủ nút xoay, `-/+` zoom và 3 nút góc nhìn với nhãn ngắn `3D`, `ISO`, `TOP`.

### 4.4. Overlay nhắc xoay ngang trên `mobile-portrait`
- Component nhẹ hoặc khối overlay trong `PhaserGame.tsx` hiển thị khi `mode === 'mobile-portrait' && !portraitDismissed`:
  - Phong cách `.bg-modal-tactile`, icon xoay điện thoại, thông điệp ngắn gọn khuyến nghị xoay ngang màn hình, và nút **"Vẫn chơi ở màn hình dọc"** (`setPortraitDismissed(true)`).
  - Không ngắt kết nối Socket.IO hay chặn âm thanh/state trận đấu chạy ngầm phía sau.

---

## 5. Modals, `/auth` và `/lobby`

### 5.1. Chuẩn hóa chống tràn chiều cao cho mọi Modal trong `/game`
Áp dụng cho: Property / Rent / Jail / Tax / InspectedCell modal trong `PhaserGame.tsx`, `FlyingCardModal.tsx`, `AuctionModal.tsx`, `UtilityRollModal.tsx`, `VoteEndGameModal.tsx`, `GameOverModal.tsx`, `SettingsModal.tsx`, `TutorialPanel.tsx`:
- Khung modal: `max-h-[calc(100dvh-16px)] flex flex-col`, header và footer hành động `shrink-0`, thân nội dung `overflow-y-auto custom-scrollbar`.
- Khi ở `mobile-landscape` (`height < 540`): giảm padding nội dung (`p-3.5`), thu gọn chiều cao ảnh meme (`cry-1`, `cry-2`, `laugh`, meme thẻ bài) xuống kích thước cân đối (`w-28 h-24` hoặc bố cục ngang ảnh + thông tin) để cả ảnh biểu cảm lẫn nút hành động chính đều nằm gọn trong khung nhìn đầu tiên.

### 5.2. Sảnh chờ (`src/app/lobby/page.tsx`)
- Mở cuộn dọc an toàn (`overflow-y-auto`) kèm padding `safe-area-inset`.
- Trên màn hình ngang vừa/nhỏ (`mobile-landscape` và `tablet` ngang): chuyển container sang lưới 2 cột (`max-w-4xl grid grid-cols-12 gap-3`):
  - **Cột trái (7 phần)**: Thẻ thông tin tài khoản gọn + Thẻ vào phòng (3 nút nhân vật `Nam / Nữ / Học Y`, ô mã phòng, và 2 nút `VÀO CHƠI` / `VÀO XEM` xếp 2 cột ngang trên cùng 1 hàng).
  - **Cột phải (5 phần)**: Thẻ **Lịch Sử Trận Đấu** cuộn độc lập.

### 5.3. Đăng nhập (`src/app/auth/page.tsx`)
- Đổi `overflow-hidden` sang `overflow-y-auto` kèm padding `safe-area-inset` để không bị che khuất ô nhập khi mở bàn phím ảo.
- Trên `mobile-landscape`: xếp Logo + Tiêu đề `MONOPOLY` thành 1 hàng ngang gọn, giảm padding thẻ còn `p-4..p-5` để ô Email/OTP và nút gửi nằm trọn trong màn hình ngang `375px`; không ép `autoFocus` trên thiết bị cảm ứng (`pointer: coarse`).

---

## 6. Kế hoạch Kiểm chứng

1. **Static verification**: `pnpm exec tsc --noEmit` và `pnpm exec eslint <modified-files>` trong `apps/monopoly_fe` đạt **0 lỗi**.
2. **Kiểm tra ma trận kích thước**:
   - Desktop `1440×900`: giữ nguyên 100% bố cục hiện tại.
   - Tablet ngang `1024×768` & dọc `768×1024`: 2 cột cân đối, bàn cờ không bị đè, pinch-zoom & drag xoay mượt.
   - Phone ngang `667×375`, `844×390`, `932×430`: HUD mảnh 2 bên + thanh camera gọn ở giữa không va chạm, ngăn kéo Tài sản & Chat đóng mở mượt, các popup Nộp tô / Thẻ bài / Đấu giá luôn thấy nút bấm, `/lobby` 2 cột ngang không bị cắt nút.
   - Phone dọc `390×844`: `/auth` & `/lobby` cuộn mượt; `/game` hiện overlay nhắc xoay ngang và vào được chế độ *"Vẫn chơi ở màn hình dọc"*.

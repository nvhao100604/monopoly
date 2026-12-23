# Monopoly Web Game 🎲

A full-stack, real-time multiplayer Monopoly game built with **NestJS** (Backend), **Next.js & Phaser 3** (Frontend), and **Neon PostgreSQL + Prisma 7** (Database).

## 🌟 Tính năng đã hoàn thiện

### 1. Cơ chế Board Game Cốt Lõi
- **Bản đồ hoàn chỉnh**: Gồm 40 ô chuẩn (Đất màu, Điện/Nước, Nhà ga, Cơ hội, Khí vận, Bắt giữ, Đóng thuế).
- **Vòng lặp lượt đi**: Tung xúc xắc 3D, di chuyển theo từng ô, xử lý sự kiện tại ô tương ứng. Nếu tung trúng Double (2 xúc xắc giống nhau) sẽ được đi tiếp; tung Double 3 lần liên tiếp bị vào tù.
- **Kinh doanh Bất Động Sản**: Mua đất, xây nhà (lên tới 4 nhà), xây Khách sạn. Mảnh đất càng nhiều nhà thì người chơi khác đi vào nộp tiền tô (Rent) càng cao.
- **Thế chấp & Chuộc đất (Mortgage / Unmortgage)**: Thế chấp đất trống nhận **50% giá gốc**; chuộc lại với **tiền thế chấp + 10% lãi suất** (`Math.ceil((mortgageValue * 11) / 10)`). Sau khi thế chấp, người chơi cần **đổ xúc xắc ít nhất 2 lần** mới có thể chuộc lại để tránh spam.
- **Thẻ Cơ Hội / Khí Vận (Chance / Community Chest)**: Bốc thẻ nhận/trừ tiền, đi tiến/đi lùi đúng hướng, nhảy thẳng vào tù (`GO_TO_JAIL`), cộng `+$200` khi đi tiến qua ô GO, hoặc nhận thẻ "Ra Tù Miễn Phí".

### 2. Hệ Thống Multiplayer & Real-time (Socket.io)
- **Đồng bộ thời gian thực**: Mọi thao tác tung xúc xắc, di chuyển, mua bán, xây nhà, thế chấp, vào tù đều hiển thị đồng bộ trên tất cả màn hình người chơi.
- **Tự động khôi phục (Reconnection)**: F5 hoặc rớt mạng khi quay lại sẽ tự khôi phục đúng trạng thái bàn cờ, đồng thời đồng bộ lại vị trí quân cờ khi quay lại tab nền (`visibilitychange`).
- **Bảo mật & Tối ưu Backend**:
  - Xác thực **JWT + OTP qua Gmail SMTP**.
  - Rate limiting cho cả REST (`@nestjs/throttler`) và WebSocket (`WsThrottlerGuard`).
  - Giám sát độ trễ Socket (`LatencyLoggingInterceptor`), ghi nhật ký giao dịch tách luồng (`TransactionLedgerService`), tự động dọn phòng bỏ hoang (`RoomCleanupScheduler`) và OTP hết hạn.

### 3. Tính năng Nâng Cao
- **Hệ thống Đấu Giá (Auction)**: Khi người chơi đi vào ô đất **chưa có chủ** và chọn **Bỏ qua**, mảnh đất được đưa ra Đấu giá cho các người chơi còn lại (người vừa từ chối không tham gia đấu giá và hiển thị giao diện chờ theo dõi).
- **Tuyên bố Phá Sản (Bankruptcy)**: Người chơi hết tiền có thể tuyên bố phá sản, thu hồi toàn bộ tài sản và loại khỏi bàn cờ.
- **Đề xuất Nghỉ Game (Vote End Game)**: Kết thúc trận sớm và tính Bảng Xếp Hạng khi đạt ngưỡng **75% người chơi đồng ý**.
- **Chế độ Khán Giả (Spectator Mode) & 8 Người Chơi**:
  - Hỗ trợ tối đa **8 Người chơi (Player)** trong một phòng và không giới hạn **Khán giả (Spectator)**.
  - Lobby cho phép chọn vai trò trước khi vào phòng và xem lịch sử trận đấu.

### 4. Giao diện 3D Tactile Boardgame & UX
- **Khối đảo 3D Floating Sky Island Diorama**: Bàn cờ Phaser 3 độ phân giải 2x supersampling (`1600x1600`) đặt trên khối đảo nổi 3D, hỗ trợ kéo chuột xoay 360°, phóng to/thu nhỏ bằng con lăn chuột và thanh chuyển góc nhìn nhanh (`3D`, `Isometric`, `Top-Down`).
- **Nhà 3D, Khách sạn 3D & Nhân vật 3D (`Board3DPiecesLayer`)**: Nhà mái dốc, khách sạn và nhân vật chibi 3D tự xoay mặt theo hướng di chuyển, kết hợp hiệu ứng tờ đô la có cánh `+$200` khi đi qua ô Bắt Đầu (GO).
- **Tactile Boardgame UI**: Bộ font tiếng Việt `Baloo 2` + `Be Vietnam Pro`, hệ thống nút bấm & thẻ giấy viền mực đồng bộ, bố cục Main UI khóa khít kích thước cửa sổ (`h-dvh w-screen`).

---

## 📁 Cấu trúc thư mục (Monorepo)

### 🖥️ Backend (NestJS) - `apps/monopoly_be/src`
Kiến trúc **Modular Architecture**:
- `auth/`: Xác thực JWT & OTP (`auth.controller.ts`, `auth.service.ts`).
- `mail/`: Gửi email OTP qua Gmail SMTP (Nodemailer).
- `game/`:
  - `constants/`: Dữ liệu cấu hình bàn cờ và bộ thẻ (`board.constant.ts`).
  - `engine/`: Core logic xúc xắc, di chuyển, rút thẻ (`game-engine.service.ts`).
  - `guards/`: Rate limit WebSocket (`ws-throttler.guard.ts`) & đo độ trễ (`latency-logging.interceptor.ts`).
  - `services/`: Nghiệp vụ tách biệt (`room.service.ts`, `turn.service.ts`, `property.service.ts`, `action.service.ts`, `transaction-ledger.service.ts`, `room-cleanup.scheduler.ts`).
  - `game.gateway.ts`: Định tuyến sự kiện Socket.io và phát broadcast.
- `prisma/`: Kết nối **Neon PostgreSQL** qua `@prisma/adapter-pg` (`prisma.service.ts`).

### 🎨 Frontend (Next.js & Phaser 3) - `apps/monopoly_fe/src`
- `app/`: Next.js App Router (`auth`, `lobby`, `game`, `globals.css`, `layout.tsx`).
- `components/game/`: `PhaserGame.tsx`, `Board3DPiecesLayer.tsx`, `Dice3DModal.tsx`, `PlayerScoreboard.tsx`, `AuctionModal.tsx`, `VoteEndGameModal.tsx`, `GameOverModal.tsx`.
- `game/`:
  - `constants/`: Dữ liệu bàn cờ fallback (`board.constant.ts`).
  - `scenes/`: Phaser 3 (`BootScene.ts`, `MainScene.ts`).
  - `services/`: Giao tiếp REST & Socket.io (`api.service.ts`, `socket.service.ts`).

---

## 🗄️ Database (Neon PostgreSQL)

Dự án sử dụng **Neon (Lakebase PostgreSQL)** kết hợp **Prisma 7**:
- `DATABASE_URL`: Chuỗi kết nối **Pooled** (dùng lúc runtime).
- `DIRECT_URL`: Chuỗi kết nối **Direct / Unpooled** (dùng cho `prisma migrate`).

---

## 🚀 Hướng dẫn chạy Project (Local)

Yêu cầu: `Node.js` (v20+), `pnpm` (v10+), kết nối tới **Neon PostgreSQL** (hoặc PostgreSQL local).

### ⚡ Chạy nhanh (Quick Run)
Nếu đã cài dependencies và cấu hình `.env`, mở 2 terminal riêng từ thư mục gốc:
* **Terminal 1 — Backend**:
  ```bash
  cd apps/monopoly_be && pnpm run start:dev
  ```
* **Terminal 2 — Frontend**:
  ```bash
  cd apps/monopoly_fe && pnpm run dev
  ```

---

### 1. Cài đặt & Khởi chạy Backend (NestJS)
```bash
cd apps/monopoly_be
pnpm install

# Tạo file cấu hình môi trường từ mẫu và điền DATABASE_URL / DIRECT_URL (Neon)
cp .env.example .env

# Áp dụng migrations lên Neon PostgreSQL & sinh Prisma Client
npx prisma migrate deploy
npx prisma generate

# Chạy Backend ở chế độ development (mặc định cổng 3000, có thể đổi qua PORT trong .env)
pnpm run start:dev
```

### 2. Cài đặt & Khởi chạy Frontend (Next.js & Phaser 3)
```bash
cd apps/monopoly_fe
pnpm install

# Tạo file cấu hình môi trường (chỉnh NEXT_PUBLIC_API_URL / NEXT_PUBLIC_SOCKET_URL khớp cổng BE)
cp .env.example .env

# Chạy Frontend ở chế độ development (cổng 8080)
pnpm run dev
```

Mở [http://localhost:8080](http://localhost:8080) trên trình duyệt để trải nghiệm trò chơi.

---

## ☁️ Deploy Production (Railway + Vercel + Neon)

Dự án được tổ chức dạng **Monorepo** trong 1 GitHub repository duy nhất (`nvhao100604/monopoly`), nhưng **deploy Backend & Frontend hoàn toàn độc lập** nhờ Root Directory & Watch Paths:

### Backend trên Railway
1. **Repository**: `nvhao100604/monopoly`
2. **Root Directory**: `apps/monopoly_be`
3. **Dockerfile Path**: `Dockerfile` (trong `apps/monopoly_be`)
4. **Watch Paths**: `apps/monopoly_be/**`
5. **Environment Variables**: Cấu hình `DATABASE_URL` (Neon pooled), `DIRECT_URL` (Neon direct), `JWT_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`.

### Frontend trên Vercel
1. **Repository**: `nvhao100604/monopoly`
2. **Root Directory**: `apps/monopoly_fe`
3. **Environment Variables**: Trỏ `NEXT_PUBLIC_API_URL` và `NEXT_PUBLIC_SOCKET_URL` về domain Backend trên Railway.

### GitHub Actions CI
- `.github/workflows/ci-backend.yml`: Tự động chạy `prisma generate`, `lint`, `test`, `build` chỉ khi có thay đổi trong `apps/monopoly_be/**`.
- `.github/workflows/ci-frontend.yml`: Tự động chạy `lint`, `build` chỉ khi có thay đổi trong `apps/monopoly_fe/**`.

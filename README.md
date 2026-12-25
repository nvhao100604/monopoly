# Monopoly Web Game 🎲

Game Cờ Tỷ Phú (**Monopoly**) multiplayer thời gian thực chơi trực tiếp trên trình duyệt, xây dựng với **NestJS + Socket.io** (Backend), **Next.js (App Router) + Phaser 3** (Frontend), và **Neon PostgreSQL + Prisma 7** (Database).

<p align="center">
  <img src=".docs/images/gameplay-isometric.png" alt="Giao diện game Monopoly — bàn cờ 3D góc nhìn Isometric, Chat, Tài sản và Lắc xúc xắc" width="100%" />
  <br />
  <em>Giao diện trong game (góc nhìn Isometric): bàn cờ 3D, xấp thẻ Cơ Hội / Khí Vận, khung Chat, danh sách Tài sản và nút Lắc xúc xắc.</em>
</p>

---

## 🌟 Tính năng nổi bật

### 1. Cơ chế Board Game & Luật chơi tinh chỉnh
- **Bàn cờ 40 ô Việt hóa**: Đầy đủ các nhóm đất màu, 4 Bến xe, 2 Công ty Tiện ích (Điện/Nước), Cơ Hội, Khí Vận, Thuế Thu Nhập / Xa Xỉ, Bắt Đầu (GO), Thăm Tù (ô 10) và Vào Tù (ô 30).
- **Vòng lặp lượt đi & Luật Tù chuẩn xác**:
  - Tung xúc xắc 3D (`Dice3DModal`), nhân vật nhảy từng ô kèm xoay hướng mặt tự động.
  - Đổ trúng **Double** được đi thêm lượt; đổ Double **3 lần liên tiếp** vào thẳng ô Tù.
  - Ô số `10` tách biệt rõ trạng thái **Thăm Tù** (đi ngang/đáp xuống bình thường) và **Đang ở Tù** (`jailTurns > 0`). Khi ở tù có thể đóng phạt `$50`, dùng thẻ Miễn Tù, hoặc **đổ xúc xắc đôi để mở khóa thoát tù** (bước trung gian mở khóa, sau đó đổ tiếp để di chuyển).
- **Kinh doanh, Xây dựng & Thế chấp linh hoạt**:
  - Mua đất, xây tối đa 4 Nhà (màu mái trùng màu nhân vật chủ sở hữu) và nâng cấp lên Khách sạn; đất đang thế chấp được miễn thu tiền tô.
  - **Thế chấp & Chuộc đất**: Cho phép thế chấp cả đất trống lẫn đất đã có nhà/khách sạn (tự động dỡ toàn bộ nhà/khách sạn trên ô đó và nhận **50% giá đất gốc**). Chuộc lại với **giá thế chấp + 10% lãi** (`Math.ceil((mortgageValue * 11) / 10)`) sau **cooldown tối thiểu 2 lần đổ xúc xắc** của chủ đất.
  - **Công ty Tiện ích (`UtilityRollModal`)**: Đổ 2 xúc xắc 3D riêng để tính phí dịch vụ theo hệ số `×4` hoặc `×10` (hỗ trợ ghi đè hệ số `×10` từ thẻ sự kiện) với thao tác đóng tiền chủ động.
- **40 Thẻ Cơ Hội & Khí Vận (20 Cơ Hội + 20 Khí Vận)**:
  - Bộ thẻ Việt hóa bắt trend với đầy đủ hiệu ứng: cộng/trừ tiền ngân hàng, thu tiền từ cả bàn (`COLLECT_FROM_ALL_PLAYERS`), khao cả bàn (`PAY_ALL_PLAYERS`), phí bảo trì theo số nhà/khách sạn (`REPAIR_PROPERTY`), tiến/lùi ô (`MOVE_TO`, `MOVE_BY`), cộng `+$200` khi đi tiến qua GO, vào tù (`GO_TO_JAIL`) và thẻ Miễn Vào Tù.
  - Hiệu ứng **rút thẻ bay cong 3D & lật mở 2 mặt** (`FlyingCardModal`) trực tiếp từ xấp thẻ trên mặt bàn, kèm ảnh meme và lời bình thay đổi theo góc nhìn của từng người chơi (`cardReaction.ts`).
- **Đấu giá cân bằng, Phá sản & Nghỉ game sớm**:
  - **Đấu giá (Auction)**: Kích hoạt khi người chơi bỏ qua không mua ô đất trống, với **giá khởi điểm `+50%` giá gốc** (`Math.ceil(basePrice * 3 / 2)`). Tự động bỏ qua người đang ở trong tù (`jailTurns > 0`) và người đang `OFFLINE`; tự động hủy phiên đấu giá đang diễn ra nếu một người tham gia bị mất kết nối để tránh treo bàn.
  - **Tuyên bố Phá sản (Bankruptcy)**: Thu hồi sạch tài sản và xoay vòng lượt chính xác cho người kế tiếp theo `turnOrder`.
  - **Vote Nghỉ Game (Vote End Game)**: Kết thúc ván sớm và xếp hạng tài sản khi đạt ngưỡng **75% người chơi đồng ý**.
  - **Tối đa 8 Người chơi & Chế độ Khán giả (Spectator Mode)**: Cho phép chọn vai trò `PLAYER` hoặc `SPECTATOR` từ sảnh chờ và lưu lịch sử xếp hạng trận đấu.

### 2. Chat Real-Time & Tương tác xã hội trong lúc chờ lượt
- **Chat Real-Time & Bong bóng thoại 3D (`ChatService` + `ActivityLogPanel`)**:
  - Lưu bộ đệm vòng 50 tin nhắn gần nhất trên RAM theo từng phòng, chống spam rate-limit `500ms`, gửi/nhận kèm ACK và chỉ báo đang gõ (`CHAT_TYPING`) qua Socket.IO `volatile`.
  - Hỗ trợ **tag `@username` và `@all`** với hộp gợi ý tự động (autocomplete), highlight thẻ tên an toàn và âm báo "ting" nhẹ khi bị réo tên.
  - Tích hợp 5 câu chat nhanh 1 chạm, tự mở ngăn kéo sang tab Chat khi có tin mới (không cướp focus bàn phím), tách tab **Nhật ký ván đấu** có lưu cache `localStorage`, và hiển thị **bong bóng thoại 3D** trực tiếp trên đầu nhân vật trên bàn cờ.
- **Yểm bùa trọng số xúc xắc & Ném vật phẩm 3D (`InteractionService` + `SocialInteractionBar`)**:
  - **Dán bùa (`TalismanStack3D`)**: Trong lượt của đối thủ, mỗi người chơi có thể dán 1 lá bùa lên ô bất kỳ (tự xóa và hồi lượt dán khi chuyển sang người chơi mới). Mỗi lá bùa hợp lệ của đối thủ trong tầm 2..12 bước **tăng `+2%` xác suất tổng xúc xắc rơi đúng ô đó (cộng dồn tối đa `+14%`)** thông qua thuật toán `rollWeightedDice`. Trên bàn 3D hiển thị tối đa 3 lá bùa xếp xòe đại diện kèm nhãn tổng hợp (`×N · +X%`) và hiệu ứng nổ sáng khi đối thủ dẫm trúng.
  - **Ném đồ (`Projectile3D`)**: Ném 5 loại vật phẩm vui nhộn (*Gạch, Đá, Dép, Cà chua, Trà sữa*) theo quỹ đạo vòng cung 3D vào quân cờ đối thủ (chọn trực tiếp trên bàn hoặc qua danh sách nhanh), kèm hiệu ứng va chạm riêng và vòng tròn hồi chiêu `1s` xoay chiều kim đồng hồ.
  - **Tương tác không gián đoạn**: Các popup thông tin ở lượt đối thủ chạy ở chế độ `nonBlocking`, cho phép người chơi vẫn tự do chat, tra cứu kho tài sản, ném đồ và dán bùa.

### 3. Quản lý phòng đa tab & Chống kẹt người chơi Offline
- **Đồng bộ 1 phòng duy nhất trên mọi tab (`GET /game/active-room`)**: Mở tab mới tự động đưa người chơi về đúng phòng đang tham gia; nếu chủ động vào một phòng mới, hệ thống tự động cho rời khỏi phòng cũ và thông báo realtime cho phòng cũ.
- **Xử lý Offline nhiều tầng**:
  - Hiển thị trạng thái `OFFLINE` tức thì và cho phép cả bàn bấm **Bỏ qua lượt sau 60 giây** chờ đợi (`SKIP_OFFLINE_TURN`).
  - Cron định kỳ tự động **kick người chơi `OFFLINE` quá 10 phút** khỏi phòng (`RoomCleanupScheduler`) để không cản trở việc kết thúc ván, đồng thời tự dọn các phòng bỏ hoang và bộ nhớ RAM tạm (`InteractionService`, `ChatService`, OTP hết hạn).

### 4. Sa bàn 3D Tactile & Hệ thống Âm thanh
- **Floating Sky Island Diorama & Voxel 3D (`Board3DPiecesLayer`)**:
  - Bàn cờ Phaser 3 độ phân giải 2x supersampling (`1600x1600`) trên đảo nổi 3D xoay 360°, zoom con lăn chuột và chuyển nhanh góc nhìn `3D` / `Isometric` / `Top-Down`.
  - Logo **MONOPOLY đùn nổi khối 3D** ở tâm bàn cờ, **2 xấp thẻ giấy 3D** Khí Vận / Cơ Hội, **cờ chủ quyền 3D** mang màu và chữ cái đầu của chủ đất, **xe ô tô 3D** tại 4 ô Bến xe, và **cột sáng 3D (`CellLightBeam3D`)** chiếu thẳng lên ô đất khi rê chuột vào danh sách tài sản.
  - Hiệu ứng số dư chạy mượt kèm nhãn biến động `+$` / `-$` (`AnimatedBalance`) và nút **Thu gọn popup (`Minimize`)** để quan sát toàn cảnh bàn cờ trước khi ra quyết định.
- **Hệ thống Âm thanh & Cài đặt thống nhất (`SoundManager` + `SettingsModal`)**:
  - Phát nhạc nền `/audio/bgm-backyard.mp3` (*"Backyard" — Dagored*) qua 1 `HTMLAudioElement` duy nhất (lazy-load, mở khóa Autoplay ở thao tác đầu tiên với fade-in `1.5s`, tự tạm dừng khi ẩn tab).
  - Tổng hợp hiệu ứng âm thanh bằng Web Audio API: tiếng bước nhảy 3D tăng nhẹ cao độ theo từng ô kèm tiếng tiếp đất, tiếng đồng xu khi qua ô GO, tiếng chat `@mention`, tiếng đập lá bùa và tiếng va chạm từng loại vật phẩm ném.
  - Hộp thoại **Cài đặt âm lượng** đồng bộ phong cách `.bg-modal-tactile` dùng chung ở cả Sảnh chờ và Bàn cờ, lưu cấu hình bền vững vào `localStorage`.

---

## 📁 Cấu trúc thư mục (Monorepo)

### 🖥️ Backend (NestJS 11) — `apps/monopoly_be/src`
- `auth/`: Đăng nhập Passwordless OTP & cấp phát JWT (`auth.controller.ts`, `auth.service.ts`).
- `mail/`: Gửi email OTP ưu tiên qua **Brevo HTTP API (cổng 443)** và fallback sang **Gmail SMTP (Nodemailer)** (`mail.service.ts`).
- `common/guards/` & `config/`: `ProxyAwareThrottlerGuard` nhận diện IP thật sau Reverse Proxy/Ngrok/Render và `cors.config.ts` quản lý whitelist `CORS_ORIGINS`.
- `game/`:
  - `constants/`: Cấu hình 40 ô bàn cờ và 40 thẻ Cơ Hội / Khí Vận (`board.constant.ts`).
  - `engine/`: Logic tung xúc xắc, di chuyển và rút thẻ (`game-engine.service.ts`).
  - `guards/`: Rate limit WebSocket (`ws-throttler.guard.ts`) & giám sát độ trễ (`latency-logging.interceptor.ts`).
  - `services/`: `room.service.ts`, `turn.service.ts`, `property.service.ts`, `action.service.ts`, `chat.service.ts`, `interaction.service.ts`, `transaction-ledger.service.ts`, `room-cleanup.scheduler.ts`.
  - `game.controller.ts` & `game.gateway.ts`: REST API quản lý phòng & Socket.io Gateway thời gian thực.
- `prisma/`: Kết nối **Neon PostgreSQL** qua `@prisma/adapter-pg` (`prisma.service.ts`).

### 🎨 Frontend (Next.js App Router & Phaser 3) — `apps/monopoly_fe/src`
- `app/`: Các trang `auth`, `lobby`, `game`, hệ thống theme tactile `globals.css` và `layout.tsx`.
- `components/game/`: `PhaserGame.tsx`, `Board3DPiecesLayer.tsx`, `Interaction3DEffects.tsx`, `SocialInteractionBar.tsx`, `ActivityLogPanel.tsx`, `FlyingCardModal.tsx`, `Dice3DModal.tsx`, `UtilityRollModal.tsx`, `AuctionModal.tsx`, `AnimatedBalance.tsx`, `SettingsModal.tsx`, `PlayerScoreboard.tsx`, `VoteEndGameModal.tsx`, `GameOverModal.tsx`.
- `game/`:
  - `hooks/`: `useAudioSettings.ts` (đồng bộ SSR-safe với `SoundManager`).
  - `scenes/`: Phaser 3 (`BootScene.ts`, `MainScene.ts`).
  - `services/`: `api.service.ts` (REST) & `socket.service.ts` (Socket.io Client).
  - `utils/`: `soundManager.ts`, `cardReaction.ts`, `chatNotification.ts`, `interactionSound.ts`.

---

## 🗄️ Database (Neon PostgreSQL)

Dự án sử dụng **Neon (Lakebase PostgreSQL)** kết hợp **Prisma 7**:
- `DATABASE_URL`: Chuỗi kết nối **Pooled** (dùng lúc runtime).
- `DIRECT_URL`: Chuỗi kết nối **Direct / Unpooled** (dùng khi chạy `prisma migrate`).

---

## 🚀 Hướng dẫn chạy Project (Local)

Yêu cầu: `Node.js` (v20+), `pnpm` (v10+), kết nối tới **Neon PostgreSQL** (hoặc PostgreSQL local).

### ⚡ Chạy nhanh (Quick Run)
Nếu đã cài dependencies và cấu hình `.env`, mở 2 terminal từ thư mục gốc:
- **Terminal 1 — Backend**:
  ```bash
  cd apps/monopoly_be && pnpm run start:dev
  ```
- **Terminal 2 — Frontend**:
  ```bash
  cd apps/monopoly_fe && pnpm run dev
  ```

### 1. Cài đặt & Khởi chạy Backend (NestJS)
```bash
cd apps/monopoly_be
pnpm install

# Tạo file cấu hình môi trường từ mẫu và điền thông tin kết nối
cp .env.example .env

# Áp dụng migrations & sinh Prisma Client
npx prisma migrate deploy
npx prisma generate

# Chạy Backend ở chế độ development (mặc định cổng 3000, đổi qua PORT trong .env)
pnpm run start:dev

# Chạy kiểm thử & kiểm tra mã nguồn
pnpm run lint
pnpm run test
```

### 2. Cài đặt & Khởi chạy Frontend (Next.js & Phaser 3)
```bash
cd apps/monopoly_fe
pnpm install

# Tạo file cấu hình môi trường (trỏ NEXT_PUBLIC_API_URL & NEXT_PUBLIC_SOCKET_URL về cổng Backend)
cp .env.example .env

# Chạy Frontend ở chế độ development (cổng 8080)
pnpm run dev
```

Mở [http://localhost:8080](http://localhost:8080) trên trình duyệt để trải nghiệm trò chơi.

---

## ☁️ Deploy Production (Render + Vercel + Neon)

Dự án được quản lý dạng **Monorepo** trong 1 GitHub repository duy nhất (`nvhao100604/monopoly`), triển khai Backend và Frontend độc lập:

### 1. Backend trên Render
- **Root Directory**: `apps/monopoly_be`
- **Dockerfile Path**: `Dockerfile` (bên trong `apps/monopoly_be`)
- **Environment Variables**:
  - `DATABASE_URL` (Neon pooled) & `DIRECT_URL` (Neon direct)
  - `JWT_SECRET`, `JWT_EXPIRES_IN`
  - `CORS_ORIGINS`: Danh sách domain Frontend được phép, phân cách bởi dấu phẩy (ví dụ: `https://monopolyvh.vercel.app,https://monopolyfe.vercel.app,http://localhost:8080`)
  - `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`: Khuyến nghị dùng trên Render để gửi OTP qua HTTPS cổng `443`, tránh bị nhà cung cấp cloud chặn cổng SMTP (có thể cấu hình thêm `GMAIL_USER` / `GMAIL_APP_PASSWORD` cho môi trường local).

### 2. Frontend trên Vercel
- **Root Directory**: `apps/monopoly_fe`
- **Environment Variables**: Trỏ `NEXT_PUBLIC_API_URL` và `NEXT_PUBLIC_SOCKET_URL` về URL Backend đã deploy.

### 3. GitHub Actions CI
- `.github/workflows/ci-backend.yml`: Tự động chạy `prisma generate`, `lint`, `test`, `build` khi có thay đổi trong `apps/monopoly_be/**`.
- `.github/workflows/ci-frontend.yml`: Tự động chạy `lint`, `build` khi có thay đổi trong `apps/monopoly_fe/**`.

---

## 🎵 Ghi nguồn âm thanh (Credits)
- Nhạc nền: **"Backyard"** — **Dagored** ([freetouse.com](https://freetouse.com), Free To Use).

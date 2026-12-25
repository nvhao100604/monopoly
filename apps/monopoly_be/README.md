# Monopoly Backend

Dịch vụ Backend cho trò chơi Monopoly multiplayer thời gian thực, xây dựng trên **NestJS (v11)**, **Socket.io**, và **Neon PostgreSQL + Prisma 7**.

## 🚀 Tính Năng & Nghiệp Vụ Hiện Tại

- **Database**: Tích hợp **Prisma 7** (`@prisma/adapter-pg`) kết nối tới **Neon (Lakebase PostgreSQL)** (`DATABASE_URL` pooled cho runtime, `DIRECT_URL` unpooled cho migration) cùng hệ thống compound index tối ưu truy vấn theo phòng và lượt chơi.
- **Core Game & Luật chơi mở rộng**:
  - 40 ô Việt hóa, tung xúc xắc, di chuyển, đổ đôi thêm lượt / đổ đôi 3 lần vào tù; tách rõ ô `10` **Thăm Tù** và trạng thái **Đang ở Tù** (đổ đôi thoát tù là bước trung gian mở khóa, sau đó đổ tiếp để di chuyển).
  - Mua đất, xây nhà/khách sạn, tính tô theo bộ màu / bến xe / công ty tiện ích (giữ đúng hệ số `×10` từ `pendingActionData` khi đi theo thẻ sự kiện).
  - Thế chấp cả đất trống lẫn đất đang có nhà/khách sạn (tự dỡ toàn bộ nhà/khách sạn về `0`, nhận 50% giá đất gốc) và chuộc đất (+10% lãi, làm tròn số nguyên) kèm **cooldown tối thiểu 2 lần đổ xúc xắc** (`Player.rollCount`, `Property.mortgagedAtRoll`).
  - **40 thẻ Cơ Hội & Khí Vận** (20 Cơ Hội + 20 Khí Vận) hỗ trợ cộng/trừ tiền, thu/trả mỗi người chơi, phí sửa chữa nhà/khách sạn (`REPAIR_PROPERTY`), tiến/lùi ô (`isMoveBack`), `passedGo`, `GO_TO_JAIL` và thẻ Miễn Vào Tù.
  - **Đấu giá cân bằng**: Giá khởi điểm `+50%` giá gốc (`Math.ceil(basePrice * 3 / 2)`), tự bỏ qua người đang ở tù (`jailTurns > 0`) và người đang `OFFLINE`, đồng thời tự hủy phiên đấu giá đang diễn ra nếu một người tham gia mất kết nối (`cancelAuctionIfParticipantOffline`).
  - Hỗ trợ Phá sản (xoay vòng lượt chuẩn theo `turnOrder`), Vote kết thúc sớm (75%), Khán giả (`SPECTATOR`) và tối đa 8 người chơi/phòng.
- **Chat Real-Time & Tương tác xã hội In-Memory**:
  - `ChatService`: Bộ đệm vòng 50 tin nhắn/phòng trên RAM, cắt 180 ký tự, rate-limit `500ms`, phân tích `@username` (ưu tiên tên dài trước để tránh khớp nhầm tiền tố) & `@all`, phát chỉ báo đang nhập qua Socket.IO `volatile`.
  - `InteractionService`: Quản lý dán bùa theo lượt đối thủ (1 lá/lượt, tự hồi khi sang người mới), thuật toán xúc xắc có trọng số **`rollWeightedDice`** (`+2%/lá` bùa đối thủ trong tầm 2..12 bước, trần `+14%`), ném 5 loại vật phẩm hồi chiêu `1000ms`, và bộ đếm 20 phút tự dọn RAM phòng không còn hoạt động.
- **Đồng bộ phòng & Chống kẹt người chơi Offline**:
  - `GET /game/active-room` & `leaveOtherActiveRooms`: Đảm bảo 1 user chỉ ở tối đa 1 phòng hoạt động và đồng bộ đa tab.
  - Bỏ qua lượt người chơi `OFFLINE` sau 60 giây (`SKIP_OFFLINE_TURN`), cron tự động **kick người chơi `OFFLINE` quá 10 phút** khỏi phòng (`kickStaleOfflinePlayers`) và quét dọn các phòng bỏ hoang quá 30 phút (`RoomCleanupScheduler`).
- **Authentication, Mail & Bảo mật**:
  - Xác thực **Passwordless OTP + JWT** (`Passport-JWT`).
  - `MailService`: Ưu tiên gửi OTP qua **Brevo HTTP API (HTTPS cổng 443)** để vận hành ổn định trên Render/Railway (không bị timeout cổng SMTP), tự fallback về **Gmail SMTP (Nodemailer)** ở local khi không đặt `BREVO_API_KEY`.
  - `ProxyAwareThrottlerGuard` (tách bucket theo IP thật sau proxy + email cho `/auth/send-otp`), `WsThrottlerGuard` cho Socket.io, `LatencyLoggingInterceptor` cảnh báo sự kiện chậm >200ms, ghi nhật ký giao dịch tách luồng (`TransactionLedgerService`), và cấu hình `CORS_ORIGINS` linh hoạt (`cors.config.ts`).

## 🛠 Công Nghệ Sử Dụng
- **Framework**: NestJS (v11) + `@nestjs/schedule` + `@nestjs/throttler`
- **Real-time**: Socket.io (`GameGateway`)
- **Database ORM**: Prisma Client (v7) + Neon PostgreSQL (`@prisma/adapter-pg`)
- **Mailing**: Brevo Transactional Email HTTP API & Nodemailer (Gmail SMTP fallback)
- **Auth**: Passport-JWT

## ⚙️ Cấu Hình Môi Trường
```bash
cp .env.example .env
```
Các biến môi trường chính trong `.env`:
- `PORT`: Cổng chạy server (mặc định `3000`).
- `CORS_ORIGINS`: Danh sách origin cách nhau bằng dấu phẩy.
- `DATABASE_URL` (Neon pooled) & `DIRECT_URL` (Neon direct/unpooled).
- `JWT_SECRET`, `JWT_EXPIRES_IN`.
- `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` (hoặc `GMAIL_USER`, `GMAIL_APP_PASSWORD` khi chạy local).

## 💻 Khởi Chạy & Kiểm Thử
```bash
# Cài dependencies
pnpm install

# Áp dụng migration & sinh Prisma Client
npx prisma migrate deploy
npx prisma generate

# Chạy development
pnpm run start:dev

# Chạy lint & unit tests (17 test suites)
pnpm run lint
pnpm run test
```

# Monopoly Backend

Dịch vụ Backend cho trò chơi Monopoly multiplayer real-time, xây dựng trên **NestJS (v11)**, **Socket.io**, và **Neon PostgreSQL + Prisma 7**.

## 🚀 Tính Năng & Tình Trạng Hiện Tại

- **Database**: Tích hợp **Prisma 7** (`@prisma/adapter-pg`) kết nối tới **Neon (Lakebase PostgreSQL)** (`DATABASE_URL` pooled cho runtime, `DIRECT_URL` unpooled cho migration). Các bảng `User`, `GameSession`, `Player`, `Property`, `Transaction`, `BoardState`, `MatchHistory` cùng các index hiệu năng đã được đồng bộ qua `prisma/migrations`.
- **Core Game & Luật chơi**:
  - 40 ô chuẩn, tung xúc xắc, di chuyển, Double/Vào tù, mua đất, xây nhà/khách sạn, tính tô theo màu/nhà ga/công ty.
  - Thế chấp (50% giá gốc) & chuộc đất (+10% lãi suất, làm tròn chuẩn số nguyên) kèm **cooldown 2 lần đổ xúc xắc** sau khi thế chấp (`Player.rollCount`, `Property.mortgagedAtRoll`).
  - Thẻ Cơ Hội / Khí Vận hỗ trợ đi tiến/đi lùi đúng hướng (`isMoveBack`), `passedGo`, `GO_TO_JAIL` và thẻ Miễn Vào Tù.
  - Hệ thống Đấu giá (chỉ áp dụng đất chưa có chủ, loại người từ chối mua khỏi `activeBidders`), Phá sản, Vote kết thúc sớm (75%), Spectator Mode & tối đa 8 người chơi.
- **Authentication & Mail**: Xác thực **Passwordless OTP** gửi qua **Gmail SMTP (Nodemailer)** và cấp phát **JWT** (`Passport-JWT`).
- **Tối ưu & Bảo mật**: Rate limit REST (`@nestjs/throttler`) + WebSocket (`WsThrottlerGuard`), đo độ trễ Socket (`LatencyLoggingInterceptor`), ghi audit-log bất đồng bộ (`TransactionLedgerService`), và cron dọn phòng bỏ hoang / OTP hết hạn (`@nestjs/schedule`).

## 🛠 Công Nghệ Sử Dụng
- **Framework**: NestJS (v11)
- **Real-time**: Socket.io (`GameGateway`)
- **Database ORM**: Prisma Client (v7) + Neon PostgreSQL (`@prisma/adapter-pg`)
- **Mailing**: Nodemailer (Gmail SMTP)
- **Auth**: Passport-JWT

## ⚙️ Cấu Hình Môi Trường
```bash
cp .env.example .env
```
Điền `DATABASE_URL` (Neon pooled), `DIRECT_URL` (Neon direct), `JWT_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` (và `PORT` nếu cần đổi cổng mặc định `3000`).

## 💻 Khởi Chạy & Kiểm Thử
```bash
# Cài dependencies
pnpm install

# Áp dụng migration & sinh Prisma Client
npx prisma migrate deploy
npx prisma generate

# Chạy development
pnpm run start:dev

# Chạy lint & unit tests
pnpm run lint
pnpm run test
```

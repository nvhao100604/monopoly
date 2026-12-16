# Backend Plan: Sprint 1 (Core)

## Task 2 (NestJS Setup)
- Khởi tạo project NestJS với TypeScript (`monopoly_be`).
- Tích hợp Prisma (hoặc TypeORM) và kết nối PostgreSQL.

## Task 4 (Socket Gateway)
- Khởi tạo WebSockets sử dụng `@nestjs/platform-socket.io`.
- Định nghĩa Gateway và các sự kiện:
  - Lắng nghe `ROLL_DICE` từ Client.
  - Tính toán vị trí, thay đổi State trong `GameEngine`.
  - Phát sự kiện `PLAYER_MOVED` về cho toàn bộ Client.

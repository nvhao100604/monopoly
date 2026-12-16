@AGENTS.md

# Monopoly Web Game - Claude Code Guidelines

## Project Context
- **Description**: Game cờ tỷ phú (Monopoly) multiplayer real-time, chơi qua trình duyệt.
- **Project Structure**: Monorepo tách biệt 2 package Node.js độc lập (2 git repo riêng, không dùng pnpm workspace): Backend (`apps/monopoly_be`) và Frontend (`apps/monopoly_fe`).
- **Documentation**: `.docs/`. Luôn đọc `.docs/ARCHITECTURE.md` và `.docs/logic/game-rules.md` trước khi code logic game.

## System Memory & Continuity
- Trước khi thực hiện bất kỳ task nào, hãy đọc:
  - `.agent/memory/global.md` để nắm tiến độ và context hiện tại.
  - `.agent/memory/patterns.md` để viết code đúng convention của dự án.
  - `.agent/memory/mistakes.md` để không lặp lại các bug cũ đã từng xử lý.
  - Tất cả file `.md` trong `.agent/skills/development/`.
- Sau khi fix xong một bug phức tạp hoặc refactor code thành công, hãy tự động cập nhật vào `.agent/memory/mistakes.md` hoặc `patterns.md`.

## Tech Stack & Commands

### Backend (`apps/monopoly_be`)
- **Location**: `apps/monopoly_be`
- **Stack**: NestJS, Prisma + PostgreSQL, Socket.io, JWT.
- **Commands**:
  - Chạy dev: `cd apps/monopoly_be && pnpm run dev`
  - Chạy test: `cd apps/monopoly_be && pnpm run test`
  - Chạy e2e: `cd apps/monopoly_be && pnpm run test:e2e`
  - Lint code: `cd apps/monopoly_be && pnpm run lint`

### Frontend (`apps/monopoly_fe`)
- **Location**: `apps/monopoly_fe`
- **Stack**: Next.js (App Router), Phaser 3, Tailwind CSS, socket.io-client.
- **Commands**:
  - Chạy dev: `cd apps/monopoly_fe && pnpm run dev`
  - Lint code: `cd apps/monopoly_fe && pnpm run lint`
  - Build thử: `cd apps/monopoly_fe && pnpm run build`

## Coding Style & Guidelines

### 1. General Rules
- **Language**: Luôn viết code, comment và git commit message bằng tiếng Anh (English). Giải thích giải pháp cho dev bằng tiếng Việt (Vietnamese).
- **Type Safety**: Nghiêm cấm sử dụng `any` trong TypeScript. Luôn định nghĩa Interface/Type rõ ràng.
- **Git Commit**: Tuân thủ chuẩn Conventional Commits (ví dụ: `feat(be): add auth middleware`, `fix(fe): resolve broken layout on mobile`).

### 2. Backend Conventions
- BE tự chạm DB trực tiếp qua Prisma (không có Gateway/BFF/Core riêng).
- Mọi logic xử lý API hoặc Database bắt buộc phải bọc trong block `try-catch` để handle exception tập trung.
- Tuân thủ đúng kiến trúc phân lớp (Controller/Gateway → Service → Prisma).
- Gateway (WebSocket) chỉ đóng vai trò routing/emit sự kiện, không chứa business logic — logic nằm trong `services/` (`RoomService`, `TurnService`, `PropertyService`, `ActionService`).
- Server-authoritative: không tin bất kỳ giá trị nào client gửi lên qua socket event (ví dụ kết quả xúc xắc, số dư) — luôn tự tính lại phía server, đối chiếu `.docs/logic/game-rules.md`.

### 3. Frontend Conventions
- Tuân thủ nghiêm ngặt bảng quy chuẩn giao diện trong `.docs/STYLEGUIDE.md`.
- Chia nhỏ component theo nguyên lý Single Responsibility. Không viết các file component quá 300 dòng code.
- Xử lý mượt mà các trạng thái giao diện: Loading, Error, và Empty state.

## Response Strategy
- Luôn giải thích ngắn gọn hướng giải quyết trước khi sửa hoặc tạo file code mới.
- Chỉ chỉnh sửa các file thực sự cần thiết, không tự ý refactor các file không liên quan để tránh gây xung đột (conflict) context.
- Khi gặp lỗi không rõ nguyên nhân, hãy yêu cầu dev chạy lệnh debug cụ thể thay vì tự đoán mò.

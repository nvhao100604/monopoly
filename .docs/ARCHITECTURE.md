# Architecture Overview

## Công nghệ sử dụng
- **Backend:** NestJS, Socket.io
- **Database/ORM:** PostgreSQL, Prisma/TypeORM, Redis
- **Frontend:** Phaser 3
- **Authentication:** JWT

## Luồng dữ liệu (Data Flow)
Server (NestJS) và Client (Phaser) giao tiếp theo thời gian thực (Real-time) thông qua Socket Gateway (Task 4).
- Client gửi các sự kiện (Events) như `ROLL_DICE`, `BUY_PROPERTY`,...
- Server xử lý logic tập trung (GameEngine), cập nhật state và broadcast kết quả (ví dụ `PLAYER_MOVED`) về lại cho Client.
- Client chỉ có nhiệm vụ lắng nghe Socket và cập nhật giao diện (UI) và Animation (Tween).

## Tài liệu liên quan

| Tài liệu | Nội dung |
|---|---|
| `.docs/logic/game-rules.md` | Luật chơi Monopoly chi tiết, dùng làm nguồn đối chiếu khi test server-authoritative |
| `.docs/backend-plans/` | Kiến trúc backend chi tiết theo sprint |
| `.docs/frontend-plans/` | Kiến trúc frontend chi tiết theo sprint |
| `.docs/api-specs/` | Xem `.docs/README.md` để biết cách khởi tạo `API_CATALOG.md`/`DTO_SCHEMA.md` khi bắt đầu implement API mới |

## Điểm chưa chốt

[Chưa có điểm nào cần agent hỏi lại — điền vào đây khi phát hiện quyết định nghiệp vụ/kiến trúc chưa chốt]

## Decisions Log

> Context Manager agent (`.claude/agents/context-manager.md`) ghi vào đây mỗi khi có quyết định kiến trúc lớn (đổi thư viện, đổi cách tổ chức module...). Format: `- **[ngày]:** [quyết định] — lý do: [...]`

- **2026-09-12:** Migrate cấu hình agent sang convention policy-based (`agent-setup` template) — lý do: chuẩn hoá quy ước để dễ bảo trì/nâng cấp, đồng bộ với các project khác dùng cùng template.
- **2026-12-13:** Chuyển Cloud PostgreSQL từ Supabase sang **Neon (Lakebase Postgres)** (project `monopoly`, region `aws-ap-southeast-1`) — lý do: instance Supabase cũ bị mất; Neon hỗ trợ pooled (`DATABASE_URL`) + direct (`DIRECT_URL`) tương thích trực tiếp với Prisma 7 + `@prisma/adapter-pg` và có branching workflow.
- **2026-12-23:** Tái cấu trúc GitHub từ 3 repo rời (root + 2 gitlink `monopoly_be`/`monopoly_fe`) về **1 Monorepo duy nhất** (`nvhao100604/monopoly`) với `.gitignore` ở root và CI tách theo path (`.github/workflows/ci-backend.yml`, `ci-frontend.yml`) — lý do: dễ quản lý version/commit đồng bộ BE+FE+docs, trong khi Railway (`Root Directory: apps/monopoly_be`) và Vercel (`Root Directory: apps/monopoly_fe`) vẫn deploy 2 dịch vụ hoàn toàn độc lập.

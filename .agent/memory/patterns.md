# Monopoly - Coding Patterns

> Ghi lại convention **thực tế đã áp dụng** trong codebase (khác với convention mô tả lý thuyết trong `.agent/skills/development/coding-standards.md`) — nhất là khi thực tế đi lệch khỏi tài liệu gốc vì lý do cụ thể của project. Agent sau đọc file này để code theo đúng pattern đã có, không tự sáng tạo pattern mới cho việc đã có tiền lệ.

## Cách ghi 1 mục vào file này

```
## [Tên pattern]

[Mô tả pattern: cấu trúc thư mục/file, tên gọi, cách 2+ module đã dùng thống nhất]
```

---

## Service Layer Splitting (tránh God Class)

Backend chia nhỏ logic theo Module Service (Service Layer Splitting), mỗi Service chỉ chịu trách nhiệm (Single Responsibility) cho một nhóm nghiệp vụ duy nhất: `RoomService`, `TurnService`, `PropertyService`, `ActionService` (`apps/monopoly_be/src/game/services/`). Tránh Inject quá nhiều Service chéo nhau gây Circular Dependency; nếu cần dùng Events hoặc Shared/Core module thay vì inject trực tiếp qua lại.

## Gateway chỉ routing, không business logic

`apps/monopoly_be/src/game/game.gateway.ts` chỉ đóng vai trò định tuyến sự kiện WebSocket (Routing/Delegation) và emit data — không chứa business logic. Mọi xử lý nghiệp vụ nằm trong `services/`, gateway chỉ gọi service tương ứng rồi emit kết quả.

## Rate Limiting: REST qua ThrottlerModule, WS qua custom Guard riêng

`@nestjs/throttler` chỉ hỗ trợ first-class cho REST (HTTP), không có support chính thức cho Socket.io — nên project tách làm 2 cơ chế song song, không cố gắng dùng chung 1 guard cho cả 2:
- **REST**: `ThrottlerModule` đăng ký global qua `APP_GUARD` trong `src/app.module.ts` (mặc định 20 req/min/IP). Muốn giới hạn chặt hơn cho 1 route cụ thể thì override bằng decorator `@Throttle(...)` ngay tại controller (ví dụ `POST /auth/send-otp` giới hạn 3 req/5min trong `src/auth/auth.controller.ts`).
- **WebSocket**: tự viết guard riêng `WsThrottlerGuard` (`src/game/guards/ws-throttler.guard.ts`) — sliding window in-memory theo từng socket connection, áp ở class-level (`@UseGuards(WsThrottlerGuard)`) lên toàn bộ event handler trong `game.gateway.ts` thay vì áp lẻ từng event. Khi vượt limit, guard emit event `RATE_LIMIT_EXCEEDED` trả về đúng client đó — **không disconnect socket** (tránh gián đoạn trải nghiệm chơi game vì spam nhẹ). Nhớ dọn state per-socket trong `handleDisconnect` để tránh leak memory theo thời gian.

Quy tắc rút ra: khi cần rate-limit một transport mới không được `@nestjs/throttler` hỗ trợ sẵn (WS, gRPC...), viết guard riêng theo transport đó thay vì cố ép dùng chung module REST.

## Cross-cutting concern trên GameGateway: stack nhiều decorator, mỗi class một trách nhiệm

`GameGateway` (`src/game/game.gateway.ts`) áp nhiều cross-cutting concern bằng cách **stack song song nhiều decorator class-level**, mỗi decorator trỏ tới 1 class riêng chỉ lo đúng 1 việc, thay vì gộp chung vào 1 class: `@UseGuards(WsThrottlerGuard)` (rate limiting, `src/game/guards/ws-throttler.guard.ts`) + `@UseInterceptors(LatencyLoggingInterceptor)` (đo latency, `src/game/guards/latency-logging.interceptor.ts`). Mỗi class được đăng ký provider riêng trong `GameModule`.

Quy tắc rút ra: khi cần thêm 1 concern mới cho `GameGateway` (ví dụ auth guard, audit-logging interceptor), tạo class Guard/Interceptor riêng và thêm vào danh sách decorator hiện có — không nhét thêm logic vào 1 class đã tồn tại cho mục đích khác (giữ one-class-one-concern).

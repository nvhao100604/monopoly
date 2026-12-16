# Kế hoạch Triển khai: Task 4 (Socket Gateway)

Như vậy phần não bộ (GameEngine) đã xong, giờ là lúc xây dựng "bộ đàm" (Socket Gateway) để Frontend có thể gửi tín hiệu lên và nhận kết quả realtime.

## 1. Cài đặt thư viện
Chạy lệnh cài đặt các package cần thiết của NestJS cho WebSockets:
```bash
pnpm add @nestjs/websockets @nestjs/platform-socket.io socket.io --filter monopoly_be
```

## 2. Xây dựng `GameGateway`
Tạo file `apps/monopoly_be/src/game/game.gateway.ts` với các decorator `@WebSocketGateway`, `@WebSocketServer`, và `@SubscribeMessage`.

### Các luồng xử lý chính:

1. **Kết nối (Connection)**:
   - Client kết nối tới cổng mặc định hoặc Namespace `/game`.
   - Lưu `socket.id` vào bộ nhớ tạm hoặc trực tiếp xuống Database.

2. **Tham gia phòng chơi (`JOIN_ROOM`)**:
   - Client gửi `gameSessionId` và `playerId`.
   - Server gọi `socket.join(gameSessionId)`.
   - Emit sự kiện `PLAYER_JOINED` cho các người chơi khác trong phòng.

3. **Lăn xúc xắc (`ROLL_DICE`)**:
   - Client gửi tín hiệu `ROLL_DICE` kèm `gameSessionId` và `playerId`.
   - Gateway gọi `GameService.rollAndMove(gameSessionId, playerId)`.
   - Nhận kết quả từ `GameService` (gồm: kết quả xúc xắc, vị trí mới, thông tin ô đất vừa bước vào).
   - Server sử dụng `this.server.to(gameSessionId).emit('PLAYER_MOVED', payload)` để broadcast cho toàn bộ phòng biết người chơi này đã di chuyển.

## 3. Cập nhật `GameModule`
Đưa `GameGateway` vào mảng `providers` của `GameModule` để NestJS khởi tạo.

## 🕵️‍♂️ Cảnh báo

> [!WARNING]
> **Vấn đề Cheat & Spam:**
> Hiện tại, Frontend có thể spam gửi `ROLL_DICE` liên tục. Ở các Sprint sau, ta sẽ cần thêm logic kiểm tra `turnOrder` (Đúng lượt của mình mới được lăn xúc xắc) và `BoardState.state === 'WAITING_ROLL'` vào `GameService` để chặn các hành vi gian lận. Trước mắt, ở Task 4 này, ta cứ dựng luồng thông suốt từ Client lên Server và phản hồi ngược lại.

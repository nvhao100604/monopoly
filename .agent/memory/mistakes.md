# Monopoly - Lỗi đã gặp & cách né

> Ghi lại bug/lỗi khó, mất công debug đã xử lý — để agent sau không lặp lại. Chỉ ghi khi lỗi **không hiển nhiên từ đọc code** (ví dụ: hành vi ngầm định của 1 thư viện, race condition, cấu hình build kỳ lạ) — không ghi lỗi cú pháp thông thường.

## Cách ghi 1 mục vào file này

```
## [N]. [Tên ngắn gọn mô tả lỗi/hiện tượng]

[Mô tả hiện tượng đã gặp, đủ chi tiết để nhận ra khi gặp lại — kèm bằng chứng đã tái hiện thật (log, stack trace, kết quả debug), không suy đoán suông.]

**Fix:** [Cách xử lý đã áp dụng, và nguyên tắc chung rút ra để tránh lặp lại loại lỗi này]
```

---

## 1. Đấu giá (Auction) — giá khởi điểm hardcode + passBid kết thúc sai

Giá đấu khởi điểm bị hardcode thay vì lấy từ giá đất thực tế. Trong `passBid`, khi người chơi đầu tiên rút lui mà chưa đặt giá nào, phiên đấu giá tự kết thúc sai (đáng lẽ phải tiếp tục chờ người khác).

**Fix:** `apps/monopoly_be/src/game/services/action.service.ts` — lấy `minBid` từ `BOARD_CELLS[position].price` thay vì hardcode; sửa `passBid` chỉ kết thúc "không người thắng" khi **tất cả** người chơi đã rút lui, không phải khi người đầu tiên rút lui. Frontend (`AuctionModal.tsx`) cập nhật hiển thị "Giá khởi điểm" và validate theo `minBid`/`highestBid` thay vì cộng cứng số.

## 2. Ở Tù (Jail) — modal không hiện + thẻ Miễn Vào Tù không dùng được

Nút "ĐÓNG PHẠT $50" không hiện ở lượt tù đầu tiên: `handleTurnEnded` tắt cứng `showJailOptions` mọi lúc turn đổi, tranh chấp (race) với effect mở modal khi vào lượt của người đang ở tù. Thẻ "Miễn Vào Tù" không dùng được vì backend không emit lại `getOutOfJailFreeCards` sau khi rút thẻ, khiến state client cũ.

**Fix:** `apps/monopoly_fe/src/components/game/PhaserGame.tsx` — sửa `handleTurnEnded` để tự mở modal ngay khi phát hiện người chơi kế tiếp đang ở tù, thay vì luôn tắt rồi trông chờ effect khác mở lại. `apps/monopoly_be/src/game/services/action.service.ts` (`applyCardEffectAction`) + `game.gateway.ts` (`APPLY_CARD_EFFECT`) — bổ sung field `getOutOfJailFreeCards` vào response/emit.

## 3. Ô Công Ty (Utility) — race condition khi thanh toán qua thẻ Cơ Hội/Khí Vận

Khi thẻ đưa người chơi tới ô Công Ty (`ADVANCE_TO_NEAREST_UTILITY`), backend tính đúng `utilityMultiplier` nhưng không trả `needsUtilityRoll` (field này chỉ có ở luồng tung xúc xắc bình thường), khiến frontend rơi vào nhánh trả tô thường với giá $0 — im lặng bỏ qua không thu tiền. Ngoài ra `rollAndMove` trước đây không kiểm tra `boardState` trước khi cho tung xúc xắc, chỉ dựa cờ `waitingForAction` phía client, cho phép tung tiếp dù server chưa xử lý xong khoản phải trả.

**Fix:** `apps/monopoly_be/src/game/services/action.service.ts` — bổ sung `needsUtilityRoll` vào `applyCardEffectAction` + emit trong `game.gateway.ts`; chặn cứng `payRent` (`property.service.ts`) không cho đóng tô kiểu thường trên ô Công Ty, bắt buộc qua `resolveUtilityRent`. `turn.service.ts` (`rollAndMove`) — thêm kiểm tra `boardState.currentTurnId === playerId` và `boardState.state === 'WAITING_ROLL'` ngay đầu hàm, báo lỗi qua `ROLL_ERROR` nếu chưa hợp lệ. **Nguyên tắc chung rút ra**: không bao giờ tin cờ trạng thái phía client (`waitingForAction`) để quyết định có cho phép hành động tiếp theo hay không — luôn tự kiểm tra lại `boardState` phía server (server-authoritative).

## 4. `PrismaTx` type alias sai — derive từ `PrismaService` thay vì `Prisma.TransactionClient`

Type alias `PrismaTx` dùng trong `room.service.ts` và `action.service.ts` để type cho tham số transaction (`$transaction(async (tx) => ...)`) bị định nghĩa sai — derive kiểu `Omit<PrismaService, ...>` từ chính class `PrismaService`. Vì `PrismaService` có method lifecycle `onModuleInit` (và các method khác không tồn tại trên transaction client thực tế), type này không khớp với instance `tx` thật mà Prisma truyền vào callback của `$transaction`, gây lỗi compile TypeScript âm thầm chặn `pnpm run test:e2e` chạy được (không phải lỗi cú pháp rõ ràng, phải đọc kỹ type mismatch mới thấy).

**Fix:** Đổi `PrismaTx` sang derive đúng từ `Prisma.TransactionClient` (namespace type do Prisma Client tự sinh ra, đại diện chính xác cho transaction client bên trong callback `$transaction`), không tự chế type từ `PrismaService`. **Nguyên tắc chung rút ra**: khi cần type cho transaction client của Prisma, luôn dùng `Prisma.TransactionClient` có sẵn — không tự suy ra type từ service wrapper của riêng project, vì service wrapper có thể có thêm method (như lifecycle hook) không tồn tại trên transaction client thật, dẫn đến type "trông có vẻ đúng" nhưng sai lệch tinh vi.

## 5. `@nestjs/schedule` 12.x là ESM-only, phá vỡ ts-jest (CommonJS)

Khi thêm `@nestjs/schedule` (dùng cho `@Cron`/`@Interval` ở `RoomCleanupScheduler` và `AuthService.sweepExpiredOtps`), bản mới nhất (12.x) publish package dạng ESM-only (`"type": "module"`, không có build CJS). Project này chạy Nest 11 + ts-jest với transform CommonJS, nên import package 12.x làm test suite fail ngay khi load module (không phải lỗi logic, dễ tưởng nhầm là bug code).

**Fix:** Pin `@nestjs/schedule` về đúng bản `6.1.3` (bản cuối cùng còn build CJS tương thích ts-jest) thay vì để `^` tự lấy bản mới nhất. **Nguyên tắc chung rút ra**: trước khi thêm bất kỳ dependency mới nào có dùng trong code chạy qua ts-jest, kiểm tra xem bản mới nhất có phải ESM-only không (`"type": "module"` trong `package.json` của package đó, hoặc không có thư mục `dist/cjs`) — nếu có, phải pin về bản CJS cuối cùng, đừng để version range tự nâng cấp âm thầm.

## 6. Port fallback sai ở `socket.service.ts` & thiếu `boardData` fallback gây `Không tìm thấy dữ liệu bàn cờ!`

Trong `apps/monopoly_fe/src/game/services/socket.service.ts`, fallback `apiUrl` bị gán nhầm sang cổng `8080` (cổng Next.js FE) thay vì `3000` (cổng NestJS BE). Đồng thời `BootScene.ts`, `MainScene.ts`, và `api.service.ts` chỉ dựa vào `fetch('/game/board')` qua mạng; khi backend server offline hoặc rớt mạng, `cache.json.get('boardData')` trả về `undefined` gây crash log `Không tìm thấy dữ liệu bàn cờ!`.

**Fix:** 
1. `socket.service.ts` đổi fallback endpoint sang `process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'`.
2. Tạo [board.constant.ts](file:///d:/Project/monopoly/apps/monopoly_fe/src/game/constants/board.constant.ts) ở Frontend và bổ sung fallback tự động tại `BootScene.ts`, `MainScene.ts` và `api.service.ts` khi `boardData` không tải được từ server.
3. Thêm placeholder `apps/monopoly_fe/public/sw.js` để giải quyết triệt me log 404 Service Worker ở browser.

## 7. `pg@9` DeprecationWarning khi dùng `Promise.all` bên trong Prisma interactive `$transaction`

Khi gom các câu query bằng `Promise.all([tx.player.findUnique(...), tx.boardState.findUnique(...)])` bên trong `this.prisma.$transaction(async (tx) => ...)` với `@prisma/adapter-pg` + `node-postgres` (`pg`), runtime phát cảnh báo:
`(node:...) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0. Use async/await or an external async flow control mechanism instead.`

**Fix:** `apps/monopoly_be/src/game/services/turn.service.ts` — thay toàn bộ `Promise.all` trên `tx` bằng `await` tuần tự (chỉ chạy `tx.player.findMany` khi thực sự cần đổi lượt). **Nguyên tắc chung rút ra**: một interactive `$transaction` dùng chung duy nhất 1 kết nối `pg.Client`, giao thức Postgres chỉ chạy 1 query/kết nối tại một thời điểm — không bao giờ gọi `Promise.all` trên cùng một `tx`. Chỉ dùng `Promise.all` trên `this.prisma` (ngoài transaction, dùng pool nhiều kết nối).



## 8. `429 Too Many Requests` oan khi đặt `@nestjs/throttler` sau Ngrok / Reverse Proxy mà thiếu `trust proxy`

Khi expose Backend qua Ngrok (hoặc Railway/Nginx reverse proxy), mọi HTTP request đến NestJS đều có socket peer IP là `127.0.0.1` (còn IP thật của người chơi nằm trong header `X-Forwarded-For`). Nếu không bật `app.set('trust proxy', 1)` và để `ThrottlerGuard` mặc định đọc `req.ip`, toàn bộ người chơi trên Internet bị gom chung vào 1 bucket `127.0.0.1` duy nhất — dẫn tới người thứ 4 bấm nhận OTP hoặc vài người cùng tải trang là dính `429 Too Many Requests` dây chuyền.

**Fix:** Bật `app.set('trust proxy', 1)` trên `NestExpressApplication` (`src/main.ts`) và dùng `ProxyAwareThrottlerGuard` (`src/common/guards/proxy-aware-throttler.guard.ts`) ưu tiên trích xuất hop đầu tiên của `X-Forwarded-For` (kèm nối `:${normalizedEmail}` riêng cho `/auth/send-otp` để nhiều người chơi chung mạng Wi-Fi NAT không khóa nhau). **Nguyên tắc chung rút ra**: mọi cơ chế rate-limit theo IP ở backend chạy sau tunnel/reverse proxy bắt buộc phải cấu hình `trust proxy` và đọc `X-Forwarded-For` chuẩn xác.

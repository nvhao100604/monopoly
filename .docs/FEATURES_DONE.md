# Features Checklist

## Sprint 1: System Design & Core Logic (Nền tảng & Luật chơi)
- [x] Task 1 (Design): Thiết kế Database Schema (ERD) cho User, GameSession, và BoardState.
- [x] Task 2 (NestJS Setup): Khởi tạo project NestJS với TypeScript, tích hợp Prisma/TypeORM.
- [x] Task 3 (Game Logic Class): Viết class GameEngine xử lý mảng 40 ô, hàm tung xúc xắc, và hàm thanh toán tiền thuê.
- [x] Task 4 (Socket Gateway): Tạo Gateway kết nối. Client gửi sự kiện ROLL_DICE, Server tính toán và trả về PLAYER_MOVED.

## Sprint 2: Frontend Implementation (Giao diện & Animation)
- [x] Task 5 (Phaser Setup): Khởi tạo Phaser 3, load các Asset (hình ảnh bàn cờ, quân cờ, xúc xắc).
- [x] Task 6 (Board Rendering): Render bàn cờ dựa trên mảng dữ liệu từ Server (để đảm bảo Map luôn đúng).
- [x] Task 7 (Sync Movement): Viết logic để khi nhận dữ liệu từ Socket, quân cờ sẽ chạy (Tween animation) qua từng ô thay vì nhảy vọt tới đích.
- [x] Task 8 (UI/UX Layer): Dùng HTML/CSS hoặc Phaser UI để làm bảng hiển thị số dư tiền và danh sách người chơi trong phòng.

## Sprint 3: Advanced Features & State Sync (Tính năng nâng cao)
- [x] Task 9 (Transaction System): Làm UI xác nhận "Bạn có muốn mua đất không?", xử lý logic nâng cấp nhà (xây thêm khách sạn) và trả tiền thuê.
- [x] Task 10 (Jail & Chance Cards): Code logic rút thẻ cơ hội và logic "đi tù" (phải đổ được đôi hoặc trả tiền mới được ra).
- [x] Task 11 (Reconnection Logic): Nếu người chơi F5 trình duyệt, Server phải gửi lại toàn bộ GameState hiện tại để Client vẽ lại đúng trạng thái đang chơi.
- [x] Task 12 (Auction - Đấu giá): (Tùy chọn) Logic đấu giá đất khi có người không muốn mua.
- [x] Task 12.5 (Bankruptcy & Game Over): Hệ thống phá sản, Bỏ phiếu nghỉ game sớm và xếp hạng Top.
- [x] Task 12.6 (Spectator Mode & 8 Players): Mở rộng 8 người chơi. Thêm Lobby chọn Role Khán giả/Người chơi.

## Sprint 4: DevOps, Testing & Polish (Hoàn thiện & "Show hàng")
- [x] Task 13 (Authentication): Triển khai JWT Login. Lưu lịch sử thắng/thua (Match History) vào Database.
- [x] Task 14 (Unit Testing): Viết ít nhất 5-10 test cases cho GameEngine (Ví dụ: Test xem nếu tiền âm thì có bị phá sản không).
- [x] Task 15 (Cloud Infrastructure): Chuyển đổi DB cloud từ Supabase (đã mất) sang **Neon (Lakebase Postgres)** — project `monopoly` (`fancy-darkness-07955317`, region `aws-ap-southeast-1`), cấu hình pooled `DATABASE_URL` & direct `DIRECT_URL` trong `apps/monopoly_be/.env*`, áp toàn bộ 3 Prisma migrations, verified 56/56 unit tests & 3/3 e2e tests pass.
- [x] **Dọn dẹp thư mục agent & docs**: Gỡ bỏ thư mục trùng lặp `.agents/` ở root (giữ `.agent/` làm thư mục duy nhất, cập nhật đường dẫn script trong `.agent/skills/ui-ux-pro-max/SKILL.md`); gộp toàn bộ nội dung của `docs/` (`BOARD_UI_CONSOLIDATED.md`, `plans/*.md`, `specs/*.md`) về thư mục chuẩn `.docs/` và xoá thư mục `docs/` thừa.
- [x] Task 16 (Deployment & README): Viết Dockerfile cho Backend/Frontend, Deploy lên một host miễn phí (Railway/Render). Viết README.md có sơ đồ kiến trúc.

## Bug Fixes & UX Polishing (Hotfixes)
- [x] Fix lỗi "Vừa trả tiền tô xong lại được đi tiếp" (Race-condition giữa Client Turn State và Backend Turn State).
- [x] **Fix lỗi logic di chuyển lùi (thẻ Cơ Hội/Khí Vận), `passedGo` và thẻ `GO_TO_JAIL` (`action.service.ts` + `game.gateway.ts` + `Board3DPiecesLayer.tsx`)**:
  - Backend bổ sung rõ `isMoveBack`, `passedGo` và `isGoToJail` vào `ApplyCardEffectResult` và payload `PLAYER_MOVED`. Thẻ `MOVE_BY` lùi qua GO (vd `2 -> 39`) trả `isMoveBack=true, passedGo=false`; thẻ tiến qua GO trả `passedGo=true`.
  - Frontend `Board3DPiecesLayer.tsx` truyền `isMoveBack` vào `path1` khi `isCardEffect === true` (thay vì luôn đi tiến 37 ô), và kiểm tra `data.isGoToJail` / `chanceCard.action` / `communityChestCard.action` để thẻ bắt Vào Tù nhảy thẳng về ô `10`. Added 3 unit tests in `action.service.spec.ts` (59/59 pass).
- [x] **Fix 2 bug hệ thống Đấu giá (Auction) (`action.service.ts` + `game.gateway.ts` + `socket.service.ts` + `PhaserGame.tsx`)**:
  - Guard trong `startAuction`: nếu ô đất đã có chủ (`ownerId !== null`) → không mở đấu giá, chuyển thẳng về `WAITING_ROLL` với `nextTurnId`. Frontend `handleSkipProperty` cũng guard `currentPropertyOwnerId !== null` → gọi `commitTurn()`.
  - Lọc bỏ người vừa từ chối mua (`playerId` gửi kèm trong `DECLINE_PROPERTY`, fallback `boardState.currentTurnId`) khỏi `activeBidders`; xử lý đủ `activeBidders.length === 0` (chuyển lượt ngay không mở đấu giá) và `activeBidders.length === 1` trong `placeBid` (ra giá hợp lệ trúng đấu giá luôn, emit `AUCTION_ENDED` + `TURN_ENDED`). Bổ sung 5 unit tests trong `action.service.spec.ts` (**64/64 pass**).
- [x] **Tối ưu độ trễ `ROLL_DICE` & dọn log `[DIAG-TEMP]` (`turn.service.ts` + `prisma.service.ts`)**: Gộp 3 query đọc độc lập (`player.findUnique`, `boardState.findUnique`, `player.findMany`) và 2 query ghi độc lập (`player.update`, `boardState.update`) bằng `Promise.all` trong `TurnService.rollAndMove` để cắt giảm network RTT tới Neon Postgres; gỡ toàn bộ log `[DIAG-TEMP]` trong `TurnService` và `PrismaService`. Verified **64/64 unit tests pass** & ESLint 0 lỗi.
- [x] Gỡ bỏ độ trễ (delay) sau khi tung xúc xắc và di chuyển cờ để sự kiện xuất hiện tức thời.
- [x] Tự động hiển thị chi tiết khu đất và chớp đỏ đúng số tiền phạt khi người chơi vào ô phải đóng tiền tô.
- [x] Thêm thông báo Toast khi thế chấp thành công và đồng bộ lại tiền tức thời trên giao diện.
- [x] Làm lại giao diện tung xúc xắc: Tắt Modal 3D ngay lập tức, sử dụng Toast Notification để thông báo kết quả.
- [x] **Nâng cấp 3D Floating Sky Island Diorama & Interactive 360° Orbit Rotation trong `apps/monopoly_fe`**: Chuyển đổi toàn bộ nền bàn cờ thành **Hòn Đảo 3D Lơ Lửng Trên Bầu Trời** (`.bg-sky-island` kết hợp mây trôi mờ 3D), bàn cờ Monopoly thiết kế dạng **Khối 3D Diorama Isometric** có chân đế vách đá dầy ~50px, hỗ trợ **Kéo chuột xoay tự do 360° (Mouse Orbit Drag)** và **Thanh công cụ xoay nhanh 3D** (`↺ 90°`, `↻ 90°`, `🎲 Isometric 3D`, `📐 Top-Down`). Pass 100% `pnpm run lint` & `pnpm run build`.
- [x] **Fix lỗi vách chân đế 3D bị dựng ngược lên mặt trên bàn cờ (`globals.css`)**: Sửa chính xác hình học 3D cho 4 vách chân đế hòn đảo (`.diorama-wall-top`, `.diorama-wall-left`, `.diorama-wall-bottom`, `.diorama-wall-right`), gập toàn bộ 4 vách xuôi xuống chiều âm `-Z` bên dưới bàn cờ, giúp bàn cờ là một khối 3D Diorama hoàn chỉnh lơ lửng trên không trung. Pass 100% `pnpm run lint` & `pnpm run build`.
- [x] **Fix Dứt Điểm Lỗi Che Khuất Nội Dung Bàn Cờ Phaser & Tối Ưu Tương Phản Ô Đất Trắng**: Đã gỡ bỏ hoàn toàn thẻ `.diorama-grass-lip` che phủ canvas, đưa 40 ô đất, chữ MONOPOLY, thanh màu và quân cờ hiển thị 100% rõ ràng; nâng cấp nền ô đất sang màu trắng tinh (`0xffffff`) tương phản cao. Verified 100% `pnpm run lint` & `pnpm run build`.
- [x] **Consolidated CSS Fix & Polish — Diorama Island Pedestal (`globals.css` + `PhaserGame.tsx`)**: Gỡ bỏ lớp overlay `.diorama-grass-lip` đè canvas, thay bằng `.diorama-grass-lip-frame` (khung viền rỗng 5px), khôi phục 100% Phaser WebGL canvas; tinh chỉnh Rim Light (`box-shadow`) và Ambient Occlusion theo đúng trục toạ độ (Top/Bottom theo Y, Left/Right theo X); giữ nguyên thiết kế texture tinh tế ban đầu (`--soil-grain` fractal noise mịn đan xen dải mảng tầng địa chất tự nhiên và SVG fissure nứt đá riêng biệt 4 vách). Pass 100% ESLint & 56/56 unit tests.
- [x] **Nâng cấp Tactile Boardgame UI, Phaser 2x Supersampling, Zoom & Fix Dice Double Animation (`apps/monopoly_fe`)**:
  - Nâng cấp khối đảo 3D (`globals.css`), mặt bàn cờ/quân cờ độ phân giải 2x `1600x1600` (`config.ts`, `MainScene.ts`), bổ sung zoom chuột + thanh Orbit & Zoom + cột HUD bên phải thống nhất chống đè (`PhaserGame.tsx`).
  - Sửa lỗi xén cạnh trái trên `PlayerScoreboard.tsx` và sửa triệt để lỗi hiện 2 animation khi tung xúc xắc (`PhaserGame.tsx` + `Dice3DModal.tsx`).
  - Chuyển font tiếng Việt sang `Baloo 2` + `Be Vietnam Pro` (`layout.tsx`, `globals.css`), đồng bộ hệ nút bấm & bề mặt Tactile Boardgame (`.bg-panel-tactile`, `.bg-modal-tactile`, `.bg-inset-well`, `.bg-input-tactile`, `.bg-toast-tactile`) trên toàn bộ HUD, Toast và Modals (`PlayerScoreboard`, `AuctionModal`, `Dice3DModal`, `VoteEndGameModal`, `GameOverModal`, `PhaserGame`). Pass 100% ESLint & `next build`.
- [x] **Nâng cấp Nhà 3D mái tam giác & Nhân vật 3D tự xoay hướng đi (`globals.css` + `Board3DPiecesLayer.tsx`)**: Thêm mái dốc tam giác (`.house-roof-slope`, `.house-gable`), tường kem có cửa chính/cửa sổ (`.house-front-facade`, `.house-door`, `.house-window-front`, `.house-wall-window`), tách mặt tiền không bị trùng cửa sổ nền; nhân vật 3D tự xoay mượt theo hướng di chuyển (`getDefaultFacing`, `getDirectionAngle`, `getShortestRotation`, `facingAngles`). Pass 100% ESLint & `next build`.
- [x] **Hiệu ứng tờ đô la có cánh `+$200` khi qua ô GO & Fix dứt điểm bug desync vị trí quân cờ 3D giữa các client (`globals.css` + `Board3DPiecesLayer.tsx` + `PhaserGame.tsx`)**:
  - Thêm `WingedDollarGoEffect` (tờ tiền xanh lá vỗ cánh + `+$200` + sao lấp lánh) bay trên ô GO khi đi đến/qua ô 0 theo chiều tiến.
  - Fix desync vị trí giữa 2 client: luôn cập nhật `players[].position` ngay trong `handlePlayerMoved` (không phụ thuộc `pendingMoveDataRef`/`onAnimationDone`), chốt/huỷ ngay `Dice3DModal` cũ nếu có `PLAYER_MOVED` hoặc `TURN_ENDED` mới đến, thêm hàng đợi FIFO theo từng `playerId` trong `Board3DPiecesLayer` (chặn `useEffect([players])` ghi đè nhầm khi đang quay/xúc xắc), và xử lý tab nền (`document.hidden` + `visibilitychange`). Pass 100% ESLint & `next build`.
- [x] **Khóa kích thước Main UI khớp 100% cửa sổ trình duyệt (`h-dvh w-screen overflow-hidden`)**: Sửa lỗi khối `.diorama-island-block` (`832px × 832px`) làm giãn `min-h-screen` vượt chiều cao cửa sổ trên màn hình laptop; chuyển `.diorama-perspective-scene` sang `position: absolute; inset: 0; overflow: hidden`, khóa `layout.tsx`, `game/page.tsx`, `PhaserGame.tsx`, `lobby/page.tsx` và `auth/page.tsx` gọn đúng khung cửa sổ mà không sinh thanh cuộn ngoài, đồng thời tinh chỉnh `boardScale` tự co theo khoảng trống thực tế giữa 2 cột HUD và thanh điều khiển dưới.

## DevOps & Deployment (Mới nhất)
- [x] **Tách Kiến Trúc**: Hủy cấu trúc pnpm Workspace rườm rà, đưa Backend và Frontend thành 2 package Node.js hoàn toàn độc lập (Standalone) với `package-lock.json` riêng biệt.
- [x] **Network Setup**: Chỉnh sửa port Backend về `3000` và Frontend về `8080`, đồng bộ các biến môi trường gọi API/Socket.
- [x] **Backend Docker**: Viết `Dockerfile` và `.dockerignore` siêu nhẹ, sửa dứt điểm lỗi thiếu thư viện PrismaClient.
- [x] **Frontend Cloud**: Khởi tạo `vercel.json` định nghĩa framework Next.js sẵn sàng deploy.
- [x] **Cài đặt CI Workflows**: Thiết lập GitHub Actions CI độc lập cho Backend (Lint, Test, Build) và Frontend (Lint, Build) sử dụng pnpm.
- [x] Lên sóng Production: Đẩy BE lên Railway và đẩy FE lên Vercel.


## Bugs Đã Fix Gần Đây
- [x] **Fix lỗi Hệ thống Đấu giá (Auction)** — `apps/monopoly_be/src/game/services/action.service.ts` + `apps/monopoly_fe/src/components/game/AuctionModal.tsx`:
  - Giá đấu khởi điểm không còn hardcode, lấy từ giá đất thực tế `BOARD_CELLS[position].price` qua field `minBid` mới trong dữ liệu phiên đấu giá.
  - Sửa lỗi trong `passBid`: khi người chơi đầu tiên rút lui mà chưa đặt giá nào, phiên đấu giá không còn tự kết thúc sai nữa — chỉ kết thúc không người thắng khi tất cả đều đã rút lui.
  - Frontend cập nhật hiển thị "Giá khởi điểm" và validate theo `minBid`/`highestBid` mới thay vì mặc định cộng thêm số cứng.
- [x] **Fix lỗi Ở Tù (Jail)** — `apps/monopoly_fe/src/components/game/PhaserGame.tsx`:
  - Nút "ĐÓNG PHẠT $50" (nằm trong modal Jail Options) không hiện ở lượt tù đầu tiên do `handleTurnEnded` tắt cứng `showJailOptions` mọi lúc turn đổi, tranh chấp (race) với effect mở modal khi vào lượt của người đang ở tù. Sửa `handleTurnEnded` để tự mở modal ngay khi phát hiện người chơi kế tiếp đang ở tù, thay vì luôn tắt rồi trông chờ effect khác mở lại.
  - Thẻ "Miễn Vào Tù" không dùng được vì backend không trả về/emit lại `getOutOfJailFreeCards` sau khi rút thẻ (`action.service.ts` hàm `applyCardEffectAction`, sự kiện `APPLY_CARD_EFFECT` trong `game.gateway.ts`), khiến state phía client bị cũ và nút "DÙNG THẺ MIỄN VÀO TÙ" không hiện dù đã có thẻ trong DB. Đã bổ sung field này vào response/emit và cập nhật state tương ứng ở frontend.
- [x] **Fix lỗi Ô Công Ty (Utility) & Race Condition khi thanh toán**:
  - Khi bị thẻ Cơ Hội/Khí Vận đưa tới ô Công Ty (`ADVANCE_TO_NEAREST_UTILITY`), backend tính đúng `utilityMultiplier` nhưng không trả field `needsUtilityRoll` (chỉ có ở luồng tung xúc xắc bình thường trong `turn.service.ts`), khiến frontend không mở modal tung xúc xắc tính tiền Công Ty mà rơi vào nhánh trả tô thường với giá $0 (vì ô Công Ty không có `baseRent`) — im lặng bỏ qua không thu tiền. Đã bổ sung `needsUtilityRoll` vào `applyCardEffectAction` (`action.service.ts`) và emit `APPLY_CARD_EFFECT` (`game.gateway.ts`); đồng thời chặn cứng `payRent` (`property.service.ts`) không cho đóng tô kiểu thường trên ô Công Ty (bắt buộc phải qua `resolveUtilityRent`).
  - `rollAndMove` (`turn.service.ts`) trước đây không kiểm tra `boardState` trước khi cho tung xúc xắc, chỉ dựa vào cờ `waitingForAction` phía client — dẫn tới việc có thể lắc tiếp dù server chưa xử lý xong khoản phải trả (tiền chưa cộng/trừ). Đã thêm kiểm tra `boardState.currentTurnId === playerId` và `boardState.state === 'WAITING_ROLL'` ngay đầu hàm, báo lỗi qua `ROLL_ERROR` nếu chưa hợp lệ.
- [x] **Sửa dứt điểm 129 lỗi ESLint (TypeScript strict / Type Safety) trong `apps/monopoly_be`**:
  - `src/auth/`: Thêm `AuthenticatedRequest`, type-safe JWT payload, fix floating promises và `any` casting.
  - `src/mail/`: Fix unused variable, safe `nodemailer` result parsing.
  - `src/game/game.gateway.ts`: Fix `handleJoinRoom` floating promise, type-safe payload & error response.
  - `src/game/services/`: Thêm explicit interfaces (`ApplyCardEffectResult`, `BankruptcyResult`, `VoteEndGameResult`, `RankingEntry`, `PrismaTx`) loại bỏ `any` types trong `action.service.ts`, `property.service.ts`, `room.service.ts`.
- [x] **Sửa 7 lỗi ESLint warnings (React Hooks & Unused Vars) trong `apps/monopoly_fe`**:
  - `src/app/lobby/page.tsx`: Thêm `loadHistory` vào dependency array của `useEffect`.
  - `src/components/game/PlayerScoreboard.tsx`: Loại bỏ destructuring prop `sessionId` không sử dụng.
  - `src/components/game/PhaserGame.tsx`: Wrap `commitTurn` bằng `useCallback`, cập nhật dependency arrays cho `useEffect`, xóa các biến/hàm thừa (`proposerName`, `handleMortgageProperty`, `myPlayer`).
- [x] **Rule cooldown chuộc đất (2 lần đổ xúc xắc) & chuẩn hóa công thức giá chuộc (`apps/monopoly_be` + `apps/monopoly_fe`)**:
  - Prisma schema & migration `20261223095000_add_mortgage_cooldown_rolls`: thêm `Player.rollCount` và `Property.mortgagedAtRoll`.
  - Backend (`turn.service.ts`, `property.service.ts`, `room.service.ts`, `game.gateway.ts`): tăng `rollCount` mỗi lần tung xúc xắc (reset về 0 khi `resetGame`), lưu `mortgagedAtRoll` khi thế chấp, chặn `unmortgageProperty` khi chưa đổ thêm ít nhất 2 lần, và sửa sai số dấu phẩy động `* 1.1` sang `Math.ceil((mortgageValue * 11) / 10)`.
  - Frontend (`PhaserGame.tsx`): đồng bộ `rollCount`/`mortgagedAtRoll`, khóa nút `CHUỘC` và hiển thị `CHỜ X LẦN ĐỔ` ở cả kho tài sản lẫn Property Modal.
- [x] **Ràng buộc chống phòng "ma" & kẹt lượt người OFFLINE (timeout 1 phút) (`apps/monopoly_be` + `apps/monopoly_fe`)**:
  - Backend (`room.service.ts`, `game.gateway.ts`): (1) `joinRoom` không nhập `roomId` chỉ ghép vào phòng `WAITING` có `PLAYER` đang `ONLINE` (hoặc chính user đó), và tự chuyển `currentTurnId` nếu người giữ lượt ban đầu `OFFLINE` khi chưa ai đổ xúc xắc; (2) `leaveRoom` xoá hẳn player chưa bắt đầu chơi và tự chuyển `currentTurnId` sang người `ONLINE` kế tiếp (cả trong `declareBankruptcy`); (3) phát `PLAYER_STATUS_CHANGED` khi `ONLINE`/`OFFLINE` và thêm `SKIP_OFFLINE_TURN` (`OFFLINE_TURN_SKIP_MS = 60_000`) cho phép bỏ qua lượt sau 60 giây.
  - Frontend (`socket.service.ts`, `PlayerScoreboard.tsx`, `PhaserGame.tsx`): hiển thị badge `OFF` trên thẻ người chơi, chờ ack `LEAVE_ROOM` trước khi rời trang, và hiển thị bộ đếm ngược 60s + nút "Bỏ qua lượt người OFFLINE".
- [x] **Fix lỗi freeze game khi bước vào ô đất đang thế chấp (`isMortgaged = true`) của đối thủ (`apps/monopoly_be` + `apps/monopoly_fe`)**:
  - Backend (`property.service.ts`, `game.gateway.ts`): `payRent` trả `{ skipped: true, rentAmount: 0, nextTurnId }` (không throw) và reset `boardState` về `WAITING_ROLL` khi ô đang thế chấp/miễn tô/chủ đất phá sản; `handlePayRent` emit `TURN_ENDED` khi `result.skipped`; `resolveUtilityRent` chặn ô Utility đang thế chấp.
  - Frontend (`PhaserGame.tsx`): `handleAcknowledgeRent` gọi thẳng `commitTurn()` khi `isMortgaged || rentPaidThisTurn <= 0` (không gửi `PAY_RENT`), chặn bật `UTILITY_ROLL` cho Utility thế chấp, hiển thị banner "Đất đang thế chấp — Miễn tiền tô!" và lọc đất thế chấp trong luồng phục hồi F5 (`getGameState`).
- [x] **Fix lỗi đồng bộ lượt khi đổ đúp liên tiếp / trả tô khi đổ đúp / đổ đúp 3 lần vào tù (`apps/monopoly_be` + `apps/monopoly_fe`)**:
  - Backend (`property.service.ts`, `turn.service.ts`, `game.gateway.ts`): `payRent` reset `boardState` về `WAITING_ROLL` ngay khi thu tô xong (tránh kẹt `WAITING_PAY` khi đổ đúp được tung tiếp); `rollAndMove` trả kèm `wentToJailByDoubles` và `isGoToJail` khi đổ đúp 3 lần liên tiếp.
  - Frontend (`PhaserGame.tsx`): `handleRentPaid` luôn gọi `endTurn` kể cả khi `nextTurnId === currentPlayerId` (đổ đúp); hiển thị đúng toast đổ đúp 3 lần vào tù + nhảy thẳng ô 10; `GO_TO_JAIL` reset `waitingForAction` + gọi `endTurn`; `handleRollError` tự đồng bộ lại `getGameState` từ server.
- [x] **Tinh chỉnh ô Thăm Tù (10), UI Popup Ra Tù/Đấu Giá/Thuế/Tô (`cry-1`/`cry-2`) & Hover/Click 40 ô trên bàn cờ 3D (`apps/monopoly_be` + `apps/monopoly_fe`)**:
  - Ô 10 Thăm Tù: siết điều kiện mở Jail Modal ở `PhaserGame.tsx` (chỉ mở khi đúng `currentPlayerId` và `jailTurns > 0`, cả lúc F5 lẫn đổi lượt), thêm unit test `turn.service.spec.ts` xác nhận đổ xúc xắc vào ô 10 giữ `jailTurns === 0`.
  - Popup UI & ảnh minh họa: copy `cry.jpeg` → `/images/cry-1.jpeg` (gắn cho Jail Modal & thẻ `GO_TO_JAIL`) và `cry_2.jpeg` → `/images/cry-2.jpeg` (gắn cho Property Modal trả tô, Tax Popup mới khi đáp ô Thuế Thu Nhập/Xa Xỉ, và thẻ Cơ Hội/Khí Vận trừ tiền/thuế); tối giản giao diện chờ trong `AuctionModal.tsx`.
  - Hover & Click 40 ô bàn cờ 3D: thêm lớp hitbox 40 ô trong `Board3DPiecesLayer.tsx` (phân biệt drag xoay bàn cờ vs click `< 6px`), floating tooltip phẳng ngoài không gian 3D tính sẵn tiền tô hiện tại (đủ bộ màu ×2, nhà/KS, số ga, tiện ích `4×`/`10×`, thế chấp `$0`), và modal tra cứu `inspectedCell` riêng (đóng bằng nút/nền mờ/`Esc`).
- [x] **Nâng cấp Popup Tiền Điện / Nước (`UtilityRollModal.tsx`)**: Thêm hiệu ứng xoay 2 viên xúc xắc 3D (`.dice-cube`) đồng bộ với `Dice3DModal`, hiển thị rõ phép nhân `= tổng × hệ số` kèm ảnh `cry-2.jpeg` và bộ đếm ngược thời gian thực `3 → 2 → 1` giây trước khi tự đóng và chuyển lượt.
- [x] **Hợp nhất Toast + Nhật ký 10 hành động & Số dư nhảy số (`AnimatedBalance`, `ActivityLogPanel`)**:
  - `AnimatedBalance.tsx` + `globals.css`: nhãn biến động `-$X` / `+$X` bật nhảy lên trên số dư, rung nhẹ khi trừ tiền và chạy số giảm/tăng mượt bằng `requestAnimationFrame` + `tabular-nums` (bỏ qua lần nạp đầu tiên); bổ sung prop `paused` giữ nguyên số hiển thị trong lúc mở popup / `isRolling` / `isPawnAnimating` / `taxPopup` / `inspectedCell` rồi chờ `260ms` sau khi đóng mới bung hiệu ứng.
  - `ActivityLogPanel.tsx` + `PhaserGame.tsx`: hợp nhất `actionToasts`, `rentToast`, `passGoToast` về hàm `pushEventLog` lưu tối đa 10 hành động gần nhất ở góc dưới trái (kèm badge đếm tin chưa đọc, cache `localStorage` theo `sessionId` và ghi rõ `+$`/`-$`), hiển thị tối đa 1 toast nổi đơn không chồng lớp và tự bỏ qua toast cho người chơi đang nhận popup của sự kiện đó.
- [x] **Màu nhà/khách sạn 3D đồng bộ player & Meme `laugh.jpg` khi nhận tiền từ người chơi khác**:
  - `Board3DPiecesLayer.tsx`: `House3D` (mái dốc) và `Hotel3D` (giữ viền thượng vàng) lấy đúng màu `PAWN_PALETTE` của chủ sở hữu thay vì cố định xanh lá/đỏ.
  - `PhaserGame.tsx` + `UtilityRollModal.tsx`: copy `laugh.jpg` → `public/images/laugh.jpg`; hiển thị trong Card Modal (`COLLECT_FROM_ALL_PLAYERS`) và banner nổi `laughBanner` không chặn lượt khi nhận tiền tô / tiền dịch vụ; đổi popup Tiền Điện / Nước sang nút `ĐÓNG TIỀN` thủ công.
- [x] **Fix lỗi nhảy cộng tiền muộn khi bước vào ô đất đang thế chấp (`apps/monopoly_be` + `apps/monopoly_fe`)**:
  - Backend (`property.service.ts`, `action.service.ts`, `game.gateway.ts`): bổ sung `ownerNewBalance` vào `UTILITY_RENT_RESOLVED` và `updatedBalances` cho toàn bộ người chơi chịu ảnh hưởng của thẻ `PAY_ALL_PLAYERS`/`COLLECT_FROM_ALL_PLAYERS` (tránh lệch số dư trên FE rồi mới đồng bộ bù ở lượt sau khi bước vào đất thế chấp).
  - Frontend (`Board3DPiecesLayer.tsx`, `AnimatedBalance.tsx`, `PhaserGame.tsx`): cập nhật ngay số dư chủ công ty & các người chơi liên quan; phát `playerSteppedOnGo` để `AnimatedBalance` cộng `+$200` ngay khoảnh khắc nhân vật bước qua ô Bắt Đầu (GO) thay vì giữ tới lúc đóng modal ô đất thế chấp.
- [x] **Nâng cấp Card Modal theo góc nhìn từng người chơi (`resolveCardReaction` — `apps/monopoly_fe`)**:
  - Tạo hàm thuần `src/game/utils/cardReaction.ts` với 6 mood (`joy`, `cry`, `smug`, `salty`, `relief`, `jail`) và bảng `CARD_MEME_PATHS` phân loại chuẩn theo `card.action` (sửa triệt để lỗi thẻ Chủ tịch HĐQT `PAY_ALL_PLAYERS` hiện nhầm meme cười), tính đúng tổng tiền phát/thu theo số đối thủ còn sống, chi phí sửa nhà/khách sạn, và dự đoán ô đích của thẻ di chuyển (kể cả ô Thuế, Ga Tàu ×2, Công ty ×10, đất thế chấp).
  - Tích hợp vào Card Modal trong `PhaserGame.tsx` (kèm fallback `onError` không vỡ khung khi file meme chưa chép vào, và tự đóng Card Modal trên màn hình đối thủ ngay khi nhận `isCardEffect`).
- [x] **Hiệu ứng rút thẻ Cơ Hội / Khí Vận bay cong Bezier 3D & lật mặt (`FlyingCardModal` — `apps/monopoly_fe`)**:
  - Thêm CSS khung lật 3D 2 mặt xếp chồng trên CSS Grid (`.flying-card-stage`, `.flying-card-inner`, `.flying-card-face`, `cardFlipPop`, `backdropFadeIn`) vào `src/app/globals.css`.
  - Tạo `src/components/game/FlyingCardModal.tsx` lấy tọa độ màn hình trực tiếp từ 2 điểm neo `chestDeckRef` `(215, 225)` và `chanceDeckRef` `(585, 575)` trên mặt bàn 3D (`.diorama-island-block`), bay theo quỹ đạo Bezier bậc hai vòng sang phải về tâm màn hình trong `680ms` ở trạng thái thẻ úp (`Cơ Hội` vàng `?` / `Khí Vận` xanh dương `★`), nảy nhẹ rồi lật `rotateY(180deg)` trong `520ms` mở ra mặt trước (khóa tương tác cho tới khi lật xong, tự bỏ qua animation khi `document.hidden` hoặc `prefers-reduced-motion`).
  - Bọc Card Modal trong `src/components/game/PhaserGame.tsx` bằng `FlyingCardModal` và đồng bộ header Thẻ Khí Vận sang `bg-sky-500`.
- [x] **Cấu hình CORS tập trung cho `https://monopolyfe.vercel.app` (`apps/monopoly_be`)**:
  - Tạo `src/config/cors.config.ts` (+ unit test `cors.config.spec.ts`) chuẩn hóa origin (tự bỏ dấu `/` cuối), whitelist mặc định `https://monopolyfe.vercel.app` cùng localhost (`8080`, `3000`) và hợp nhất thêm từ biến môi trường `CORS_ORIGINS` (khai báo đồng bộ ở `.env` và `.env.example`).
  - Áp dụng đồng bộ `corsOptions` cho cả REST API (`src/main.ts`) và Socket.io Gateway (`src/game/game.gateway.ts`).
- [x] **Fix lỗi không vào được Lobby / Game khi nối Vercel qua Ngrok Free (`apps/monopoly_fe`)**:
  - Gắn header `'ngrok-skip-browser-warning': 'true'` và chuẩn hóa cắt dấu `/` cuối URL cho toàn bộ request REST (`src/game/services/api.service.ts`), Phaser XHR loader (`src/game/scenes/BootScene.ts`), và Socket.io (`src/game/services/socket.service.ts`, bổ sung fallback `'polling'`), khắc phục lỗi Ngrok Free chèn trang HTML cảnh báo vào các `GET` request (`/auth/me`, `/game/state/...`) làm lỗi `res.json()` và đá người chơi văng ngược về `/auth`.

## Sprint 5: Production Deployment & Polish
- [x] Giai đoạn 1: Deploy Backend (Railway/Render) & cấu hình CORS.
- [x] Giai đoạn 2: Deploy Frontend (Vercel) & trỏ API/Socket về Backend.
- [x] Giai đoạn 3: Test end-to-end trên production (Realtime sync, Reconnection, Edge cases).
- [x] Giai đoạn 4: UI/UX Polish (Overhaul giao diện frontend theo **Vibrant Sky & Candy Theme** — phong cách Monopoly GO!: nền Sky `#38BDF8`, container Bright White Pop, chữ Slate `#0F172A` tương phản cao, nút bấm 3D Glossy Candy, Lucide SVG Vector icons).
- [ ] Giai đoạn 5: Backend Optimization (Đo độ trễ Socket, dọn dẹp memory, Rate limit, Index DB).
- [ ] Giai đoạn 6: Hoàn thiện README & Documentation.


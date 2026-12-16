# Monopoly Web Game 🎲

A full-stack, real-time multiplayer Monopoly game built with **NestJS** (Backend), **Next.js & Phaser 3** (Frontend), and **PostgreSQL + Prisma** (Database).

## 🌟 Tính năng đã hoàn thiện (Tính đến hiện tại)

### 1. Cơ chế Board Game Cốt Lõi
- **Bản đồ hoàn chỉnh**: Gồm 40 ô chuẩn (Đất màu, Điện/Nước, Nhà ga, Cơ hội, Khí vận, Bắt giữ, Đóng thuế).
- **Vòng lặp lượt đi**: Tung xúc xắc, di chuyển, xử lý sự kiện tại ô tương ứng. Nếu tung trúng Double (2 xúc xắc giống nhau) sẽ được đi tiếp; tung Double 3 lần liên tiếp bị vào tù.
- **Kinh doanh Bất Động Sản**: Mua đất, xây nhà (lên tới 4 nhà), xây Khách sạn. Mảnh đất càng nhiều nhà thì người chơi khác đi vào nộp phạt (Rent) càng cao.
- **Thế chấp (Mortgage)**: Người chơi có thể thế chấp đất để xoay vòng vốn khi hết tiền, và chuộc lại (Unmortgage) sau.
- **Thẻ Cơ Hội / Khí Vận (Chance / Chest)**: Bốc thẻ nhận tiền, bị trừ tiền, đi đến ô chỉ định, hoặc nhận thẻ "Ra Tù Miễn Phí".

### 2. Hệ Thống Multiplayer & Real-time (Socket.io)
- **Đồng bộ thời gian thực**: Mọi thao tác tung xúc xắc, mua bán, vào tù đều hiển thị mượt mà trên tất cả màn hình người chơi ngay lập tức.
- **Tự động khôi phục (Reconnection)**: Người chơi có lỡ ấn F5 hoặc rớt mạng nhẹ, khi vào lại game sẽ được đồng bộ lại y hệt trạng thái cờ đang chơi mà không bị gián đoạn.

### 3. Tính năng Nâng Cao
- **Hệ thống Đấu Giá (Auction)**: Khi một người chơi đi vào ô đất trống nhưng CHỌN BỎ QUA không mua, mảnh đất sẽ ngay lập tức được mang ra Đấu giá cho toàn bộ người chơi trong phòng.
- **Tuyên bố Phá Sản (Bankruptcy)**: Người chơi hết tiền và không thể xoay xở có thể Tuyên bố Phá sản. Toàn bộ tài sản sẽ bị tịch thu và người đó bị loại khỏi bàn cờ.
- **Đề xuất Nghỉ Game (Surrender/Vote End Game)**: Người chơi có thể vote để kết thúc game sớm. Khi đạt ngưỡng **75% người chơi đồng ý**, game sẽ lập tức kết thúc và tính Bảng Xếp Hạng.
- **Chế độ Khán Giả (Spectator Mode) & 8 Người Chơi**: 
  - Mở rộng số lượng người chơi lên tối đa **8 Người**.
  - Thêm Lobby chọn Role trước khi vào game: Bạn có thể chọn làm **Người Chơi (Player)** hoặc làm **Khán Giả (Spectator)**.
  - Khán giả có thể vào xem bao nhiêu người cũng được, bảng giao diện được tối giản để xem game thoải mái nhất, không ảnh hưởng đến logic lượt đi hay bỏ phiếu của người chơi.

### 4. Cải tiến UI/UX & Tối ưu hoá
- **Animation Mượt Mà & Tức Thời**: Loại bỏ độ trễ không cần thiết, sự kiện (trả tiền, rút thẻ, mua đất) sẽ xuất hiện ngay lập tức sau khi quân cờ đáp đất.
- **Tương tác trực quan**:
  - Khi phải đóng tiền tô, bảng chi tiết khu đất tự động xổ xuống và chớp đỏ đúng số tiền đang bị phạt (ví dụ: bị phạt giá 2 nhà sẽ chớp ngay dòng 2 nhà).
  - Hệ thống Toast Notification hiển thị ở giữa phía trên màn hình thay vì Popup cản trở tầm nhìn, tự động báo khi ai đó thế chấp tài sản, chuộc tài sản, nộp phạt, trúng đấu giá,...
  - Xúc xắc được tinh chỉnh thời gian lắc thực tế (roll animation) và tắt ngay khi có kết quả để chuyển lượt nhanh chóng.
- **Xử lý triệt để Race-Condition**: Khắc phục lỗi chuyển lượt nhanh (vừa trả tiền lại được tung xúc xắc) bằng cách đồng bộ chặt chẽ state giữa Client (React + Phaser) và Server (NestJS).

---

## 📁 Cấu trúc thư mục (Monorepo)

### 🖥️ Backend (NestJS) - `apps/monopoly_be/src`
Kiến trúc được thiết kế theo hướng **Modular Architecture** giúp dễ mở rộng và bảo trì:
- `auth/`: Quản lý xác thực người dùng bằng JWT.
- `game/`:
  - `constants/`: Chứa các dữ liệu cấu hình tĩnh (ví dụ: `board.constant.ts`).
  - `engine/`: Chứa core logic engine của game (`game-engine.service.ts`).
  - `services/`: Phân tách các module nghiệp vụ chuyên biệt để tránh God Class (`room.service.ts`, `turn.service.ts`, `property.service.ts`, `action.service.ts`).
  - `game.gateway.ts`: Đóng vai trò định tuyến sự kiện WebSockets (Routing/Delegation) và emit data, không chứa Business Logic.
- `prisma/`: Khởi tạo và quản lý kết nối Database.

### 🎨 Frontend (Next.js & Phaser 3) - `apps/monopoly_fe/src`
- `app/`: Next.js App Router chứa các trang chính (`auth`, `lobby`, `game`).
- `components/`:
  - `game/`: Các UI Component bằng React phục vụ cho game (`PhaserGame`, `PlayerScoreboard`, `AuctionModal`, `VoteEndGameModal`, ...).
- `game/`:
  - `scenes/`: Xử lý đồ họa và animation với Phaser 3 (`BootScene`, `MainScene`).
  - `services/`: Quản lý kết nối Client-Server (`api.service.ts`, `socket.service.ts`).

---

## 🚀 Hướng dẫn chạy Project (Local)

Yêu cầu đã cài đặt: `Node.js`, `pnpm` (phiên bản v10 trở lên), `PostgreSQL`.

### ⚡ Chạy nhanh (Quick Run)
Nếu đã cài đặt xong dependencies, bạn có thể copy nhanh lệnh sau từ root thư mục:
* **Terminal chạy Backend**:
  ```bash
  cd apps/monopoly_be && pnpm run dev
  ```
* **Terminal chạy Frontend**:
  ```bash
  cd apps/monopoly_fe && pnpm run dev
  ```

---

### 1. Khởi chạy Backend (NestJS)
```bash
# Di chuyển vào thư mục backend
cd apps/monopoly_be

# Cài đặt dependencies
pnpm install

# Thiết lập file cấu hình môi trường (.env)
cp .env.example .env

# Khởi tạo Database & sinh Prisma Client
npx prisma db push
npx prisma generate
npx prisma db seed # (Tuỳ chọn: Chạy seed để nạp dữ liệu Board/Cards mẫu)

# Chạy Backend ở chế độ development (cổng 3000)
pnpm run dev
```

### 2. Khởi chạy Frontend (Next.js & Phaser 3)
Mở một cửa sổ terminal mới và chạy:
```bash
# Di chuyển vào thư mục frontend
cd apps/monopoly_fe

# Cài đặt dependencies
pnpm install

# Thiết lập file cấu hình môi trường (.env)
cp .env.example .env

# Chạy Frontend ở chế độ development (cổng 8080)
pnpm run dev
```

Mở [http://localhost:8080](http://localhost:8080) trên trình duyệt để xem giao diện trò chơi.

---

## ☁️ Deploy trên Railway (Backend)
Để deploy backend NestJS lên Railway theo cấu trúc monorepo:
1. **Root Directory**: Để trống (hoặc `/`) để dùng root monorepo làm build context.
2. **Dockerfile Path**: `apps/monopoly_be/Dockerfile`
3. **Watch Paths**: `apps/monopoly_be/**` (để tránh rebuild BE khi chỉ sửa source FE)

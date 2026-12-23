# Monopoly Frontend

Giao diện web cho trò chơi Monopoly multiplayer real-time, phát triển bằng **Next.js (App Router)** kết hợp **Phaser 3**, **Tailwind CSS** và **Socket.io Client**.

## 🚀 Tính Năng & Tình Trạng Hiện Tại

- **Bàn cờ 3D Floating Sky Island Diorama**: Render bằng Phaser 3 ở độ phân giải 2x supersampling (`1600x1600`), hỗ trợ kéo chuột xoay 360°, zoom bằng con lăn chuột và thanh chuyển góc nhìn nhanh (`3D`, `Isometric`, `Top-Down`).
- **Lớp 3D Voxel (`Board3DPiecesLayer`)**: Dựng nhà 3D mái dốc, khách sạn 3D và nhân vật chibi 3D tự xoay mặt theo hướng đi, hỗ trợ đi lùi (thẻ Cơ Hội/Khí Vận), hiệu ứng tờ đô la có cánh `+$200` khi qua ô GO, hàng đợi di chuyển theo từng người chơi và tự đồng bộ khi quay lại tab nền (`visibilitychange`).
- **Tactile Boardgame UI**: Bộ font tiếng Việt `Baloo 2` + `Be Vietnam Pro`, xúc xắc 3D (`Dice3DModal`), khóa bố cục vừa khít màn hình (`h-dvh w-screen`).
- **Đầy đủ luồng chơi**: Đăng nhập OTP/JWT (`auth`), Lobby chọn vai trò Player/Spectator & lịch sử trận đấu (`lobby`), Đấu giá (`AuctionModal` có giao diện chờ cho người không tham gia), Phá sản, Vote kết thúc sớm, và hiển thị cooldown 2 lần đổ xúc xắc khi chuộc đất.

## 🛠 Công Nghệ Sử Dụng
- **Framework**: Next.js (App Router) + React + TypeScript
- **UI/Styling**: Tailwind CSS + Lucide Icons
- **Game Engine**: Phaser 3
- **Real-time Client**: `socket.io-client`

## ⚙️ Cấu Hình Môi Trường (Environment Variables)
Tạo file `.env` (hoặc `.env.local`) từ file mẫu:
```bash
cp .env.example .env
```
Điền cấu hình trỏ tới Backend (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`).

## 💻 Khởi Chạy
* **Từ thư mục gốc Monorepo**:
  ```bash
  cd apps/monopoly_fe && pnpm run dev
  ```
* **Từ thư mục `apps/monopoly_fe`**:
  ```bash
  pnpm run dev
  ```

Mở [http://localhost:8080](http://localhost:8080) trên trình duyệt để xem giao diện trò chơi.


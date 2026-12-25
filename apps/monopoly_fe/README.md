# Monopoly Frontend

Giao diện web 3D Tactile cho trò chơi Monopoly multiplayer thời gian thực, phát triển bằng **Next.js (App Router)** kết hợp **Phaser 3**, **Tailwind CSS** và **Socket.io Client**.

## 🚀 Tính Năng & Trải Nghiệm Hiện Tại

- **Bàn cờ 3D Floating Sky Island Diorama**: Render mặt bàn bằng Phaser 3 ở độ phân giải 2x supersampling (`1600x1600`), hỗ trợ kéo chuột xoay 360°, phóng to/thu nhỏ bằng con lăn chuột và thanh chuyển góc nhìn nhanh (`3D`, `Isometric`, `Top-Down`), khóa bố cục vừa khít cửa sổ (`h-dvh w-screen`).
- **Lớp Sa bàn Voxel & Vật thể 3D (`Board3DPiecesLayer`)**:
  - Nhà 3D mái dốc và Khách sạn 3D đồng bộ màu với nhân vật chủ sở hữu; nhân vật chibi 3D tự xoay mặt theo hướng bước đi, hỗ trợ đi lùi và hàng đợi di chuyển riêng từng người chơi.
  - Chữ **MONOPOLY nổi khối 3D** ở tâm bàn cờ, **2 xấp thẻ giấy 3D** Khí Vận / Cơ Hội, **cờ chủ quyền 3D** trên các ô đất/công ty đã mua, **xe ô tô 3D** tại 4 ô Bến xe, hiệu ứng đô la có cánh `+$200` tại ô GO, và **cột sáng 3D (`CellLightBeam3D`)** khi rê chuột vào danh sách tài sản.
- **Hệ thống Popup Tactile thông minh & Không gián đoạn**:
  - Rút thẻ **bay cong 3D & lật mở** (`FlyingCardModal`) kèm meme và câu chữ biến thiên theo góc nhìn người chơi (`cardReaction.ts`).
  - Đổ xúc xắc 3D (`Dice3DModal`, `UtilityRollModal`), hiệu ứng nhảy số dư `AnimatedBalance` tạm chờ tới khi đóng popup của mình, nút **Thu gọn (`Minimize`)** mọi popup hành động để quan sát bàn cờ.
  - Các popup ở lượt đối thủ chạy chế độ `nonBlocking`, giữ nguyên khả năng tương tác với Chat, Kho tài sản, Dán bùa và Ném đồ.
- **Chat Real-Time & Tương tác xã hội**:
  - Ngăn kéo 2 tab **Chat | Nhật ký** (`ActivityLogPanel`) với gợi ý tag `@username` / `@all`, highlight tên, 5 nút chat nhanh cà khịa, tự mở khi có tin nhắn mới, lưu cache nhật ký theo `sessionId` và hiển thị **bong bóng thoại 3D** trên đầu nhân vật.
  - Thanh công cụ **Dán bùa & Ném đồ** (`SocialInteractionBar`, `Interaction3DEffects`): chọn ô đập bùa 3D xếp xòe (`TalismanStack3D` hiển thị tỷ lệ cộng thêm `+2%..+14%`) trong lượt đối thủ và ném 5 loại vật phẩm vòng cung 3D (`Projectile3D`) kèm vòng tròn hồi chiêu `1s` xoay chiều kim đồng hồ.
- **Hệ thống Âm thanh & Cài đặt thống nhất (`SoundManager` + `SettingsModal`)**:
  - Phát nhạc nền `/audio/bgm-backyard.mp3` (*"Backyard" — Dagored*) qua 1 `HTMLAudioElement` duy nhất (mở khóa Autoplay + fade-in `1.5s` + tự tạm dừng khi chuyển tab).
  - Tổng hợp Web Audio API cho tiếng bước nhảy 3D theo từng ô, tiếng đồng xu qua ô GO, tiếng `@mention`, tiếng dán bùa và tiếng va chạm vật phẩm; quản lý qua hộp thoại **Cài đặt âm lượng** dùng chung ở cả Sảnh chờ và Bàn cờ (lưu `localStorage`, SSR-safe qua `useAudioSettings`).
- **Đồng bộ phòng đa tab**: Tự động khôi phục và chuyển hướng về phòng đang hoạt động khi mở tab mới (`localStorage` + `GET /game/active-room`).

## 🛠 Công Nghệ Sử Dụng
- **Framework**: Next.js (App Router) + React + TypeScript
- **UI/Styling**: Tailwind CSS + CSS 3D Transforms + Lucide Icons (`Baloo 2` & `Be Vietnam Pro`)
- **Game Engine & Audio**: Phaser 3 + HTML5 Audio / Web Audio API
- **Real-time Client**: `socket.io-client`

## ⚙️ Cấu Hình Môi Trường
Tạo file `.env` (hoặc `.env.local`) từ file mẫu:
```bash
cp .env.example .env
```
Điền cấu hình trỏ tới Backend (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`).

## 💻 Khởi Chạy & Kiểm Tra
```bash
# Từ thư mục apps/monopoly_fe
pnpm install
pnpm run dev

# Kiểm tra TypeScript & ESLint
pnpm exec tsc --noEmit
pnpm run lint
```

Mở [http://localhost:8080](http://localhost:8080) trên trình duyệt để trải nghiệm trò chơi.

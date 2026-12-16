# Backend Plan: Sprint 3 (Auth & Reconnect)

## Task 11 (Reconnection Logic)
- Xử lý đồng bộ state: Khi một Client bị mất kết nối và tải lại trang (F5).
- Server sử dụng Session ID / Token để nhận diện người chơi.
- Gửi lại toàn bộ `GameState` hiện tại cho Client đó khi kết nối lại thành công.

## Task 13 (Authentication)
- Triển khai xác thực với JWT.
- API Đăng nhập/Đăng ký.
- Cập nhật và lưu trữ lịch sử trận đấu (Match History) vào Database (thắng/thua).

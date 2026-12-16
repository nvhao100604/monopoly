# Frontend Plan: Sprint 2 (Animation)

## Task 7 (Sync Movement)
- Lắng nghe sự kiện `PLAYER_MOVED` từ Socket.
- Khi nhận được vị trí mới, **không** di chuyển quân cờ ngay lập tức đến đích.
- Tính toán đường đi và dùng Tween animation của Phaser để quân cờ di chuyển mượt mà qua từng ô.

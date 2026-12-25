---
trigger: always_on
---

# Boundaries — Ranh giới Phase (P1/P2/P3)

Tài liệu này xác định **feature nào làm ở phase nào**, dùng ở [feature-policy.md Bước 2](../skills/development/feature-policy.md). Đây là ranh giới về **thời gian/độ ưu tiên**, khác với ranh giới **kiến trúc theo layer** — project này chỉ có 1 tầng backend (NestJS tự chạm DB qua Prisma), không có Gateway/BFF/Core.

> Danh sách dưới đây là roadmap thật, đối chiếu `.docs/FEATURES_DONE.md` (nguồn sự thật cho tiến độ) và `.docs/DEPLOYMENT_PHASE_PLAN.md`. Nếu 2 nơi lệch nhau, `.docs/FEATURES_DONE.md` là nguồn sự thật, sửa lại file này cho khớp.

---

## Nguyên tắc phân loại

| Câu hỏi | Nếu YES |
|---|---|
| Thiếu feature này, user **không dùng được** luồng cơ bản (đăng nhập → sử dụng chức năng chính → nhận kết quả)? | P1 |
| Feature này liên quan **tiền** (thanh toán, hoàn tiền) hoặc **giấy tờ chính thức**? | P2 (trừ khi P1 đã cần tính năng có phí ngay từ đầu — xác nhận lại với người dùng) |
| Feature này là **tối ưu/mở rộng** cho cái đã có ở P1 (báo cáo, thông báo, tìm kiếm nâng cao)? | P2 |
| Feature này phụ thuộc **bên thứ ba** chưa chắc chắn hoặc là **nice-to-have** rõ ràng? | P3 |

Nếu không chắc feature thuộc phase nào sau khi áp bảng trên → hỏi lại người dùng, **không tự đoán**.

---

## P1 — MVP (đã hoàn thành)

- Cơ chế board game cốt lõi: 40 ô, tung xúc xắc, di chuyển, Double/vào tù, mua đất, xây nhà/khách sạn, rent theo màu, mortgage/unmortgage, thẻ Cơ Hội/Khí Vận.
- Multiplayer real-time qua Socket.io + reconnection (đồng bộ lại GameState khi F5/rớt mạng).
- Auth: JWT login, lưu lịch sử thắng/thua vào DB.

## P2 — Quan trọng nhưng không chặn ra mắt (đã hoàn thành)

- Hệ thống Đấu Giá (Auction) khi có người bỏ qua không mua đất (khởi điểm +50%, bỏ qua tù/offline, tự hủy khi mất kết nối).
- Tuyên bố Phá Sản (Bankruptcy) + Vote End Game (75% đồng ý).
- Spectator Mode & mở rộng 8 người chơi.
- **Sprint 5 — Giai đoạn 4: UI/UX Polish** (3D Diorama, Tactile UI, Chat Real-time, Tương tác xã hội Bùa/Ném đồ, Âm thanh BGM/SFX) — đã hoàn thành.
- **Sprint 5 — Giai đoạn 5: Backend Optimization** (đo độ trễ Socket, dọn dẹp memory, Rate limit, Index DB) — đã hoàn thành.

## P3 — Mở rộng, phụ thuộc bên thứ ba, hoặc tài liệu hóa

- **Sprint 5 — Giai đoạn 6: Hoàn thiện README & Documentation** — đã hoàn thành.

---

## Khi feature thuộc P2/P3 mà đang làm P1 (nhắc lại từ feature-policy.md)

```ts
// TODO P2: implement khi có yêu cầu thật, hiện tại chỉ khai báo interface
export interface ExampleFutureFeature {
  doSomething(input: string): Promise<Result>;
}
```

* Tạo interface/abstract class rỗng, không implement logic thật, không tự ý "làm luôn cho xong" một feature P2/P3 trong lúc đang ở P1, dù thấy dễ.

---

## Câu hỏi thường gặp khi phân loại

**Sửa bug ở feature P3 đã lỡ code trước đó thì áp dụng phase nào?**
→ Bugfix luôn theo [bugfix-policy.md](../skills/development/bugfix-policy.md) bất kể phase — quy tắc phase chỉ áp dụng khi **thêm feature mới**, không áp dụng khi sửa lỗi.

---

## Cập nhật file này khi nào

* Khi `.docs/FEATURES_DONE.md` hoặc `DEPLOYMENT_PHASE_PLAN.md` thay đổi.
* Khi một feature P2/P3 được quyết định đẩy lên làm sớm (hoặc ngược lại) — cập nhật ngay, không để file này lệch với thực tế quá lâu.

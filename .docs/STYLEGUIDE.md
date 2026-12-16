# STYLEGUIDE.md — Monopoly

Tài liệu bổ sung dần, không cần đầy đủ ngay từ đầu. Mỗi mục ở 1 trong 2
trạng thái: **đã chốt** (rule cụ thể) hoặc **TODO** (chưa quyết định —
ghi rõ để Claude không tự suy đoán thay).

---

## 1. Nguyên tắc bắt buộc khi viết API & code (đã chốt)

1. **Chịu được lưu lượng data lớn** — khi viết API/query, mặc định nghĩ
   tới trường hợp danh sách lớn: có phân trang, tránh load toàn bộ bảng
   vào memory, tránh N+1 query.
2. **Code dễ mở rộng, dễ bảo trì** — tách rõ trách nhiệm từng lớp
   (Gateway/Controller → Service → Prisma theo `ARCHITECTURE.md`),
   tránh gộp nhiều nghiệp vụ vào 1 hàm/1 file.
3. **Ưu tiên tái sử dụng code** — trước khi viết mới, kiểm tra đã có
   service/DTO nào làm việc tương tự chưa.
4. **Clean code** — tên biến/hàm rõ nghĩa, hàm ngắn và làm đúng 1 việc,
   không để code chết (dead code)/comment thừa, không nested logic quá
   sâu.
5. **Luôn lên plan trước khi code** — với task không nhỏ (thêm module,
   đổi kiến trúc, sửa nhiều file), phải phác thảo kế hoạch trước khi
   bắt đầu viết code.
6. **Lưu lại những gì đã làm vào file cố định**:
   - Tính năng đã xong → `.docs/FEATURES_DONE.md`
   - Quyết định/lỗi/pattern trong lúc code → `.agent/memory/*.md`
   - Đổi kiến trúc → `.docs/ARCHITECTURE.md` (mục "Decisions Log")

---

## 2. Quy ước đặt tên & cấu trúc file

- **Backend**: theo `.agent/skills/development/nestjs-structure-policy.md` (feature-based module trong `modules/<feature>/`).
- **Frontend**: feature-based trong `src/components/game/` (UI) và `src/game/` (Phaser scenes/services).
- **Tên file:** `kebab-case.ts`, hậu tố theo vai trò (`.service.ts`, `.gateway.ts`, `.dto.ts`).
- **Tên biến/hàm:** `camelCase`; **class/interface/type:** `PascalCase`; **hằng số cấu hình:** `UPPER_SNAKE_CASE`.
- **Boolean:** tiền tố `is/has/can/should` (`isConfirmed`, `hasAccess`).

---

## 3. Quy ước API (response shape, error handling, validate input)

### Response shape thống nhất
```ts
// Thành công
{
  success: true,
  data: T,
  meta?: { page, pageSize, total, ... }
}

// Thất bại
{
  success: false,
  error: {
    code: string,
    message: string,
    details?: unknown
  }
}
```
Áp dụng cho REST endpoints (auth, lịch sử trận đấu). Socket.io events dùng shape riêng theo event type đã định nghĩa trong `.docs/api-specs/` — không bắt buộc theo shape REST này.

### Error handling
- Dùng NestJS built-in exceptions (`HttpException` và subclass) cho REST.
- Không throw lỗi raw của thư viện thứ 3 (Prisma, socket.io) ra ngoài — luôn wrap lại.

### Validate input
- Dùng `class-validator` + DTO cho REST.
- Validate input tại boundary (Controller/Gateway), business logic bên trong không cần validate lại kiểu dữ liệu.

---

## 4. Quy ước TypeScript (strict mode, interface/type, import order)

- **Bật `strict: true`** trong `tsconfig.json`.
- **Không dùng `any`** — dùng `unknown` rồi narrow, hoặc generic.
- **Import order:** builtin/external → NestJS/Next.js → thư viện thứ 3 → alias nội bộ → cùng feature (relative).
- Ưu tiên **`readonly`** cho field không được sửa sau khi tạo.

---

## 5. Quy ước Git (commit message, branch naming, review)

- **Commit message theo Conventional Commits:** `<type>(<scope>): <mô tả ngắn>`, ví dụ `feat(be): add auction min-bid`.
- **Review bắt buộc:** PR nhỏ, 1 PR = 1 mục đích.
- **Không rebase/force-push lên branch chia sẻ chung** sau khi người khác đã pull.

---

## 6. Quy ước riêng domain Monopoly

- "Mọi thay đổi liên quan đến dữ liệu phải qua `monopoly_be`."
- "Mọi hiển thị UI phải nằm trong `monopoly_fe`."

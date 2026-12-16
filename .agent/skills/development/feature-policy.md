# Feature Policy — Thêm chức năng mới

> Tài liệu này không giả định transport/kiến trúc cụ thể. Bước 3 và Bước 5 có 2 nhánh — dùng nhánh khớp với lựa chọn đã điền ở `coding-standards.md § 2` (REST hay gRPC, có tầng Core riêng hay BE tự chạm DB).

## Quy trình bắt buộc (theo thứ tự)

```
Bước 1 → Xác định phạm vi
Bước 2 → Kiểm tra phase
Bước 3 → Thiết kế API contract trước
Bước 4 → Viết test trước (TDD)
Bước 5 → Implement
Bước 6 → Kiểm tra không break cái cũ
Bước 7 → Báo cáo
```

---

## Bước 1 — Xác định phạm vi

AI phải trả lời trước khi code:

*   Feature này cần tạo file/module mới nào? (Trong `apps/be` hay `apps/fe`? Nếu kiến trúc có nhiều repo/tầng riêng — Gateway/Core là repo khác — không sửa trong repo này)
*   Feature này cần **sửa** file/module cũ nào?
*   Feature này có ảnh hưởng đến contract dùng chung không (thêm/sửa endpoint REST, hoặc RPC method/message nếu dùng gRPC — xem [api-design-policy.md](api-design-policy.md) hoặc [rpc-design-policy.md](rpc-design-policy.md))?
*   Feature này thuộc domain nghiệp vụ đã có quyết định thiết kế contract riêng chốt sẵn từ trước không? Nếu có, đọc `.docs/api-specs/RPC_MIGRATION_NOTES.md` (nếu dùng gRPC) hoặc `.docs/api-specs/API_CATALOG.md` trước khi thiết kế contract mới cho domain đó (không tự nghĩ lại từ đầu — xem `.docs/README.md`).
*   Feature này có cần 1 service/tầng khác (nếu kiến trúc có Core riêng) hỗ trợ API mới không — nếu có, cần phối hợp với team quản lý tầng đó trước, vì đó không phải việc tự làm trong repo này.
*   Feature này có xử lý dữ liệu cá nhân (điểm số, hồ sơ, bài nộp...) không? Nếu có → bắt buộc đọc [security-policy.md](security-policy.md) trước khi thiết kế interface.

Nếu sửa > 3 file cũ, hoặc có ảnh hưởng đến contract dùng chung nhiều module → hỏi lại người dùng trước khi tiến hành.

---

## Bước 2 — Kiểm tra phase

Đọc `.agent/rules/Boundaries.md` → xác nhận feature thuộc phase nào.

Nếu feature thuộc P2/P3 mà đang làm P1:
*   Tạo **interface/abstract class** + comment `// TODO P2: implement`.
*   **Không implement logic thật**, không tự gọi API thật của service khác cho phần chưa cần dùng (dùng mock/stub).

---

## Bước 3 — Thiết kế API contract trước

**Nếu dùng gRPC:** định nghĩa RPC method/message trong file `.proto` trước (xem quy tắc đặt tên ở [rpc-design-policy.md § 1-2](rpc-design-policy.md)):

```protobuf
// proto/certificate/v1/certificate.proto
service CertificateService {
  rpc IssueCertificate(IssueCertificateRequest) returns (IssueCertificateResponse);
}

message IssueCertificateRequest {
  string student_id = 1;
  string course_id = 2;
}

message IssueCertificateResponse {
  string certificate_id = 1;
  CertificateStatus status = 2;
}
```

Hỏi người dùng confirm `.proto` trước khi chạy `buf generate`/implement, đặc biệt vì field number một khi deploy sẽ không đổi được nữa (xem [rpc-design-policy.md § 1](rpc-design-policy.md)).

**Nếu dùng REST:** định nghĩa endpoint (method + path + request/response DTO) trước theo [api-design-policy.md](api-design-policy.md):

```
POST /api/v1/certificates
Request: { studentId: string, courseId: string }
Response: { certificateId: string, status: CertificateStatus }
```

Hỏi người dùng confirm endpoint trước khi implement, đặc biệt vì đổi shape response sau khi FE đã dùng là breaking change (xem [api-design-policy.md § 6](api-design-policy.md)).

---

## Bước 4 — Viết test trước (TDD)

```ts
// certificate.service.spec.ts — viết TRƯỚC khi có code
it('chỉ cấp chứng chỉ khi học viên hoàn thành >= 80% khóa học', async () => {
  const result = await certificateService.issue(studentId, courseId);
  expect(result.status).toBe('issued');
});

it('từ chối cấp chứng chỉ nếu học viên chưa đủ điều kiện', async () => {
  await expect(certificateService.issue(unqualifiedStudentId, courseId))
    .rejects.toThrow('Chưa đủ điều kiện cấp chứng chỉ');
});
```

Test phải FAIL trước (vì chưa có code) → implement cho đến khi test PASS.

---

## Bước 5 — Implement

Thứ tự implement (đi từ trong ra ngoài):

1. **Contract** đã confirm ở Bước 3 → nếu gRPC, chạy `buf generate` để sinh type. Nếu BE tự chạm DB, tạo/cập nhật Entity + migration; nếu BE gọi API service khác (kiểu BFF), không tạo Entity.
2. **Tầng truy xuất dữ liệu** (`{feature}.repository.ts` nếu tự chạm DB, hoặc `{feature}.core-client.ts` nếu gọi API service khác) — forward token nguyên vẹn nếu gọi ra ngoài (đọc từ header/metadata). Nếu API của service khác chưa tồn tại, dừng lại và phối hợp với team quản lý service đó trước khi viết tiếp — không tự mock giả một API rồi implement như thể nó đã có thật, trừ khi đang ở diện P2/P3 (xem Bước 2).
3. **Service** — điều phối gọi tầng data access, transform dữ liệu cho client. Nếu có tầng khác sở hữu business logic (Core), không tự tính toán lại.
4. **Controller** (`{feature}.controller.ts` hoặc `{feature}.grpc-controller.ts`) — implement route/RPC method theo đúng contract đã confirm, validate input, đọc token đúng nguồn theo transport, gọi service.
5. **Đăng ký** trong `{feature}.module.ts` — không được bỏ qua, nếu không route/RPC method sẽ không thể gọi được từ FE dù Service/tầng data access đã chạy đúng.

Không skip bước nào, không implement từ controller xuống.

---

## Bước 6 — Kiểm tra không break cái cũ (Auto test & lưu log vào folder test/)

Sau khi implement xong, Agent **bắt buộc tự động chạy test** và lưu log kết quả:

```bash
cd apps/be
pnpm eslint <các file vừa tạo/sửa> --fix         # lint ĐÚNG PHẠM VI, không chạy full-project (xem lý do ở project.md § Lint/Format Discipline)
pnpm run test > test/unit-test-results.log 2>&1  # unit test (bắt buộc tự động chạy và lưu log vào test/)
pnpm run test:e2e                                # integration/e2e test
```

**Không chạy lệnh lint full-project (có `--fix`) như bước mặc định** — nó lint/format lại toàn bộ file khớp glob, kể cả file không liên quan đến task, gây thay đổi ngoài ý muốn (xem `.agent/rules/project.md` § Lint/Format Discipline). Nếu vẫn cần chạy full-project, bắt buộc `git status`/`git diff --stat` sau đó và `git checkout HEAD -- <file>` để khôi phục file ngoài phạm vi trước khi báo Done.

Nếu endpoint mới có xử lý resource theo `:id` (bài nộp, điểm, hồ sơ) → bắt buộc chạy qua **checklist bảo mật** ở [security-policy.md](security-policy.md), đặc biệt test case IDOR (đổi `:id` sang resource của người khác).

Nếu có test fail → **fix trước khi báo cáo done**, không để nợ. Bắt buộc kiểm tra file log test trong `test/` trước khi chuyển sang Bước 7.

---

## Bước 7 — Báo cáo

```
## Feature hoàn thành: [tên feature]

Files tạo mới:
- apps/be/src/modules/certificate/certificate.repository.ts (hoặc certificate.core-client.ts)
- apps/be/src/modules/certificate/certificate.service.ts
- apps/be/src/modules/certificate/certificate.controller.ts

Files đã sửa:
- [file contract] — thêm endpoint/RPC method IssueCertificate
- apps/be/src/modules/certificate/certificate.module.ts — đăng ký CertificateService

Tests đã viết:
- certificate.service.spec.ts — [N] test cases

Kết quả: pnpm run test ✅ [N] passed, 0 failed

Checklist bảo mật (nếu áp dụng): [Đạt/Không áp dụng]

Cần chú ý:
- [ghi chú nếu có thứ tạm thời hoặc sẽ thay đổi ở phase sau, ví dụ: đang chờ team quản lý service khác bổ sung API]
```

---

## Feature mới KHÔNG được làm

*   ❌ Thêm field vào contract dùng chung mà không cập nhật các module khác đang dùng chung contract đó, hoặc tái sử dụng field number `.proto` đã xóa (nếu dùng gRPC).
*   ❌ Thêm route/RPC method mới mà không đăng ký trong module tương ứng hoặc không validate token.
*   ❌ Hard-code chuỗi hiển thị (dùng constants hoặc i18n key).
*   ❌ Tự tạo singleton/global state ngoài DI container của framework khi chưa hỏi.
*   ❌ Thêm endpoint xử lý resource cá nhân (điểm, bài nộp, hồ sơ) mà không có test case chống IDOR.

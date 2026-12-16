# Bugfix Policy — Hướng dẫn sửa lỗi

Tài liệu này định nghĩa quy trình tư duy và các bước bắt buộc khi sửa lỗi (bugfix). **Không giả định kiến trúc cụ thể** — nếu project có nhiều repo/tầng backend riêng (Gateway/Core), và nguyên nhân gốc nằm ở tầng ngoài phạm vi sửa của repo này, việc cần làm là báo cho team quản lý tầng đó, không tự sửa "giả lập" trong repo hiện tại. Mục tiêu là đảm bảo mọi bug được sửa tận gốc, không gây ảnh hưởng đến các module khác, không mở thêm lỗ hổng bảo mật, và có bằng chứng kiểm thử rõ ràng.

---

## Nguyên tắc số 1: Sửa nguyên nhân gốc rễ, không sửa triệu chứng

> **Fix root cause, không fix triệu chứng.** Nếu chỉ thêm điều kiện kiểm tra tạm bợ ở Controller hoặc ở FE để che giấu dữ liệu sai lệch, đó không phải là fix lỗi. Nguyên nhân gốc thường nằm ở lớp `service` (transform/tổng hợp sai) hoặc tầng truy xuất dữ liệu (`{feature}.repository.ts`/`{feature}.core-client.ts` — map response sai, query sai, forward thiếu param). Nếu nguyên nhân gốc thực sự nằm ở 1 service khác ngoài phạm vi repo này (dữ liệu trả về đã sai từ đầu) — đó không phải bug của repo này, cần báo team quản lý service đó, **không tự "vá" bằng cách transform lại dữ liệu sai ở BE cho ra kết quả đúng** (che giấu triệu chứng, không sửa gốc).

---

## Quy trình 7 bước bắt buộc

```
Bước 1 → Tái hiện bug (Reproduce)
Bước 2 → Phân tích ảnh hưởng (Impact Analysis)
Bước 3 → Viết test fail (Write Failing Test)
Bước 4 → Xác định nguyên nhân gốc rễ (Find Root Cause)
Bước 5 → Sửa tối thiểu (Minimal Fix)
Bước 6 → Chạy test & kiểm tra hồi quy (Regression)
Bước 7 → Báo cáo (Report)
```

---

### Bước 1 — Tái hiện bug (Reproduce)

Trước khi sửa bất kỳ dòng code nào, AI phải trả lời:

*   Bug xảy ra ở lớp nào **trong phạm vi repo này**? (BE: controller / service / tầng data access, hay FE) và ở bước nào trong luồng request?
*   Nếu nghi ngờ bug nằm ở 1 service khác (dữ liệu trả về đã sai từ nguồn) → xác nhận bằng cách gọi trực tiếp API của service đó (Postman/curl) để tách bạch: lỗi do service đó trả sai, hay do BE xử lý/transform sai dữ liệu đúng thành sai.
*   Có tái hiện được bằng test case (unit/e2e) hoặc bằng request/response cụ thể (input/output, HTTP status) không?
*   **Nếu KHÔNG tái hiện được:** Dừng lại, yêu cầu người dùng cung cấp thêm thông tin (log, request payload, response thực tế, trace-id nếu có). Tuyệt đối không đoán mò để sửa.

---

### Bước 2 — Phân tích ảnh hưởng (Impact Analysis)

Trước khi viết test hoặc sửa đổi:

*   Xác định module/feature nào khác dùng chung DTO/Response Type, hoặc gọi chung Service/tầng data access này.
*   Trả lời: *Nếu sửa logic transform ở đây, module nào khác (ví dụ: trang hiển thị điểm, báo cáo, chứng chỉ) có nguy cơ đổi hành vi vì cùng dùng chung tầng data access này?*
*   Nếu bug liên quan đến **authorization hoặc dữ liệu cá nhân** (điểm số, hồ sơ học viên) → bắt buộc đối chiếu thêm với [security-policy.md § 6](security-policy.md), vì đây có thể là dấu hiệu lỗi IDOR (ví dụ forward nhầm userId) chứ không chỉ lỗi logic thường.
*   Lên danh sách khu vực cần kiểm tra hồi quy sau khi sửa.

---

### Bước 3 — Viết test fail trước (Write Failing Test)

*   Viết test (unit test cho domain/service, e2e test cho endpoint) mô phỏng đúng điều kiện gây bug.
*   Chạy test, đảm bảo **PHẢI FAIL** trước khi viết code sửa — chứng minh bug thực sự tồn tại.
*   *Ngoại lệ:* Nếu bug thuần là lỗi hiển thị FE không thể test bằng backend test, AI phải giải thích rõ lý do trong báo cáo.

```ts
// grade.service.spec.ts
it('không được hiển thị điểm cuối kỳ khi status là "pending" — bug #45', () => {
  const rawResult = { status: 'pending', finalScore: null };

  const result = gradeService.mapToResponseDto(rawResult);

  expect(result.finalScore).toBeNull();
  expect(result.displayText).toBe('Đang chờ chấm điểm');
  // Test này phải FAIL khi bug chưa sửa (hiện tại đang hiển thị "0 điểm" thay vì "Đang chờ chấm điểm")
});
```

---

### Bước 4 — Xác định nguyên nhân gốc rễ (Find Root Cause)

Xác định chính xác:

*   Lỗi nằm ở lớp nào **trong repo này**? (`controller` validate / `service` transform-tổng hợp / tầng data access gọi HTTP-map response hoặc query DB), hay thực ra nằm ở 1 service khác ngoài phạm vi repo?
*   Đây là lỗi logic transform, lỗi race-condition (nhiều request cùng lúc), hay lỗi authorization (forward sai token/userId)?
*   Quyết định phương án sửa tác động trực tiếp nhất vào nguyên nhân này. Nếu nguyên nhân ở 1 service khác ngoài phạm vi repo → dừng lại, báo team quản lý service đó, ghi rõ trong báo cáo là "chờ team X fix", không tự sửa thay.

---

### Bước 5 — Sửa tối thiểu (Minimal Fix)

*   **Đúng:** Chỉ sửa đúng method/class trực tiếp gây lỗi.
*   **Sai:** "Tiện tay" refactor các service/module xung quanh trong cùng lần fix.
*   Nếu phát hiện code xung quanh cần refactor, ghi chú lại và đề xuất PR riêng theo [refactoring-policy.md](refactoring-policy.md).

---

### Bước 6 — Test & Kiểm tra hồi quy (Regression)

*   Chạy lại test ở Bước 3, đảm bảo chuyển sang **PASS**.
*   Tham chiếu và thực hiện kiểm tra hồi quy theo cấp độ trong [quality/regression-checklist.md](../quality/regression-checklist.md):
    *   *Sửa logic transform/tổng hợp ở Service → Regression Mức 2.*
    *   *Sửa routing/Guard/module registration → Regression Mức 3.*
    *   *Mức 4 (schema/migration DB) — chỉ áp dụng nếu BE tự chạm DB; nếu bug liên quan schema của 1 service khác ngoài phạm vi repo, báo team quản lý service đó.*
*   Nếu bug từng liên quan authorization → chạy thêm checklist bảo mật ở [security-policy.md § "Checklist bắt buộc"](security-policy.md).
*   Mọi tiêu chí nghiệm thu phải tuân theo [quality/definition-of-done.md](../quality/definition-of-done.md).

---

### Bước 7 — Báo cáo (Report)

```
## Báo cáo sửa lỗi: [Mô tả ngắn về lỗi]

- **Nguyên nhân gốc rễ (Root Cause):** [Giải thích ngắn gọn 1-2 câu]
- **Files đã sửa:**
  - `apps/be/src/modules/grade/grade.service.ts` (chỉ sửa tối thiểu dòng X-Y)
- **Test tái hiện lỗi:** `apps/be/src/modules/grade/grade.service.spec.ts`
  - Trạng thái trước khi sửa: ❌ FAIL (Kết quả thực tế: ..., Kết quả mong đợi: ...)
  - Trạng thái sau khi sửa:  ✅ PASS
- **Kiểm tra hồi quy (Regression):** Đã chạy kiểm tra Mức [X] theo `regression-checklist.md` → Kết quả: [Đạt/Không đạt]
- **Liên quan bảo mật:** [Có/Không — nếu có, đã chạy checklist security-policy.md]
- **Ảnh hưởng liên đới:** [Có/Không có lỗi phát sinh ở module khác]
```

---

## Những điều tuyệt đối không được làm khi sửa lỗi

*   ❌ Sửa code khi chưa tái hiện được lỗi hoặc đoán mò.
*   ❌ Sửa lỗi mà không viết test tái hiện (trừ trường hợp bất khả kháng đã giải thích rõ).
*   ❌ Giải quyết nhiều bug khác nhau trong cùng một báo cáo/commit mà không tách biệt rõ ràng.
*   ❌ Kết hợp refactor code quy mô lớn chung với commit fix lỗi.
*   ❌ "Fix" lỗi authorization/IDOR bằng cách ẩn field ở FE thay vì chặn ở tầng sở hữu dữ liệu.

# Refactoring Policy — Dọn dẹp code

## Nguyên tắc số 1

> Refactor = chỉ đổi cách viết, không đổi behavior. Nếu test fail sau refactor → đã làm sai.

---

## Khi nào được refactor

✅ Được phép:
*   File > 300 dòng cần tách.
*   Method/function > 30 dòng cần extract.
*   Logic trùng lặp ở 2+ module cần gộp vào thư mục dùng chung trong `apps/be/src/shared/`.
*   Tên biến/class không rõ nghĩa cần đổi.
*   DTO/Response Type có nhiều trường không dùng đến cần dọn dẹp (kèm kiểm tra không phá vỡ hợp đồng API đang chạy).

❌ Không được refactor khi:
*   Đang giữa lúc fix bug (xem [bugfix-policy.md](bugfix-policy.md)).
*   Chưa có test bao phủ code sắp refactor.
*   Sát deadline release.
*   Refactor sẽ đổi shape của DTO response đang được FE tiêu thụ mà chưa có kế hoạch versioning API (xem [api-design-policy.md § 6](api-design-policy.md)).

---

## Quy tắc vàng: không refactor + feature cùng lúc

```
❌ Sai:
"Tôi sẽ refactor GradeService và thêm luôn logic tính học bổng"

✅ Đúng:
Commit 1: refactor GradeService (behavior không đổi, test vẫn pass)
Commit 2: thêm logic tính học bổng
```

---

## Quy trình refactor

### 1. Xác nhận có test bao phủ

Trước khi refactor, chạy:
```bash
npm run test -- grade.service.spec.ts
```
Nếu chưa có test → viết test trước, sau đó mới refactor.

### 2. Refactor từng bước nhỏ

Không làm tất cả trong 1 lần:
```
Lần 1: đổi tên biến/method → chạy test → pass
Lần 2: extract method/domain logic → chạy test → pass
Lần 3: tách file/module → chạy test → pass
```

### 3. Sau mỗi bước phải pass test

```bash
npm run test   # phải xanh sau mỗi bước
```

---

## Các loại refactor cụ thể

### Đổi tên (Rename)

```ts
// Nếu đổi tên public method/field được nhiều nơi gọi, phải tìm và update TẤT CẢ
// Dùng IDE rename (không tự tay sed/grep-replace) để không miss chỗ nào

// ❌ Sai: đổi tên nhưng giữ lại alias gây rối
get finalScore(): number { return this.finalGrade; } // tạo confusion

// ✅ Đúng: đổi hết, xóa tên cũ
```

### Tách file (Extract)

```
Khi tách grade.service.ts thành grade.service.ts + grade-response.mapper.ts:
- Tạo file mapper mới, chuyển logic transform response Core → DTO cho FE sang đó
- Update tất cả import trong module
- Chạy npm run test
- Xóa code cũ trong file gốc
```

### Gộp logic trùng lặp (DRY)

```
// Tìm pattern lặp ở 2+ module (ví dụ: cùng logic validate "học viên có thuộc khóa học không"
// đang viết riêng ở cả EnrollmentService và GradeService)
// Extract thành 1 service dùng chung trong apps/be/src/shared/
// Update cả 2 chỗ dùng, test cả 2 flow
```

### Thay đổi shape DTO dùng chung nhiều module

*   Nếu refactor làm đổi field trả về của response DTO đang được tầng khác/FE tiêu thụ → phải kiểm tra breaking change, cân nhắc thêm field mới song song thay vì xóa/đổi tên field cũ ngay, và thông báo rõ trong báo cáo.

---

## Báo cáo refactor

```
## Refactor: [mô tả]

Lý do: [tại sao cần refactor]
Files thay đổi: [danh sách]
Behavior thay đổi: KHÔNG (nếu có → đây không phải refactor)
Ảnh hưởng API contract (DTO): [Có/Không — nếu có, đã kiểm tra breaking change]

Kết quả: npm run test ✅ [N] passed — số test không giảm
```
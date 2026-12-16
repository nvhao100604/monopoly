# NestJS Backend Structure Convention

**Áp dụng cho:** `apps/monopoly_be`.
**Mục tiêu:** một engineer quen 1 repo phải đọc hiểu được repo khác trong vài phút, không phải học lại tư duy tổ chức mới.

Đây là **nguồn chuẩn duy nhất** cho cấu trúc thư mục/file NestJS — nếu `patterns.md`, `coding-standards.md`, `testing-policy.md` hay bất kỳ tài liệu nào khác mô tả khác với file này, sửa tài liệu đó cho khớp, không để tồn tại 2 nguồn mâu thuẫn (xem `.agent/rules/project.md` mục "Cấu trúc thư mục tài liệu & code dùng chung", điền thêm mục đó nếu project bạn cần).

---

## 1. Nguyên tắc cốt lõi

1. **`common/`** chỉ chứa NestJS building block dùng ≥2 module trong cùng service (guard, decorator, interceptor, filter, dto lỗi chung). Không nhét business logic, không nhét thứ chỉ 1 domain dùng.
2. **`shared/util/`** chỉ chứa pure function — không import gì từ `@nestjs/*`, không phụ thuộc request/response. Nếu 1 hàm cần `Reflector`, `ExecutionContext`, decorator... → nó thuộc `common/`, không thuộc `shared/util/`.
3. **Mỗi external system → 1 client folder riêng ở top-level** (`{system}-client/`), **trừ khi** client đó chỉ được gọi từ đúng 1 domain — lúc đó để trong domain luôn.
4. **Mọi thư mục test đặt tên `spec/`** (không dùng `__spec__/`), nằm cạnh (sibling) code nó test, không gom vào 1 chỗ tập trung — trừ `test/` ở root dành riêng cho e2e.
5. **1 feature = 1 module theo khuôn mẫu chuẩn** (mục 2), bất kể module đó lớn hay nhỏ.
6. **Module phình to → bổ dọc theo trách nhiệm**, không để phẳng hàng chục file (xem ngưỡng ở mục 3).

---

## 2. Khuôn mẫu chuẩn cho 1 feature module

```
modules/<feature>/
  dto/
    <feature>-request.dto.ts
    <feature>-response.dto.ts
  <feature>.validation.ts        # nếu có validate logic tách riêng khỏi dto
  <feature>.{system}-client.ts   # nếu module cần gọi service/system khác
  <feature>.service.ts           # business logic chính
  <feature>.controller.ts        # rest-controller / grpc-controller tuỳ giao thức — [điền lại tên nếu project có nhiều giao thức song song, xem ví dụ dưới]
  <feature>.module.ts
  spec/
    <feature>.service.spec.ts
    <feature>.{system}-client.spec.ts
    <feature>.controller.spec.ts # optional, theo testing-policy hiện có
```

Controller là REST/gRPC hay cả hai không quan trọng — quan trọng là **luôn tách khỏi service**, service không import Express/gRPC type.

Nếu module cần 1 "cửa ngõ" phụ (dev-only REST bên cạnh gRPC chính, hoặc facade tạm thời) → đặt ở top-level `dev-facade/<feature>.rest-controller.ts`, không nhét vào trong module gốc.

> [Nếu project có nhiều giao thức song song trong cùng 1 module (ví dụ vừa có gRPC controller chính vừa có REST dev-facade riêng) — chốt quy ước đặt tên tường minh giao thức ở đây (ví dụ `<feature>.grpc-controller.ts` thay vì `<feature>.controller.ts` chung chung) và ghi ngày quyết định, để không lẫn lộn về sau.]

---

## 3. Khi nào bổ dọc 1 module (rule, không phải cảm tính)

Bổ dọc thành sub-folder khi module rơi vào **1 trong các điều kiện** sau:

| Điều kiện | Hành động |
|---|---|
| > 6–7 file nghiệp vụ trong 1 module | Tách sub-folder theo trách nhiệm |
| Có nhiều biến thể xử lý cùng 1 luồng (ví dụ Path A/B/C) | Tách `paths/` hoặc `strategies/` riêng |
| Có guard/exception/filter chỉ phục vụ đúng domain này | Đặt trong `<domain>/guards/`, **không** đẩy lên `common/` dùng chung toàn app |
| Có tác vụ nền/cron riêng cho domain | Tách `monitoring/` hoặc `jobs/`, không nhét vào `<feature>.service.ts` chính |
| Có sub-domain nghiệp vụ rõ ràng | Tách thành sub-folder riêng, có `spec/` riêng |

Ngược lại — **không** bổ dọc chỉ vì "để gọn": nếu module có 3-4 file, giữ phẳng như khuôn mẫu mục 2, đừng tạo sub-folder rỗng cho tương lai chưa xảy ra.

---

## 4. Cấu trúc top-level chuẩn (mọi service)

```
src/
  app.controller.ts / app.module.ts / app.service.ts / main.ts
  spec/                       # test cho các file app.* / main / bootstrap util

  common/                     # NestJS building block dùng app-wide
    auth/                     # tách sub-folder khi ≥5 file cùng loại
      spec/
    guards/
      spec/
    decorators/
      spec/
    filters/
      spec/
    interceptors/
      spec/
    dto/                      # dto lỗi/response chung (vd ApiErrorDto)
    common.module.ts

  shared/
    util/                     # pure function, KHÔNG phụ thuộc @nestjs/*
      spec/

  <system>-client/            # 1 folder / 1 external system, dùng chung ≥2 module
    <system>-http.module.ts
    <system>.client.ts
    dto/
    spec/

  modules/
    <feature>/                # theo khuôn mẫu mục 2

  dev-facade/                 # optional — facade tạm/dev-only, tách khỏi module gốc
```

Quy tắc số lượng file cho `common/`: **< 5 file cùng loại → để phẳng trong `common/`**; **≥ 5 file → tách subfolder theo loại** (auth/, guards/, decorators/...).

---

## 5. Sai lệch thường gặp cần rà soát khi áp dụng convention này

| Sai lệch | Hành động |
|---|---|
| Thư mục test đặt tên `__spec__/` | Đổi thành `spec/` |
| Util không phụ thuộc `@nestjs/*` nhưng đang nằm trong `common/utils/` | Chuyển sang `shared/util/` |
| Domain/feature độc lập (có dto/service/controller riêng) nhưng đặt ngang hàng ở top-level thay vì trong `modules/` | Gom vào `modules/<feature>/` để nhất quán top-level structure |
| Guard/exception/filter chỉ phục vụ 1 domain nhưng bị đẩy lên `common/` dùng chung | Chuyển vào `<domain>/guards/` (hoặc filters/exceptions tương ứng) của chính domain đó |
| Client gọi hệ thống ngoài chỉ 1 domain dùng nhưng bị tách ra top-level `xxx-client/` | Nếu chỉ 1 domain dùng, để trong domain đó; chỉ tách top-level khi ≥2 module cùng gọi |
| Module > 6-7 file nghiệp vụ nhưng vẫn để phẳng | Bổ dọc theo trách nhiệm (xem mục 3) |
| `common/` có ≥5 file cùng loại (guard, decorator...) nhưng để phẳng | Tách subfolder theo loại |

---

## 6. Checklist review PR

- [ ] Test nằm trong `spec/`, không phải `__spec__/` hay nơi khác
- [ ] File trong `common/` có thật sự dùng ≥2 module không? Nếu chỉ 1 domain dùng → chuyển vào domain đó
- [ ] File trong `shared/util/` có import `@nestjs/*` không? Nếu có → sai chỗ, chuyển sang `common/`
- [ ] Module mới có đủ `dto/ · service.ts · controller.ts · module.ts · spec/` theo khuôn mẫu mục 2 không?
- [ ] Module đã > 6-7 file nghiệp vụ chưa? Nếu có → đã bổ dọc theo trách nhiệm chưa?
- [ ] Client gọi hệ thống ngoài có đặt đúng chỗ theo nguyên tắc mục 1.3 không (top-level nếu dùng chung, trong domain nếu riêng)?

---

## 7. Log audit/áp dụng thực tế (điền khi bắt đầu áp dụng cho project thật)

[Khi áp dụng convention này thật vào 1 codebase — ghi lại: ngày áp dụng, những sai lệch đã sửa, quyết định đặt tên/ngoại lệ nào đã chốt. Ví dụ: tách DTO request/response, chuyển pure util ra `shared/util/`, chuẩn hoá `spec/`... Mục này giúp session sau không hỏi lại "tại sao code lại tổ chức như vậy".]

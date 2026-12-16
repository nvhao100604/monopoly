# Testing Policy

Tài liệu này định nghĩa quy chuẩn viết test cho backend. Áp dụng song song với [coding-standards.md](coding-standards.md) và [security-policy.md](security-policy.md). **Không giả định transport/kiến trúc cụ thể** — thay `{feature}.service.ts`/tầng data access dưới đây bằng đúng tên lớp đã điền ở `coding-standards.md § 2`, và thay ví dụ gRPC/HTTP bằng transport thật của project.

---

## Bắt buộc test những gì

| Loại code | Phải test | Không bắt buộc |
|---|---|---|
| `{feature}.service.ts` (business logic/điều phối) | ✅ Unit test | |
| Tầng truy xuất dữ liệu (`{feature}.repository.ts` hoặc `{feature}.core-client.ts`) | ✅ Unit test (mock DB/HTTP) | |
| Auth check (đọc & validate token) | ✅ Unit test | |
| Global Exception Filter (map lỗi sang status/exception chuẩn) | ✅ Unit test | |
| Luồng end-to-end quan trọng (login, action chính, IDOR) | ✅ E2E test | |
| `{feature}.controller.ts` (routing thuần, không logic) | | ✅ Optional — đã được cover gián tiếp qua E2E |
| Validate input thủ công (`zod`) | | ✅ Optional nếu rule đơn giản, bắt buộc nếu rule custom phức tạp |

---

## Quy tắc riêng cho Monopoly: server-authoritative

Mọi socket event nhận từ client (`ROLL_DICE`, `BUY_PROPERTY`, `APPLY_CARD_EFFECT`, ...) phải được test với giả định **client có thể gửi giá trị bị thao túng** (ví dụ điểm xúc xắc tuỳ ý, số dư âm). Test phải xác nhận server luôn tự tính lại kết quả (dice roll, rent, balance) từ state phía server, không bao giờ tin trực tiếp payload client gửi lên — đối chiếu logic thật tại `.docs/logic/game-rules.md`. Đây là hạng mục test bắt buộc tương đương IDOR test ở kiến trúc REST thông thường.

## Cấu trúc test (chuẩn NestJS, đổi lại cho khớp framework project)

```
apps/be/
  src/
    modules/
      grade/
        grade.service.ts
        grade.service.spec.ts        ← unit test, đặt cạnh file nguồn
        grade.repository.ts (hoặc grade.core-client.ts)
        grade.repository.spec.ts
        grade.controller.ts
  test/
    grade.e2e-spec.ts                ← e2e test
    auth.e2e-spec.ts
    jest-e2e.json
```

*   Unit test đặt **cạnh file nguồn** (`*.spec.ts`), không gom vào thư mục `test/unit/` riêng — giúp dễ thấy file nào thiếu test.
*   E2E test đặt trong `test/` ở gốc backend, đặt tên `*.e2e-spec.ts`.

---

## Chuẩn viết unit test

```ts
// grade.service.spec.ts
describe('GradeService.mapToResponseDto', () => {
  let service: GradeService;
  let mockRepository: jest.Mocked<GradeRepository>;

  beforeEach(() => {
    mockRepository = { submitGrade: jest.fn() } as any;
    service = new GradeService(mockRepository);
  });

  it('trả về displayText "Đang chờ chấm điểm" khi status pending', () => {
    // Arrange
    const rawResult = { status: 'pending', finalScore: null };

    // Act
    const result = service.mapToResponseDto(rawResult);

    // Assert
    expect(result.displayText).toBe('Đang chờ chấm điểm');
    expect(result.finalScore).toBeNull();
  });
});
```

*   Tên test: `[method] — [điều kiện] — [kết quả mong đợi]`, viết nhất quán theo `describe`/`it` gốc.
*   Dùng `beforeEach` để khởi tạo lại mock, tránh test case này ảnh hưởng test case khác (test phải độc lập, chạy thứ tự nào cũng ra cùng kết quả).

---

## Test phải cover những case này

### `{feature}.service.ts`
- [ ] Transform đúng dữ liệu sang DTO trả về (happy path).
- [ ] Xử lý đúng khi dữ liệu nguồn có field null/thiếu (không crash, có giá trị mặc định hợp lý).
- [ ] Nếu kiến trúc có tầng khác sở hữu business logic (Core) — test xác nhận service **chỉ forward/map**, không có nhánh logic tính toán tự chế (nếu phát hiện logic tính toán trong service khi đáng lẽ nó không nên có, đó là dấu hiệu vi phạm ranh giới BFF/Core — xem [coding-standards.md § 6](coding-standards.md)).

### Tầng truy xuất dữ liệu (`{feature}.repository.ts`/`{feature}.core-client.ts`)
- [ ] Nếu gọi HTTP sang service khác: forward đúng token nguyên vẹn vào header (mock HTTP client, assert header gửi đi khớp token gốc — xem [security-policy.md § 2](security-policy.md)).
- [ ] Timeout/lỗi mạng/lỗi DB → ném exception chuẩn của project (`RpcException`/`HttpException`/tương đương), không để lỗi thô của driver/axios lọt ra ngoài.
- [ ] Nếu gọi service khác trả `403`/`404` → client map sang đúng status tương ứng lên trên, không tự nuốt thành thành công.

### Auth check
- [ ] Token hợp lệ → cho qua.
- [ ] Token hết hạn/sai chữ ký → chặn, ném exception unauthenticated đúng chuẩn transport.
- [ ] Thiếu token/header/metadata → chặn tương tự.

### E2E — IDOR (bắt buộc, xem [security-policy.md § 6](security-policy.md))
- [ ] Giả lập truy cập resource của user khác qua `:id` → xác nhận backend chặn đúng, map đúng status trả về client, không trả nhầm thành công hoặc response rỗng.

### E2E — luồng nghiệp vụ chính
- [ ] Login → nhận access token + refresh token đúng cấu trúc.
- [ ] Action nhạy cảm có idempotency key (enroll có phí, thanh toán...) → gọi lại với cùng giá trị không tạo bản ghi trùng.
- [ ] Action chính (submit, tạo resource...) → response trả đúng trạng thái.

---

## Quy tắc mock

*   Nếu backend tự chạm DB: mock ORM/Repository layer (không connect DB thật trong unit test).
*   Nếu backend gọi HTTP sang service khác (kiểu BFF): mock HTTP client, không gọi service thật.

```ts
// ✅ Mock HTTP client để test repository/core-client mà không gọi service thật
describe('GradeRepository', () => {
  let client: GradeRepository;
  let httpService: jest.Mocked<HttpService>;

  beforeEach(() => {
    httpService = { axiosRef: { post: jest.fn() } } as any;
    client = new GradeRepository(httpService);
  });

  it('forward đúng Authorization header', async () => {
    (httpService.axiosRef.post as jest.Mock).mockResolvedValue({ data: { id: '1' } });

    await client.submitGrade('Bearer abc123', dto);

    expect(httpService.axiosRef.post).toHaveBeenCalledWith(
      expect.any(String),
      dto,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer abc123' }),
      }),
    );
  });
});
```

*   Với E2E test cần giả lập nhiều endpoint của 1 service ngoài, dùng `nock` hoặc `msw` để mock HTTP server giả, không dựng service thật (repo khác) trong CI.
*   **Nếu transport chính là gRPC**: E2E test dùng gRPC test client thật (`@grpc/grpc-js` tạo client trỏ vào server test khởi động tạm trong Jest), **không dùng `supertest`** (chỉ hiểu HTTP REST) — gọi RPC method y như client thật sẽ gọi, kiểm tra cả response message lẫn gRPC status khi lỗi. Nếu transport chính là REST, dùng `supertest` bình thường.
*   Không mock quá sâu khiến test không còn ý nghĩa — chỉ mock lời gọi ra ngoài (DB, service khác, provider thứ ba), không mock chính class đang test.

---

## Lệnh chạy test & Lưu log (Bắt buộc với AI Agent)

```bash
# Chạy tất cả unit test và lưu kết quả vào folder test/
cd apps/monopoly_be && pnpm run test > test/unit-test-results.log 2>&1

# Unit test 1 file cụ thể và lưu log vào test/
cd apps/monopoly_be && pnpm run test -- grade.service.spec.ts > test/unit-test-results.log 2>&1

# E2E test
cd apps/monopoly_be && pnpm run test:e2e

# Với coverage
cd apps/monopoly_be && pnpm run test:cov
```

> **Quy định bắt buộc đối với AI Agent khi hoàn thành code:**
> 1. **Auto test lại**: Ngay khi hoàn thành viết hoặc sửa bất kỳ file code/spec nào, Agent **phải tự động chạy lại unit test**.
> 2. **Lưu log vào `test/`**: Output/kết quả chạy test **bắt buộc phải được lưu vào thư mục `test/`** (ví dụ: `test/unit-test-results.log` hoặc `test/reports/unit-test.log`).
> 3. **Kiểm tra trước khi báo Done**: Agent tuyệt đối không báo hoàn thành công việc nếu chưa chạy test thành công và chưa tạo/cập nhật file log kết quả trong thư mục `test/`.

---

## Ngưỡng coverage tối thiểu

| Layer | Coverage tối thiểu |
|---|---|
| `{feature}.service.ts` | 85% |
| Tầng truy xuất dữ liệu (`{feature}.repository.ts`/`{feature}.core-client.ts`) | 90% (là điểm chuyển giao dữ liệu/quyền quan trọng nhất) |
| Guard/Filter dùng chung | 90% |
| Controller | Không bắt buộc (đã cover gián tiếp qua E2E) |

Nếu coverage tầng data access hoặc service dưới ngưỡng → không được merge.

---

## Những điều KHÔNG được làm khi viết test

*   ❌ Gọi DB/service ngoài thật (network call thật) trong unit test — luôn mock.
*   ❌ Viết E2E test dựng service ngoài (repo khác) thật trong CI — dùng `nock`/`msw` giả lập.
*   ❌ Bỏ qua test case IDOR ở E2E vì "đã test ở tầng khác rồi" — backend vẫn phải test riêng phần forward status đúng của chính nó (xem [security-policy.md § 6](security-policy.md)).
*   ❌ Viết test chỉ để đạt coverage (test rỗng, không có assertion ý nghĩa).
*   ❌ Báo hoàn thành (Done) khi chưa auto-run unit test và chưa xuất log chạy test vào thư mục `test/`.

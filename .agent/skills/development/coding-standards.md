# Quy ước Code & Tiêu chuẩn Lập trình

Tài liệu này tổng hợp quy chuẩn đặt tên, cấu trúc code, DTO, error handling, và tiêu chuẩn bảo mật cơ bản. **Không giả định trước 1 kiến trúc cụ thể** (không mặc định Gateway/BFF/Core, không mặc định gRPC hay REST, không mặc định có/không có DB) — điền lại mục 2 cho khớp kiến trúc thật của project bạn trước khi dùng các mục còn lại, vì chúng tham chiếu ngược lại các khái niệm đã điền ở đó (`{feature}.controller.ts`, `{feature}.service.ts`, tầng data access...).

Áp dụng song song với [security-policy.md](security-policy.md).

---

## 1. Quy tắc đặt tên (Naming Conventions)

| Loại | Quy ước | Ví dụ (ĐÚNG) | Ví dụ (SAI) |
| :--- | :--- | :--- | :--- |
| **Thư mục (Folders)** | `kebab-case` | `enrollment/`, `student-profile/` | `Enrollment/`, `studentProfile/` |
| **File** | `kebab-case` + suffix loại file | `enrollment.service.ts`, `create-enrollment.dto.ts` | `EnrollmentService.ts`, `createEnrollmentDto.ts` |
| **Class / Interface / Enum** | `PascalCase`, không tiền tố `I` cho interface | `EnrollmentService`, `CreateEnrollmentDto`, `SubmissionStatus` | `enrollmentService`, `IEnrollment` |
| **Biến / Hàm / Tham số** | `camelCase` | `studentId`, `calculateFinalGrade()`, `isSubmitted` | `student_id`, `CalculateFinalGrade` |
| **Hằng số (Constants)** | `UPPER_SNAKE_CASE` | `const MAX_LOGIN_ATTEMPTS = 5;` | `const maxLoginAttempts = 5;` |
| **Private Members** | Dùng từ khóa `private`/`protected` của ngôn ngữ, không dùng `_` prefix | `private readonly submissionRepo` | `private _submissionRepo` |
| **File suffix chuẩn** | theo vai trò, ví dụ `.controller.ts`, `.service.ts`, `.module.ts`, `.dto.ts`, `.entity.ts`, `.repository.ts`, `.guard.ts`, `.spec.ts` (đổi lại cho khớp framework/ngôn ngữ project) | `grade.controller.ts`, `grade.service.spec.ts` | `gradeController.ts` |

---

## 2. Kiến trúc & phân lớp (đã điền cho Monopoly)

```
apps/monopoly_be/src/
  auth/                       → JWT auth module
  game/
    constants/                → dữ liệu cấu hình tĩnh (board.constant.ts)
    engine/                   → core logic engine (game-engine.service.ts)
    services/                 → RoomService, TurnService, PropertyService, ActionService
    game.gateway.ts           → routing/delegation cho WebSocket, emit data, KHÔNG chứa business logic
  prisma/                     → khởi tạo & quản lý kết nối DB
```

Trả lời các câu hỏi kiến trúc (đã chốt, agent dựa vào đây khi code, không tự đoán):

- **Transport FE↔BE**: REST (Nest platform-express, cho các tác vụ quản lý như auth/lịch sử) + Socket.io (cho toàn bộ gameplay real-time: tung xúc xắc, di chuyển, mua bán, vào tù...).
- **BE có tự chạm DB không**: Có — NestJS gọi thẳng Prisma → PostgreSQL, không có tầng Gateway/BFF/Core riêng biệt (chỉ 1 tầng backend).
- **Nhiều tầng backend**: Không áp dụng — chỉ 1 tầng BE duy nhất.

Các mục 3-11 dưới đây thay `{feature}.controller.ts`/`{feature}.service.ts`/tầng data access bằng: Controller (REST, ví dụ `auth.controller.ts`) hoặc Gateway (Socket.io, `game.gateway.ts`) → `{feature}.service.ts` → Prisma trực tiếp (không có Repository layer riêng, Prisma Client đóng vai trò đó, inject qua `PrismaService`).

---

## 3. Cấu trúc file & Import tiêu chuẩn

```ts
// 1. Built-in modules của ngôn ngữ/runtime
import { randomUUID } from 'crypto';

// 2. Thư viện framework
import { Injectable, NotFoundException } from '@nestjs/common';

// 3. Thư viện bên thứ ba
import { z } from 'zod';

// 4. Type/contract dùng chung (generated từ .proto/OpenAPI, hoặc type thủ công) — nhóm riêng, dễ nhận biết đây là contract
import { SubmitGradeRequest, SubmitGradeResponse } from '@app/contracts/grade';

// 5. Import nội bộ dự án (alias hoặc relative path)
import { EnrollmentResponseDto } from './dto/enrollment-response.dto';
import { AuthorizeGuard } from '@app/auth/guards/authorize.guard';
```

*   Nếu contract (nhóm 4) được generate tự động (từ `.proto`, OpenAPI spec...) thì **không bao giờ tự sửa tay** — mọi thay đổi phải đi qua sửa file nguồn rồi generate lại.

---

## 4. Tiêu chuẩn viết DTO & tầng truy xuất dữ liệu

Tuỳ kiến trúc đã điền ở mục 2: nếu BE tự chạm DB, tầng truy xuất dữ liệu là **Repository/Entity**; nếu BE chỉ gọi API của service khác (kiểu BFF), tầng đó là **API Client** (thay thế vai trò Repository). Nguyên tắc chung áp dụng cho cả 2 trường hợp:

```ts
// {feature}.validation.ts — validate input tại boundary, dùng zod/class-validator/tương đương
import { z } from 'zod';

export const submitGradeSchema = z.object({
  submissionId: z.string().uuid(),
  score: z.number().min(0).max(10),
});
```

*   Validate **bắt buộc** ngay tại controller/boundary cho mọi input nhận từ client, kể cả khi dữ liệu sẽ được forward tiếp sang 1 service khác — không tin dữ liệu chỉ vì nó "đúng type" theo schema (đúng type không có nghĩa là đúng nghiệp vụ, ví dụ `score` âm vẫn hợp lệ về type nhưng sai nghiệp vụ).
*   **Tầng truy xuất dữ liệu không tự chứa business logic**: Repository chỉ query/lưu, API Client chỉ gọi HTTP và trả nguyên response (hoặc map sang shape khác) — không tính toán/quyết định trạng thái tại tầng này.
*   Nếu có forward token/credential khi gọi ra service khác — **luôn forward nguyên vẹn**, không tự parse/giải mã rồi tạo header tin cậy riêng — xem [security-policy.md § 2](security-policy.md).

### Quy ước đặt tên DTO theo hướng dữ liệu (nếu BE có gọi ra 1 service khác)

| Hướng dữ liệu | Tên gợi ý | Ghi chú |
|---|---|---|
| Đọc response từ service khác (inbound) | `{ServiceName}{Feature}Dto` (ví dụ `CoreSubmissionDto`) | Đây là response **của service đó**, không phải của BE hiện tại — không dùng suffix `Response` cho loại này. |
| Trả về client (outbound) | `{Method}ResponseDto` (ví dụ `SubmitGradeResponseDto`) | Phải khớp chính xác field với contract đã định nghĩa (`.proto`/OpenAPI) — field lệch giữa 2 bên coi như bug. |
| Nhận từ client (inbound) | *(chưa chốt — quyết định trong lúc implement)* | Có thể dùng thẳng type generate từ contract, hoặc thêm `{Method}RequestDto` riêng nếu cần validate tay. Khi quyết định, cập nhật lại dòng này cho nhất quán toàn bộ codebase. |

### Quy tắc đồng bộ DTO khi có nhiều điểm khai báo cùng 1 dữ liệu

Nếu kiến trúc project khiến 1 DTO phải khai báo lặp ở nhiều vị trí (ví dụ: DTO nhận response thô từ service khác, DTO trả cho client, DTO cho tài liệu API) — khi tạo mới/đổi field, **bắt buộc cập nhật đồng bộ ở tất cả vị trí liên quan**. Liệt kê các vị trí thật của project bạn tại đây, ví dụ:

1. `modules/<feature>/dto/{external}-*.dto.ts` — hứng response thô từ service ngoài.
2. `modules/<feature>/dto/*-response.dto.ts` — khai báo dữ liệu trả về cho client.
3. `<feature>/dto/*.dto.ts` — gắn decorator cho tài liệu API (Swagger/OpenAPI).

### Quy tắc ghi chú DTO vào tài liệu

Mỗi khi code một DTO mới, hoặc một DTO cần dữ liệu từ 1 service khác, **note lại vào docs ngay lúc implement**, không để trôi qua rồi quên:

1. **DTO mới** (bất kể inbound/outbound) → thêm mục vào `.docs/api-specs/DTO_SCHEMA.md` (tên DTO, bảng field-level, mô tả ngắn) — nếu domain đó chưa có phần trong `API_CATALOG.md`, bổ sung luôn dòng endpoint liên quan. (Xem `.docs/README.md` để khởi tạo các file này.)
2. **DTO cần service khác cung cấp dữ liệu tương ứng** → kiểm tra endpoint đó đã có trong `.docs/api-specs/CORE_MAPPING.md` (hoặc tên tương đương) chưa — nếu chưa có thật, ghi rõ "❌ Chưa có" để tránh tình trạng gọi vào endpoint không tồn tại mà không ai ghi nhận.
3. Không note vào `.agent/memory/` thay cho `.docs/` — `.docs/` là nguồn tài liệu tham chiếu lâu dài cho DTO/API, còn `.agent/memory/global.md` chỉ tóm tắt bức tranh tiến độ tổng thể (xem `project.md`).

---

## 5. Tiêu chuẩn viết Controller

*   **Không chứa business logic:** Handler chỉ nhận request đã validate, gọi service, trả response đúng shape đã định nghĩa. Không tính toán, không tự gọi ra service/DB khác trực tiếp (luôn qua service layer).
*   **Đọc token/credential đúng nguồn theo transport đang dùng** (header HTTP, metadata gRPC...) — vẫn phải kiểm tra tồn tại trước khi xử lý tiếp.
*   Method dài quá 20 dòng → tách helper trong service, không xử lý logic phức tạp trong handler.
*   Nếu dùng gRPC: thiết kế RPC method/message/status code/phân trang/versioning theo [rpc-design-policy.md](rpc-design-policy.md) (chỉ áp dụng khi có dùng gRPC). Nếu dùng REST: theo [api-design-policy.md](api-design-policy.md).

```ts
@Controller()
export class SubmissionController {
  constructor(private readonly submissionService: SubmissionService) {}

  async create(request: CreateSubmissionRequest, authToken: string) {
    if (!authToken) throw new UnauthorizedException();

    const validated = createSubmissionSchema.parse(request); // validate thủ công, xem mục 4
    return this.submissionService.createForStudent(authToken, validated);
  }
}
```

---

## 6. Tiêu chuẩn viết Service (Provider)

*   **Single Responsibility:** Mỗi Service chỉ quản lý một domain liên quan mật thiết (ví dụ `GradeService` không xử lý luôn logic enrollment).
*   **Delegate truy xuất dữ liệu:** Service không tự gọi HTTP client/query DB trực tiếp — luôn ủy thác qua Repository/API Client riêng, để dễ mock khi test và dễ đổi implementation tập trung.
*   **Nếu business logic thật sự nằm ở 1 service khác** (kiến trúc BFF gọi ra Core): Service ở tầng hiện tại chỉ transform/tổng hợp dữ liệu hiển thị, không tính lại (tránh lệch kết quả giữa 2 tầng).
*   **Forward credential nguyên vẹn, không tự cấp quyền:** nếu tầng hiện tại không phải nơi quyết định cuối cùng ai được truy cập gì, không tự quyết định thay — chỉ forward đúng thông tin xác thực của chính request, không cho phép client tự truyền `userId` khác trong body để mạo danh — xem [security-policy.md § 1](security-policy.md).

```ts
@Injectable()
export class GradeService {
  constructor(private readonly gradeRepository: GradeRepository) {}

  async submitGrade(
    authToken: string,
    teacherId: string,
    dto: SubmitGradeDto,
  ): Promise<GradeResponseDto> {
    // Không tự authorize thay tầng chịu trách nhiệm chính (DB constraint / service khác / policy layer).
    const result = await this.gradeRepository.submitGrade(authToken, dto);

    return {
      submissionId: result.submissionId,
      finalScore: result.finalScore,
      status: result.status,
    };
  }
}
```

---

## 7. Quy tắc viết Clean Code & Tránh phản mẫu (Anti-Patterns)

*   **Không dùng Magic Numbers:** Thay `if (score < 5)` bằng `if (score < MIN_PASSING_SCORE)`.
*   **Comment đúng cách:** Không mô tả lại code đang làm gì. Chỉ giải thích **TẠI SAO** xử lý đặc biệt.
*   **Tránh Nested Ternary:** Không quá 2 cấp lồng nhau, tách hàm helper.

```ts
// ❌ SAI
const status = score >= 8 ? 'excellent' : score >= 5 ? 'pass' : 'fail';

// ✅ ĐÚNG
function getGradeStatus(score: number): GradeStatus {
  if (score >= EXCELLENT_THRESHOLD) return 'excellent';
  if (score >= MIN_PASSING_SCORE) return 'pass';
  return 'fail';
}
```

---

## 8. Quy chuẩn Git & Commit (Conventional Commits)

*   `feat:` Thêm tính năng mới (ví dụ: `feat: add grade submission endpoint`).
*   `fix:` Sửa lỗi.
*   `chore:` Cấu hình dự án, CI/CD, dependencies.
*   `docs:` Thay đổi tài liệu.
*   `test:` Thêm/sửa test.
*   `refactor:` Tái cấu trúc, không đổi hành vi.

---

## 9. Tiêu chuẩn Linting & Formatting

*   Mọi file phải tuân thủ config lint của project (`eslint.config.js`/tương đương) + rule cấm `console.log` để enforce [logging-policy.md](logging-policy.md).
*   **Bắt buộc chạy format trước commit**, khuyến nghị cấu hình `husky` + `lint-staged` để tự động chạy khi commit.

---

## 10. Xử lý lỗi (Error Handling)

*   Mọi thao tác gọi ra ngoài (HTTP sang service khác, query DB) phải bọc `try-catch` — vì có thể timeout/lỗi mạng/lỗi DB bất cứ lúc nào.
*   Không nuốt lỗi (empty catch block). Phải log chi tiết qua Logger (xem [logging-policy.md](logging-policy.md)).
*   **Ném đúng loại exception theo transport đang dùng:** REST → `HttpException` kèm status code chuẩn (xem [api-design-policy.md](api-design-policy.md)); gRPC → `RpcException` kèm gRPC status code (xem [rpc-design-policy.md § 3](rpc-design-policy.md)) — không lẫn 2 loại, vì exception sai loại sẽ không serialize đúng cho client.

```ts
try {
  return await this.gradeRepository.submitGrade(authToken, dto);
} catch (error) {
  this.logger.error('GradeRepository: submitGrade failed', error);
  throw new ServiceUnavailableException('Không thể kết nối tới hệ thống chấm điểm, vui lòng thử lại.');
}
```

---

## 11. Tiêu chuẩn bảo mật (Security)

Chi tiết đầy đủ về JWT, IDOR, injection, XSS, CSRF, file upload xem tại **[security-policy.md](security-policy.md)** — tài liệu bắt buộc đọc song song với coding-standards khi viết logic xử lý dữ liệu người dùng.

*   Không hardcode secret/API key — dùng biến môi trường (`.env`, không commit) + secret manager khi lên production.
*   **Đồng bộ `.env.example` bắt buộc:** Mọi biến môi trường được thêm vào hoặc chỉnh sửa trong `.env` hay `.env.local` bắt buộc phải được khai báo đồng thời vào file `.env.example` (kèm mô tả ngắn gọn và giá trị mẫu an toàn/rỗng).
*   Nếu authorization được quyết định bởi 1 tầng/service khác (không phải tầng hiện tại) — tầng hiện tại không tự ý implement lại logic phân quyền, chỉ forward đúng credential và không cho client tự truyền `userId`/role qua request để mạo danh.

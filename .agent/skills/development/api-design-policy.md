# API Design Policy (REST)

Tài liệu này định nghĩa quy chuẩn thiết kế REST API (TypeScript/NestJS, không giả định kiến trúc cụ thể — áp dụng cho backend đơn tầng lẫn có nhiều tầng như Gateway/BFF/Core). Áp dụng song song với [coding-standards.md](coding-standards.md) và [security-policy.md](security-policy.md). Mọi endpoint mới trước khi implement phải được thiết kế theo tài liệu này, tham chiếu ở Bước 3 của [feature-policy.md](feature-policy.md). Chỉ dùng file này nếu project dùng REST cho giao tiếp FE↔BE — nếu dùng gRPC, xem [rpc-design-policy.md](rpc-design-policy.md) thay thế.

---

## Nguyên tắc số 1: Resource là danh từ, hành động dùng HTTP method

> API biểu diễn **tài nguyên (resource)**, không biểu diễn hành động. `POST /api/submissions/grade` là sai; `POST /api/submissions/{id}/grades` với method `POST` thể hiện đúng hành động "tạo một điểm cho bài nộp" là đúng. Nếu thấy tên endpoint là động từ (`createX`, `getXById`, `deleteX`) — đó là dấu hiệu thiết kế sai ngay từ đầu, dừng lại và thiết kế lại.

---

## 1. Thiết kế resource & URL

### Danh từ số nhiều, không lồng quá 2 cấp

```
✅ ĐÚNG
GET    /api/v1/courses                     — Danh sách khóa học
POST   /api/v1/courses                     — Tạo khóa học
GET    /api/v1/courses/{id}                — Chi tiết khóa học
PATCH  /api/v1/courses/{id}                — Cập nhật một phần
DELETE /api/v1/courses/{id}                — Xóa khóa học

GET    /api/v1/courses/{id}/enrollments    — DS học viên của khóa học (nested nông, 1 cấp)
POST   /api/v1/enrollments/{id}/submissions — Nộp bài cho một enrollment

❌ SAI
POST   /api/v1/createCourse
POST   /api/v1/courses/{id}/students/{studentId}/assignments/{assignmentId}/submissions/{submissionId}/grade
       (lồng quá sâu — tách thành resource độc lập: /api/v1/submissions/{id}/grades)
```

### Quy tắc chọn quan hệ nested vs resource độc lập

*   Nested tối đa **1 cấp** để thể hiện quan hệ sở hữu rõ ràng (`/courses/{id}/enrollments`).
*   Khi cần thao tác trực tiếp lên chính resource con (sửa/xóa/chấm điểm), dùng resource độc lập ở gốc (`/submissions/{id}`, `/grades/{id}`), không chui qua toàn bộ đường dẫn cha.

---

## 2. HTTP method & Status code

| Method | Dùng khi | Status thành công |
|---|---|---|
| `GET` | Đọc dữ liệu, an toàn, idempotent | 200 |
| `POST` | Tạo mới resource | 201 (kèm header `Location`) |
| `PUT` | Thay thế toàn bộ resource | 200 |
| `PATCH` | Cập nhật một phần | 200 |
| `DELETE` | Xóa resource | 204 |

| Status | Dùng khi |
|---|---|
| 400 | Request sai định dạng |
| 401 | Chưa xác thực (thiếu/sai JWT) |
| 403 | Đã xác thực nhưng không có quyền — bao gồm mọi trường hợp IDOR bị chặn, xem [security-policy.md § 6](security-policy.md) |
| 404 | Resource không tồn tại |
| 409 | Xung đột trạng thái (ví dụ: enroll khóa học đã đầy, nộp bài đã quá hạn) |
| 422 | Lỗi validate dữ liệu |
| 429 | Vượt rate limit |
| 500 | Lỗi server |

**Lưu ý IDOR:** khi học viên A cố truy cập resource của học viên B, trả về `403 Forbidden` (hoặc `404` nếu muốn ẩn luôn sự tồn tại của resource — quyết định nhất quán theo từng loại resource), **không bao giờ** trả `200` kèm dữ liệu.

---

## 3. Chuẩn NestJS Controller

```ts
@Controller({ path: 'courses', version: '1' })
export class CourseController {
  constructor(private readonly courseService: CourseService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@Query() query: ListCoursesQueryDto): Promise<PaginatedResponseDto<CourseDto>> {
    return this.courseService.list(query);
  }

  @Post()
  @UseGuards(JwtAuthGuard, AuthorizeGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateCourseDto): Promise<CourseDto> {
    return this.courseService.create(dto);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getById(@Param('id', ParseUUIDPipe) id: string): Promise<CourseDto> {
    return this.courseService.getById(id);
  }
}
```

*   Versioning dùng `VersioningType.URI` của NestJS (`/api/v1/...`) — khai báo tập trung 1 nơi (Gateway nếu có, hoặc middleware gốc của app), không rải rác version string thủ công ở từng controller.
*   `ParseUUIDPipe`/`ParseIntPipe` bắt buộc cho path param dạng ID — chặn luôn input rác trước khi vào service.

---

## 4. Phân trang & lọc dữ liệu (Pagination & Filtering)

Dùng **offset-based pagination** làm chuẩn (đơn giản, đủ dùng cho danh sách khóa học/học viên/bài nộp). Chỉ cân nhắc cursor-based nếu có bảng dữ liệu cực lớn và cần infinite-scroll (ví dụ: nhật ký hoạt động).

```ts
export class ListCoursesQueryDto {
  @IsInt() @Min(1) @Type(() => Number)
  page: number = 1;

  @IsInt() @Min(1) @Max(100) @Type(() => Number)
  pageSize: number = 20;

  @IsOptional() @IsEnum(CourseStatus)
  status?: CourseStatus;

  @IsOptional() @IsString()
  search?: string;
}

export class PaginatedResponseDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}
```

*   **Mọi endpoint trả danh sách bắt buộc phân trang** — không có ngoại lệ "danh sách ngắn nên khỏi phân trang", vì dữ liệu LMS (học viên, bài nộp) tăng theo thời gian.
*   `pageSize` mặc định 20, tối đa 100 — chặn ở DTO bằng `@Max(100)`, không tin client gửi số tùy ý.

---

## 5. Xử lý lỗi (Error Response Format)

Toàn hệ thống dùng **một format lỗi duy nhất**, áp dụng qua Global Exception Filter — nếu có nhiều tầng backend (BFF/Core), tầng nhận request từ FE forward nguyên trạng lỗi này, không transform lại.

```ts
// Chuẩn response lỗi
{
  "error": "ValidationError",
  "message": "Request validation failed",
  "details": [
    { "field": "email", "message": "Email không hợp lệ" }
  ],
  "timestamp": "2026-07-17T10:00:00Z",
  "path": "/api/v1/enrollments"
}
```

```ts
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Không leak stack trace ra response production — xem coding-standards.md § 10
    this.logger.error(exception);

    response.status(status).json({
      error: exception instanceof HttpException ? exception.name : 'InternalServerError',
      message: exception instanceof HttpException ? exception.message : 'Đã có lỗi xảy ra',
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
```

---

## 6. Versioning

*   Dùng **URL versioning** (`/api/v1/...`) — dễ route, dễ test, dễ nhìn bằng mắt khi debug. Không dùng header versioning cho hệ thống nội bộ vì khó trace khi đọc log.
*   Khi có breaking change (đổi shape response đang được FE dùng) → tăng version mới (`/api/v2/...`), giữ `v1` chạy song song kèm ghi chú deprecation, không sửa thẳng `v1`.
*   Trường sắp bỏ đánh dấu deprecated trong OpenAPI doc kèm ghi chú "sẽ xóa ở version nào", không xóa đột ngột.

---

## 7. Rate Limiting

Áp dụng tập trung ở tầng nhận request đầu tiên (Gateway nếu có, hoặc thẳng ở BE nếu chỉ có 1 tầng), không rải rác ở nhiều nơi (đã nêu ở [security-policy.md](security-policy.md)). Với NestJS, dùng `@nestjs/throttler`:

```ts
@Throttle({ default: { limit: 5, ttl: 60_000 } }) // 5 request/phút cho endpoint nhạy cảm
@Post('login')
async login(@Body() dto: LoginDto) { ... }
```

*   Endpoint đăng nhập, đăng ký, nộp bài, cần giới hạn chặt hơn endpoint đọc dữ liệu thông thường.
*   Trả header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, và `Retry-After` khi bị `429`.

---

## 8. Idempotency cho thao tác nhạy cảm

LMS có các action mà việc gọi trùng lặp (do FE retry, mất mạng) gây hậu quả thật: **enroll khóa học có phí, nộp bài, thanh toán**.

```ts
@Post('enrollments')
async enroll(
  @Headers('idempotency-key') idempotencyKey: string,
  @Body() dto: CreateEnrollmentDto,
) {
  const cached = await this.idempotencyStore.get(idempotencyKey);
  if (cached) return cached; // trả lại kết quả cũ, không tạo enrollment lần 2

  const result = await this.enrollmentService.enroll(dto);
  await this.idempotencyStore.set(idempotencyKey, result);
  return result;
}
```

*   Bắt buộc có `Idempotency-Key` cho: tạo enrollment có thanh toán, nộp bài, cấp chứng chỉ.
*   Không bắt buộc cho GET/PATCH thông thường (đã idempotent tự nhiên theo semantics HTTP).

---

## 9. Bulk Operations

Giảng viên cần thao tác hàng loạt (chấm điểm cả lớp, mời hàng loạt học viên) — thiết kế endpoint batch riêng, không để FE gọi loop N lần API đơn lẻ.

```ts
POST /api/v1/grades/batch
{
  "items": [
    { "submissionId": "sub-1", "score": 8 },
    { "submissionId": "sub-2", "score": 9.5 }
  ]
}

// Response — trả kết quả từng item, không fail toàn bộ vì 1 item lỗi
{
  "results": [
    { "submissionId": "sub-1", "status": "success" },
    { "submissionId": "sub-2", "status": "failed", "error": "Điểm vượt thang điểm cho phép" }
  ]
}
```

---

## 10. Field selection & tránh over-fetching

Với REST thuần (không GraphQL): nếu có nhiều tầng backend (BFF gọi Core), tầng BFF chịu trách nhiệm lọc/rút gọn field cho từng use case FE, Core luôn trả full DTO chuẩn — không để Core biết về nhu cầu hiển thị riêng của từng client (đúng tinh thần SRP — xem [solid-principles-policy.md](solid-principles-policy.md)). Nếu chỉ có 1 tầng BE, xử lý việc rút gọn field ngay ở service trước khi trả response.

---

## 11. Caching

```
Cache-Control: public, max-age=300     — với dữ liệu ít đổi (danh sách khóa học công khai)
Cache-Control: no-store                — với dữ liệu cá nhân (điểm số, hồ sơ học viên)
ETag: "..."                            — cho phép client gửi If-None-Match, trả 304 khi không đổi
```

*   Tuyệt đối không cache response chứa dữ liệu cá nhân ở tầng dùng chung nhiều user (CDN/Gateway nếu có).

---

## 12. Tài liệu hóa API (OpenAPI/Swagger)

*   Bắt buộc dùng `@nestjs/swagger` decorator (`@ApiTags`, `@ApiOperation`, `@ApiResponse`) cho mọi controller — sinh doc tự động tại `/api/docs`, không viết doc tay tách rời code (dễ lệch pha).
*   Field deprecated đánh dấu bằng `@ApiProperty({ deprecated: true, description: '...' })`.

---

## 13. Health check

```ts
@Get('health')
healthCheck() {
  return { status: 'ok', timestamp: new Date().toISOString() };
}

@Get('health/detailed')
async detailedHealth() {
  return {
    status: 'ok',
    checks: {
      database: await this.checkDatabase(),
      redis: await this.checkRedis(),
    },
  };
}
```

Endpoint `/health` public (phục vụ load balancer), `/health/detailed` giới hạn nội bộ (không public ra ngoài nếu có Gateway/reverse proxy).

---

## Checklist trước khi implement endpoint mới

```
[ ] Resource là danh từ số nhiều, không lồng quá 2 cấp?
[ ] HTTP method đúng semantics (GET an toàn, PUT/DELETE idempotent)?
[ ] Danh sách trả về có phân trang (page/pageSize giới hạn max 100)?
[ ] Error response theo đúng format chuẩn toàn hệ thống?
[ ] Có version (/api/v1/...) chưa?
[ ] Endpoint nhạy cảm (login, enroll, submit) có rate limit + idempotency key chưa?
[ ] Endpoint có :id có Guard authorize chống IDOR chưa? (xem security-policy.md)
[ ] Có @nestjs/swagger decorator đầy đủ chưa?
[ ] Response chứa dữ liệu cá nhân có set Cache-Control: no-store chưa?
```

---

## Những điều tuyệt đối không được làm

*   ❌ Đặt tên endpoint dạng động từ (`/createCourse`, `/getUserById`).
*   ❌ Trả danh sách không phân trang, hoặc không giới hạn `pageSize` tối đa.
*   ❌ Dùng `GET` để thực hiện thao tác có side-effect (đổi dữ liệu).
*   ❌ Trả `200 OK` cho request bị từ chối quyền truy cập (IDOR) — phải trả `403`/`404`.
*   ❌ Đổi shape response ở version đang chạy (`v1`) mà không tăng version mới.
*   ❌ Thiết kế endpoint bulk mà fail toàn bộ batch chỉ vì 1 item lỗi.
*   ❌ Cache response chứa dữ liệu cá nhân (điểm số, hồ sơ) ở tầng dùng chung nhiều người.

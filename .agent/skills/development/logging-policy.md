# Logging Policy

## Dùng Logger chuẩn hóa, không dùng console.log

```ts
// ❌ Cấm
console.log('grade updated:', grade);
console.error(err);

// ✅ Dùng
import { Logger } from '@nestjs/common';

private readonly logger = new Logger(GradeService.name);
this.logger.debug(`pickGrade called, courseId=${courseId}`);
```

Với hệ thống nhiều service (ví dụ Gateway/BFF/Core, hoặc nhiều microservice), khuyến nghị dùng logger có hỗ trợ **structured logging (JSON)** như `pino` hoặc `winston`, để dễ tổng hợp và tìm kiếm log tập trung (ELK, Datadog...).

---

## 4 mức log và khi nào dùng

| Level | Method | Dùng khi |
|---|---|---|
| Debug | `logger.debug()` | Flow bình thường, chỉ bật ở dev/staging |
| Info | `logger.log()` | Sự kiện quan trọng (enrollment tạo mới, bài nộp được chấm, chứng chỉ cấp) |
| Warning | `logger.warn()` | Trạng thái bất thường nhưng không crash (retry thành công, dữ liệu thiếu dùng default) |
| Error | `logger.error()` | Exception, lỗi cần xử lý ngay |

---

## Chuẩn nội dung log

```ts
// Format: [ClassName]: [action] — [data ngắn gọn, không PII]
this.logger.debug('GradeService: mapToResponseDto — studentId=***, courseId=abc123');
this.logger.log('EnrollmentService: enrollment created — courseId=abc123, studentId=***');
this.logger.warn('SubmissionService: file type không xác định, dùng default=pdf');
this.logger.error('GradeCoreClient: call to Core failed', error.stack);
```

*   **Correlation ID / Request ID**: nếu request đi xuyên suốt nhiều tầng/service (Gateway → BFF → Core, hoặc nhiều microservice), mọi log trong request đó phải gắn cùng một `requestId` (truyền qua header, ví dụ `x-request-id`) để trace được toàn bộ luồng khi debug production.
*   Không log toàn bộ `studentId`/email dạng plaintext lặp lại nhiều nơi nếu không cần thiết cho việc debug — cân nhắc log dạng rút gọn/hash khi ở mức Debug.

---

## Log bắt buộc ở đâu

```ts
// ✅ Vòng đời nghiệp vụ quan trọng
this.logger.log(`Enrollment created — studentId=${studentId}, courseId=${courseId}`);
this.logger.log(`Grade submitted — courseId=${courseId}, teacherId=${teacherId}`);
this.logger.log(`Certificate issued — studentId=${studentId}, courseId=${courseId}`);

// ✅ Lỗi và exception
try {
  await this.gradeCoreClient.submitGrade(authToken, dto);
} catch (error) {
  this.logger.error('GradeCoreClient: call to Core failed', error.stack);
  throw new BadGatewayException();
}

// ✅ Warning khi authorization/state không hợp lệ
if (!isTeacherOfCourse) {
  this.logger.warn(`Unauthorized grade attempt — teacherId=${teacherId}, courseId=${courseId}`);
  throw new ForbiddenException();
}
```

---

## Log KHÔNG được có

```ts
// ❌ Log dữ liệu nhạy cảm — tham chiếu security-policy.md § 9
this.logger.debug(`JWT token: ${token}`);
this.logger.debug(`Password: ${password}`);
this.logger.debug(`Student full profile: ${JSON.stringify(student)}`); // chứa PII đầy đủ

// ❌ Log trong request handler tần suất cao không cần thiết
@Get('health')
healthCheck() {
  this.logger.debug('health check called'); // ❌ spam log nếu bị poll liên tục
}

// ❌ Log quá chi tiết, vô nghĩa
this.logger.debug('Controller method called'); // ❌ không mang thông tin gì
```

---

## Audit Log — riêng biệt với log vận hành

Hệ thống có dữ liệu nhạy cảm (điểm số, quyền hạn, hồ sơ) cần **audit trail** cho các hành động thay đổi dữ liệu đó. Việc lưu trữ audit record lâu dài (bảng/collection riêng, chính sách retention) tuỳ kiến trúc: nếu BE tự chạm DB, BE có thể tự lưu bảng audit riêng; nếu BE chỉ điều phối (kiểu BFF, không có DB) và có 1 tầng khác (Core) sở hữu dữ liệu, tầng đó chịu trách nhiệm lưu trữ — BE chỉ **emit log có cấu trúc** ra log stream chung (không tự tạo bảng lưu audit riêng nếu không có DB):

*   Emit log: ai (userId + role) thực hiện, hành động gì, trên resource nào, thời điểm nào — dạng structured log (JSON), tách khỏi log debug/info thông thường bằng level/tag riêng (ví dụ field `type: "audit"`).
*   Log audit-worthy này **giữ lại ở production** kể cả khi log debug bị tắt.
*   Nếu BE không có DB riêng: không tự ý implement storage riêng để lưu audit — nếu cần audit trail truy vấn được lâu dài, đó là việc của tầng sở hữu dữ liệu hoặc hệ thống log tập trung (ELK/Datadog).

```ts
// Nếu BE không tự lưu trữ: chỉ emit log có cấu trúc
this.logger.log({
  type: 'audit',
  actorId: teacherId,
  action: 'GRADE_SUBMITTED',
  resourceId: submissionId,
  timestamp: new Date().toISOString(),
});
```

---

## Production

*   Debug log tắt ở production (cấu hình qua biến môi trường `LOG_LEVEL`).
*   Chỉ `log` (info), `warn`, `error` được giữ lại ở production.
*   Audit log luôn bật, không phụ thuộc `LOG_LEVEL`.
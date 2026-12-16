# SOLID Principles Policy

Tài liệu này định nghĩa cách áp dụng 5 nguyên tắc SOLID khi thiết kế class/module trong repo mẫu. Áp dụng song song với [coding-standards.md](coding-standards.md). Các ví dụ dưới đây minh họa nguyên tắc OOP nói chung bằng domain giả định (tính điểm/thanh toán/chấm bài) — áp dụng tương tự dù logic đó nằm ở tầng Service của BE (nếu BE tự chạm DB) hay ở 1 service khác mà BE chỉ gọi tới (nếu kiến trúc có tầng Core riêng). Nếu BE chỉ điều phối (không tự tính business logic), áp dụng SOLID chủ yếu cho: cách tổ chức Service/Client gọi service khác, chiến lược xử lý nhiều provider bên thứ ba (email, storage, SMS) mà BE có thể trực tiếp gọi.

---

## Nguyên tắc số 1: SOLID không phải lý thuyết suông

> Nếu áp dụng SOLID mà code trở nên khó đọc hơn, nhiều interface hơn nhưng không ai thực sự cần đến tính mở rộng đó — đó là **over-engineering**, không phải SOLID đúng nghĩa. Chỉ tách interface/abstraction khi có ít nhất 2 cách triển khai thực tế hoặc có kế hoạch rõ ràng sẽ có thêm cách triển khai thứ hai.

---

## S — Single Responsibility Principle (Nguyên tắc đơn nhiệm)

**Một class chỉ nên có một lý do để thay đổi.**

Dấu hiệu vi phạm: Service vừa tính toán điểm, vừa gửi email, vừa ghi log audit, vừa validate quyền hạn — 4 lý do khác nhau để class này phải sửa.

```ts
// ❌ SAI — GradeService gánh quá nhiều trách nhiệm
@Injectable()
export class GradeService {
  async submitGrade(dto: SubmitGradeDto) {
    // 1. Validate quyền hạn
    // 2. Tính điểm
    // 3. Lưu DB
    // 4. Gửi email thông báo học viên
    // 5. Ghi audit log
  }
}

// ✅ ĐÚNG — tách theo từng trách nhiệm, GradeService chỉ điều phối
@Injectable()
export class GradeService {
  constructor(
    private readonly authorizeGuard: GradeAuthorizeService,
    private readonly calculator: GradeCalculatorDomain,
    private readonly gradeRepo: GradeRepository,
    private readonly notifier: NotificationService,
    private readonly auditLogger: AuditLogService,
  ) {}

  async submitGrade(teacherId: string, dto: SubmitGradeDto) {
    await this.authorizeGuard.assertTeacherOwnsCourse(teacherId, dto.courseId);
    const finalScore = this.calculator.calculateFinal(dto.scores);
    const grade = await this.gradeRepo.save({ ...dto, finalScore });

    this.notifier.notifyGradeSubmitted(grade); // fire-and-forget hoặc queue
    this.auditLogger.record({ actorId: teacherId, action: 'GRADE_SUBMITTED', resourceId: grade.id });

    return grade;
  }
}
```

**Nếu kiến trúc có nhiều tầng backend (Gateway/BFF/Core):** đây chính là lý do các lớp này tồn tại tách biệt — Gateway chỉ lo routing/rate-limit, BFF chỉ lo tổng hợp dữ liệu cho FE, Core chỉ lo nghiệp vụ. Đừng để BFF "tiện tay" viết business logic, cũng đừng để Core biết về format hiển thị riêng của từng FE.

---

## O — Open/Closed Principle (Đóng để sửa đổi, mở để mở rộng)

**Thêm hành vi mới bằng cách thêm code mới, không sửa code cũ đã chạy ổn định.**

Ví dụ điển hình trong LMS: thêm loại bài kiểm tra mới (trắc nghiệm, tự luận, thực hành) không nên phải sửa `if/else` trong hàm chấm điểm chung.

```ts
// ❌ SAI — mỗi lần thêm loại bài kiểm tra phải sửa hàm này
function calculateScore(type: string, answers: unknown): number {
  if (type === 'multiple-choice') { /* ... */ }
  if (type === 'essay') { /* ... */ }
  if (type === 'practical') { /* ... */ } // phải sửa file cũ mỗi lần thêm loại mới
  throw new Error('Unknown type');
}

// ✅ ĐÚNG — mở rộng bằng cách thêm class mới implement interface, không sửa code cũ
export interface QuizGrader {
  calculateScore(answers: unknown): number;
}

export class MultipleChoiceGrader implements QuizGrader {
  calculateScore(answers: MultipleChoiceAnswer[]): number { /* ... */ }
}

export class EssayGrader implements QuizGrader {
  calculateScore(answers: EssayAnswer): number { /* ... */ }
}

// Thêm PracticalGrader mới = thêm 1 file mới, KHÔNG đụng vào 2 class trên
@Injectable()
export class GradingService {
  constructor(@Inject('QUIZ_GRADERS') private readonly graders: Map<QuizType, QuizGrader>) {}

  score(type: QuizType, answers: unknown): number {
    const grader = this.graders.get(type);
    if (!grader) throw new BadRequestException(`Không hỗ trợ loại bài: ${type}`);
    return grader.calculateScore(answers);
  }
}
```

**Không lạm dụng:** nếu LMS chỉ có đúng 1 loại bài kiểm tra và không có kế hoạch thêm loại khác, viết interface `QuizGrader` ngay từ đầu là dư thừa — chỉ tách khi có tín hiệu thực sự sẽ mở rộng.

---

## L — Liskov Substitution Principle (Nguyên tắc thay thế Liskov)

**Class con phải thay thế được class cha mà không làm sai lệch hành vi mong đợi.**

Vi phạm phổ biến: implementation cụ thể ném lỗi hoặc trả về kết quả khác hẳn hợp đồng (contract) mà interface đã hứa.

```ts
// ❌ SAI — FreeCoursePayment vi phạm hợp đồng của PaymentProcessor
// vì throw lỗi thay vì xử lý bình thường như các implementation khác
export interface PaymentProcessor {
  charge(amount: number, studentId: string): Promise<PaymentResult>;
}

export class FreeCoursePayment implements PaymentProcessor {
  async charge(amount: number): Promise<PaymentResult> {
    throw new Error('Khóa học miễn phí không cần thanh toán'); // ❌ code gọi charge() sẽ crash bất ngờ
  }
}

// ✅ ĐÚNG — vẫn tuân thủ hợp đồng, trả về kết quả hợp lệ theo đúng type
export class FreeCoursePayment implements PaymentProcessor {
  async charge(amount: number, studentId: string): Promise<PaymentResult> {
    return { status: 'skipped', amount: 0, reason: 'free-course' };
  }
}
```

**Cách kiểm tra nhanh:** nếu bạn phải viết `if (processor instanceof FreeCoursePayment)` ở nơi gọi để xử lý riêng — đó là dấu hiệu implementation đang vi phạm LSP.

---

## I — Interface Segregation Principle (Nguyên tắc phân tách interface)

**Không ép class implement những method nó không dùng đến.**

```ts
// ❌ SAI — interface "phình to", TeacherRepository buộc phải implement cả
// method liên quan thanh toán mà nó không cần
export interface UserRepository {
  findById(id: string): Promise<User>;
  updateProfile(id: string, data: ProfileDto): Promise<void>;
  processPayment(id: string, amount: number): Promise<void>; // Teacher không cần cái này
  issueCertificate(id: string, courseId: string): Promise<Certificate>; // Student mới cần
}

// ✅ ĐÚNG — tách theo nhu cầu thực tế của từng role
export interface Payable {
  processPayment(id: string, amount: number): Promise<void>;
}

export interface CertificateEligible {
  issueCertificate(id: string, courseId: string): Promise<Certificate>;
}

export interface UserRepository {
  findById(id: string): Promise<User>;
  updateProfile(id: string, data: ProfileDto): Promise<void>;
}

// StudentRepository implements UserRepository, Payable, CertificateEligible
// TeacherRepository chỉ implements UserRepository
```

---

## D — Dependency Inversion Principle (Nguyên tắc đảo ngược phụ thuộc)

**Module cấp cao (business logic) không phụ thuộc trực tiếp vào module cấp thấp (chi tiết kỹ thuật: DB, API bên thứ ba). Cả hai phụ thuộc vào abstraction (interface).**

Đây là nguyên tắc quan trọng nhất khi BE cần tích hợp dịch vụ bên thứ ba mà nó được phép tự gọi trực tiếp (ví dụ: dịch vụ gửi email/SMS xác nhận) — nếu kiến trúc có tầng Core riêng sở hữu business logic (thanh toán/tính điểm), BE không tự làm phần đó.

```ts
// ❌ SAI — NotificationService phụ thuộc trực tiếp vào implementation cụ thể (SendGrid)
// muốn đổi sang provider khác phải sửa lại NotificationService
@Injectable()
export class NotificationService {
  constructor(private readonly sendGridClient: SendGridClient) {}

  async notifyEnrollmentConfirmed(studentEmail: string) {
    await this.sendGridClient.send(/* ... */); // phụ thuộc chi tiết SendGrid
  }
}

// ✅ ĐÚNG — phụ thuộc vào abstraction, NestJS inject implementation cụ thể qua token
export interface NotificationProvider {
  send(to: string, template: string, data: Record<string, unknown>): Promise<void>;
}

@Injectable()
export class NotificationService {
  constructor(@Inject('NOTIFICATION_PROVIDER') private readonly provider: NotificationProvider) {}

  async notifyEnrollmentConfirmed(studentEmail: string) {
    await this.provider.send(studentEmail, 'enrollment-confirmed', { /* ... */ });
  }
}

// Đổi nhà cung cấp = đổi provider binding trong module, không sửa NotificationService
{
  provide: 'NOTIFICATION_PROVIDER',
  useClass: process.env.NOTIFICATION_PROVIDER === 'twilio' ? TwilioProvider : SendGridProvider,
}
```

**Lưu ý cho tầng gọi ra ngoài (`{feature}.core-client.ts`/`{feature}.repository.ts`):** tuyệt đối không được lẫn logic của SDK notification/provider khác vào — mỗi client chỉ đảm nhiệm gọi đúng một hệ thống bên ngoài (service khác hoặc provider thứ ba), không gộp chung để dễ mock khi test và dễ đổi provider mà không ảnh hưởng Service điều phối.

---

## Checklist tự kiểm khi review code

```
[ ] Class/Service có nhiều hơn 1 lý do để thay đổi không? (S)
[ ] Thêm case mới có phải sửa if/else trong code cũ không, hay chỉ thêm file mới? (O)
[ ] Implementation con có ném lỗi/trả kết quả khác hẳn hợp đồng interface không? (L)
[ ] Interface có method nào class implement không dùng đến không? (I)
[ ] Domain/Service cấp cao có import trực tiếp thư viện/SDK bên thứ ba không, hay qua interface? (D)
```

---

## Những điều tuyệt đối không được làm

*   ❌ Tạo interface/abstraction cho thứ chỉ có và sẽ chỉ có đúng 1 cách triển khai — over-engineering không phải SOLID.
*   ❌ Để Service trong `apps/be` gọi thẳng SDK bên thứ ba (SendGrid, Twilio, S3...) mà không qua interface — gây khó thay thế và khó test.
*   ❌ Viết interface "God interface" gom hết method của mọi role (student/teacher/admin) vào một chỗ.
*   ❌ Để `{feature}.core-client.ts` lẫn logic gọi SDK khác (email, storage) vào cùng — mỗi client chỉ gọi đúng một hệ thống bên ngoài.
*   ❌ Bỏ qua nguyên tắc LSP rồi vá bằng `instanceof` check ở nơi gọi thay vì sửa lại implementation.
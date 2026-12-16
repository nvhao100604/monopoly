# Security Policy

Tài liệu này định nghĩa các quy tắc bảo mật bắt buộc khi triển khai backend và frontend, với xác thực **JWT**. **Không giả định trước 1 kiến trúc cụ thể** — nếu project có nhiều tầng backend (ví dụ Gateway/BFF/Core), điền lại mục 1 để xác định tầng nào chịu trách nhiệm gì; nếu chỉ có 1 tầng BE/FE thông thường, BE tự chịu mọi trách nhiệm bên dưới, bỏ phần "ngoài phạm vi". Mọi AI Agent hoặc lập trình viên khi viết code liên quan đến auth, API, hoặc xử lý dữ liệu người dùng phải tuân thủ tài liệu này song song với [coding-standards.md](coding-standards.md).

---

## Nguyên tắc số 1: Defense in depth

> Backend validate/sanitize input và forward đúng thông tin xác thực khi gọi ra ngoài. Nếu có 1 tầng khác (service riêng, Core) là nơi quyết định cuối cùng ai được truy cập gì, tầng hiện tại **không được tự ý implement lại logic phân quyền** thay tầng đó, và cũng **không được tự ý nới lỏng** (ví dụ tự cache kết quả rồi bỏ qua bước check quyền ở lần sau).

---

## 1. Kiến trúc theo lớp (đã điền cho Monopoly)

Chỉ có 1 tầng BE (`apps/monopoly_be`) — BE tự chạm DB (Prisma) và tự authorize, không có Gateway/BFF/Core riêng. BE tự chịu trách nhiệm toàn bộ các mục 2-9 bên dưới: tự verify JWT signature, tự authorize resource (chặn IDOR), không tin bất kỳ giá trị định danh nào (`userId`, số dư, kết quả xúc xắc...) mà FE tự gửi lên qua REST hay Socket.io — luôn tự tính/tra lại từ DB hoặc state phía server.

| Tầng | Việc phải làm |
|---|---|
| BE (`apps/monopoly_be`) | Validate/sanitize input tại boundary (Controller cho REST, Gateway cho Socket.io). Tự verify JWT signature, tự authorize resource kể cả với socket event — đây là nơi chặn lỗi IDOR/gian lận thật sự vì BE sở hữu toàn bộ dữ liệu. |
| FE (`apps/monopoly_fe`) | Không lưu access token ở `localStorage` — xem mục 2. Không tự ý hiển thị field nào backend không trả về (tránh giả định cấu trúc dữ liệu). Không tự tính lại kết quả game (dice roll, rent, balance) để hiển thị trước khi server xác nhận — chỉ hiển thị, không quyết định. |

---

## 2. JWT — Quy tắc bắt buộc

```
✅ Access token: sống ngắn (khuyến nghị 15 phút)
✅ Refresh token: sống dài, LƯU Ở SERVER (DB/Redis) để revoke được
✅ Refresh token: httpOnly cookie, SameSite=Strict/Lax
✅ Access token: lưu ở memory phía FE, KHÔNG localStorage
✅ Tầng sở hữu dữ liệu (DB) luôn tự verify signature, không tin header user-id do tầng khác gắn vào
❌ Không nhét dữ liệu nhạy cảm vào JWT payload (chỉ base64, ai cũng decode đọc được)
❌ Không dùng JWT thuần không kèm store để revoke — không có cách nào
   logout từ xa nếu token bị lộ
```

* Endpoint `refresh` dùng cookie → vẫn cần CSRF protection (CSRF token hoặc SameSite nghiêm ngặt), vì đây là điểm duy nhất còn dùng cookie trong luồng JWT.
* Nếu giao tiếp giữa các tầng backend cần thêm xác thực service-to-service (ngoài JWT của user) — thống nhất cơ chế (API key, mTLS...) và ghi lại quyết định vào `.docs/ARCHITECTURE.md`.
* **Nếu dùng gRPC:** FE gửi access token qua **metadata** (`authorization`) thay vì HTTP header — về bản chất tương đương, BE đọc token từ `metadata.get('authorization')`. Luồng `refresh` dùng cookie cần xác nhận cách gRPC-Web/Gateway (nếu có) xử lý cookie, không mặc định y hệt REST.
* **Nếu project có nhiều loại JWT khác nhau** (ví dụ token cho staff/admin vs token riêng cho 1 nhóm user đặc thù dùng luồng khác) — BE phải phân biệt được các loại này **ngay từ bước đọc token**, trước khi validate — không dùng chung 1 hàm validate cho tất cả, và không giả định "chỉ có 1 loại token" khi viết Guard mới. Ghi lại case cụ thể của project bạn vào `.docs/api-specs/RPC_MIGRATION_NOTES.md` (xem `.docs/README.md`) để tránh mỗi lần viết Guard mới lại phải hỏi lại.

---

## 3. Injection (SQL/NoSQL)

* **Bắt buộc dùng ORM/query builder** (Prisma, TypeORM, Sequelize, Knex...). Cấm string interpolation vào raw SQL.
* Nếu bắt buộc raw query → phải parameterized (`$1, $2` hoặc `?`), tuyệt đối không nối chuỗi input trực tiếp.
* Validate input tại boundary (controller, dùng `zod` hoặc tương đương — xem [coding-standards.md § 4](coding-standards.md)) trước khi query hoặc forward sang tầng khác — input rác lọt qua vẫn gây rủi ro dù tầng hiện tại không tự query DB.

---

## 4. XSS (Cross-Site Scripting)

* Mọi điểm nhập liệu tự do (bình luận, rich text, upload nội dung...) → output hiển thị lại phải qua sanitize.
* Sanitize ở **cả hai đầu**: khi lưu (backend, `sanitize-html`) và khi render (frontend, `DOMPurify`), không tin chỉ một lớp.
* Không bao giờ dùng `dangerouslySetInnerHTML` (React) hoặc tương đương mà không sanitize trước.

---

## 5. CSRF

* Với gRPC (không dựa trên HTML form/cookie submit tự động như REST truyền thống), rủi ro CSRF kiểu cổ điển giảm đáng kể cho luồng gọi RPC chính.
* Rủi ro CSRF **vẫn còn** ở đúng 1 điểm phổ biến: luồng `refresh` nếu dùng cookie (xem mục 2) — cần CSRF token hoặc SameSite nghiêm ngặt tại đó.
* Nếu dùng REST thuần (form/cookie submit tự động) → áp dụng CSRF token cho mọi endpoint có side-effect (POST/PATCH/DELETE) dùng cookie session.

---

## 6. Authorization / IDOR

> Đây là lỗ hổng nghiêm trọng nhất cho hệ thống có dữ liệu cá nhân. Nếu có 1 tầng khác **enforce chính** (Core/service riêng), BE vẫn có trách nhiệm không tạo lỗ hổng ở lớp của mình.

Trách nhiệm chống IDOR:

*   **Không cho phép ghi đè danh tính qua request:** nếu client gửi `studentId`/`userId` trong body/message, BE **không được** dùng giá trị đó để quyết định truy vấn cho ai — phải lấy `userId` từ token đã xác thực của chính request, không tin field client tự gửi.
*   **Không nuốt lỗi permission-denied rồi trả nhầm thành công:** khi tầng sở hữu dữ liệu trả về từ chối quyền truy cập (`403`), BE phải map đúng status/exception tương ứng trả về client (REST: `403`; gRPC: `PERMISSION_DENIED`, xem [rpc-design-policy.md § 3](rpc-design-policy.md) nếu áp dụng) — không tự ý catch lỗi rồi trả response rỗng/thành công gây hiểu nhầm.
*   **Test case bắt buộc:** viết test giả lập truy cập resource của user khác qua `:id`, xác nhận hệ thống chặn đúng và trả đúng status — không cần re-test lại toàn bộ logic authorize nếu đã có tầng khác enforce chính, chỉ cần test tầng hiện tại không "làm hỏng" tín hiệu đó.

---

## 7. File Upload

BE luôn phải validate trước khi lưu/forward file để tránh làm kênh trung chuyển cho file độc hại.

| Việc phải làm | Lý do |
|---|---|
| Whitelist extension | Chặn sớm định dạng không cần thiết. |
| Kiểm tra MIME thật bằng magic-number (`file-type` package) | Không tin đuôi file người dùng đặt. |
| Giới hạn kích thước (`multer` limit hoặc tương đương) | Tránh DoS qua file khổng lồ. |

Việc lưu trữ thật sự (object storage, generate lại tên file, tránh path traversal) — nếu do 1 tầng/service khác đảm nhiệm, ghi rõ vào `.docs/ARCHITECTURE.md`.

---

## 8. Infra & Secrets

* Không hardcode JWT secret, base URL của service khác, API key trong code — dùng biến môi trường + secret manager.
* **Quy tắc `.env.example` bắt buộc:** Tất cả các biến môi trường được thêm mới hoặc chỉnh sửa trong `.env` hay `.env.local` **BẮT BUỘC phải được khai báo đồng thời vào file `.env.example`** (kèm mô tả ngắn gọn và giá trị mẫu rỗng/an toàn).
* `helmet` áp dụng cho mọi HTTP response header chuẩn REST — không áp dụng cho phần gRPC server (không phải HTTP response header theo nghĩa REST); chỉ dùng nếu BE có thêm endpoint HTTP thuần nào khác (health check...).
* Nếu có trang quản trị nội bộ (dashboard admin) → giới hạn truy cập qua VPN hoặc IP whitelist thay vì public toàn bộ.

---

## 9. Audit Logging

* Log audit (ai đổi gì, ai xem dữ liệu của ai) **tách riêng** khỏi log debug thường — hệ thống có dữ liệu nhạy cảm thường cần audit trail phục vụ tranh chấp.
* Tuân theo format và mức log đã định nghĩa ở [logging-policy.md](logging-policy.md), nhưng log audit phải giữ lại ở production kể cả khi log debug bị tắt.
* Không log dữ liệu nhạy cảm (token, mật khẩu, nội dung chưa công bố).

---

## Checklist bắt buộc khi review code liên quan bảo mật

```
[ ] Request forward sang tầng khác có giữ nguyên token, không tự tạo header tin cậy riêng?
[ ] userId dùng để truy vấn có lấy từ token đã xác thực, không lấy từ request/query client gửi?
[ ] Response permission-denied/unauthenticated từ tầng khác có được map đúng status về client, không bị nuốt thành thành công?
[ ] Output có sanitize trước khi render (nếu là nội dung user nhập)?
[ ] Secret/base URL có nằm trong .env, không hardcode, và ĐÃ ĐƯỢC KHAI BÁO VÀO .env.example?
[ ] Luồng refresh (nếu dùng cookie) có CSRF protection chưa?
[ ] File upload có validate MIME thật + giới hạn size chưa?
[ ] Test case IDOR (giả lập truy cập resource người khác, xác nhận map đúng status) đã viết chưa?
```

---

## Những điều tuyệt đối không được làm

* ❌ Tự parse JWT rồi tạo header tin cậy riêng (`x-user-id`...) gửi sang tầng khác thay vì forward token gốc.
* ❌ Dùng `userId`/role client tự truyền trong request để quyết định truy vấn, thay vì lấy từ token đã xác thực.
* ❌ Nuốt lỗi permission-denied/unauthenticated rồi trả thành công hoặc response rỗng về client.
* ❌ Lưu access token ở `localStorage` (phía FE).
* ❌ Tự ý thêm cache layer lưu response chứa dữ liệu cá nhân khi chưa có chính sách rõ ràng.
* ❌ Render nội dung user nhập ra HTML mà không sanitize.
* ❌ Forward/lưu file upload mà chưa validate MIME/size.

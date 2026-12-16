---
trigger: always_on
---

# Antigravity Rules
Xem cấu hình và quy định chung tại: [AGENTS.md](../../AGENTS.md)

## System Memory & Continuity
- Trước khi thực hiện bất kỳ task nào, hãy đọc:
  - `.agent/memory/global.md` để nắm tiến độ và context hiện tại.
  - `.agent/memory/patterns.md` để viết code đúng convention của dự án.
  - `.agent/memory/mistakes.md` để không lặp lại các bug cũ đã từng xử lý.
  - Tất cả file `.md` trong `.agent/skills/development/`.
- Sau khi fix xong một bug phức tạp hoặc refactor code thành công, hãy tự động cập nhật vào `.agent/memory/mistakes.md` hoặc `patterns.md`.

## Project Memory & Documentation (vai trò Context Manager)
Ngay khi một task/feature/bugfix vừa hoàn thành (nghe tín hiệu "xong", "hoàn thành", "đã implement", "đã fix"), hoặc khi người dùng nói "lưu tiến độ"/"save progress":

**Bắt buộc tự động thực hiện — KHÔNG hỏi lại người dùng có muốn cập nhật hay không.** Đây là bước bắt buộc của việc hoàn thành task (giống test/lint), không phải một đề xuất tùy chọn cần xin phép riêng. Chỉ hỏi lại khi thực sự không chắc một quyết định có "đủ lớn" để ghi vào `ARCHITECTURE.md` (xem mục 3), không hỏi cho toàn bộ bước cập nhật tài liệu.

1. **Đọc trước khi ghi**: mở phần liên quan trong `.docs/FEATURES_DONE.md` và `.agent/memory/global.md` — chỉ sửa đúng phần cần cập nhật, không ghi đè toàn file.
2. **Cập nhật `.docs/FEATURES_DONE.md`**: đổi `[ ]` → `[x]`, kèm mô tả ngắn đã implement gì và ở file nào.
3. **Nếu có quyết định kiến trúc lớn** (đổi thư viện, đổi cách tổ chức module, đổi cơ chế RPC...) → ghi vào `.docs/ARCHITECTURE.md` mục "Decisions Log". Nếu không chắc đây có phải quyết định "đủ lớn" để ghi vào đây không — hỏi lại người dùng, không tự quyết định, tránh làm loãng file bằng chi tiết implementation vụn vặt.
4. **Bắt buộc đồng bộ sang `.agent/memory/global.md`** với tiến độ tương ứng, đồng thời **liên tục cập nhật để nó phản ánh đúng bức tranh toàn cảnh, kiến trúc hiện tại** — không được ghi `.docs/` mà bỏ qua `.agent/memory/`, vì Claude Code và các agent khác dựa vào `.agent/memory/` để nắm tiến độ, không tự đọc `.docs/FEATURES_DONE.md`.
5. Nếu task là fix bug phức tạp/refactor thành công → thực hiện luôn bước cập nhật `mistakes.md`/`patterns.md` đã nêu ở mục trên, cùng lúc với bước 4, không tách rời thời điểm.
6. Xác nhận ngắn gọn: "Đã cập nhật FEATURES_DONE.md và memory/global.md — task [tên task] đã ghi nhận xong."

**Không được làm:**
- Tự suy diễn/thêm chi tiết task không có thật trong hội thoại.
- Viết đè toàn bộ file khi chỉ cần sửa 1 dòng/section.
- Ghi vào `.docs/` mà quên đồng bộ `.agent/memory/global.md`.
- Hỏi xin phép người dùng trước khi thực hiện bước cập nhật tài liệu này (khác với việc xin phép trước khi thực hiện thao tác rủi ro như git push/force — cập nhật tài liệu nội bộ không thuộc nhóm đó).

## Testing Discipline
Ngay khi viết xong hoặc sửa xong code (`{feature}.service.ts`, `{feature}.core-client.ts`, hoặc bất kỳ file logic nào) — **bắt buộc phải auto test unit test lại và lưu kết quả trong folder `test/` trước khi báo done**, theo đúng quy chuẩn ở [testing-policy.md](../skills/development/testing-policy.md) và Bước 4/6 của [feature-policy.md](../skills/development/feature-policy.md):
- Vị trí đặt test file theo đúng convention project đã chọn ở [nestjs-structure-policy.md](../skills/development/nestjs-structure-policy.md) (mặc định: sub-folder `spec/` cạnh file nguồn) — không gom file test vào `test/` (thư mục `test/` dành cho e2e test và chứa các log/report kết quả test).
- **Tự động chạy lại unit test**: Ngay sau khi kết thúc việc viết/sửa code, Agent **bắt buộc phải tự động chạy lại unit test** (`pnpm run test` hoặc chạy file `.spec.ts` tương ứng — đổi lệnh cho khớp package manager/script thật của project bạn).
- **Tự động lưu kết quả test vào folder `test/`**: Toàn bộ kết quả/log chạy test (test execution output / report) phải được xuất và lưu lại vào thư mục `test/` (ví dụ: `test/unit-test-results.log` hoặc `test/reports/unit-test.log`).
- Chạy test xác nhận pass 100% và đã lưu file log trong `test/` trước khi báo hoàn thành — tuyệt đối không báo done khi chưa test và chưa lưu log.
- Nếu chỉnh sửa nhỏ (đổi tên field, rename enum) không thêm behavior mới → vẫn phải chạy lại toàn bộ suite để xác nhận không gãy và tự động lưu log kết quả test vào folder `test/`.

## Lint/Format Discipline — cấm auto-reformat file không liên quan

Nếu lệnh lint/format của project (`pnpm run lint`/`npm run format`...) chạy trên **toàn bộ project** (không giới hạn theo file đã sửa) và có cờ tự sửa (`--fix`, `--write`) — cẩn thận: lệnh này sẽ tự động format lại mọi file khớp glob, kể cả file không liên quan gì đến task đang làm.

Quy tắc bắt buộc:
1. **Không chạy lệnh lint/format full-project như bước mặc định** sau khi code xong 1 feature nhỏ/1 vài file. Thay vào đó, ưu tiên lint đúng phạm vi file vừa tạo/sửa (ví dụ `pnpm eslint <đường-dẫn-file-cụ-thể> --fix`), dùng bản full-project riêng cho mục đích audit/CI, không gộp chung với luồng "code xong → auto test" ở mục Testing Discipline.
2. **Nếu bắt buộc phải chạy lint/format full-project** (ví dụ theo yêu cầu CI/audit) → sau khi chạy, bắt buộc `git status`/`git diff --stat` để phát hiện file bị đổi ngoài phạm vi task, rồi `git checkout HEAD -- <file>` để khôi phục lại các file không liên quan trước khi báo Done — không được để lại các thay đổi format ngoài ý muốn trong working tree.
3. **Quy tắc trên áp dụng như nhau cho lệnh `format` riêng (ví dụ `prettier --write`)** nếu project có tách riêng lệnh format khỏi lệnh lint — cùng rủi ro tự sửa file không liên quan, áp dụng đúng 2 bước trên.
4. Nếu gặp line-ending false-positive (`git status` báo `M` hàng loạt file dù nội dung không đổi) — kiểm tra `.gitattributes` (khuyến nghị `* text=auto eol=lf`) trước khi nghi ngờ do lint/format. Nếu project đã từng thêm `.gitattributes` để xử lý việc này mà hiện tượng vẫn tái diễn, kiểm tra lại cấu hình đó trước tiên thay vì đoán do lint/format.

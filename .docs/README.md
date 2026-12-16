# .docs/ — hướng dẫn khởi tạo

Thư mục này chứa tài liệu tham chiếu lâu dài cho project (khác với `.agent/memory/` — bộ nhớ ngắn hạn cho agent). Template chỉ dựng sẵn khung cho 3 file dùng được ngay: `ARCHITECTURE.md`, `FEATURES_DONE.md`, `STYLEGUIDE.md`.

**Cố ý không có sẵn** (vì nội dung 100% phụ thuộc nghiệp vụ thật của từng project, không generic hoá được) — nhưng các skill trong `.agent/skills/development/` có tham chiếu tới chúng, nên bạn cần tự khởi tạo khi bắt đầu code thật:

## `api-specs/` — cần tạo khi bắt đầu implement API

- **`API_CATALOG.md`** — danh sách toàn bộ API/RPC method, kèm lý do thiết kế. Tham chiếu bởi `coding-standards.md` § "Docs Note Rule".
- **`DTO_SCHEMA.md`** — mỗi DTO mới (inbound/outbound) ghi 1 mục: tên DTO, bảng field-level, mô tả ngắn. Tham chiếu bởi `coding-standards.md` § 4.
- **`CORE_MAPPING.md`** — nếu kiến trúc có tầng Core/BFF riêng: bảng theo dõi route nào Core đã có thật (✅) / chưa có (❌), để core-client không âm thầm gọi vào endpoint không tồn tại. Tham chiếu bởi `coding-standards.md` § 4.
- **`RPC_MIGRATION_NOTES.md`** — nếu dùng gRPC: ghi các quyết định thiết kế `.proto` domain-specific đã chốt sẵn (message dùng chung, `oneof` cho field mơ hồ, cách tách RPC method từ REST cũ...). Tham chiếu bởi `feature-policy.md`, `rpc-design-policy.md`, `security-policy.md`.
- Các file khác tuỳ nhu cầu (openapi spec, swagger.json, migration map...) — thêm khi cần, không bắt buộc phải có ngay từ đầu.

## `backend-plans/` (và `frontend-plans/` nếu cần)

- Kiến trúc chi tiết từng tầng: cây thư mục thật, route mapping. Tham chiếu bởi `.agent/rules/Boundaries.md` làm nguồn sự thật cho roadmap P1/P2/P3.

## Cách dùng

Không cần tạo đủ các file trên ngay từ ngày đầu — tạo khi task đầu tiên chạm tới nhu cầu đó (ví dụ: viết DTO đầu tiên → tạo `DTO_SCHEMA.md`). Agent sẽ tự nhắc khi tham chiếu tới file chưa tồn tại; lúc đó tạo file mới với 1 dòng heading + bắt đầu ghi, không cần đầy đủ ngay.

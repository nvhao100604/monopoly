# Migration sang agent-setup convention — Design Spec

## 1. Bối cảnh & Mục tiêu

Project Monopoly (`D:\Project\monopoly`) hiện dùng bộ cấu hình agent kiểu **role-based**
(`.agent/AGENTS.md` + `.agent/skills/<role>/instruction.md`: backend-architect,
frontend-wizard, reality-checker, save-context, opencode, code-be, code-fe,
system-planner). Mục tiêu: chuyển sang convention chuẩn hoá **policy-based** lấy từ
`D:\Templates\agent-setup`, để dễ bảo trì/nâng cấp và đồng bộ với các project khác dùng
cùng template.

Nguyên tắc xuyên suốt: **giữ nguyên toàn bộ nội dung nghiệp vụ thật đã có** (tiến độ,
game rules, bug đã fix, sprint plan) — chỉ thay đổi/khớp lại phần khung quy ước.

## 2. Cấu trúc trước/sau

### Trước (hiện tại)
```
D:\Project\monopoly\           ← KHÔNG phải git repo
  .agent/
    AGENTS.md                  ← role-based, định nghĩa 5 "agent persona"
    skills/
      backend-architect/instruction.md
      frontend-wizard/instruction.md
      reality-checker/instruction.md
      save-context/instruction.md
      opencode/instruction.md
      code-be/code-be.md
      code-fe/code-fe.md
      system-planner/system-planner.md
  .aiignore                    ← rỗng
  .docs/
    ARCHITECTURE.md            ← 14 dòng, sơ sài
    STYLEGUIDE.md               ← 2 dòng
    FEATURES_DONE.md            ← đầy đủ, chi tiết (giữ nguyên)
    GAMEPLAY_GUIDE.md, DEPLOYMENT_PHASE_PLAN.md, logic/, diagrams/,
    backend-plans/, frontend-plans/, api-specs/ (rỗng)
  README.md, V1_REPORT.md
  apps/
    monopoly_be/   ← git repo riêng, KHÔNG có .husky/.gitattributes
    monopoly_fe/   ← git repo riêng, KHÔNG có .husky/.gitattributes
  backups/
```

### Sau (mục tiêu)
```
D:\Project\monopoly\
  AGENTS.md                    ← MỚI, ở root, mô tả ngắn + trỏ policy
  .claude/                     ← MỚI
    CLAUDE.md
    config.json
    agents/context-manager.md
    skills/{code-review-skill,frontend-design}/  ← copy nguyên vẹn
  .agent/
    rules/
      project.md                ← MỚI (copy + không cần điền gì thêm)
      Boundaries.md              ← MỚI, điền P1/P2/P3 thật
    memory/
      global.md                  ← MỚI, SEED sẵn (không để rỗng)
      mistakes.md                 ← MỚI, SEED từ "Bugs Đã Fix Gần Đây"
      patterns.md                  ← MỚI, SEED 1-2 pattern có sẵn
    skills/
      development/*.md            ← 11 file (13 trừ rpc-design-policy.md,
                                      rest-facade-*.md vì không dùng gRPC)
      quality/*.md                 ← copy nguyên vẹn
    (xoá skills/{backend-architect,frontend-wizard,reality-checker,
      save-context,opencode,code-be,code-fe,system-planner}/)
  .aiignore                     ← ĐIỀN nội dung (đang rỗng)
  .docs/
    README.md                    ← MỚI (hướng dẫn api-specs/backend-plans)
    ARCHITECTURE.md               ← BỔ SUNG (giữ nội dung cũ + thêm mục
                                     "Điểm chưa chốt", "Decisions Log")
    STYLEGUIDE.md                  ← MỞ RỘNG (giữ 2 rule cũ làm mục 6)
    [phần còn lại giữ nguyên 100%]
  apps/
    monopoly_be/
      .gitattributes             ← MỚI
      .husky/pre-push             ← MỚI: `pnpm run lint && pnpm run test`
    monopoly_fe/
      .gitattributes              ← MỚI
      .husky/pre-push              ← MỚI: `pnpm run lint`
```

## 3. Nội dung điền cụ thể cho từng placeholder

| File | Điền gì |
|---|---|
| `AGENTS.md` (root) | "Monopoly Web Game — NestJS (single-tier, tự chạm DB qua Prisma) + Next.js/Phaser 3, giao tiếp REST + Socket.io" + link tới `.agent/skills/development/*.md` |
| `.claude/CLAUDE.md` | Description, structure (`apps/monopoly_be`, `apps/monopoly_fe` — 2 package độc lập), lệnh dev/test/lint thật: BE `pnpm run dev`/`pnpm run test`/`pnpm run lint`, FE `pnpm run dev`/`pnpm run lint` (chưa có test script FE) |
| `coding-standards.md § 2` | Transport: REST (Nest platform-express) cho request-response + Socket.io cho realtime. BE tự chạm DB qua Prisma, không có Gateway/BFF/Core. Cây thư mục thật: `apps/monopoly_be/src/{auth,game/{constants,engine,services},prisma}` |
| `nestjs-structure-policy.md` | `[apps/be]` → `apps/monopoly_be`, giữ nguyên phần còn lại (đã trung lập) |
| `testing-policy.md` | Lệnh test thật: `cd apps/monopoly_be && pnpm run test`/`test:e2e`/`test:cov`; thêm 1 dòng note: input từ socket event (`ROLL_DICE`, `BUY_PROPERTY`...) phải test theo hướng server-authoritative — không tin giá trị client gửi lên (đối chiếu `.docs/logic/game-rules.md`) |
| `Boundaries.md` | P1 = các sprint 1-4 đã xong (core loop, multiplayer, auction/bankruptcy, auth). P2/P3 = phần Sprint 5 còn `[ ]`: Giai đoạn 4 (UI/UX Polish) = P2, Giai đoạn 5 (Backend Optimization: socket latency, memory, rate limit, DB index) = P2, Giai đoạn 6 (Docs) = P3 |
| `.agent/memory/global.md` | Core Purpose: "Game Monopoly multiplayer real-time, NestJS + Next.js/Phaser 3, đã deploy Railway (BE) + Vercel (FE)". Current Phase: Sprint 5 — Giai đoạn 1-3 xong (deploy + CORS + e2e prod test), Giai đoạn 4-6 (UI/UX polish, backend optimization, docs) chưa làm |
| `.agent/memory/mistakes.md` | Copy 3 mục từ "Bugs Đã Fix Gần Đây" trong `FEATURES_DONE.md` (Auction, Jail, Utility/race-condition), viết lại đúng format `## [N]. [Tên] ... **Fix:** ...` |
| `.agent/memory/patterns.md` | 2 pattern: (1) Service Layer Splitting — mỗi domain 1 service riêng (`RoomService`, `TurnService`, `PropertyService`, `ActionService`), tránh God Class. (2) Gateway chỉ routing/emit, không chứa business logic |
| `.claude/agents/context-manager.md` | `[project-name]` → `monopoly` |
| `apps/monopoly_be/.husky/pre-push` | `pnpm run lint && pnpm run test` |
| `apps/monopoly_fe/.husky/pre-push` | `pnpm run lint` |
| `.aiignore` (root) | Nội dung mẫu từ template (node_modules, dist, .next, .env*, logs, media, coverage...) |
| `.docs/ARCHITECTURE.md` | Giữ nguyên nội dung cũ, thêm mục "5. Tài liệu liên quan", "6. Điểm chưa chốt" (rỗng, để agent hỏi khi chạm tới), "Decisions Log" (rỗng) |
| `.docs/STYLEGUIDE.md` | Thêm đầy đủ mục 1-5 từ template (nguyên tắc chung, naming, API response shape, TypeScript, Git), 2 rule cũ giữ nguyên làm mục 6 "Quy ước riêng domain Monopoly" |

## 4. Xoá bỏ role-based skills cũ

Sau khi đã chuyển nội dung quan trọng (ở trên), xoá toàn bộ:
`.agent/skills/{backend-architect,frontend-wizard,reality-checker,save-context,opencode,code-be,code-fe,system-planner}/`
và nội dung cũ trong `.agent/AGENTS.md` (thay bằng redirect hoặc xoá file, dùng `AGENTS.md` ở root thay thế).

## 5. Git tooling cho 2 repo con

- Thêm `.gitattributes` (chuẩn LF) vào cả `apps/monopoly_be` và `apps/monopoly_fe`.
- Cài `husky` (`pnpm add -D husky && npx husky init`) và cấu hình `.husky/pre-push` — **sẽ xác nhận riêng với user trước khi chạy lệnh cài package**, vì đây là thay đổi dependency ở mỗi repo con.

## 6. Testing / Verification

- Không có code logic thay đổi (chỉ file cấu hình/docs) → không cần unit test mới.
- Sau khi thêm husky, verify bằng cách thử `git push --dry-run` hoặc kiểm tra hook chạy đúng lệnh lint/test không lỗi cú pháp.
- Đọc lại toàn bộ file mới tạo để đảm bảo không còn placeholder `[...]` sót lại (trừ các mục cố ý để trống như "Điểm chưa chốt", "Decisions Log" — đây là style hợp lệ của template).

## 7. Ngoài phạm vi (out of scope)

- Không đổi kiến trúc code thật (không tách Gateway/BFF/Core, không đổi transport).
- Không sửa `.docs/FEATURES_DONE.md`, `GAMEPLAY_GUIDE.md`, `DEPLOYMENT_PHASE_PLAN.md`, `logic/game-rules.md`, `diagrams/`, `backend-plans/`, `frontend-plans/`.
- Không init git ở root (root vẫn không phải git repo — 2 app tiếp tục là 2 repo độc lập).

# Agent Setup Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate `D:\Project\monopoly` from its current role-based `.agent/` config to the standardized policy-based `agent-setup` convention (from `D:\Templates\agent-setup`), while preserving all existing business content (progress, game rules, bug history, sprint plans).

**Architecture:** Root-level shared config (`AGENTS.md`, `.claude/`, `.agent/`, `.docs/`) applies to both apps; git-specific tooling (`.gitattributes`, `.husky/`) is duplicated into each of the two independent git repos (`apps/monopoly_be`, `apps/monopoly_fe`) since the root itself is not a git repo. Old role-based skills are retired after their salvageable content is folded into the new policy files.

**Tech Stack:** Markdown/JSON config files only — no application code changes. pnpm as package manager in both apps.

**Spec:** `docs/superpowers/specs/2026-09-12-agent-setup-migration-design.md`

## Global Constraints

- Root `D:\Project\monopoly` is **not** a git repo — never run `git init`, `git add`, or `git commit` at root in this plan.
- **Never overwrite existing business content** in `.docs/FEATURES_DONE.md`, `GAMEPLAY_GUIDE.md`, `DEPLOYMENT_PHASE_PLAN.md`, `.docs/logic/game-rules.md`, `.docs/diagrams/`, `.docs/backend-plans/`, `.docs/frontend-plans/` — these are out of scope, do not touch.
- Backend (`apps/monopoly_be`) commands: dev `pnpm run dev`, lint `pnpm run lint`, test `pnpm run test`, e2e `pnpm run test:e2e`, coverage `pnpm run test:cov`.
- Frontend (`apps/monopoly_fe`) commands: dev `pnpm run dev`, lint `pnpm run lint`, build `pnpm run build` (no test script exists).
- No gRPC in this project — skip `rpc-design-policy.md`, `rest-facade-swagger-docs.md`, `rest-facade-testing.md` from the template entirely.
- Template source directory: `D:\Templates\agent-setup` (read-only reference — never modify it).
- Before installing `husky` as a dependency in either app repo, this is a dependency change — confirm with the user first (see Task 7/8).

---

### Task 1: Root `AGENTS.md` + retire old role-based `.agent/AGENTS.md`

**Files:**
- Create: `D:\Project\monopoly\AGENTS.md`
- Delete: `D:\Project\monopoly\.agent\AGENTS.md`

**Interfaces:**
- Produces: root `AGENTS.md` is the single entry point referenced by `.claude/CLAUDE.md` (Task 2) via `@AGENTS.md`.

- [ ] **Step 1: Create root `AGENTS.md`**

Write `D:\Project\monopoly\AGENTS.md`:

```markdown
# AGENTS.md

Monopoly Web Game — multiplayer real-time board game. Backend: NestJS (single-tier, tự chạm DB qua Prisma/PostgreSQL), giao tiếp với Frontend qua REST (API quản lý) + Socket.io (gameplay real-time). Frontend: Next.js (App Router) + Phaser 3. Xem chi tiết:
- Coding standards: .agent/skills/development/coding-standards.md
- Bugfix: .agent/skills/development/bugfix-policy.md
- Feature mới: .agent/skills/development/feature-policy.md
- Bảo mật: .agent/skills/development/security-policy.md
- API design: .agent/skills/development/api-design-policy.md
- SOLID: .agent/skills/development/solid-principles-policy.md
- Logging: .agent/skills/development/logging-policy.md
- Refactoring: .agent/skills/development/refactoring-policy.md
- Testing: .agent/skills/development/testing-policy.md
- NestJS structure: .agent/skills/development/nestjs-structure-policy.md
```

- [ ] **Step 2: Delete the old role-based `.agent/AGENTS.md`**

The old file defined 5 role personas (Frontend Wizard, Backend Architect, Reality Checker, Context Manager, OpenCode Executor). Its salvageable content is already accounted for elsewhere in this plan:
- "Gateway chỉ routing, không business logic" + "Service Layer Splitting" → Task 3 (`patterns.md`)
- Reality Checker's server-authoritative/anti-cheat concern → Task 4 (`testing-policy.md` edit)
- Context Manager role → replaced by `.claude/agents/context-manager.md` (Task 2)

Delete the file: `D:\Project\monopoly\.agent\AGENTS.md`

- [ ] **Step 3: Verify**

Run: confirm `D:\Project\monopoly\AGENTS.md` exists and `D:\Project\monopoly\.agent\AGENTS.md` no longer exists.

No commit — root is not a git repo (see Global Constraints).

---

### Task 2: `.claude/` setup (CLAUDE.md, config.json, context-manager agent, copied skills)

**Files:**
- Create: `D:\Project\monopoly\.claude\CLAUDE.md`
- Create: `D:\Project\monopoly\.claude\config.json`
- Create: `D:\Project\monopoly\.claude\agents\context-manager.md`
- Copy directory: `D:\Templates\agent-setup\.claude\skills\code-review-skill\` → `D:\Project\monopoly\.claude\skills\code-review-skill\`
- Copy directory: `D:\Templates\agent-setup\.claude\skills\frontend-design\` → `D:\Project\monopoly\.claude\skills\frontend-design\`

**Interfaces:**
- Consumes: root `AGENTS.md` (Task 1) via `@AGENTS.md` reference at top of `CLAUDE.md`.

- [ ] **Step 1: Create `.claude/CLAUDE.md`**

Write `D:\Project\monopoly\.claude\CLAUDE.md`:

```markdown
@AGENTS.md

# Monopoly Web Game - Claude Code Guidelines

## Project Context
- **Description**: Game cờ tỷ phú (Monopoly) multiplayer real-time, chơi qua trình duyệt.
- **Project Structure**: Monorepo tách biệt 2 package Node.js độc lập (2 git repo riêng, không dùng pnpm workspace): Backend (`apps/monopoly_be`) và Frontend (`apps/monopoly_fe`).
- **Documentation**: `.docs/`. Luôn đọc `.docs/ARCHITECTURE.md` và `.docs/logic/game-rules.md` trước khi code logic game.

## System Memory & Continuity
- Trước khi thực hiện bất kỳ task nào, hãy đọc:
  - `.agent/memory/global.md` để nắm tiến độ và context hiện tại.
  - `.agent/memory/patterns.md` để viết code đúng convention của dự án.
  - `.agent/memory/mistakes.md` để không lặp lại các bug cũ đã từng xử lý.
  - Tất cả file `.md` trong `.agent/skills/development/`.
- Sau khi fix xong một bug phức tạp hoặc refactor code thành công, hãy tự động cập nhật vào `.agent/memory/mistakes.md` hoặc `patterns.md`.

## Tech Stack & Commands

### Backend (`apps/monopoly_be`)
- **Location**: `apps/monopoly_be`
- **Stack**: NestJS, Prisma + PostgreSQL, Socket.io, JWT.
- **Commands**:
  - Chạy dev: `cd apps/monopoly_be && pnpm run dev`
  - Chạy test: `cd apps/monopoly_be && pnpm run test`
  - Chạy e2e: `cd apps/monopoly_be && pnpm run test:e2e`
  - Lint code: `cd apps/monopoly_be && pnpm run lint`

### Frontend (`apps/monopoly_fe`)
- **Location**: `apps/monopoly_fe`
- **Stack**: Next.js (App Router), Phaser 3, Tailwind CSS, socket.io-client.
- **Commands**:
  - Chạy dev: `cd apps/monopoly_fe && pnpm run dev`
  - Lint code: `cd apps/monopoly_fe && pnpm run lint`
  - Build thử: `cd apps/monopoly_fe && pnpm run build`

## Coding Style & Guidelines

### 1. General Rules
- **Language**: Luôn viết code, comment và git commit message bằng tiếng Anh (English). Giải thích giải pháp cho dev bằng tiếng Việt (Vietnamese).
- **Type Safety**: Nghiêm cấm sử dụng `any` trong TypeScript. Luôn định nghĩa Interface/Type rõ ràng.
- **Git Commit**: Tuân thủ chuẩn Conventional Commits (ví dụ: `feat(be): add auth middleware`, `fix(fe): resolve broken layout on mobile`).

### 2. Backend Conventions
- BE tự chạm DB trực tiếp qua Prisma (không có Gateway/BFF/Core riêng).
- Mọi logic xử lý API hoặc Database bắt buộc phải bọc trong block `try-catch` để handle exception tập trung.
- Tuân thủ đúng kiến trúc phân lớp (Controller/Gateway → Service → Prisma).
- Gateway (WebSocket) chỉ đóng vai trò routing/emit sự kiện, không chứa business logic — logic nằm trong `services/` (`RoomService`, `TurnService`, `PropertyService`, `ActionService`).
- Server-authoritative: không tin bất kỳ giá trị nào client gửi lên qua socket event (ví dụ kết quả xúc xắc, số dư) — luôn tự tính lại phía server, đối chiếu `.docs/logic/game-rules.md`.

### 3. Frontend Conventions
- Tuân thủ nghiêm ngặt bảng quy chuẩn giao diện trong `.docs/STYLEGUIDE.md`.
- Chia nhỏ component theo nguyên lý Single Responsibility. Không viết các file component quá 300 dòng code.
- Xử lý mượt mà các trạng thái giao diện: Loading, Error, và Empty state.

## Response Strategy
- Luôn giải thích ngắn gọn hướng giải quyết trước khi sửa hoặc tạo file code mới.
- Chỉ chỉnh sửa các file thực sự cần thiết, không tự ý refactor các file không liên quan để tránh gây xung đột (conflict) context.
- Khi gặp lỗi không rõ nguyên nhân, hãy yêu cầu dev chạy lệnh debug cụ thể thay vì tự đoán mò.
```

- [ ] **Step 2: Create `.claude/config.json`**

Write `D:\Project\monopoly\.claude\config.json`:

```json
{
    "watch": true,
    "auto_execute": false,
    "theme": "dark",
    "ignored_commands": [
        "rm -rf",
        "drop database"
    ]
}
```

- [ ] **Step 3: Create `.claude/agents/context-manager.md`**

Copy `D:\Templates\agent-setup\.claude\agents\context-manager.md` to `D:\Project\monopoly\.claude\agents\context-manager.md`, replacing the single occurrence of `[project-name]` in the body text ("Bạn là **Context Manager** — ... dự án `[project-name]`.") with `monopoly`. All other content stays byte-for-byte identical to the template.

- [ ] **Step 4: Copy `code-review-skill` and `frontend-design` skill folders as-is**

```bash
cp -r "D:/Templates/agent-setup/.claude/skills/code-review-skill" "D:/Project/monopoly/.claude/skills/code-review-skill"
cp -r "D:/Templates/agent-setup/.claude/skills/frontend-design" "D:/Project/monopoly/.claude/skills/frontend-design"
```

- [ ] **Step 5: Verify**

Run:
```bash
diff -rq "D:/Templates/agent-setup/.claude/skills/code-review-skill" "D:/Project/monopoly/.claude/skills/code-review-skill"
diff -rq "D:/Templates/agent-setup/.claude/skills/frontend-design" "D:/Project/monopoly/.claude/skills/frontend-design"
```
Expected: no output (identical directory contents).

Also confirm `context-manager.md` contains `monopoly` and no remaining `[project-name]` string.

No commit — root is not a git repo.

---

### Task 3: `.agent/rules/` + `.agent/memory/` (seeded, not empty)

**Files:**
- Create: `D:\Project\monopoly\.agent\rules\project.md`
- Create: `D:\Project\monopoly\.agent\rules\Boundaries.md`
- Create: `D:\Project\monopoly\.agent\memory\global.md`
- Create: `D:\Project\monopoly\.agent\memory\mistakes.md`
- Create: `D:\Project\monopoly\.agent\memory\patterns.md`

**Interfaces:**
- Consumes: sprint status from `.docs/FEATURES_DONE.md` (read-only reference, not modified by this plan).

- [ ] **Step 1: Copy `.agent/rules/project.md` verbatim**

```bash
cp "D:/Templates/agent-setup/.agent/rules/project.md" "D:/Project/monopoly/.agent/rules/project.md"
```

No edits needed — this file is already framework-neutral and references `testing-policy.md`/`nestjs-structure-policy.md` by name only, which will exist after Task 4.

- [ ] **Step 2: Create `.agent/rules/Boundaries.md` with real P1/P2/P3**

Write `D:\Project\monopoly\.agent\rules\Boundaries.md`:

```markdown
---
trigger: always_on
---

# Boundaries — Ranh giới Phase (P1/P2/P3)

Tài liệu này xác định **feature nào làm ở phase nào**, dùng ở [feature-policy.md Bước 2](../skills/development/feature-policy.md). Đây là ranh giới về **thời gian/độ ưu tiên**, khác với ranh giới **kiến trúc theo layer** — project này chỉ có 1 tầng backend (NestJS tự chạm DB qua Prisma), không có Gateway/BFF/Core.

> Danh sách dưới đây là roadmap thật, đối chiếu `.docs/FEATURES_DONE.md` (nguồn sự thật cho tiến độ) và `.docs/DEPLOYMENT_PHASE_PLAN.md`. Nếu 2 nơi lệch nhau, `.docs/FEATURES_DONE.md` là nguồn sự thật, sửa lại file này cho khớp.

---

## Nguyên tắc phân loại

| Câu hỏi | Nếu YES |
|---|---|
| Thiếu feature này, user **không dùng được** luồng cơ bản (đăng nhập → sử dụng chức năng chính → nhận kết quả)? | P1 |
| Feature này liên quan **tiền** (thanh toán, hoàn tiền) hoặc **giấy tờ chính thức**? | P2 (trừ khi P1 đã cần tính năng có phí ngay từ đầu — xác nhận lại với người dùng) |
| Feature này là **tối ưu/mở rộng** cho cái đã có ở P1 (báo cáo, thông báo, tìm kiếm nâng cao)? | P2 |
| Feature này phụ thuộc **bên thứ ba** chưa chắc chắn hoặc là **nice-to-have** rõ ràng? | P3 |

Nếu không chắc feature thuộc phase nào sau khi áp bảng trên → hỏi lại người dùng, **không tự đoán**.

---

## P1 — MVP (đã hoàn thành)

- Cơ chế board game cốt lõi: 40 ô, tung xúc xắc, di chuyển, Double/vào tù, mua đất, xây nhà/khách sạn, rent theo màu, mortgage/unmortgage, thẻ Cơ Hội/Khí Vận.
- Multiplayer real-time qua Socket.io + reconnection (đồng bộ lại GameState khi F5/rớt mạng).
- Auth: JWT login, lưu lịch sử thắng/thua vào DB.

## P2 — Quan trọng nhưng không chặn ra mắt (đã ra mắt, đang hoàn thiện)

- Hệ thống Đấu Giá (Auction) khi có người bỏ qua không mua đất.
- Tuyên bố Phá Sản (Bankruptcy) + Vote End Game (75% đồng ý).
- Spectator Mode & mở rộng 8 người chơi.
- **Sprint 5 — Giai đoạn 4: UI/UX Polish** (Feedback, Animation timing, Trạng thái kết nối, Responsive) — chưa làm.
- **Sprint 5 — Giai đoạn 5: Backend Optimization** (đo độ trễ Socket, dọn dẹp memory, Rate limit, Index DB) — chưa làm.

## P3 — Mở rộng, phụ thuộc bên thứ ba, hoặc chưa chắc cần

- **Sprint 5 — Giai đoạn 6: Hoàn thiện README & Documentation** — chưa làm, không chặn vận hành production hiện tại.

---

## Khi feature thuộc P2/P3 mà đang làm P1 (nhắc lại từ feature-policy.md)

```ts
// TODO P2: implement khi có yêu cầu thật, hiện tại chỉ khai báo interface
export interface ExampleFutureFeature {
  doSomething(input: string): Promise<Result>;
}
```

* Tạo interface/abstract class rỗng, không implement logic thật, không tự ý "làm luôn cho xong" một feature P2/P3 trong lúc đang ở P1, dù thấy dễ.

---

## Câu hỏi thường gặp khi phân loại

**Sửa bug ở feature P3 đã lỡ code trước đó thì áp dụng phase nào?**
→ Bugfix luôn theo [bugfix-policy.md](../skills/development/bugfix-policy.md) bất kể phase — quy tắc phase chỉ áp dụng khi **thêm feature mới**, không áp dụng khi sửa lỗi.

---

## Cập nhật file này khi nào

* Khi `.docs/FEATURES_DONE.md` hoặc `DEPLOYMENT_PHASE_PLAN.md` thay đổi.
* Khi một feature P2/P3 được quyết định đẩy lên làm sớm (hoặc ngược lại) — cập nhật ngay, không để file này lệch với thực tế quá lâu.
```

- [ ] **Step 3: Create `.agent/memory/global.md` seeded with real progress**

Write `D:\Project\monopoly\.agent\memory\global.md`:

```markdown
# Monopoly - Global Context

> Bộ nhớ tiến độ/context ngắn hạn — được Context Manager agent hoặc `.agent/rules/project.md` cập nhật liên tục. Session sau (Claude Code hay agent khác) đọc file này đầu tiên để biết đang ở đâu, không cần hỏi lại người dùng.

## Cách ghi vào file này

- **Core Purpose**: 1-2 câu mô tả project làm gì, cho ai — hiếm khi đổi.
- **Current Phase & Milestone**: đang ở giai đoạn nào, milestone gần nhất đã xong là gì, đang làm gì tiếp theo — cập nhật mỗi khi có tiến độ mới, **không ghi đè toàn bộ mục cũ, chỉ thêm dòng mới hoặc sửa đúng dòng liên quan**.
- Mỗi dòng tiến độ nên có: ngày tháng, mô tả ngắn đã làm gì, file/module liên quan, và (nếu có) quyết định/lý do đứng sau nó.
- Ghi cả **gap/rào cản đang treo** (việc chưa làm, đang chờ team khác, quyết định chưa chốt) — đừng chỉ ghi việc đã xong.

## Core Purpose

Game cờ tỷ phú (Monopoly) multiplayer real-time chơi qua trình duyệt, dùng NestJS + Socket.io (backend) và Next.js + Phaser 3 (frontend), cho nhóm bạn/người chơi tự tổ chức ván chơi online tối đa 8 người.

## Current Phase & Milestone

- **2026-09-12**: Migrate cấu hình agent sang convention policy-based (`agent-setup` template), thay thế bộ role-based cũ (`backend-architect`, `frontend-wizard`, `reality-checker`, `save-context`, `opencode`, `code-be`, `code-fe`, `system-planner`). Không đổi code logic.
- **Sprint 1-4 (đã xong)**: Core game loop, multiplayer/reconnection, auction/bankruptcy/vote-end-game, spectator mode 8 người, auth JWT, unit test cho GameEngine, deploy Railway (BE) + Vercel (FE), CI GitHub Actions (BE + FE riêng).
- **Sprint 5 — đang dở**:
  - Giai đoạn 1-3: Deploy production + CORS + e2e test trên production — **đã xong**.
  - Giai đoạn 4 (UI/UX Polish): **chưa làm**.
  - Giai đoạn 5 (Backend Optimization — đo độ trễ Socket, dọn memory, rate limit, index DB): **chưa làm**.
  - Giai đoạn 6 (Hoàn thiện README & Documentation): **chưa làm**.
- **Gap đang treo**: Root `D:\Project\monopoly` không phải git repo — `apps/monopoly_be` và `apps/monopoly_fe` là 2 git repo độc lập. Bất kỳ ai cần version-control cấu hình root (`.agent/`, `.claude/`, `.docs/`, `AGENTS.md`) cần tự quyết định cách quản lý (chưa chốt).
```

- [ ] **Step 4: Create `.agent/memory/mistakes.md` seeded from FEATURES_DONE.md**

Write `D:\Project\monopoly\.agent\memory\mistakes.md`:

```markdown
# Monopoly - Lỗi đã gặp & cách né

> Ghi lại bug/lỗi khó, mất công debug đã xử lý — để agent sau không lặp lại. Chỉ ghi khi lỗi **không hiển nhiên từ đọc code** (ví dụ: hành vi ngầm định của 1 thư viện, race condition, cấu hình build kỳ lạ) — không ghi lỗi cú pháp thông thường.

## Cách ghi 1 mục vào file này

```
## [N]. [Tên ngắn gọn mô tả lỗi/hiện tượng]

[Mô tả hiện tượng đã gặp, đủ chi tiết để nhận ra khi gặp lại — kèm bằng chứng đã tái hiện thật (log, stack trace, kết quả debug), không suy đoán suông.]

**Fix:** [Cách xử lý đã áp dụng, và nguyên tắc chung rút ra để tránh lặp lại loại lỗi này]
```

---

## 1. Đấu giá (Auction) — giá khởi điểm hardcode + passBid kết thúc sai

Giá đấu khởi điểm bị hardcode thay vì lấy từ giá đất thực tế. Trong `passBid`, khi người chơi đầu tiên rút lui mà chưa đặt giá nào, phiên đấu giá tự kết thúc sai (đáng lẽ phải tiếp tục chờ người khác).

**Fix:** `apps/monopoly_be/src/game/services/action.service.ts` — lấy `minBid` từ `BOARD_CELLS[position].price` thay vì hardcode; sửa `passBid` chỉ kết thúc "không người thắng" khi **tất cả** người chơi đã rút lui, không phải khi người đầu tiên rút lui. Frontend (`AuctionModal.tsx`) cập nhật hiển thị "Giá khởi điểm" và validate theo `minBid`/`highestBid` thay vì cộng cứng số.

## 2. Ở Tù (Jail) — modal không hiện + thẻ Miễn Vào Tù không dùng được

Nút "ĐÓNG PHẠT $50" không hiện ở lượt tù đầu tiên: `handleTurnEnded` tắt cứng `showJailOptions` mọi lúc turn đổi, tranh chấp (race) với effect mở modal khi vào lượt của người đang ở tù. Thẻ "Miễn Vào Tù" không dùng được vì backend không emit lại `getOutOfJailFreeCards` sau khi rút thẻ, khiến state client cũ.

**Fix:** `apps/monopoly_fe/src/components/game/PhaserGame.tsx` — sửa `handleTurnEnded` để tự mở modal ngay khi phát hiện người chơi kế tiếp đang ở tù, thay vì luôn tắt rồi trông chờ effect khác mở lại. `apps/monopoly_be/src/game/services/action.service.ts` (`applyCardEffectAction`) + `game.gateway.ts` (`APPLY_CARD_EFFECT`) — bổ sung field `getOutOfJailFreeCards` vào response/emit.

## 3. Ô Công Ty (Utility) — race condition khi thanh toán qua thẻ Cơ Hội/Khí Vận

Khi thẻ đưa người chơi tới ô Công Ty (`ADVANCE_TO_NEAREST_UTILITY`), backend tính đúng `utilityMultiplier` nhưng không trả `needsUtilityRoll` (field này chỉ có ở luồng tung xúc xắc bình thường), khiến frontend rơi vào nhánh trả tô thường với giá $0 — im lặng bỏ qua không thu tiền. Ngoài ra `rollAndMove` trước đây không kiểm tra `boardState` trước khi cho tung xúc xắc, chỉ dựa cờ `waitingForAction` phía client, cho phép tung tiếp dù server chưa xử lý xong khoản phải trả.

**Fix:** `apps/monopoly_be/src/game/services/action.service.ts` — bổ sung `needsUtilityRoll` vào `applyCardEffectAction` + emit trong `game.gateway.ts`; chặn cứng `payRent` (`property.service.ts`) không cho đóng tô kiểu thường trên ô Công Ty, bắt buộc qua `resolveUtilityRent`. `turn.service.ts` (`rollAndMove`) — thêm kiểm tra `boardState.currentTurnId === playerId` và `boardState.state === 'WAITING_ROLL'` ngay đầu hàm, báo lỗi qua `ROLL_ERROR` nếu chưa hợp lệ. **Nguyên tắc chung rút ra**: không bao giờ tin cờ trạng thái phía client (`waitingForAction`) để quyết định có cho phép hành động tiếp theo hay không — luôn tự kiểm tra lại `boardState` phía server (server-authoritative).
```

- [ ] **Step 5: Create `.agent/memory/patterns.md` seeded from old AGENTS.md**

Write `D:\Project\monopoly\.agent\memory\patterns.md`:

```markdown
# Monopoly - Coding Patterns

> Ghi lại convention **thực tế đã áp dụng** trong codebase (khác với convention mô tả lý thuyết trong `.agent/skills/development/coding-standards.md`) — nhất là khi thực tế đi lệch khỏi tài liệu gốc vì lý do cụ thể của project. Agent sau đọc file này để code theo đúng pattern đã có, không tự sáng tạo pattern mới cho việc đã có tiền lệ.

## Cách ghi 1 mục vào file này

```
## [Tên pattern]

[Mô tả pattern: cấu trúc thư mục/file, tên gọi, cách 2+ module đã dùng thống nhất]
```

---

## Service Layer Splitting (tránh God Class)

Backend chia nhỏ logic theo Module Service (Service Layer Splitting), mỗi Service chỉ chịu trách nhiệm (Single Responsibility) cho một nhóm nghiệp vụ duy nhất: `RoomService`, `TurnService`, `PropertyService`, `ActionService` (`apps/monopoly_be/src/game/services/`). Tránh Inject quá nhiều Service chéo nhau gây Circular Dependency; nếu cần dùng Events hoặc Shared/Core module thay vì inject trực tiếp qua lại.

## Gateway chỉ routing, không business logic

`apps/monopoly_be/src/game/game.gateway.ts` chỉ đóng vai trò định tuyến sự kiện WebSocket (Routing/Delegation) và emit data — không chứa business logic. Mọi xử lý nghiệp vụ nằm trong `services/`, gateway chỉ gọi service tương ứng rồi emit kết quả.
```

- [ ] **Step 6: Verify**

Run: read back all 5 files, confirm no leftover `[Điền ...]` or `[project-name]` style placeholders remain (the intentionally-open "chưa chốt" sections from the spec don't apply here — everything above is filled).

No commit — root is not a git repo.

---

### Task 4: `.agent/skills/development/` + `.agent/skills/quality/` (copy + 3 project-specific edits)

**Files:**
- Copy (verbatim, no edits): `api-design-policy.md`, `bugfix-policy.md`, `feature-policy.md`, `logging-policy.md`, `refactoring-policy.md`, `security-policy.md`, `solid-principles-policy.md` — all from `D:\Templates\agent-setup\.agent\skills\development\` → `D:\Project\monopoly\.agent\skills\development\`
- Copy + edit: `coding-standards.md`, `testing-policy.md`, `nestjs-structure-policy.md`
- Copy verbatim: `D:\Templates\agent-setup\.agent\skills\quality\*.md` (2 files: `definition-of-done.md`, `regression-checklist.md`) → `D:\Project\monopoly\.agent\skills\quality\`
- **Do not copy**: `rpc-design-policy.md`, `rest-facade-swagger-docs.md`, `rest-facade-testing.md` (no gRPC in this project)

**Interfaces:**
- Consumes: real architecture facts (single-tier NestJS + Prisma, REST + Socket.io, no gRPC) established in the approved spec.
- Produces: `.agent/skills/development/coding-standards.md § 2` is the reference other policy files point to for "kiến trúc thật".

- [ ] **Step 1: Copy the 7 verbatim policy files**

```bash
for f in api-design-policy.md bugfix-policy.md feature-policy.md logging-policy.md refactoring-policy.md security-policy.md solid-principles-policy.md; do
  cp "D:/Templates/agent-setup/.agent/skills/development/$f" "D:/Project/monopoly/.agent/skills/development/$f"
done
```

- [ ] **Step 2: Copy `coding-standards.md` then edit § 2**

```bash
cp "D:/Templates/agent-setup/.agent/skills/development/coding-standards.md" "D:/Project/monopoly/.agent/skills/development/coding-standards.md"
```

In `D:\Project\monopoly\.agent\skills\development\coding-standards.md`, replace the entire `## 2. Kiến trúc & phân lớp — [ĐIỀN LẠI THEO PROJECT]` section (from that heading down to, but not including, `## 3. Cấu trúc file & Import tiêu chuẩn`) with:

```markdown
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
```

- [ ] **Step 3: Copy `testing-policy.md` then edit commands + add server-authoritative note**

```bash
cp "D:/Templates/agent-setup/.agent/skills/development/testing-policy.md" "D:/Project/monopoly/.agent/skills/development/testing-policy.md"
```

In `D:\Project\monopoly\.agent\skills\development\testing-policy.md`:

1. Replace the `## Lệnh chạy test & Lưu log (Bắt buộc với AI Agent)` code block content with:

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

2. Add a new section right after `## Bắt buộc test những gì` (before `## Cấu trúc test`):

```markdown
## Quy tắc riêng cho Monopoly: server-authoritative

Mọi socket event nhận từ client (`ROLL_DICE`, `BUY_PROPERTY`, `APPLY_CARD_EFFECT`, ...) phải được test với giả định **client có thể gửi giá trị bị thao túng** (ví dụ điểm xúc xắc tuỳ ý, số dư âm). Test phải xác nhận server luôn tự tính lại kết quả (dice roll, rent, balance) từ state phía server, không bao giờ tin trực tiếp payload client gửi lên — đối chiếu logic thật tại `.docs/logic/game-rules.md`. Đây là hạng mục test bắt buộc tương đương IDOR test ở kiến trúc REST thông thường.
```

- [ ] **Step 4: Copy `nestjs-structure-policy.md` then replace path placeholder**

```bash
cp "D:/Templates/agent-setup/.agent/skills/development/nestjs-structure-policy.md" "D:/Project/monopoly/.agent/skills/development/nestjs-structure-policy.md"
```

Replace the single line:
```
**Áp dụng cho:** tất cả service NestJS trong project (`apps/be` hoặc tương đương) — điền lại `[apps/be]` bằng path thật nếu khác.
```
with:
```
**Áp dụng cho:** `apps/monopoly_be`.
```

- [ ] **Step 5: Copy `.agent/skills/quality/` verbatim**

```bash
cp "D:/Templates/agent-setup/.agent/skills/quality/definition-of-done.md" "D:/Project/monopoly/.agent/skills/quality/definition-of-done.md"
cp "D:/Templates/agent-setup/.agent/skills/quality/regression-checklist.md" "D:/Project/monopoly/.agent/skills/quality/regression-checklist.md"
```

- [ ] **Step 6: Verify**

Run:
```bash
ls "D:/Project/monopoly/.agent/skills/development/"
```
Expected: exactly 10 files — `api-design-policy.md`, `bugfix-policy.md`, `coding-standards.md`, `feature-policy.md`, `logging-policy.md`, `nestjs-structure-policy.md`, `refactoring-policy.md`, `security-policy.md`, `solid-principles-policy.md`, `testing-policy.md`. No `rpc-design-policy.md` or `rest-facade-*.md`.

Read `coding-standards.md` and `testing-policy.md` back to confirm no `[ĐIỀN...]`/`[Điền...]` placeholder text remains in the edited sections.

No commit — root is not a git repo.

---

### Task 5: Retire old role-based skill folders

**Files:**
- Delete: `D:\Project\monopoly\.agent\skills\backend-architect\`
- Delete: `D:\Project\monopoly\.agent\skills\frontend-wizard\`
- Delete: `D:\Project\monopoly\.agent\skills\reality-checker\`
- Delete: `D:\Project\monopoly\.agent\skills\save-context\`
- Delete: `D:\Project\monopoly\.agent\skills\opencode\`
- Delete: `D:\Project\monopoly\.agent\skills\code-be\`
- Delete: `D:\Project\monopoly\.agent\skills\code-fe\`
- Delete: `D:\Project\monopoly\.agent\skills\system-planner\`

**Interfaces:**
- Depends on: Task 1 Step 2 (salvage note), Task 3 Step 5 (`patterns.md` already has the Gateway/Service-splitting content), Task 4 Step 3 (`testing-policy.md` already has the server-authoritative content).

- [ ] **Step 1: Confirm salvage is complete before deleting**

Before deleting, verify each of these is already true (all done in earlier tasks):
- `D:\Project\monopoly\.agent\memory\patterns.md` contains "Service Layer Splitting" and "Gateway chỉ routing" — from Task 3 Step 5.
- `D:\Project\monopoly\.agent\skills\development\testing-policy.md` contains "server-authoritative" — from Task 4 Step 3.

- [ ] **Step 2: Delete the 8 old role-based skill folders**

```bash
rm -rf "D:/Project/monopoly/.agent/skills/backend-architect"
rm -rf "D:/Project/monopoly/.agent/skills/frontend-wizard"
rm -rf "D:/Project/monopoly/.agent/skills/reality-checker"
rm -rf "D:/Project/monopoly/.agent/skills/save-context"
rm -rf "D:/Project/monopoly/.agent/skills/opencode"
rm -rf "D:/Project/monopoly/.agent/skills/code-be"
rm -rf "D:/Project/monopoly/.agent/skills/code-fe"
rm -rf "D:/Project/monopoly/.agent/skills/system-planner"
```

- [ ] **Step 3: Verify**

Run:
```bash
ls "D:/Project/monopoly/.agent/skills/"
```
Expected: only `development/` and `quality/` remain.

No commit — root is not a git repo.

---

### Task 6: `.docs/` additions (`.aiignore`, new `README.md`, append to `ARCHITECTURE.md`/`STYLEGUIDE.md`)

**Files:**
- Modify: `D:\Project\monopoly\.aiignore` (currently empty)
- Create: `D:\Project\monopoly\.docs\README.md`
- Modify: `D:\Project\monopoly\.docs\ARCHITECTURE.md` (append, keep existing content)
- Modify: `D:\Project\monopoly\.docs\STYLEGUIDE.md` (expand, keep existing 2 lines as § 6)

- [ ] **Step 1: Fill `.aiignore`**

Write `D:\Project\monopoly\.aiignore`:

```
# .aiignore - Chặn AI quét các thư mục không cần thiết

# Dependency directories (Rất nặng, bắt buộc phải chặn)
node_modules/
jspm_packages/
.pnpm-store/
.yarn/

# Build and Output directories (Cả BE và FE)
dist/
build/
out/
.next/
.nuxt/
bin/
obj/
*.egg-info/

# Package manager files (Không cần AI đọc cấu trúc file khóa)
package-lock.json
yarn.lock
pnpm-lock.yaml
bun.lockb

# Logs and runtime files
*.log
logs/
*.pid
*.seed
*.pid.lock

# Environment and Secrets (Bảo mật, tuyệt đối không cho AI đọc)
.env
.env.*
!.env.example
*.pem
*.key
*.cert
*.pfx

# IDEs and Editors settings
.vscode/
.idea/
*.suo
*.ntvs*
*.njsproj
*.sln
*.swp

# Media and Visuals (AI CLI không đọc được ảnh/video/mockup)
*.png
*.jpg
*.jpeg
*.gif
*.svg
*.ico
*.mp4
*.pdf
.docs/ui-mockups/

# OS/System files
.DS_Store
Thumbs.db

# Test coverage results
coverage/
*.lcov
```

- [ ] **Step 2: Create `.docs/README.md`**

```bash
cp "D:/Templates/agent-setup/.docs/README.md" "D:/Project/monopoly/.docs/README.md"
```

No edits needed — content is already generic guidance and `api-specs/`/`backend-plans/`/`frontend-plans/` already exist in this project matching what it describes.

- [ ] **Step 3: Append to `.docs/ARCHITECTURE.md`**

Add the following to the **end** of the existing `D:\Project\monopoly\.docs\ARCHITECTURE.md` (do not touch the existing "Công nghệ sử dụng" / "Luồng dữ liệu" sections above):

```markdown

## Tài liệu liên quan

| Tài liệu | Nội dung |
|---|---|
| `.docs/logic/game-rules.md` | Luật chơi Monopoly chi tiết, dùng làm nguồn đối chiếu khi test server-authoritative |
| `.docs/backend-plans/` | Kiến trúc backend chi tiết theo sprint |
| `.docs/frontend-plans/` | Kiến trúc frontend chi tiết theo sprint |
| `.docs/api-specs/` | Xem `.docs/README.md` để biết cách khởi tạo `API_CATALOG.md`/`DTO_SCHEMA.md` khi bắt đầu implement API mới |

## Điểm chưa chốt

[Chưa có điểm nào cần agent hỏi lại — điền vào đây khi phát hiện quyết định nghiệp vụ/kiến trúc chưa chốt]

## Decisions Log

> Context Manager agent (`.claude/agents/context-manager.md`) ghi vào đây mỗi khi có quyết định kiến trúc lớn (đổi thư viện, đổi cách tổ chức module...). Format: `- **[ngày]:** [quyết định] — lý do: [...]`

- **2026-09-12:** Migrate cấu hình agent sang convention policy-based (`agent-setup` template) — lý do: chuẩn hoá quy ước để dễ bảo trì/nâng cấp, đồng bộ với các project khác dùng cùng template.
```

- [ ] **Step 4: Expand `.docs/STYLEGUIDE.md`**

Replace the entire current content of `D:\Project\monopoly\.docs\STYLEGUIDE.md` (currently just the 2 quoted lines) with:

```markdown
# STYLEGUIDE.md — Monopoly

Tài liệu bổ sung dần, không cần đầy đủ ngay từ đầu. Mỗi mục ở 1 trong 2
trạng thái: **đã chốt** (rule cụ thể) hoặc **TODO** (chưa quyết định —
ghi rõ để Claude không tự suy đoán thay).

---

## 1. Nguyên tắc bắt buộc khi viết API & code (đã chốt)

1. **Chịu được lưu lượng data lớn** — khi viết API/query, mặc định nghĩ
   tới trường hợp danh sách lớn: có phân trang, tránh load toàn bộ bảng
   vào memory, tránh N+1 query.
2. **Code dễ mở rộng, dễ bảo trì** — tách rõ trách nhiệm từng lớp
   (Gateway/Controller → Service → Prisma theo `ARCHITECTURE.md`),
   tránh gộp nhiều nghiệp vụ vào 1 hàm/1 file.
3. **Ưu tiên tái sử dụng code** — trước khi viết mới, kiểm tra đã có
   service/DTO nào làm việc tương tự chưa.
4. **Clean code** — tên biến/hàm rõ nghĩa, hàm ngắn và làm đúng 1 việc,
   không để code chết (dead code)/comment thừa, không nested logic quá
   sâu.
5. **Luôn lên plan trước khi code** — với task không nhỏ (thêm module,
   đổi kiến trúc, sửa nhiều file), phải phác thảo kế hoạch trước khi
   bắt đầu viết code.
6. **Lưu lại những gì đã làm vào file cố định**:
   - Tính năng đã xong → `.docs/FEATURES_DONE.md`
   - Quyết định/lỗi/pattern trong lúc code → `.agent/memory/*.md`
   - Đổi kiến trúc → `.docs/ARCHITECTURE.md` (mục "Decisions Log")

---

## 2. Quy ước đặt tên & cấu trúc file

- **Backend**: theo `.agent/skills/development/nestjs-structure-policy.md` (feature-based module trong `modules/<feature>/`).
- **Frontend**: feature-based trong `src/components/game/` (UI) và `src/game/` (Phaser scenes/services).
- **Tên file:** `kebab-case.ts`, hậu tố theo vai trò (`.service.ts`, `.gateway.ts`, `.dto.ts`).
- **Tên biến/hàm:** `camelCase`; **class/interface/type:** `PascalCase`; **hằng số cấu hình:** `UPPER_SNAKE_CASE`.
- **Boolean:** tiền tố `is/has/can/should` (`isConfirmed`, `hasAccess`).

---

## 3. Quy ước API (response shape, error handling, validate input)

### Response shape thống nhất
```ts
// Thành công
{
  success: true,
  data: T,
  meta?: { page, pageSize, total, ... }
}

// Thất bại
{
  success: false,
  error: {
    code: string,
    message: string,
    details?: unknown
  }
}
```
Áp dụng cho REST endpoints (auth, lịch sử trận đấu). Socket.io events dùng shape riêng theo event type đã định nghĩa trong `.docs/api-specs/` — không bắt buộc theo shape REST này.

### Error handling
- Dùng NestJS built-in exceptions (`HttpException` và subclass) cho REST.
- Không throw lỗi raw của thư viện thứ 3 (Prisma, socket.io) ra ngoài — luôn wrap lại.

### Validate input
- Dùng `class-validator` + DTO cho REST.
- Validate input tại boundary (Controller/Gateway), business logic bên trong không cần validate lại kiểu dữ liệu.

---

## 4. Quy ước TypeScript (strict mode, interface/type, import order)

- **Bật `strict: true`** trong `tsconfig.json`.
- **Không dùng `any`** — dùng `unknown` rồi narrow, hoặc generic.
- **Import order:** builtin/external → NestJS/Next.js → thư viện thứ 3 → alias nội bộ → cùng feature (relative).
- Ưu tiên **`readonly`** cho field không được sửa sau khi tạo.

---

## 5. Quy ước Git (commit message, branch naming, review)

- **Commit message theo Conventional Commits:** `<type>(<scope>): <mô tả ngắn>`, ví dụ `feat(be): add auction min-bid`.
- **Review bắt buộc:** PR nhỏ, 1 PR = 1 mục đích.
- **Không rebase/force-push lên branch chia sẻ chung** sau khi người khác đã pull.

---

## 6. Quy ước riêng domain Monopoly

- "Mọi thay đổi liên quan đến dữ liệu phải qua `monopoly_be`."
- "Mọi hiển thị UI phải nằm trong `monopoly_fe`."
```

- [ ] **Step 5: Verify**

Read back all 4 files:
- Confirm `.aiignore` is no longer empty.
- Confirm `.docs/README.md` exists.
- Confirm `.docs/ARCHITECTURE.md` still contains the original "Công nghệ sử dụng"/"Luồng dữ liệu" sections plus the new appended sections.
- Confirm `.docs/STYLEGUIDE.md` § 6 still contains the original 2 quoted lines verbatim.

No commit — root is not a git repo.

---

### Task 7: Git tooling for `apps/monopoly_be` (`.gitattributes` + husky `pre-push`)

**Files:**
- Create: `D:\Project\monopoly\apps\monopoly_be\.gitattributes`
- Create: `D:\Project\monopoly\apps\monopoly_be\.husky\pre-push`
- Modify: `D:\Project\monopoly\apps\monopoly_be\package.json` (adds `husky` devDependency + `prepare` script — done by `pnpm add`/`husky init`, not by hand-editing)

**Interfaces:**
- None — this task is self-contained within the `apps/monopoly_be` git repo.

- [ ] **Step 1: Confirm with the user before installing a new dependency**

Before running any install command, ask the user to confirm installing `husky` as a devDependency in `apps/monopoly_be` (this is a dependency change per Global Constraints). Proceed only after explicit confirmation.

- [ ] **Step 2: Create `.gitattributes`**

Write `D:\Project\monopoly\apps\monopoly_be\.gitattributes`:

```
# Chuẩn hóa line ending: mọi file text luôn lưu LF trong repo, bất kể OS checkout ra là gì.
# Tránh tình trạng core.autocrlf=true trên Windows khiến git status báo "modified" giả
# hàng loạt file không ai thực sự sửa.
* text=auto eol=lf

# Binary — không convert line ending
*.png binary
*.jpg binary
*.jpeg binary
*.gif binary
*.ico binary
*.pdf binary
```

- [ ] **Step 3: Install husky and initialize**

```bash
cd D:/Project/monopoly/apps/monopoly_be
pnpm add -D husky
npx husky init
```

Expected: creates `.husky/` directory with a default `pre-commit` hook and adds `"prepare": "husky"` to `package.json` scripts.

- [ ] **Step 4: Write the `pre-push` hook**

Write `D:\Project\monopoly\apps\monopoly_be\.husky\pre-push`:

```
pnpm run lint && pnpm run test
```

If `husky init` created a `.husky/pre-commit` file you don't want, remove it (this project only needs `pre-push`):
```bash
rm -f D:/Project/monopoly/apps/monopoly_be/.husky/pre-commit
```

- [ ] **Step 5: Verify the hook runs successfully**

```bash
cd D:/Project/monopoly/apps/monopoly_be
sh .husky/pre-push
```
Expected: lint passes, then all unit tests pass (exit code 0).

- [ ] **Step 6: Commit within the `apps/monopoly_be` repo**

```bash
cd D:/Project/monopoly/apps/monopoly_be
git add .gitattributes .husky package.json pnpm-lock.yaml
git commit -m "chore: add gitattributes and husky pre-push hook"
```

---

### Task 8: Git tooling for `apps/monopoly_fe` (`.gitattributes` + husky `pre-push`)

**Files:**
- Create: `D:\Project\monopoly\apps\monopoly_fe\.gitattributes`
- Create: `D:\Project\monopoly\apps\monopoly_fe\.husky\pre-push`
- Modify: `D:\Project\monopoly\apps\monopoly_fe\package.json`

**Interfaces:**
- None — self-contained within the `apps/monopoly_fe` git repo.

- [ ] **Step 1: Confirm with the user before installing a new dependency**

Same as Task 7 Step 1, but for `apps/monopoly_fe`.

- [ ] **Step 2: Create `.gitattributes`**

Write `D:\Project\monopoly\apps\monopoly_fe\.gitattributes` with the identical content shown in Task 7 Step 2.

- [ ] **Step 3: Install husky and initialize**

```bash
cd D:/Project/monopoly/apps/monopoly_fe
pnpm add -D husky
npx husky init
```

- [ ] **Step 4: Write the `pre-push` hook**

Write `D:\Project\monopoly\apps\monopoly_fe\.husky\pre-push`:

```
pnpm run lint
```

Remove the default `pre-commit` hook if `husky init` created one and it's unwanted:
```bash
rm -f D:/Project/monopoly/apps/monopoly_fe/.husky/pre-commit
```

- [ ] **Step 5: Verify the hook runs successfully**

```bash
cd D:/Project/monopoly/apps/monopoly_fe
sh .husky/pre-push
```
Expected: lint passes (exit code 0).

- [ ] **Step 6: Commit within the `apps/monopoly_fe` repo**

```bash
cd D:/Project/monopoly/apps/monopoly_fe
git add .gitattributes .husky package.json pnpm-lock.yaml
git commit -m "chore: add gitattributes and husky pre-push hook"
```

---

## Final Cross-Check (run after all 8 tasks complete)

- [ ] Grep the entire root config for leftover template placeholders:
```bash
grep -rn "\[Điền\|\[ĐIỀN\|\[project-name\]\|TBD" "D:/Project/monopoly/AGENTS.md" "D:/Project/monopoly/.claude" "D:/Project/monopoly/.agent" "D:/Project/monopoly/.docs/README.md" "D:/Project/monopoly/.docs/ARCHITECTURE.md" "D:/Project/monopoly/.docs/STYLEGUIDE.md" "D:/Project/monopoly/.aiignore"
```
Expected: no matches (the intentional "Điểm chưa chốt" / "Chưa có ..." placeholders use different wording and are allowed by design — see spec § "Điểm chưa chốt").
- [ ] Confirm `.docs/FEATURES_DONE.md`, `GAMEPLAY_GUIDE.md`, `DEPLOYMENT_PHASE_PLAN.md`, `logic/game-rules.md`, `diagrams/`, `backend-plans/`, `frontend-plans/` are byte-identical to before this plan started (out of scope, must be untouched).
- [ ] Confirm `.agent/skills/` contains only `development/` (10 files) and `quality/` (2 files) — no old role folders remain.

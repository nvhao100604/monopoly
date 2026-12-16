# Kế hoạch Triển khai & Hoàn thiện (Deployment & Polish Phase)

Dựa trên tiến độ hiện tại, dưới đây là lộ trình chi tiết cho giai đoạn đưa dự án Monopoly lên Production.

## Giai đoạn 1 — Deploy Backend (ưu tiên trước tiên)
- [x] Kiểm tra `main.ts` dùng `process.env.PORT` thay vì hardcode.
- [x] Thêm `Dockerfile` + `.dockerignore` vào repo BE.
- [x] Tạo project trên Railway (khuyến nghị hơn Render vì không sleep) → connect GitHub repo.
- [x] Set biến môi trường trên Railway: `DATABASE_URL` (Supabase), `DIRECT_URL`, `JWT_SECRET`, `RESEND_API_KEY`, `FROM_EMAIL`, `CORS_ORIGIN` (tạm để domain Railway của chính nó, sẽ update lại sau bước 2).
- [x] Deploy, kiểm tra logs: `prisma migrate deploy` chạy thành công, server listen đúng port.
- [x] Test bằng Postman/curl các REST endpoint + test WebSocket bằng một client tạm (Socket.IO client CLI hoặc Postman WebSocket) để chắc kết nối `wss://` hoạt động.

## Giai đoạn 2 — Deploy Frontend
- [x] Thêm `vercel.json`.
- [x] Import repo FE vào Vercel, set biến môi trường `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_SOCKET_URL` trỏ đúng domain Railway ở bước 1.
- [x] Deploy, lấy domain Vercel (your-app.vercel.app).
- [x] Quay lại Railway, update `CORS_ORIGIN` = domain Vercel thật (không để `*`).
- [x] Redeploy BE để áp CORS mới.

## Giai đoạn 3 — Test end-to-end trên production
- [x] Mở 2-3 tab/trình duyệt khác nhau, tạo phòng, roll dice, mua đất, trả tiền — kiểm tra đồng bộ realtime giữa các client.
- [x] Test reconnection: F5 giữa ván → kiểm tra GameState load lại đúng (Task 11).
- [x] Test edge case: phá sản, bỏ phiếu nghỉ sớm (Task 12.5), spectator mode (Task 12.6).
- [x] Ghi lại bug phát sinh riêng trên môi trường production (thường khác local do CORS, timing mạng, cold start).

## Giai đoạn 4 — UI/UX Polish
- [ ] Rà lại toàn bộ toast/feedback đã làm ở phần Hotfix — đảm bảo hoạt động ổn định trên production (đôi khi delay mạng làm animation bị lệch, timing đã tune ở local có thể cần chỉnh lại).
- [ ] Thêm UI trạng thái kết nối: "Đang kết nối lại...", "Mất kết nối" (feedback rõ cho Task 11 khi mạng chập chờn thật, không chỉ F5 chủ động).
- [ ] Highlight lượt chơi hiện tại rõ ràng hơn (viền sáng, tên người chơi nổi bật).
- [ ] Kiểm tra responsive trên ít nhất 1 kích thước mobile thật (Phaser Scale.FIT/RESIZE).
- [ ] Review nhanh contrast màu số dư âm/dương, độ rõ chữ trên nền canvas.

## Giai đoạn 5 — Backend Optimization (chỉ làm nếu thấy vấn đề thật khi test)
- [ ] Đo thử độ trễ Socket.IO trên production (Railway → client) — nếu ổn thì bỏ qua bước optimize sâu.
- [ ] Kiểm tra memory: room có bị dọn dẹp đúng khi hết người chơi không (tránh leak nếu server chạy lâu).
- [ ] Thêm rate limit nhẹ cho `ROLL_DICE` nếu lo ngại spam/cheat.
- [ ] Index database cho `userId`, `matchId` trong Prisma schema nếu chưa có (ảnh hưởng tới Match History – Task 13).

## Giai đoạn 6 — Hoàn thiện Task 16 (Deployment & README)
- [x] Đánh dấu Task 16 hoàn thành phần setup cơ bản.
- [ ] Viết README.md gồm: mô tả project, tech stack, sơ đồ kiến trúc (Client Phaser ⇄ Socket.IO Gateway ⇄ GameEngine ⇄ Prisma ⇄ Supabase), hướng dẫn chạy local, link demo live, `.env.example`.
- [ ] Chụp/quay gif gameplay ngắn để gắn vào README (tăng giá trị trình bày).
- [ ] Commit `Dockerfile`, `.dockerignore`, `vercel.json` vào đúng repo tương ứng.

> **Ghi chú**: Thứ tự khuyến nghị làm trong tuần: Giai đoạn 1 → 2 → 3 trước (để có bản demo chạy được sớm nhất), sau đó mới quay lại Giai đoạn 4-5 tinh chỉnh, cuối cùng chốt Giai đoạn 6.

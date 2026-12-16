# 📖 Tài Liệu Hướng Dẫn Gameplay — Monopoly Web Game

> Tài liệu này được viết bám sát trực tiếp vào source code (NestJS Backend + Phaser 3 Frontend). Mọi con số, điều kiện, và hành vi đều phản ánh đúng logic thực tế đang chạy.

---

## 1. Trước Khi Vào Game

### 1.1 Tạo tài khoản & Đăng nhập
- Người dùng đăng nhập bằng **Email + Mã OTP**. Mã OTP được gửi qua email và có thời hạn.
- Sau khi xác thực thành công, hệ thống cấp **JWT Token**, lưu vào `localStorage` với key `monopoly_jwt`.

### 1.2 Tham gia Phòng
Khi tham gia phòng, người chơi chọn 1 trong 2 role:

| Role | Giới hạn | Quyền |
|---|---|---|
| **PLAYER** (Người chơi) | Tối đa **8 người** | Tung xúc xắc, mua đất, thực hiện mọi hành động |
| **SPECTATOR** (Khán giả) | Không giới hạn | Chỉ xem, không ảnh hưởng vòng lặp lượt đi |

> **Code:** `room.service.ts` — nếu đã có đủ 8 `PLAYER`, server sẽ từ chối và yêu cầu tham gia dưới tư cách Khán giả.

### 1.3 Số dư ban đầu
Mỗi người chơi bắt đầu với **$1,500**.

---

## 2. Bàn Cờ (40 ô)

Bàn cờ gồm **40 ô** xếp vòng theo chiều kim đồng hồ. Dưới đây là danh sách đầy đủ từ source (`board.constant.ts`):

### Các ô góc đặc biệt

| Vị trí | Tên | Loại | Hiệu ứng |
|---|---|---|---|
| 0 | BẮT ĐẦU (GO) | GO | Đi qua hoặc đứng tại ô này nhận **$200** |
| 10 | Thăm Tù | JAIL | Chỉ đứng thăm, không bị ảnh hưởng |
| 20 | Bãi Đậu Xe | FREE_PARKING | Không có hiệu ứng gì |
| 30 | VÀO TÙ | GO_TO_JAIL | Lập tức bị đưa vào tù (ô 10) |

### Các ô Đất Màu (PROPERTY)

| Nhóm Màu | Vị trí | Tên | Giá Mua | Giá Nhà/KS |
|---|---|---|---|---|
| 🟤 Nâu | 1 | Đường Hà Nội | $60 | $50/nhà |
| 🟤 Nâu | 3 | Đường Hàng Bài | $60 | $50/nhà |
| 🔵 Xanh nhạt | 6 | Đường Đinh Tiên Hoàng | $100 | $50/nhà |
| 🔵 Xanh nhạt | 8 | Đường Cầu Gỗ | $100 | $50/nhà |
| 🔵 Xanh nhạt | 9 | Đường Lò Sũ | $120 | $50/nhà |
| 🩷 Hồng | 11 | Đường Bà Triệu | $140 | $100/nhà |
| 🩷 Hồng | 13 | Đường Phố Huế | $140 | $100/nhà |
| 🩷 Hồng | 14 | Đường Hàng Khay | $160 | $100/nhà |
| 🟠 Cam | 16 | Đường Lý Thường Kiệt | $180 | $100/nhà |
| 🟠 Cam | 18 | Đường Trần Hưng Đạo | $180 | $100/nhà |
| 🟠 Cam | 19 | Đường Hai Bà Trưng | $200 | $100/nhà |
| 🔴 Đỏ | 21 | Đường Nguyễn Du | $220 | $150/nhà |
| 🔴 Đỏ | 23 | Đường Trần Phú | $220 | $150/nhà |
| 🔴 Đỏ | 24 | Đường Điện Biên Phủ | $240 | $150/nhà |
| 🟡 Vàng | 26 | Đường Nguyễn Đình Chiểu | $260 | $150/nhà |
| 🟡 Vàng | 27 | Đường Võ Văn Tần | $260 | $150/nhà |
| 🟡 Vàng | 29 | Đường N.T.Minh Khai | $280 | $150/nhà |
| 🟢 Xanh lá | 31 | Đường Lê Lợi | $300 | $200/nhà |
| 🟢 Xanh lá | 32 | Đường Lê Duẩn | $300 | $200/nhà |
| 🟢 Xanh lá | 34 | Đường Nam Kỳ Khởi Nghĩa | $320 | $200/nhà |
| 🔷 Xanh đậm | 37 | Đường Nguyễn Huệ | $350 | $200/nhà |
| 🔷 Xanh đậm | 39 | Đường Đồng Khởi | $400 | $200/nhà |

### Các ô Bến Xe (RAILROAD)

| Vị trí | Tên | Giá Mua |
|---|---|---|
| 5 | Bến Xe Miền Bắc | $200 |
| 15 | Bến Xe Miền Nam | $200 |
| 25 | Bến Xe Miền Đông | $200 |
| 35 | Bến Xe Miền Tây | $200 |

### Các ô Tiện Ích (UTILITY)

| Vị trí | Tên | Giá Mua |
|---|---|---|
| 12 | Công Ty Điện Lực | $150 |
| 28 | Công Ty Cấp Nước | $150 |

### Các ô Thẻ Bài

| Vị trí | Loại |
|---|---|
| 2, 17, 33 | Khí Vận (Community Chest) |
| 7, 22, 36 | Cơ Hội (Chance) |

### Các ô Thuế

| Vị trí | Tên | Số tiền |
|---|---|---|
| 4 | Thuế Thu Nhập | $200 |
| 38 | Thuế Xa Xỉ | $100 |

---

## 3. Vòng Lặp Lượt Đi

### 3.1 Tung Xúc Xắc
Mỗi lượt, người chơi hiện tại ấn **"Tung Xúc Xắc"**. Server tung 2 viên xúc xắc (mỗi viên 1–6), cộng tổng và di chuyển quân cờ đi đúng số bước đó.

- **Tung ra Đôi (Double):** Hai viên giống nhau → được **tung thêm một lần nữa** ngay trong lượt đó.
- **Tung Đôi 3 lần liên tiếp:** Lập tức **bị đưa vào Tù** (ô 10), không di chuyển.

### 3.2 Đi qua ô BẮT ĐẦU (GO)
Nếu di chuyển vượt qua hoặc đúng ô 0 → nhận ngay **$200** từ ngân hàng.

> **Code:** `turn.service.ts` — `if (passedGo && !forceStayInJail) newBalance += 200`

### 3.3 Xử lý khi đáp xuống ô

Tùy loại ô, server xử lý theo bảng sau:

| Loại ô | Hành động xảy ra |
|---|---|
| **GO** | Nhận $200 (nếu đi qua) |
| **PROPERTY / RAILROAD / UTILITY trống** | Popup hỏi "Có muốn mua không?" |
| **PROPERTY / RAILROAD đã có chủ** | Phải trả tiền tô (Rent) cho chủ |
| **UTILITY đã có chủ** | Phải tung thêm xúc xắc rồi trả tiền tô tính theo công thức |
| **CHANCE** | Rút 1 thẻ Cơ Hội ngẫu nhiên |
| **COMMUNITY_CHEST** | Rút 1 thẻ Khí Vận ngẫu nhiên |
| **INCOME_TAX (ô 4)** | Tự động trừ $200 |
| **LUXURY_TAX (ô 38)** | Tự động trừ $100 |
| **GO_TO_JAIL (ô 30)** | Lập tức bị chuyển về ô 10, bắt đầu đếm lượt tù |
| **JAIL (ô 10)** | Chỉ đứng thăm, không có hiệu ứng |
| **FREE_PARKING (ô 20)** | Không có hiệu ứng gì |

---

## 4. Bất Động Sản

### 4.1 Mua Đất
Khi đáp vào ô đất trống, người chơi được hỏi có muốn mua không. Nếu **đồng ý mua**: trừ tiền đúng bằng giá niêm yết của ô.

### 4.2 Bỏ Qua → Đấu Giá
Nếu **từ chối mua**, mảnh đất đó **bắt buộc được đem ra Đấu Giá** ngay lập tức cho toàn bộ người chơi trong phòng.

- Giá khởi điểm đấu giá: **$10**
- Mỗi người lần lượt đặt cược hoặc bỏ qua (`pass`).
- Người **bỏ qua** bị loại khỏi phiên đấu giá đó.
- Phiên kết thúc khi chỉ còn **1 người đặt cược cao nhất** và tất cả người còn lại đã `pass`.
- Nếu không ai đặt cược: đất vẫn để trống, không ai sở hữu.

> **Code:** `action.service.ts` — `startAuction`, `placeBid`, `passBid`

### 4.3 Tiền Tô (Rent) — Đất Màu

| Tình huống | Công thức tính |
|---|---|
| Đất trống (0 nhà), không có bộ màu | `baseRent` |
| Đất trống (0 nhà), **có đủ bộ màu** | `rentWithColorSet` (thường gấp đôi baseRent) |
| 1 nhà | `rent1House` |
| 2 nhà | `rent2Houses` |
| 3 nhà | `rent3Houses` |
| 4 nhà | `rent4Houses` |
| Khách sạn (1 hotel) | `rentHotel` |

**Ví dụ — Đường Đồng Khởi (ô 39):**

| Loại | Tiền Tô |
|---|---|
| Không có bộ màu | $50 |
| Đủ bộ Xanh đậm | $100 |
| 1 nhà | $200 |
| 2 nhà | $600 |
| 3 nhà | $1,400 |
| 4 nhà | $1,700 |
| Khách sạn | $2,000 |

### 4.4 Tiền Tô — Bến Xe (RAILROAD)

Phụ thuộc vào **tổng số Bến Xe mà chủ đang sở hữu**:

| Số Bến Xe sở hữu | Tiền tô |
|---|---|
| 1 | $25 |
| 2 | $50 |
| 3 | $100 |
| 4 | $200 |

> Đặc biệt: Nếu dịch chuyển đến Bến Xe **bằng thẻ Cơ Hội** (ADVANCE_TO_NEAREST_RAILROAD), tiền tô bị **nhân đôi**.

### 4.5 Tiền Tô — Tiện Ích (UTILITY)

Người chơi phải **tung thêm xúc xắc** riêng để tính tiền tô:

| Số Tiện Ích chủ sở hữu | Công thức |
|---|---|
| 1 | Tổng 2 xúc xắc × **4** |
| 2 | Tổng 2 xúc xắc × **10** |

> Đặc biệt: Nếu dịch chuyển đến Tiện Ích **bằng thẻ Cơ Hội** (ADVANCE_TO_NEAREST_UTILITY), hệ số cố định là **×10** bất kể số tiện ích chủ có.

### 4.6 Xây Nhà & Nâng Cấp
Người chơi có thể xây nhà khi đang đứng trên mảnh đất của mình (sau khi đáp xuống):

- Xây từng bước: **nhà 1 → nhà 2 → nhà 3 → nhà 4 → Khách Sạn**
- Chi phí mỗi lần nâng cấp = `housePrice` của ô đó
- Khi đạt 4 nhà, lần nâng tiếp theo chuyển thành **1 Khách Sạn** (houses về 0, hotels lên 1)
- Giới hạn tối đa: **1 Khách Sạn** — không thể nâng thêm

> **Lưu ý:** Chỉ **đất màu (PROPERTY)** mới có thể xây nhà. Bến xe và tiện ích không xây được.

### 4.7 Thế Chấp (Mortgage) & Chuộc Lại (Unmortgage)
Khi cần tiền gấp, người chơi có thể thế chấp đất:

- **Điều kiện thế chấp:** Đất phải trống (không có nhà/khách sạn), chưa bị thế chấp.
- **Tiền nhận:** = `giá mua / 2`
- **Đất bị thế chấp:** Người khác đi vào không phải trả tiền tô.
- **Chuộc lại:** Chi phí = `(giá mua / 2) × 1.1` (làm tròn lên)

---

## 5. Thẻ Bài

### 5.1 Thẻ Cơ Hội (10 thẻ)

| Thẻ | Hành động |
|---|---|
| Tiến về ô BẮT ĐẦU (Nhận $200) | Di chuyển về ô 0 (luôn nhận $200) |
| Ngân hàng trả lãi cổ phần, nhận $50 | +$50 |
| Vi phạm giao thông, phạt $15 | -$15 |
| Bị bắt vì tội gây rối, VÀO TÙ ngay lập tức | Vào tù |
| Sửa chữa cầu đường, trả $100 | -$100 |
| Lùi lại 3 ô | Di chuyển lùi 3 bước |
| Đã trúng cử Chủ Tịch HĐQT, trả mỗi người chơi $50 | Trả $50 × (số người còn lại) |
| Di chuyển đến Ga Tàu gần nhất | Tiến đến Bến Xe gần nhất phía trước |
| Di chuyển đến Công ty Tiện ích gần nhất | Tiến đến Tiện Ích gần nhất phía trước |
| Thẻ Miễn Vào Tù | Giữ thẻ, dùng khi cần ra tù miễn phí |

### 5.2 Thẻ Khí Vận (7 thẻ)

| Thẻ | Hành động |
|---|---|
| Nhận tiền thừa từ bệnh viện, lấy $100 | +$100 |
| Bán cổ phiếu, nhận $25 | +$25 |
| Chi phí học tập, trả $50 | -$50 |
| Trúng giải nhì cuộc thi sắc đẹp, nhận $10 | +$10 |
| Đi đến ô Bến Xe Miền Nam (ô 15) | Di chuyển đến ô 15 |
| Hôm nay là sinh nhật của bạn, nhận $10 từ mỗi người chơi | Thu $10 × (số người còn lại) |
| Thẻ Miễn Vào Tù | Giữ thẻ, dùng khi cần ra tù miễn phí |

> **Lưu ý thẻ di chuyển:** Nếu điểm đến nhỏ hơn vị trí hiện tại (đi ngược qua ô GO), người chơi **nhận $200** — ngoại trừ thẻ GO_TO_JAIL (ô 10).

---

## 6. Hệ Thống Tù

### 6.1 Bị Vào Tù Khi Nào?
- Đáp xuống ô **VÀO TÙ (ô 30)**
- Rút thẻ Cơ Hội có nội dung **"Bị bắt vì tội gây rối"**
- Tung xúc xắc ra **Đôi 3 lần liên tiếp** trong cùng 1 ván

### 6.2 Hành vi khi ở tù
Khi `jailTurns > 0`, người chơi **không di chuyển** trong lượt đó. Thay vào đó phải chọn 1 trong 3 cách ra tù:

| Cách | Điều kiện | Hành vi |
|---|---|---|
| **Trả phạt $50** | Có đủ $50 | Ngay lập tức ra tù, lượt tiếp theo đi bình thường |
| **Dùng thẻ Miễn Vào Tù** | Có thẻ trong tay | Ra tù ngay, tiêu hết 1 thẻ |
| **Tung xúc xắc ra Đôi** | Không cần điều kiện | Tung ngay trong lượt tù; nếu ra Đôi thì được đi |

### 6.3 Quá 3 lượt không thoát được
Nếu ở tù đủ **3 lượt** mà không tung ra Đôi → lượt thứ 3 **bắt buộc trả $50** và ra tù, di chuyển bình thường theo kết quả xúc xắc vừa tung.

> **Code:** `turn.service.ts` — `if (currentJailTurns >= 3) { newBalance -= 50; currentJailTurns = 0; }`

---

## 7. Phá Sản & Kết Thúc Game

### 7.1 Tuyên Bố Phá Sản
Người chơi có thể **chủ động tuyên bố phá sản** bất kỳ lúc nào trong lượt của mình. Hệ quả:
- Tất cả bất động sản bị xóa khỏi hệ thống (trả về dạng đất trống)
- Người chơi bị loại khỏi bàn cờ (`isBankrupt = true`)
- **Không có cơ chế chuyển tài sản** giữa người chơi

> **Lưu ý:** Khi rời phòng giữa chừng (`leaveRoom`), hệ thống xử lý như **Phá Sản**.

### 7.2 Kết Thúc Game Tự Động
Game kết thúc khi chỉ còn **1 người chơi không phá sản** — người đó thắng.

### 7.3 Bỏ Phiếu Nghỉ Game Sớm (Vote End Game)
Người chơi có thể đề xuất kết thúc game sớm. Ngưỡng đồng thuận: **≥ 75% tổng số người chơi đang còn hoạt động** (làm tròn lên).

> **Ví dụ:** 4 người chơi → cần ≥ 3 phiếu để kết thúc sớm.

Nếu không đủ phiếu, bỏ phiếu bị hủy, game tiếp tục.

### 7.4 Bảng Xếp Hạng (Leaderboard)
Khi game kết thúc (dù theo cách nào), hệ thống tính điểm cho mỗi người chơi dựa trên **Tổng Tài Sản**:

```
Tổng Tài Sản = Tiền mặt + (Số lô đất × $100) + (Số nhà × $50) + (Số khách sạn × $250)
```

- Người phá sản được tính tổng tài sản = **-1** (xếp cuối)
- Lịch sử thắng/thua được lưu vào Database

---

## 8. Luồng Chuyển Lượt

```
Người A tung xúc xắc
    │
    ├─ Ra Đôi? ──Yes──► Di chuyển, xử lý ô, hoàn thành hành động → A được tung lại
    │                    (Nếu đây là Đôi lần 3 → VÀO TÙ, chuyển sang B)
    │
    └─ Không Đôi──► Di chuyển, xử lý ô, hoàn thành hành động → Chuyển sang B
```

Thứ tự lượt được xác định theo `turnOrder` — thứ tự vào phòng của mỗi người chơi. Người chơi phá sản bị bỏ qua.

---

## 9. Tính Năng Tự Động Khôi Phục (Reconnection)

Nếu người chơi thoát giữa chừng hoặc ấn F5:
- Khi vào lại, hệ thống tự động tải lại toàn bộ `GameState` từ server (vị trí quân cờ, số dư, trạng thái ô đất, lượt hiện tại...)
- Nếu đang có hành động đang chờ xử lý (`pendingActionData`), giao diện sẽ khôi phục đúng popup tương ứng (mua đất, trả tô, thẻ bài, đấu giá...)

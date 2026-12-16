# 📋 GAME RULES – MONOPOLY (CỜ TỶ PHÚ)
> Tài liệu hoàn chỉnh dành cho `GameEngine` – bao gồm luật cơ bản, ngoại lệ và các trường hợp đặc biệt.

---

## 1. TỔNG QUAN

**Monopoly** (Cờ Tỷ Phú) là trò chơi bất động sản kinh điển dành cho **2–8 người chơi**. Mục tiêu là trở thành người **giàu nhất** bằng cách mua, phát triển và thu tiền thuê bất động sản, trong khi đẩy các đối thủ vào tình trạng **phá sản**.

### Thành phần bộ cờ
- 1 Bảng cờ 40 ô (hình vuông, di chuyển theo chiều kim đồng hồ)
- 2 viên xúc xắc (mỗi mặt 1–6 nút)
- 6–8 quân cờ đại diện người chơi
- Tiền giả các mệnh giá: $1, $5, $10, $20, $50, $100, $500, $1000
- 28 thẻ Bằng Khoán bất động sản (Title Deed)
- 32 ngôi nhà + 12 khách sạn
- Bộ thẻ Cơ Hội (Chance) – 16 thẻ
- Bộ thẻ Khí Vận / Rương Cộng Đồng (Community Chest) – 16 thẻ
- 1 khay Ngân Hàng

---

## 2. THIẾT LẬP TRƯỚC KHI CHƠI

### 2.1 Chuẩn bị bàn cờ
- Đặt bảng cờ lên bàn phẳng.
- Trộn thẻ **Cơ Hội** và đặt úp tại các ô `?` màu cam.
- Trộn thẻ **Khí Vận** và đặt úp tại các ô rương kho báu màu xanh.
- Tất cả thẻ Bằng Khoán bất động sản giao cho **Ngân Hàng** quản lý.

### 2.2 Chỉ định Ngân Hàng (Banker)
- Một người chơi đảm nhận vai trò **Ngân Hàng** kiêm trọng tài.
- Ngân Hàng quản lý: tiền, thẻ Bằng Khoán, nhà, khách sạn, và điều hành đấu giá.
- Ngân Hàng **không được phép phá sản** – nếu cạn tiền, tự viết phiếu.
- Người chơi kiêm Ngân Hàng phải tách biệt tài sản cá nhân và ngân quỹ ngân hàng.

### 2.3 Phát tiền ban đầu
Mỗi người chơi nhận **$1,500** từ Ngân Hàng gồm:

| Mệnh giá | Số lượng |
|----------|----------|
| $500     | 2 tờ     |
| $100     | 4 tờ     |
| $50      | 1 tờ     |
| $20      | 2 tờ     |
| $10      | 2 tờ     |
| $5       | 2 tờ     |
| $1       | 5 tờ     |

### 2.4 Xác định người đi trước
- Tất cả người chơi **cùng tung xúc xắc một lần**.
- Người có **tổng điểm cao nhất** đi trước.
- Trường hợp hòa: những người hòa tung lại cho đến khi có người thắng.
- Lượt chơi tiếp tục **theo chiều kim đồng hồ**.

---

## 3. SƠ ĐỒ BÀN CỜ (40 Ô)

```
[GO] → Bất động sản → Khí Vận → Thuế → Ga tàu
→ Cơ Hội → ... → [Thăm Tù / Just Visiting]
→ ... → [Bãi Đậu Xe Miễn Phí]
→ ... → [Vào Tù!]
→ ... → quay về [GO]
```

### Loại ô và chức năng

| Loại ô | Số lượng | Chức năng |
|--------|----------|-----------|
| GO (Xuất phát) | 1 | Nhận $200 mỗi lần đi qua hoặc dừng |
| Bất động sản màu | 22 | Mua, xây nhà/khách sạn, thu tiền thuê |
| Ga tàu (Railroad) | 4 | Mua và thu tiền thuê theo số ga sở hữu |
| Công ty tiện ích (Utility) | 2 | Điện & Nước – thu tiền theo xúc xắc |
| Cơ Hội (Chance) | 3 | Rút thẻ và thực hiện lệnh |
| Khí Vận (Community Chest) | 3 | Rút thẻ và thực hiện lệnh |
| Thuế Thu Nhập (Income Tax) | 1 | Nộp $200 hoặc 10% tài sản |
| Thuế Xa Xỉ (Luxury Tax) | 1 | Nộp $100 cố định |
| Thăm Tù (Just Visiting) | 1 | Không có hiệu lực gì |
| Vào Tù (Go to Jail) | 1 | Lập tức bị bắt vào tù |
| Bãi Đậu Xe Miễn Phí (Free Parking) | 1 | Không có hiệu lực (luật gốc) |

---

## 4. LUỒNG MỘT LƯỢT CHƠI

```
[Bắt đầu lượt] 
  → Tung xúc xắc
  → Di chuyển quân cờ
  → Xử lý ô dừng
  → Giao dịch tùy chọn (mua/bán/đàm phán)
  → Kết thúc lượt → Người kế tiếp
```

---

## 5. TUNG XÚC XẮC & DI CHUYỂN

### 5.1 Quy tắc tung xúc xắc
- Người chơi tung **2 viên xúc xắc** và di chuyển đúng tổng số ô.
- `newPosition = (currentPosition + diceSum) % 40`
- Nếu xúc xắc **lăn ra khỏi bàn cờ** hoặc **không nằm phẳng**: tung lại, không tính lần đó.

### 5.2 Xúc xắc đôi (Doubles)
- Tung được **hai mặt bằng nhau** → **được tung thêm một lần nữa** sau khi xử lý ô dừng.
- Nếu tung xúc xắc đôi **3 lần liên tiếp trong cùng một lượt** → **bị bắt vào Tù ngay lập tức**, không di chuyển thêm.

> ⚠️ **Exception:** Không được tung thêm nếu lần tung đôi đó khiến người chơi vào Tù. Lượt kết thúc ngay.

### 5.3 Đi qua ô GO
- Mỗi lần **đi qua** hoặc **dừng đúng** ô GO: nhận **$200** từ Ngân Hàng.
- Nếu thẻ Cơ Hội / Khí Vận dịch chuyển người chơi qua GO: **vẫn nhận $200**.
- Nếu thẻ chỉ định "đi thẳng đến GO" (Advance to GO): cũng nhận $200.

> ⚠️ **Exception:** Nếu bị đưa vào Tù bằng thẻ hoặc ô "Go to Jail" → **KHÔNG nhận $200** dù đi qua GO.

---

## 6. CÁC LOẠI Ô VÀ XỬ LÝ

### 6.1 Ô Bất Động Sản (Property)

#### Khi ô chưa có chủ:
- Người chơi **có quyền mua** với giá in trên bảng cờ (trả cho Ngân Hàng, nhận thẻ Bằng Khoán).
- Nếu **không muốn mua** → ô được đem ra **đấu giá** (xem mục 12).

#### Khi ô đã có chủ:
- Người dừng phải trả **tiền thuê** cho chủ sở hữu theo mức in trên thẻ Bằng Khoán.
- Tiền thuê **tăng gấp đôi** nếu chủ sở hữu có đủ tất cả ô cùng màu (Color Group / Monopoly), kể cả chưa có nhà.
- Tiền thuê **tiếp tục tăng** theo số nhà và khách sạn được xây.

> ⚠️ **Exceptions thuê nhà:**
> - Nếu thẻ Bằng Khoán đang **bị thế chấp** (úp xuống): **không được thu tiền thuê**.
> - Chủ sở hữu phải **yêu cầu tiền thuê** trước khi người tiếp theo tung xúc xắc, nếu không sẽ **mất quyền thu** trong lượt đó.
> - Hai người chơi **không thể đồng ý miễn tiền thuê** cho nhau – đây là quy tắc bắt buộc.

### 6.2 Ô Ga Tàu (Railroad) – 4 ga

| Số ga sở hữu | Tiền thuê |
|--------------|-----------|
| 1 ga         | $25       |
| 2 ga         | $50       |
| 3 ga         | $100      |
| 4 ga         | $200      |

> ⚠️ **Exception:** Nếu một thẻ Cơ Hội dịch chuyển người chơi đến ga tàu, tiền thuê **nhân đôi** (gấp 2 mức thông thường).

### 6.3 Ô Công Ty Tiện Ích (Utility) – Điện & Nước

| Số công ty sở hữu | Cách tính thuê |
|-------------------|----------------|
| 1 công ty         | Tổng xúc xắc × 4 |
| 2 công ty         | Tổng xúc xắc × 10 |

> Người dừng ô sẽ **tung lại xúc xắc** để tính tiền thuê (không dùng kết quả xúc xắc lúc di chuyển).

### 6.4 Ô Thuế

**Thuế Thu Nhập (Income Tax – ô số 4):**
- Người chơi chọn: nộp **$200 cố định** hoặc **10% tổng tài sản**.
- Tổng tài sản = tiền mặt + giá trị bất động sản (theo giá mua gốc) + giá trị nhà/khách sạn.
- Phải **khai báo lựa chọn trước** khi tính toán – không được đổi sau khi đã tính.

**Thuế Xa Xỉ (Luxury Tax – ô số 38):**
- Nộp **$100** cố định cho Ngân Hàng.

### 6.5 Ô Bãi Đậu Xe Miễn Phí (Free Parking)
- Theo **luật chính thức**: không có hiệu lực gì, người chơi chỉ nghỉ lượt.
- **Luật nhà (house rule phổ biến):** Toàn bộ tiền thuế và phạt trong game được gom vào đây, người dừng lấy toàn bộ số tiền đó. *(Chú ý: đây không phải luật gốc.)*

---

## 7. XÂY NHÀ VÀ KHÁCH SẠN

### 7.1 Điều kiện xây nhà
- Phải **sở hữu toàn bộ ô cùng màu** (Color Group).
- Không có ô nào trong nhóm đang **bị thế chấp**.
- Xây trong **lượt của mình**, trước hoặc sau khi tung xúc xắc.

### 7.2 Quy tắc xây đều (Even Building Rule)
- Xây nhà phải **đồng đều** giữa các ô trong cùng nhóm màu.
- Không được xây 2 nhà trên một ô khi ô còn lại chưa có 1 nhà.
- Phá nhà cũng phải **dỡ đều** theo chiều ngược lại.

> ⚠️ **Exception:** Nếu ngân hàng **hết nhà**: người chơi phải chờ cho đến khi có nhà được trả lại (do người khác phá hoặc phá sản). **Không được dùng khách sạn thay nhà** khi chưa đủ 4 nhà theo quy trình.

### 7.3 Xây khách sạn
- Phải có đủ **4 nhà** trên một ô → trả 4 nhà về Ngân Hàng và mua 1 khách sạn.
- Mỗi ô **chỉ được có 1 khách sạn** tối đa.
- Nếu ngân hàng **hết khách sạn**: giữ nguyên 4 nhà cho đến khi có khách sạn được trả lại.

### 7.4 Phá nhà / khách sạn
- Bán lại cho Ngân Hàng với giá **bằng một nửa** giá mua.
- Khách sạn khi phá: nếu ngân hàng không đủ 4 nhà để đổi lại → người chơi **không thể phá khách sạn** cho đến khi có đủ nhà.

---

## 8. THẾ CHẤP (Mortgage)

### 8.1 Thế chấp bất động sản
- Người chơi có thể thế chấp bất động sản với Ngân Hàng để lấy **50% giá mua gốc**.
- Lật ngược thẻ Bằng Khoán (đặt úp) để đánh dấu đã thế chấp.
- Bất động sản đang thế chấp **không thu được tiền thuê**.

> ⚠️ **Exception:** Không thể thế chấp ô nào trong nhóm màu **khi còn nhà/khách sạn** trên bất kỳ ô nào trong nhóm đó. Phải phá hết nhà trước.

### 8.2 Chuộc lại tài sản
- Trả lại **giá thế chấp + 10% lãi** cho Ngân Hàng để chuộc.
- Ví dụ: thế chấp $100 → chuộc lại $110.

### 8.3 Mua tài sản đang thế chấp từ người khác
- Người mua nhận tài sản đang thế chấp.
- **Ngay lập tức** phải trả **10% lãi** cho Ngân Hàng (dù không chuộc ngay).
- Nếu muốn chuộc ngay: trả thêm giá thế chấp gốc.

---

## 9. TRAO ĐỔI (Trading)

- Người chơi có thể **đàm phán trao đổi** bất động sản, tiền, thẻ "Get Out of Jail Free" với nhau **bất kỳ lúc nào trong lượt của mình**.
- **Không được tặng tiền hoặc tài sản** miễn phí để "cứu" người khác (anti-colluding rule).
- Mọi giao dịch phải được **cả hai bên đồng ý**.

> ⚠️ **Exception:** Bất động sản đang có nhà/khách sạn **không thể mua bán trực tiếp**. Phải phá nhà trước rồi mới giao dịch.

---

## 10. ĐI TÙ (Jail)

### 10.1 Các trường hợp vào tù
Người chơi bị đưa vào Tù khi:

| Tình huống | Xử lý |
|------------|-------|
| Dừng đúng ô "Go to Jail" (ô số 30) | Vào tù ngay, không nhận $200 |
| Rút thẻ Cơ Hội / Khí Vận có lệnh "Vào Tù" | Vào tù ngay, không nhận $200 |
| Tung xúc xắc đôi **3 lần liên tiếp** trong cùng lượt | Vào tù ngay, không di chuyển lần thứ 3 |

> ⚠️ **Lưu ý:** Đi qua ô "Just Visiting" (góc thăm tù) **không phải vào tù**.

### 10.2 Trong khi ở tù
- Người chơi bị giam **tối đa 3 lượt**.
- Trong khi ở tù: **vẫn được thu tiền thuê** từ tài sản của mình, **vẫn được mua bán**, trao đổi.
- Không di chuyển trên bàn cờ cho đến khi ra tù.

### 10.3 Cách ra tù
Người chơi phải thực hiện **một trong các cách** sau để ra tù:

1. **Tung xúc xắc đôi:** Ra tù và di chuyển theo tổng xúc xắc. Không được tung thêm lần nữa trong lượt đó.
2. **Dùng thẻ "Get Out of Jail Free":** Sử dụng thẻ (của mình hoặc mua từ người khác), trả về đáy bộ bài. Ra tù và tung xúc xắc bình thường.
3. **Trả tiền bảo lãnh $50:** Phải trả **trước khi tung xúc xắc**. Sau đó tung bình thường và di chuyển.

> ⚠️ **Exception – Hết 3 lượt không ra được:**
> - Sau lượt thứ 3, nếu vẫn không tung được đôi → **bắt buộc trả $50** và di chuyển theo tổng xúc xắc lần tung thứ 3.
> - Không còn lựa chọn nào khác.

---

## 11. THẺ CƠ HỘI & KHÍ VẬN

### 11.1 Quy tắc rút thẻ
- Khi dừng ô Cơ Hội hoặc Khí Vận: rút thẻ **trên cùng** của bộ bài tương ứng.
- Thực hiện lệnh trên thẻ **ngay lập tức**.
- Đặt thẻ **úp xuống dưới cùng** của bộ bài sau khi dùng xong.

### 11.2 Thẻ "Get Out of Jail Free"
- Giữ thẻ này **cho đến khi sử dụng**.
- Có thể **bán hoặc trao đổi** với người chơi khác với bất kỳ giá nào.

### 11.3 Các lệnh thẻ thường gặp (Cơ Hội)
- **Advance to GO:** Đi thẳng đến GO, nhận $200.
- **Go to Jail:** Vào tù ngay (không nhận $200).
- **Go back 3 spaces:** Lùi 3 ô (xử lý ô mới bình thường).
- **Advance to nearest Railroad:** Đến ga tàu gần nhất. Nếu ga đó đã có chủ → trả tiền thuê **gấp đôi**.
- **Advance to nearest Utility:** Đến công ty tiện ích gần nhất. Nếu đã có chủ → tung xúc xắc mới và trả **10 lần** tổng xúc xắc.
- **Pay each player $50:** Trả $50 cho từng người chơi khác.
- **Collect $150:** Nhận $150 từ Ngân Hàng.
- **Make general repairs:** Trả $25/nhà và $100/khách sạn đang sở hữu.

### 11.4 Các lệnh thẻ thường gặp (Khí Vận)
- **Bank error in your favor – collect $200.**
- **Doctor's fee – pay $50.**
- **From sale of stock – collect $50.**
- **You are assessed for street repairs:** Trả $40/nhà và $115/khách sạn.
- **Pay school fees – $150.**
- **Receive for services – $25.**
- **You inherit $100.**
- **Life insurance matures – collect $100.**

> ⚠️ **Exception di chuyển bởi thẻ:** Nếu thẻ dịch chuyển người chơi **qua ô GO** → vẫn nhận $200. Nếu thẻ đưa thẳng vào Tù → **không nhận $200**.

---

## 12. ĐẤU GIÁ (Auction)

### 12.1 Khi nào đấu giá xảy ra?
- Người chơi dừng trên ô bất động sản chưa có chủ nhưng **từ chối mua**.
- Ngân Hàng lập tức mở **phiên đấu giá công khai**.

### 12.2 Quy tắc đấu giá
- **Tất cả người chơi** đều có thể tham gia đấu giá, kể cả người vừa từ chối mua.
- Giá khởi điểm: **bất kỳ mức giá nào** (có thể bắt đầu từ $1).
- Người trả giá cao nhất **thắng và phải thanh toán ngay** cho Ngân Hàng.
- Nếu không ai trả giá → ô đất tiếp tục thuộc Ngân Hàng.

> ⚠️ **Exception:** Người thắng đấu giá phải có đủ tiền mặt để thanh toán. Nếu không đủ → **mất quyền mua**, đấu giá lại với những người còn lại.

---

## 13. PHÁ SẢN (Bankruptcy)

### 13.1 Khi nào phá sản?
Người chơi phá sản khi **không thể trả** khoản nợ ngay cả sau khi:
- Thế chấp tất cả tài sản.
- Bán nhà/khách sạn về Ngân Hàng.

### 13.2 Phá sản do người chơi khác
- **Toàn bộ tài sản** (tiền, bất động sản, thẻ Get Out of Jail Free) chuyển cho **chủ nợ**.
- Bất động sản đang thế chấp chuyển nhượng kèm nghĩa vụ nộp **10% lãi** cho Ngân Hàng.
- Chủ nợ không phải chuộc ngay, nhưng phải chuộc trước khi xây nhà.

### 13.3 Phá sản do Ngân Hàng (thuế, thẻ phạt)
- Toàn bộ tài sản **trả về Ngân Hàng**.
- Bất động sản được đem ra **đấu giá** cho các người chơi còn lại.
- Nhà/khách sạn trả về kho Ngân Hàng.

### 13.4 Loại khỏi trò chơi
- Người phá sản **rút lui hoàn toàn** khỏi cuộc chơi.
- Quân cờ được bỏ ra khỏi bảng.

---

## 14. ĐIỀU KIỆN THẮNG CUỘC

### 14.1 Thắng thông thường
- **Chỉ còn 1 người chưa phá sản** → người đó thắng.

### 14.2 Thắng theo giới hạn thời gian
- Nhóm đã thỏa thuận trước về thời gian chơi (VD: 1 tiếng, 2 tiếng).
- Khi hết giờ: người có **tổng tài sản lớn nhất** thắng.
- Tổng tài sản = tiền mặt + giá trị thị trường bất động sản + giá trị nhà/khách sạn + (50% giá trị tài sản đang thế chấp).

---

## 15. TỔNG HỢP CÁC EXCEPTION QUAN TRỌNG

| Tình huống | Quy tắc |
|------------|---------|
| Đi qua GO bằng thẻ | Vẫn nhận $200 |
| Vào Tù bằng thẻ / ô Go to Jail | Không nhận $200 kể cả đi qua GO |
| Xúc xắc đôi lần 3 | Vào tù ngay, không di chuyển |
| Xúc xắc rơi khỏi bàn | Tung lại toàn bộ |
| Chủ sở hữu không yêu cầu thuê trước lượt kế | Mất quyền thu lần đó |
| Bất động sản bị thế chấp | Không thu được tiền thuê |
| Ngân hàng hết nhà | Phải chờ, không dùng khách sạn thay thế |
| Ngân hàng hết khách sạn | Giữ 4 nhà, chờ có khách sạn |
| Phá sản do Ngân hàng | Tài sản đấu giá, không chuyển cho ai |
| Phá sản do người chơi | Toàn bộ tài sản chuyển cho chủ nợ |
| Ô đất có nhà không thể giao dịch | Phải phá nhà trước |
| Ra tù sau 3 lượt thất bại | Bắt buộc trả $50 và đi |
| Thế chấp khi còn nhà trên nhóm màu | Không được phép – phải phá nhà trước |
| Mua tài sản thế chấp từ người khác | Ngay lập tức nộp 10% lãi cho Ngân Hàng |
| Không ai trả giá trong đấu giá | Ô đất tiếp tục thuộc Ngân Hàng |
| Thắng đấu giá nhưng không đủ tiền | Mất quyền mua, đấu giá lại |

---

## 16. MAPPING VỚI GAMEENGINE

| Task | Module | Mô tả |
|------|--------|-------|
| Task 3 | `Board`, `Dice`, `Payment` | Bàn cờ 40 ô, tung xúc xắc, thu/trả tiền |
| Task 10 | `JailManager`, `CardDeck` | Logic vào tù, ra tù, rút thẻ Cơ Hội/Khí Vận |
| Task 12 | `AuctionManager` | Điều hành đấu giá khi từ chối mua |
| Mở rộng | `MortgageManager` | Thế chấp, chuộc lại, chuyển nhượng thế chấp |
| Mở rộng | `BuildingManager` | Xây/phá nhà-khách sạn, kiểm tra Even Building |
| Mở rộng | `TradeManager` | Đàm phán và trao đổi giữa người chơi |
| Mở rộng | `BankruptcyResolver` | Xử lý phá sản, phân phối tài sản |

---

*Tài liệu tham khảo: Luật chính thức Monopoly (Hasbro/Parker Brothers), mykingdom.com.vn, rubikonline.vn, thienduongtrochoi.com.vn*
# Khảo sát thị trường: tập luyện, hồi phục, thói quen & game hoá

Cập nhật: 10/12/2026. File này là **đầu vào thiết kế**, chưa phải quyết định. Mọi đề xuất ở §5 chưa có mã; chủ dự án chốt rồi mới đưa vào `FEATURES.md`.

## 0. Phạm vi và cách đọc

- **23 app**, chia 4 nhóm: tập gym (8), hồi phục / sức khoẻ (7), thói quen / tập trung / game hoá (7), cộng đồng (Strava).
- **Nguồn**: trang chính thức, trung tâm trợ giúp, App Store (cửa hàng Mỹ), bài báo khoa học. Bài review bên thứ ba chỉ dùng khi không có nguồn chính thức, và ghi rõ.
- **Giá**: USD, cửa hàng Mỹ, tại ngày đọc. Giá đổi theo vùng và theo thời gian. Khi các nguồn lệch nhau thì ghi khoảng.
- **Bản quyền**: chỉ rút **mẫu thiết kế**. Ví dụ câu chữ trong file do AuraFit tự viết, không chép của app khác.
- Số trong ngoặc vuông `[n]` trỏ tới §6 Nguồn.

**Ký hiệu trong bảng**

| Ký hiệu | Nghĩa |
|---|---|
| ✅ | Có, đã thấy trong nguồn |
| ◐ | Có một phần, hoặc gián tiếp |
| — | Không thấy trong mô tả chính thức (có thể chưa có) |
| ? | Chưa kiểm chứng |

## 1. Bảng so sánh

### 1a. App tập gym

| App | Ghi set | Đồng hồ nghỉ | Giáo án tự sinh | Tăng tải tự động | Bản đồ cơ / hồi phục | Readiness | Thiết bị | Thử thách | Social | Widget / Live Activity | Giá (USD) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Fitbod** [1–4] | ✅ | ✅ (trên Watch, đồng hồ dừng khi màn tối) | ✅ sinh từng buổi, ưu tiên cơ đã hồi phục | ✅ | ✅ % hồi phục từng nhóm cơ, tính cả cardio, **sửa tay được** | ◐ chỉ hồi phục cơ | Apple Watch, Apple Health, Health Connect, Fitbit, Strava | ? | ? | Widget ✅ · Live Activity ✅ | 15,99/tháng · 95,99/năm · thử 7 ngày |
| **Hevy** [5–7] | ✅ | ✅ tự chạy, ±15 giây, bỏ qua, mặc định theo bài | ◐ Hevy Trainer (Pro) | ? | ◐ thống kê theo nhóm cơ; heat map ? | — | Apple Watch, Apple Health | ◐ bảng xếp hạng bạn bè 38 bài | ✅ feed, like, bình luận, Discover, hồ sơ riêng tư | Live Activity ✅ (ghi set từ màn khoá) · complication Watch | Miễn phí · Pro 2,99–3,99/tháng · 23,99/năm · 74,99 trọn đời |
| **Strong** [8] | ✅ + máy tính bánh tạ, máy tính set khởi động | ✅ tự đếm | — | — | — | — | Apple Watch (dùng không cần iPhone), Apple Health | — | ◐ chỉ chia sẻ | Widget lịch / streak tuần ✅ · Live Activity nghỉ ✅ | Miễn phí (3 routine) · Pro 4,99/tháng · 29,99/năm · ~99,99 trọn đời |
| **JEFIT** [9] | ✅ | ? | ✅ thư viện giáo án + Adaptive Plan bằng AI | ✅ (Elite) | ✅ biểu đồ cơ sẵn sàng / cần nghỉ | ? | ? | ? | ? | ? | Elite ~12,99/tháng · 69,99/năm (nguồn bên thứ ba) |
| **Alpha Progression** [10] | ✅ + RIR tuỳ chọn | ? | ✅ (Pro), có chu kỳ + tuần giảm tải | ✅ gợi ý tiến triển | ? | — | **Không** có app Watch | ? | ? | ? | Pro 12,99/tháng · 79,99/năm |
| **RP Hypertrophy** [11] | ✅ (có myorep) | ? | ✅ 45+ giáo án + trình tạo chu kỳ | ✅ chỉnh theo phản hồi pump / đau mỏi / đau khớp / khối lượng | ◐ mốc khối lượng tuần | ◐ phản hồi chủ quan | Chỉ iPhone | — | — | ? | 34,99/tháng · 299,99/năm |
| **Ladder** [12] | ? | ? | ◐ HLV người soạn, tập theo "team" | ? | ? | ? | ? | ? | ✅ chat với đồng đội | ? | ~29,99/tháng · năm 180–200 (nguồn lệch) |
| **Future** [13] | ? | ? | ◐ HLV người soạn 1:1 | ◐ do HLV chỉnh | ? | ? | ? | ? | ◐ nhắn với HLV | ? | 149–199/tháng (nguồn lệch) |

### 1b. App hồi phục / sức khoẻ tổng thể và cộng đồng

| App | Ghi set | Đồng hồ nghỉ | Giáo án tự sinh | Tăng tải tự động | Bản đồ cơ / hồi phục | Readiness | Thiết bị | Thử thách | Social | Widget / Live Activity | Giá (USD) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Whoop** [14–16] | ✅ Strength Trainer (set, rep, tạ) | ? | ? | ? | ◐ "tải cơ" (muscular load) cho cả buổi | ✅ Recovery + Journal hành vi | Vòng Whoop | ? | ? | ? | One 199 · Peak 239 · Life 359 /năm (gồm thiết bị) |
| **Oura** [17–20] | — | — | — | — | — | ✅ Readiness nhiều yếu tố + **Rest Mode** | Nhẫn Oura | ? | ✅ Circles: chia sẻ 3 điểm, thả emoji | ? | 5,99/tháng · 69,99/năm + nhẫn; không trả phí vẫn xem 3 điểm |
| **Garmin Connect** [21–23] | ? | ? | ? | ? | ? | ✅ Training Readiness 1–100, 5 vùng màu; Body Battery | Đồng hồ Garmin | ✅ huy hiệu có điểm + level, thử thách tháng | ◐ thử thách cùng bạn | ? | Miễn phí · Connect+ 6,99/tháng · 69,99/năm |
| **Apple Fitness / Health** [24–27] | ◐ ghi buổi + điểm nỗ lực 1–10 | — | ◐ Custom Plans (Fitness+) | — | — | ◐ Training Load 7/28 ngày, Vitals | Apple Watch | ✅ awards, thi đua 7 ngày | ✅ chia sẻ vòng hoạt động | ? | Miễn phí · Fitness+ 9,99/tháng · 79,99/năm |
| **Bevel** [28] | ✅ Strength Builder 700+ bài | ✅ | ◐ tự cập nhật mẫu buổi sau mỗi lần tập | ◐ | ◐ "độ tươi cơ" theo nhóm cơ | ✅ Recovery + Energy Bank + Strain mục tiêu | Apple Watch | ? | ? | Widget ✅ · Live Activity ✅ | Pro 14,99/tháng · 99,99/năm (US); vùng khác 5,99 / 49,99 |
| **Athlytic** [29] | — | — | — | — | — | ✅ Recovery từ HRV + nhịp tim nghỉ → khoảng gắng sức mục tiêu | Apple Watch | ? | ? | 24 widget + màn khoá ✅ · LA ? | 4,99/tháng · 29,99/năm |
| **Gentler Streak** [30] | ◐ ghi buổi + RPE, không ghi set | — | ◐ gợi ý vận động / đẩy / nghỉ | — | — | ◐ "Activity Path" so với mức lành mạnh của bạn | Apple Watch / Health, dữ liệu trên máy, không cần tài khoản | ? | ◐ chia sẻ ảnh tổng kết | Widget ✅ · LA ✅ | 8,99/tháng · 39,99/năm |
| **Strava** [31–33] | ? | ? | — | — | — | — | Nhiều thiết bị (?) | ✅ thử thách miễn phí; thử thách nhóm cần trả phí | ✅ feed, kudos, club | ? | 11,99/tháng · 79,99/năm |

### 1c. App thói quen / tập trung / game hoá

| App | Cơ chế lõi | Streak & cách cứu | Phần thưởng | Nhắc / thông báo | Xã hội | Giá (USD) |
|---|---|---|---|---|---|---|
| **Duolingo** [34–39] | Bài học ngắn mỗi ngày, XP, giải đấu | 1 bài/ngày là giữ. **Freeze** phải trang bị trước, tối đa 2. **Repair** sau khi gãy: trả phí, gói Super 1 lần/tháng | XP, hoạt ảnh mốc streak, đặt cược streak | Thuật toán bandit chọn mẫu câu, giảm mẫu vừa gửi; ngừng nhắc sau ~7 ngày không học (báo chí) | Friend Streak ≤ 5 bạn, nhiệm vụ cùng bạn | ? |
| **Finch** [40] | Nuôi chim ảo, mục tiêu tự đặt | Có chế độ tạm dừng; không có kiểu "thú cưng chết" | Chim lớn, đi phiêu lưu, đồ trang trí | ? | ? | Plus ? |
| **Habitica** [41] | RPG: nhân vật, vàng, XP, đồ | Bỏ việc hằng ngày → mất máu. "Nghỉ ở quán trọ" để tạm dừng | Vàng, đồ, thú cưng | ? | Party đánh boss; một người bỏ việc → cả nhóm mất máu | 4,99/tháng · 47,99/năm |
| **Streaks** [42] | ≤ 24 thói quen; tự hoàn thành từ 80+ loại dữ liệu Apple Health | Lịch linh hoạt, tạm dừng, luật "không bỏ 2 ngày liền" | ? | Nhắc quanh giờ bạn hay làm, **chỉ khi chưa xong** | — | 5,99 mua đứt |
| **Forest** [43] | Hẹn giờ tập trung, cây lớn dần | Rời app → cây chết; Deep Focus chặn từ đầu; danh sách app được phép | Xu đổi lấy **cây thật** (đối tác phi lợi nhuận) | ? | ? | Thay đổi theo vùng (?) |
| **Headspace** [44] | Thiền | Run streak **có thể ẩn** | ? | ? | ? | ? |
| **Calm** [45] | Thiền, ngủ | Streak + tổng phút | ? | Nhắc theo **từng loại**, người dùng tự đặt giờ: thiền, giờ đi ngủ, check-in tâm trạng | ? | ? |

### 1d. Nhận xét nhanh

1. **Chưa app nào gộp đủ** dinh dưỡng + ghi set + bản đồ hồi phục + game hoá cho người Việt. Gần nhất là **Bevel**: có ghi set, độ tươi cơ, recovery, ghi món bằng ảnh / chữ / mã vạch [28]. Đây là đối thủ đáng theo dõi.
2. **Bản đồ hồi phục cơ** đã có ở Fitbod, JEFIT, Bevel. Điểm khác của AuraFit: chia tới **phần cơ**, có "Vì sao?", và chỉnh theo giấc ngủ / protein (`muscle-recovery.md` §2). Fitbod cho **sửa tay** % hồi phục; AuraFit chưa có.
3. **Readiness** của các app đều có 3 phần: **điểm + dải màu**, **các yếu tố đóng góp**, **một khuyến nghị cụ thể**. AuraFit chưa có HRV trên web, nên phải dựa vào ngủ, ăn, mỏi cơ, cảm nhận.
4. **Mốc giá**: app ghi chép 24–30/năm; app tự sinh giáo án 70–96/năm; HLV người thật 150–200/tháng; thiết bị đeo 70–359/năm.
5. **Xu hướng streak "mềm"**: streak theo tuần (Strava), ngày nghỉ vẫn giữ streak (Gentler Streak), tạm dừng không mất chuỗi (Apple, Habitica, Finch), cho ẩn streak (Headspace).

## 2. Mẫu UX hay theo luồng

Mỗi luồng: **mẫu tốt** (kèm app) → **áp dụng cho AuraFit**.

### 2.1 Bắt đầu buổi tập

**Mẫu tốt**
- Buổi hôm nay được sinh sẵn, ưu tiên nhóm cơ đã hồi phục (Fitbod) [1].
- Gợi ý theo trạng thái cơ thể: vận động / đẩy mạnh / nghỉ (Gentler Streak) [30]; khoảng gắng sức mục tiêu theo recovery (Athlytic, Bevel) [28][29].
- Bắt đầu từ routine có sẵn hoặc buổi trống (Strong, Hevy) [5][8].

**Áp dụng**
- Thẻ **"Buổi tiếp theo"** ở Hôm nay và đầu tab Tập: tên buổi (A/B/C), thời lượng ước tính, nhóm cơ kèm màu hồi phục, nút **Bắt đầu** lớn.
- Ngay trên nút: một dòng readiness, ví dụ "Sẵn sàng: Vừa · Gợi ý giữ tạ, bớt 1 set". Có bộ chọn **Nhẹ / Chuẩn / Nặng** (WRK-06).
- Buổi rơi vào cơ đang đỏ → gợi ý đổi thứ tự buổi. Chỉ gợi ý, không chặn.
- Có > 1 hồ sơ dụng cụ → hỏi chọn hồ sơ ngay trước khi vào buổi (WRK-02).

### 2.2 Ghi set nhanh

**Mẫu tốt**
- Hiện **giá trị lần trước** cạnh từng set, điền sẵn (Strong, Hevy) [8].
- Chạm ✓ là xong set; đồng hồ nghỉ tự chạy (Hevy, Strong) [5][8].
- Máy tính bánh tạ, máy tính set khởi động (Strong) [8].
- RIR là **tuỳ chọn**; không ghi vẫn có gợi ý tiến triển (Alpha Progression) [10].
- Ghi set từ **Live Activity** trên màn khoá (Hevy) [6] hoặc từ Apple Watch (Strong, Hevy, Fitbod).

**Áp dụng**
- Mỗi hàng set: chữ mờ "Lần trước 40 × 10"; ô kg và rep điền sẵn mục tiêu; chạm ✓ = ghi.
- Hàng chip RIR 0–4+ hiện ra sau khi ✓, tự ẩn sau vài giây nếu không chạm (WRK-14).
- Nút ± kg theo **bước tạ thật** của máy (WRK-18). Chỉ mở bàn phím khi người dùng chạm vào số.
- Vùng chạm ≥ 44 pt. Tay đẫm mồ hôi, đeo găng.

### 2.3 Nghỉ giữa set

**Mẫu tốt**
- Tự chạy; chỉnh ±15 giây hoặc bỏ qua; mặc định riêng từng bài (Hevy) [5][6].
- Live Activity / Dynamic Island: đếm ngược, bài và set kế tiếp (Hevy, Strong) [6][8].
- **Bài học từ lỗi**: đồng hồ trên Watch của Fitbod dừng khi màn tối nên có thể không báo [2]. Phải tính theo **mốc thời gian kết thúc**, không đếm nhịp.

**Áp dụng**
- Thanh đồng hồ kính nổi ở đáy màn, luôn thấy. Chạm để mở rộng: ±15 giây, bỏ qua, "Set kế: 42,5 kg × 8".
- Lưu `endsAt` (thời điểm hết nghỉ). Thoát rồi mở lại app vẫn đúng giờ.
- **Web**: giữ màn sáng (Wake Lock) trong buổi tập; rung + nháy màn khi hết giờ (EXT-15). **Native sau**: thông báo cục bộ + Live Activity (LAT-01).
- Hết giờ nghỉ là thông báo **giao dịch** do người dùng tự kích hoạt → được phép vượt giờ yên lặng (§3.1).

### 2.4 Kết thúc buổi & tổng kết

**Mẫu tốt**
- Sau buổi hỏi **mức nỗ lực 1–10**; tính tải tập 7 ngày so với 28 ngày, xếp 5 mức từ "thấp hơn nhiều" tới "cao hơn nhiều" (Apple watchOS 11) [24].
- Hỏi pump, đau mỏi, đau khớp, khối lượng → chỉnh giáo án tuần sau (RP Hypertrophy) [11].
- Thẻ chia sẻ có nhiều nền, cả nền trong suốt (Gentler Streak) [30]; ảnh PR / chuyên cần (Hevy) [7].
- Live Activity tự gỡ ngay sau khi kết thúc, không để người dùng phải vuốt bỏ [47].

**Áp dụng**
- Màn tổng kết: thời lượng · tổng khối lượng (kg) · số set hiệu quả · **PR mới** (kích hoạt màn tuyên dương COA-08) · hình thu nhỏ bản đồ cơ vừa tập · so với lần trước cùng buổi.
- Một câu 1 chạm: "Buổi này nặng cỡ nào?" (1–10). Tuỳ chọn: "Có đau khớp không?" → nếu có, lần sau giảm tải bài đó và gợi ý bài thay thế.
- Nút **Chia sẻ** tạo ảnh. Ảnh không bao giờ hiện cân nặng cơ thể.
- Cộng ngay 15 điểm trụ cột Tập và hiện +XP.

### 2.5 Xem tiến bộ / PR

**Mẫu tốt**
- Biểu đồ 1RM ước tính và khối lượng theo bài (Strong) [8].
- PR hiện trong bài đăng trên feed; báo cáo tháng chia sẻ được (Hevy) [7].
- Báo cáo tháng chỉ ra **hành vi nào gắn với recovery cao / thấp**, có cảnh báo yếu tố gây nhiễu; khuyên theo dõi ≤ 10 hành vi một lúc (Whoop) [16].

**Áp dụng**
- Trang bài tập: xu hướng e1RM (chỉ từ set ≤ 10 rep, WRK-07), PR theo mốc rep (1 / 3 / 5 / 10), khối lượng tuần.
- Nhiều loại PR: tạ nặng nhất, nhiều rep nhất ở cùng mức tạ, khối lượng buổi. Người mới có PR sớm, đỡ nản.
- Tổng kết tháng: "Ngày ngủ đủ giờ, điểm trung bình cao hơn 8". Ghi rõ đây là **tương quan**, không phải nguyên nhân.

### 2.6 Bản đồ cơ

**Mẫu tốt**
- % hồi phục từng nhóm cơ; < 50 % là "mỏi nhiều"; tính cả cardio; **cho sửa tay** (Fitbod) [1].
- Khi tạo buổi, ưu tiên cơ đã hồi phục; cơ còn mỏi thì đổi sang bài nhẹ hơn (Fitbod) [1].
- Biểu đồ cơ sẵn sàng / cần nghỉ (JEFIT) [9]; "độ tươi cơ" theo nhóm (Bevel) [28]; mốc khối lượng tuần (RP) [11].

**Áp dụng** (thiết kế WRK-10 → WRK-13 đã đủ sâu, chỉ bổ sung)
- Nút **"Cơ này ổn rồi"** trong sheet chi tiết. Mô hình ghi nhận, dần chỉnh hằng số hồi phục của riêng người đó.
- Sau này: cardio từ Apple Health cộng vào mỏi chân.
- Giữ dòng "ước tính để định hướng" (đã có).

### 2.7 Điểm sẵn sàng (readiness)

**Mẫu tốt**
- **Điểm + dải màu + lời ngắn**: Garmin 1–100, 5 vùng, cập nhật trong ngày [21]; Oura ≥ 85 tối ưu, 70–84 tốt, < 70 cần chú ý [17].
- **Liệt kê yếu tố**: Garmin dùng điểm ngủ đêm qua, thời gian hồi phục, HRV, tải cấp tính, ngủ 3 đêm, stress 3 ngày [21]. Oura dùng cân bằng ngủ, độ đều giờ ngủ, vận động hôm trước, nhịp tim nghỉ, nhiệt độ, HRV… [17].
- **Biến điểm thành hành động**: khoảng gắng sức mục tiêu (Athlytic, Bevel) [28][29].
- **So với chính bạn**, không so với người khác (Athlytic) [29].
- **Rest Mode khi ốm** (Oura): tắt mục tiêu và điểm vận động, readiness chuyển sang theo dõi hồi phục; tắt Rest Mode thì mục tiêu **tăng lại dần**, tối đa 7 ngày [19].
- Chỉ cảnh báo khi **≥ 2 chỉ số** lệch khỏi mức thường (Apple Vitals) [24]. Tránh báo động giả.

**Áp dụng**
- Trên web chưa có HRV. Readiness dựa vào: giờ ngủ + chất lượng ngủ (nhập tay), kcal / protein hôm qua, mức mỏi cơ, tải tập 7/28 ngày, check-in cảm giác 1 chạm.
- Ít dữ liệu → hiện 3 mức (Thấp / Vừa / Tốt) thay vì số lẻ, kèm "độ tin cậy".
- Luôn có **"Vì sao?"** (2–3 yếu tố lớn nhất) và **1 khuyến nghị**.

### 2.8 Onboarding

**Mẫu tốt**
- Cho dùng trước, tài khoản sau. Gentler Streak không cần tài khoản, dữ liệu nằm trên máy [30].
- Có giáo án trong vài phút: một review (do Alpha Progression tài trợ) đo khoảng 4 phút từ màn đầu tới lịch tuần [10].
- **Phê bình**: onboarding của Finch bị chê dài, không tiết lộ dần (bài phê bình thiết kế của Pratt) [40].
- App dựa trên baseline cá nhân cần thời gian "học" người dùng (Athlytic so với baseline riêng) [29].

**Áp dụng** (đã có ONB-03 → ONB-06, hỏi dần trong tuần đầu)
- Thanh tiến độ, ≤ 5 bước bắt buộc.
- Hỏi sớm "Chỉ ăn uống / Ăn + tập / Đầy đủ" (EXT-19) để màn Hôm nay không quá tải.
- **Xin quyền thông báo đúng lúc**: chỉ sau khi người dùng tự bật một nhắc cụ thể. Trên iPhone web, xin quyền bắt buộc phải đi từ thao tác của người dùng [49].
- Hiện trạng thái "Đang làm quen với bạn – ngày 3/14" cho TDEE thích ứng và readiness.

### 2.9 Paywall

**Mẫu tốt**
- **Ghi chép miễn phí, trả tiền cho phân tích / giới hạn**: Hevy (routine không giới hạn) [5], Strong (3 routine miễn phí) [8], Alpha Progression (bộ sinh giáo án ở Pro) [10].
- **Không khoá dữ liệu của người dùng**: không trả phí vẫn xem 3 điểm Oura [18]; Garmin cam kết tính năng cũ vẫn miễn phí [22]; Fitbod trên Android hết hạn vẫn xem được buổi cũ [4].
- Dùng thử theo thời gian: Fitbod 7 ngày (trước đây 3 buổi) [4], Athlytic 1 tuần [29], Strava 30 ngày [31], Fitness+ 1 tháng [26].
- Gói **trọn đời** (Hevy, Strong, Gentler Streak) và **gói đôi / gia đình** (Fitbod, Strava) [4][31].
- Phản ứng xấu khi đưa tính năng mới ra sau paywall: Garmin Connect+ bị báo chí gọi là "gây hỗn loạn" [22].

**Áp dụng**
- Không bao giờ khoá: dữ liệu đã ghi, xuất dữ liệu, cảnh báo an toàn (sàn kcal, R12).
- Paywall tự nhiên nhất là **hạn mức AI** (ảnh món). Luôn hiện "còn X lượt hôm nay".
- Paywall xuất hiện **sau khoảnh khắc giá trị** (ví dụ sau tuần đầu, hoặc sau buổi tập thứ 3), không ở màn đầu.
- Gói đôi đi cùng Streak đôi (FRD-03).

### 2.10 Thông báo nhắc

Chi tiết ở §3. Tóm tắt mẫu tốt:
- **Chỉ nhắc khi chưa làm**, quanh giờ người dùng hay làm (Streaks) [42].
- **Người dùng tự đặt giờ** cho từng loại nhắc (Calm) [45].
- **Gộp vào các mốc cố định**: check-in buổi sáng (Gentler Streak) [30]; sáng, sau buổi tập, buổi tối (Garmin Active Intelligence) [22].
- **Xoay mẫu câu** và tránh lặp mẫu vừa gửi (Duolingo) [37]. **Tự dừng** khi người dùng phớt lờ lâu (Duolingo, theo báo chí) [38].
- Giờ yên lặng: **không nhắc từ giờ ngủ tới giờ dậy** (AuraFit đã có, COA-07).

### 2.11 Streak và cách cứu streak

**Mẫu tốt**
- **Freeze trang bị trước** (Duolingo, tối đa 2): số người học mỗi ngày tăng 0,38 %, mà không làm người dùng nghỉ nhiều hơn [34].
- **Weekend Amulet** (Duolingo, thử nghiệm A/B): người được tặng có khả năng quay lại sau 1 tuần cao hơn ~4 %, mất streak ít hơn ~5 % [35].
- **Đặt cược streak** (Duolingo): giữ chân ngày 7 tăng 14 % [35].
- **Streak theo tuần** (Strava): mỗi tuần thứ Hai → Chủ nhật cần ≥ 1 hoạt động ≥ 60 giây; lỡ thì tải bù sau vẫn cứu được [32].
- **Tạm dừng không mất chuỗi**: Apple tạm dừng vòng hoạt động mà chuỗi huy hiệu vẫn giữ, đặt mục tiêu khác nhau theo thứ [24]; Habitica "nghỉ ở quán trọ" [41]; Finch có chế độ tạm dừng [40].
- **Ngày nghỉ giữ streak** (Gentler Streak) [30]. **Luật "không bỏ 2 ngày liền"** (Streaks) [42].
- **Cho ẩn streak** (Headspace) [44].
- **Mẫu xấu**: Repair streak **bằng tiền** bị xếp vào nhóm "thiết kế lừa" [39]; banner streak Strava **không tắt được** [32].

**Áp dụng**
- AuraFit đã đúng hướng: khiên do **kiếm được** + tặng hằng tháng; ngày nghỉ theo lịch đủ điểm Tập (`gamification.md` §3, §7).
- Bổ sung: **Rest Mode**; không bao giờ bán khiên bằng tiền; luôn hiện **kỷ lục** và **tổng số ngày đạt** cạnh streak hiện tại; sau khi gãy, nói về "khởi đầu mới" thay vì nhắc lại cái đã mất (§4).

### 2.12 Phần thưởng

**Mẫu tốt**
- **Hoạt ảnh mốc streak** (màn ăn mừng lớn hơn ở ngày mốc): người mới còn hoạt động sau 7 ngày tăng 1,7 % (Duolingo) [34].
- **Huy hiệu có điểm và level**, có huy hiệu giới hạn thời gian và thử thách tháng (Garmin) [23]. **Tủ cúp** cho thử thách đã xong (Strava) [33]. **Awards** cho kỷ lục, tuần hoàn hảo (Apple) [24][26].
- **Phần thưởng có ý nghĩa ngoài app**: Forest đổi xu lấy cây thật [43].
- **Nhân vật lớn lên / đi phiêu lưu** (Finch) [40]; đồ, thú cưng (Habitica) [41].

**Áp dụng**
- Thưởng luôn gắn hành vi thật (đã có).
- Thỉnh thoảng có **phần thưởng bất ngờ**, không báo trước (ví dụ phụ kiện cho Kai/Mira sau tuần ngủ đủ). Phần thưởng **hứa trước, hữu hình** dễ làm giảm động lực tự thân (§4.1).
- Mốc streak sớm (3, 7 ngày) cần ăn mừng to. Với người mới, bước từ 2 lên 3 ngày có ý nghĩa hơn từ 200 lên 201 [34].

## 3. Thông báo – đầu vào cho màn "Thông báo"

### 3.1 Phân loại

| Loại | Mục đích | Ví dụ AuraFit | Mặc định | Mức ngắt trên iOS gốc (tham khảo) [46] | Vượt giờ yên lặng? | Trần đề xuất |
|---|---|---|---|---|---|---|
| **Giao dịch** | Kết quả việc người dùng **vừa** làm | Hết giờ nghỉ; hết phiên tập trung; AI phân tích ảnh xong; xuất dữ liệu xong | Bật | Time Sensitive cho hết giờ nghỉ / tập trung; Active cho còn lại | **Có**, chỉ hết giờ nghỉ và tập trung (người dùng tự bắt đầu) | Theo hành động |
| **Nhắc thói quen** | Nhắc việc người dùng **đã chọn** | Ghi bữa trưa; uống nước; cân sáng; chuẩn bị ngủ; sắp tới giờ tập; daily task | Chỉ bật 1–2 nhắc người dùng chọn ở onboarding | Active | Không | Nhẹ nhàng ≤ 2 · Tiêu chuẩn ≤ 3 · Khắc nghiệt ≤ 5 /ngày |
| **Coach** | Tổng kết, nhiệm vụ, boss, Aura, readiness | Tổng kết sáng; boss thứ Hai; "Còn 2 ngày nữa là Aura tụt bậc" | Bật tổng kết sáng; các tin khác **gộp vào** tổng kết | Passive / Active | Không | 1 tổng kết + ≤ 1 tin khác /ngày |
| **Xã hội** | Bạn bè làm gì đó **liên quan tới mình** | Thả cảm xúc vào story; lời mời kết bạn; streak đôi sắp gãy | Bật lời mời + streak đôi; cảm xúc gửi gộp | Passive (cảm xúc) · Active (lời mời) | Không | Cảm xúc ≤ 1 tin / 2 giờ, gộp người |
| **Hệ thống** | Tài khoản, đồng bộ, gói, bảo mật | Đăng nhập từ máy lạ; đồng bộ lỗi; gói sắp hết hạn | Bật; **bảo mật không tắt được** | Active; bảo mật dùng Time Sensitive | Chỉ bảo mật | Theo sự kiện |
| *Tiếp thị* (nên tách riêng) | Ưu đãi, tính năng mới | "Tính năng mới: …" | **Tắt**, người dùng tự bật | Passive; Apple **cấm** dùng Time Sensitive cho tiếp thị [46] | Không | ≤ 2 /tháng |

### 3.2 App tốt tránh làm phiền thế nào

| Nguyên tắc | Ai làm / nguồn | Cách làm trong AuraFit |
|---|---|---|
| **Nhắc có điều kiện**: chỉ gửi khi việc chưa xong | Streaks [42] | Server kiểm tra dữ liệu ngay trước khi gửi. Đã ghi bữa trưa thì huỷ nhắc |
| **Đúng thời điểm của từng người** | Streaks nhắc quanh giờ bạn hay làm [42]; khung JITAI: hỗ trợ đúng lúc, đúng liều theo trạng thái người dùng [60]; mô hình chọn thời điểm tăng mức tiếp nhận tới 36 % [61] | Lấy giờ ghi bữa thường ngày (trung vị 14 ngày gần nhất), nhắc sau giờ đó 30–60 phút |
| **Xoay mẫu câu, tránh lặp** | Duolingo: bandit chọn mẫu, giảm điểm mẫu vừa gửi [37] | Beta: không gửi cùng một mẫu câu trong 3 ngày. Sau: chọn mẫu theo tỉ lệ mở |
| **Tự lùi khi bị phớt lờ** | Duolingo ngừng nhắc sau ~7 ngày không học, kèm một tin nói rõ (báo chí, chưa kiểm chứng chính thức) [38] | Bỏ qua 3 lần liền một loại nhắc → giảm một nửa. 7 ngày không mở app → gửi 1 tin tử tế rồi tạm dừng nhắc thói quen |
| **Gộp thay vì rải** | Check-in buổi sáng (Gentler Streak) [30]; 3 mốc sáng / sau tập / tối (Garmin) [22] | Tổng kết sáng là "mỏ neo". Nhiệm vụ, boss, cảnh báo Aura nằm trong tổng kết, không gửi lẻ |
| **Tôn trọng giờ yên lặng / Focus** | Time Sensitive chỉ cho việc đang diễn ra hoặc trong vòng 1 giờ; người dùng tắt được [46] | Giờ yên lặng = giờ ngủ → giờ dậy (COA-07) + giờ làm việc không làm phiền (TSK-02) |
| **Cho kiểm soát từng loại** | Kênh thông báo theo loại (Android) [48]; Calm cho đặt giờ từng loại [45]. Quá ít loại → người dùng tắt hết (ý kiến ngành) [51] | 6 loại ở §3.1, mỗi loại bật / tắt và chỉnh giờ riêng |
| **Không nhấn vào streak gãy** | Làm nổi streak gãy làm người dùng ít quay lại hơn [54] | Không gửi push "Bạn mất streak". Hôm sau gửi lời mời bắt đầu lại |
| **Không lộ dữ liệu nhạy cảm** | Apple khuyên không đưa thông tin nhạy cảm vào thông báo [46] | Mặc định ẩn cân nặng, kcal, số đo trên màn khoá |
| **Không gửi trùng Live Activity** | Apple khuyên không dùng push để báo cập nhật của Live Activity; chỉ báo khi thật cần [47] | Native sau: đã có Live Activity nghỉ thì không gửi thêm push hết giờ |

### 3.3 Trung tâm thông báo trong app

Trên web, push còn hạn chế (đặc biệt iPhone chưa thêm vào màn hình chính). Vì vậy **hộp thư trong app là kênh chính**, push chỉ là kênh phụ.

- **Vị trí**: biểu tượng chuông góc phải màn Hôm nay, có chấm chưa đọc. Biểu tượng app trên màn hình chính có số đếm qua Badging API (iOS 16.4+) [49].
- **Bộ lọc**: Tất cả · Coach · Bạn bè · Hệ thống. Thông báo giao dịch không lưu, trừ "AI phân tích xong".
- **Mỗi mục**: biểu tượng loại, tiêu đề ngắn, 1 dòng nội dung, thời gian tương đối, **1 nút hành động** (Ghi ngay · Xem · Chấp nhận).
- **Gộp**: theo ngày (Hôm nay / Hôm qua / Tuần này); gộp cùng loại ("Minh và 3 người khác thả tim story của bạn").
- **Tự dọn**: nhắc thói quen tự biến mất khi việc đã xong. Giữ 30 ngày. Vuốt để xoá. Nút "Đánh dấu đã đọc".
- **Banner quyền** ở đầu danh sách khi push đang tắt hoặc iPhone chưa thêm app vào màn hình chính, kèm hướng dẫn 3 bước.
- **Trạng thái rỗng** thân thiện, có nhân vật.

### 3.4 Cài đặt chi tiết

| Nhóm | Tuỳ chọn | Mặc định |
|---|---|---|
| Tổng | Bật / tắt tất cả · **Tạm dừng** 1 giờ / tới sáng mai / 1 tuần | Bật |
| Giờ yên lặng | Tự lấy từ giờ ngủ → giờ dậy; chỉnh tay; thêm giờ làm việc | Theo giờ ngủ |
| Mức độ | Ít / Vừa / Dày (gợi ý theo mức khắt khe, nhưng **tách riêng** được) | Theo mức khắt khe |
| Ghi bữa | Bật theo từng bữa; giờ nhắc mỗi bữa; "chỉ nhắc khi chưa ghi" | Bữa trưa |
| Nước | Khung giờ; số lần tối đa | Tắt |
| Cân nặng | Ngày trong tuần; giờ | Theo lịch cân |
| Ngủ | Nhắc chuẩn bị ngủ trước X phút | Tắt |
| Tập | Nhắc trước giờ tập X phút; âm / rung khi hết giờ nghỉ | Hết giờ nghỉ: bật |
| Daily tasks | Theo từng task | Theo task |
| Coach | Tổng kết sáng (giờ); boss & nhiệm vụ; cảnh báo Aura | Tổng kết: bật · khác: gộp |
| Bạn bè | Cảm xúc · lời mời · streak đôi | Lời mời, streak đôi: bật |
| Hệ thống | Đồng bộ · gói · bảo mật (không tắt được) | Bật |
| Tiếp thị | Tính năng mới, ưu đãi | Tắt |
| Kênh | Push · Trong app · Email (email chỉ cho hệ thống và tổng kết tuần tuỳ chọn) | Push + trong app |
| Riêng tư | **Ẩn số liệu trên màn khoá** | Bật |
| Kiểm tra | Nút "Gửi thử"; hiện trạng thái quyền và cách bật lại | – |

### 3.5 Giọng văn thông báo

Áp dụng luật viết của `gamification.md` §1b, thêm:
- Tiêu đề ≤ 40 ký tự, thân ≤ 90 ký tự. Một thông báo = **một hành động**.
- Tối đa 1 emoji. Không chê, không gây tội lỗi, không nói về ngoại hình.
- Không viết hoa toàn bộ, không dùng chữ "KHẨN".
- Có tên nhân vật khi hợp, nhưng tin hệ thống dùng giọng trung tính.

Ví dụ (AuraFit tự viết):

| Tình huống | Câu |
|---|---|
| 14h chưa ghi bữa trưa | "Bữa trưa nay ăn gì? 📸 Chụp một tấm là xong." |
| Hết giờ nghỉ | "Hết giờ nghỉ · Set 3: 42,5 kg × 8" |
| Sau khi gãy streak (sáng hôm sau) | "Hôm nay là ngày mới. Mục tiêu: một bữa có ghi, vậy thôi." |
| 7 ngày không mở app | "Kai tạm ngừng nhắc nhé. Khi nào bạn quay lại, mọi thứ vẫn ở đây." |
| Streak đôi sắp gãy | "Lan đã xong hôm nay. Còn bạn nữa là streak đôi lên 15 🔥" |

### 3.6 Ràng buộc web-first

Chi tiết kỹ thuật đã có ở `03-design/web-first-plan.md`. Điểm ảnh hưởng tới thiết kế màn Thông báo:
- iPhone chỉ nhận Web Push khi web app **đã thêm vào màn hình chính** (iOS 16.4+), và lời xin quyền phải đi từ thao tác của người dùng [49].
- Web **không đặt lịch thông báo cục bộ**: Notification Triggers API vẫn chưa phát hành [50]. → Nhắc phải gửi từ server; hết giờ nghỉ dựa vào đồng hồ trong app khi app đang mở.
- Web không có Live Activity, widget. Cần app gốc (LAT-01). Live Activity hợp với việc có đầu – cuối, dưới 8 giờ, như buổi tập [47].
- Badging API có trên iOS 16.4+ cho web app ở màn hình chính [49].

## 4. Game hoá có trách nhiệm

### 4.1 Bằng chứng

| Phát hiện | Nguồn | Hàm ý cho AuraFit |
|---|---|---|
| Can thiệp game hoá tăng vận động ở mức nhỏ – vừa (g = 0,42; 16 nghiên cứu, 2.407 người – số theo bản preprint). Tác giả nói cần thêm thử nghiệm chặt | Mazeas et al. 2022, phân tích gộp RCT [52] | Game hoá có ích, nhưng không thần kỳ |
| 3 kiểu game hoá (hỗ trợ, hợp tác, thi đua) đều tăng bước chân trong 24 tuần; **thi đua** hiệu quả nhất và là kiểu duy nhất còn tác dụng sau khi tắt game | Patel et al. 2019, STEP UP, 602 người [53] | Thi đua nhẹ, theo hành vi, có thể giữ chân lâu |
| Làm nổi streak **còn nguyên** khiến người ta làm tiếp nhiều hơn so với làm nổi streak **đã gãy**. Tác động giảm khi streak **sửa được** | Silverman & Barasch 2023 [54] | Không nhấn vào streak gãy; cho cách cứu |
| Các mốc thời gian (đầu tuần, tháng, năm, sinh nhật) làm tăng hành vi hướng mục tiêu | Dai, Milkman, Riis 2014 – "fresh start effect" [55] | Sau khi trượt, mời bắt đầu lại vào thứ Hai / đầu tháng |
| Hình thành thói quen trung bình 66 ngày (18–254). **Lỡ một lần không ảnh hưởng đáng kể**; quá thất thường thì không thành thói quen | Lally et al. 2010 [56] | Streak không nên "về 0" chỉ vì một ngày; ưu tiên "không bỏ 2 lần" |
| Phần thưởng hữu hình, hứa trước, làm giảm động lực tự thân | Deci, Koestner, Ryan 1999, phân tích gộp 128 thí nghiệm [57] | Không thưởng tiền / vật chất cho hành vi; ưu tiên phản hồi về năng lực, thưởng bất ngờ |
| Dùng app đếm calo gắn với lo lắng về ăn uống và kiêng khem cao hơn; theo dõi vận động gắn riêng với triệu chứng rối loạn ăn uống (nghiên cứu cắt ngang) | Simpson & Mazzeo 2017 [58] | Rủi ro R12 có thật; cần chế độ an toàn |
| Ở 105 người bị rối loạn ăn uống, ~75 % dùng MyFitnessPal; 73 % trong số đó cho rằng app góp phần vào bệnh | Levinson et al. 2017 [59] | Cần lối thoát: ẩn số, tạm dừng, lời nhắn hỗ trợ |
| Hoạt ảnh mốc streak +1,7 % giữ chân ngày 7; Freeze +0,38 % người học mỗi ngày | Duolingo (số liệu của công ty) [34] | Chi tiết nhỏ cũng đo được; nên A/B test |

### 4.2 Điều giữ chân lâu dài

1. **Thấy mình giỏi lên**: PR, e1RM, bậc calisthenics, cân nặng xu hướng. Đây là động lực tự thân, bền hơn điểm và huy hiệu [57].
2. **Tự chọn mục tiêu**: Finch cho đặt mục tiêu riêng [40]; AuraFit cho chọn mức khắt khe và giọng văn.
3. **Nhóm nhỏ, quen biết**: Duolingo giới hạn Friend Streak 5 người [36]; Oura Circles chia sẻ trong nhóm tin cậy [20]; club Strava [33].
4. **Luật linh hoạt**: freeze, tạm dừng, ngày nghỉ được tính (§2.11).
5. **Khởi đầu mới** sau khi trượt [55].
6. **Thay đổi đều đặn**: thử thách tháng, huy hiệu giới hạn thời gian (Garmin) [23]; boss tuần của AuraFit.
7. **Thi đua nhẹ, tự nguyện, theo hành vi** [53].

### 4.3 Điều gây hại

| Rủi ro | Ví dụ thị trường | Vì sao hại |
|---|---|---|
| **Ám ảnh calo, ăn quá ít** | Nghiên cứu ở §4.1 [58][59] | Thưởng cho "ít hơn" dễ đẩy người dễ tổn thương đi quá xa |
| **Ép tập, không cho nghỉ** | Streak chỉ đếm ngày có tập | Gây chấn thương, kiệt sức; trái khoa học hồi phục |
| **Xấu hổ, tội lỗi** | Chuỗi nhắc của Duolingo bị một bài viết UX gọi là "tống tiền cảm xúc" [62] | Gây lo âu, người dùng tắt hết thông báo hoặc xoá app |
| **Bán cách cứu streak** | Repair trả phí [39] | Kiếm tiền từ nỗi sợ mất; mất niềm tin |
| **So sánh cơ thể / cân nặng công khai** | – | Gây áp lực ngoại hình, nhất là người trẻ |
| **Không tắt được** | Banner streak Strava [32] | Mất quyền tự chủ |
| **Phạt khi ốm / bận** | Habitica phải chủ động vào "quán trọ", không thì mất máu; party vẫn bị trừ máu vì người khác [41] | Phạt vì hoàn cảnh, không vì lựa chọn |
| **Lo âu vì streak** | Headspace cho ẩn streak và tự khuyên: thấy streak gây áp lực thì đừng để ý tới nó [44] | Streak thành mục tiêu, lấn át mục tiêu thật |

### 4.4 Quy tắc thiết kế an toàn cho AuraFit

1. **Không bao giờ thưởng cho ăn ít hơn**. Kcal chỉ "đạt" trong khoảng, không có điểm cộng khi thấp hơn (đã có, R12).
2. **Không xếp hạng** theo cân nặng, kcal, % mỡ, ảnh cơ thể. Thi đua chỉ theo **hành vi** (số ngày ghi đủ, số buổi tập theo lịch, ngủ đủ), và **tự nguyện tham gia**.
3. **Rest Mode** (ốm, chấn thương, đi xa, kỳ kinh khó chịu): tạm dừng mục tiêu tập và cân, giữ streak, Aura đứng yên, trở lại dần ≤ 7 ngày.
4. **Không bán khiên**. Khiên chỉ kiếm được hoặc được tặng.
5. **Không gửi tin "mất streak"**. Hiện kỷ lục + tổng ngày đạt, mời khởi đầu mới.
6. **Cho ẩn**: streak, điểm, Aura, số kcal (chế độ "không số": chỉ hiện đạt / chưa đạt).
7. **Cảnh báo an toàn không bị khoá** và không bị tắt bởi mức khắt khe.
8. **Lời nhắn hỗ trợ**: ăn dưới sàn 2 ngày liền → tin nhẹ nhàng, kèm gợi ý tìm hỗ trợ chuyên môn (đã có ý ở `gamification.md` §8).
9. **Mọi thông báo đều tắt được**, trừ bảo mật.
10. **Phần thưởng là phản hồi**, không phải tiền. Có yếu tố bất ngờ.
11. **Ảnh chia sẻ không chứa cân nặng / số đo** theo mặc định.
12. **Đo cả tác hại**: theo dõi tỉ lệ tắt thông báo, bật chế độ ẩn số, ngày dưới sàn kcal, ngoài giữ chân.

### 4.5 Đối chiếu với thiết kế hiện tại (`gamification.md`)

| Điểm hiện tại | Đánh giá | Đề xuất chỉnh |
|---|---|---|
| Khiên kiếm được + tặng hằng tháng | Tốt, giống Freeze của Duolingo | Ghi rõ "không bán khiên" thành nguyên tắc |
| Ngày nghỉ theo lịch tự đủ 15 điểm Tập | Tốt, giống Gentler Streak, Apple | Giữ |
| Aura tụt khi lơ là | Dùng nỗi sợ mất; có rủi ro lo âu | Không tụt trong Rest Mode; báo trước **1 lần**, không lặp |
| Trừ −5 / −10 khi vượt số ngày tự do | Dễ thành "phạt vì đã ăn" | Không gửi push về việc này; chỉ hiện trong tổng kết tuần, giọng trung tính |
| Câu "Mất streak" trong bảng giọng văn | Trái phát hiện của Silverman & Barasch | Đổi thành câu khởi đầu mới, kèm kỷ lục |
| "Minh vừa xong ngày 92 điểm, tới lượt bạn 👀" | So sánh xã hội, có thể gây áp lực | Mặc định tắt; chỉ bật cho cặp streak đôi |
| Khắc nghiệt: kcal ±5 % | Chặt, dễ ám ảnh con số | Giữ, nhưng có cảnh báo khi chọn và cho bật chế độ không số |

## 5. Đề xuất tính năng

Công sức: **S** ≤ 2 ngày · **M** 3–7 ngày · **L** > 1 tuần (ước lượng cho một người làm).

| Tên | Mô tả | Ưu tiên | Công sức | Lý do |
|---|---|---|---|---|
| **Cột "Lần trước" + điền sẵn** | Mỗi set hiện kg × rep lần trước; ô nhập điền sẵn mục tiêu; ✓ là ghi | Must | S | Giảm nhập liệu (R2); mẫu chuẩn của Strong, Hevy |
| **Đồng hồ nghỉ theo mốc thời gian** | Tự chạy khi ✓; ±15 giây; bỏ qua; tính theo `endsAt`; Wake Lock + rung + nháy màn trên web | Must | S | Fitbod từng lỗi vì đếm nhịp; web không đặt được thông báo cục bộ |
| **Màn tổng kết buổi** | Thời lượng, khối lượng, set hiệu quả, PR, hình bản đồ cơ, so với lần trước, ảnh chia sẻ | Must | M | Khoảnh khắc thưởng tự nhiên nhất; Apple, Hevy, Gentler Streak đều có |
| **Điểm nỗ lực buổi + tải 7/28 ngày** | Hỏi 1–10 sau buổi; so tải 7 ngày với 28 ngày | Should | M | Có dữ liệu cho readiness khi chưa có HRV; mẫu Apple Training Load |
| **Phản hồi sau buổi: đau khớp, mỏi** | 1 chạm; đau khớp → giảm tải bài đó lần sau + gợi ý bài thay | Should | M | RP chỉnh giáo án theo phản hồi; giảm rủi ro chấn thương (R3) |
| **Máy tính set khởi động** | Gợi ý 2–3 set khởi động theo tạ làm việc | Should | S | Strong có; set khởi động không tính mỏi (đã có trong mô hình) |
| **Sửa tay % hồi phục** | Nút "Cơ này ổn rồi" trong sheet cơ; mô hình học dần | Should | S | Fitbod cho sửa; mô hình chỉ là ước tính |
| **Readiness có "Vì sao?" + 1 khuyến nghị** | 3 mức khi ít dữ liệu; liệt kê 2–3 yếu tố; khuyến nghị cụ thể | Must | M | Mẫu chung của Oura, Garmin, Athlytic; làm rõ WRK-06 |
| **Rest Mode (ốm / chấn thương / đi xa)** | Tạm dừng mục tiêu tập + cân; giữ streak; Aura đứng yên; trở lại dần ≤ 7 ngày | Must | M | Oura Rest Mode, Apple tạm dừng vòng, Habitica quán trọ; an toàn |
| **Trung tâm thông báo trong app** | Hộp thư có bộ lọc, gộp, nút hành động, tự dọn, banner quyền | Must | M | Kênh chính trên web khi push hạn chế |
| **Cài đặt thông báo chi tiết** | 6 loại, giờ từng loại, giờ yên lặng theo giờ ngủ, mức Ít / Vừa / Dày, tạm dừng | Must | M | Android channels, Calm, Apple HIG |
| **Nhắc có điều kiện + tự lùi** | Chỉ gửi khi việc chưa xong; bỏ qua 3 lần → giảm; 7 ngày không mở → 1 tin rồi dừng | Must | M | Streaks, Duolingo; tránh bị tắt hết thông báo |
| **Ẩn số liệu trên màn khoá** | Mặc định ẩn cân nặng, kcal trong push | Must | S | Apple HIG; dữ liệu nhạy cảm (R8) |
| **Xoay mẫu câu nhắc** | Không lặp mẫu trong 3 ngày; sau này chọn mẫu theo tỉ lệ mở | Should | S | Duolingo bandit, bản đơn giản |
| **Số đếm trên biểu tượng app** | Số thông báo chưa đọc qua Badging API | Should | S | Có trên iOS 16.4+ web app |
| **Hoạt ảnh mốc streak sớm** | Ăn mừng lớn ở 3, 7, 14 ngày | Must | S | Duolingo +1,7 % giữ chân ngày 7 |
| **Kỷ lục + tổng ngày đạt** | Hiện cạnh streak hiện tại; sau khi gãy chỉ hiện 2 số này | Must | S | Silverman & Barasch; Lally |
| **Khởi đầu mới thứ Hai / đầu tháng** | Sau khi trượt: thẻ "Tuần mới" + boss mới, không nhắc cái đã mất | Should | S | Fresh start effect |
| **Ẩn streak / điểm / Aura** | Công tắc trong Cài đặt | Should | S | Headspace; giảm lo âu |
| **Chế độ không số** | Ẩn kcal và macro, chỉ hiện đạt / chưa đạt | Should | M | Rủi ro rối loạn ăn uống [58][59] |
| **Thả cảm xúc cho buổi tập của bạn** | Mở rộng story bữa ăn sang buổi tập | Should | S | Kudos của Strava, like của Hevy |
| **Thẻ chia sẻ thành tích** | Ảnh PR / tuần / tháng, có nền trong suốt cho story | Should | S | Hevy, Gentler Streak; kênh lan truyền miễn phí |
| **Thử thách nhóm nhỏ theo hành vi** | ≤ 5 người, 7 ngày, ví dụ "đủ protein 5/7 ngày"; chọn hợp tác hoặc thi đua | Later | M | STEP UP; Duolingo ≤ 5; gắn với EXT-24 |
| **Báo cáo tháng "điều gì giúp bạn"** | Tương quan hành vi ↔ điểm ngày / readiness, ghi rõ không phải nhân quả | Later | M | Whoop Monthly Performance Assessment |
| **Cardio từ Apple Health vào mỏi cơ** | Đi bộ dốc, chạy cộng vào mỏi chân | Later | M | Fitbod tính cả cardio; cần app gốc |
| **Live Activity nghỉ + ghi set từ màn khoá** | Đếm ngược, set kế tiếp, nút ✓ | Later | L | Hevy, Strong; cần app gốc (LAT-01) |
| **Không khoá dữ liệu sau paywall** | Dữ liệu, xuất dữ liệu, cảnh báo an toàn luôn miễn phí | Must | S | Oura, Garmin; giữ niềm tin |
| **Gói đôi** | Hai người một giá, gắn với streak đôi | Later | M | Fitbod Duo, Strava Family |

## 6. Nguồn

Đọc ngày 10/12/2026. Giá trên App Store đổi theo vùng và thời gian.

**App tập gym**
1. Fitbod Help – Muscle Recovery: https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery
2. Fitbod Help – Apple Watch: https://help.fitbod.me/hc/en-us/articles/360006499194-Apple-Watch
3. Fitbod Help – iOS Widget: https://help.fitbod.me/hc/en-us/articles/360058341233-iOS-Widget
4. Fitbod Help – gói và dùng thử: https://help.fitbod.me/hc/en-us/articles/30542136101527 · tổng hợp giá: https://www.thepricer.org/how-much-does-fitbod-cost/
5. Hevy – App Store (US): https://apps.apple.com/us/app/hevy-workout-tracker-gym-log/id1458862350
6. Hevy – Live Activity: https://www.hevyapp.com/features/live-activity/
7. Hevy – Social guide: https://help.hevyapp.com/hc/en-us/articles/35688036014231-Hevy-App-Social-Guide-Connect-Follow-and-Share-Your-Workouts · shareables: https://www.hevyapp.com/features/shareable/
8. Strong – App Store (US): https://apps.apple.com/us/app/strong-workout-tracker-gym-log/id464254577
9. JEFIT – App Store: https://apps.apple.com/us/app/id449810000 · Google Play: https://play.google.com/store/apps/details?id=je.fit · giá (bên thứ ba): https://www.positioniseverything.net/tools/jefit/
10. Alpha Progression – App Store: https://apps.apple.com/us/app/gym-workout-alpha-progression/id1462277793 · hướng dẫn: https://alphaprogression.com/en/blog/alpha-progression-guide · review (được tài trợ): https://aitoolsbakery.com/blog/alpha-progression-review/
11. RP Hypertrophy – App Store: https://apps.apple.com/us/app/rp-hypertrophy/id1555614554 · trang sản phẩm: https://rpstrength.com/rphypeapp
12. Ladder – Garage Gym Reviews: https://www.garagegymreviews.com/ladder-app-review · App Store: https://apps.apple.com/us/app/-/id1502936453
13. Future – The Manual: https://themanual.com/fitness/future-personal-training-fitness-app

**Hồi phục / sức khoẻ / cộng đồng**

14. WHOOP – Membership: https://www.whoop.com/us/en/membership/ · tổng hợp giá 2026: https://www.technobezz.com/is-whoop-worth-it
15. WHOOP – Strength Trainer: https://www.whoop.com/us/en/thelocker/the-research-and-development-behind-strength-trainer/
16. WHOOP – Monthly Performance Assessment: https://www.whoop.com/thelocker/monthly-performance-assessment · Behavior insights: https://www.whoop.com/ca/en/thelocker/a-new-way-to-see-insights-on-which-behaviors-affect-your-recovery/
17. Oura – Readiness: https://support.ouraring.com/hc/en-us/articles/360025589793 · https://ouraring.com/blog/readiness-score/
18. Oura – Membership: https://ouraring.com/membership · https://support.ouraring.com/hc/en-us/articles/4409086524819
19. Oura – Rest Mode: https://support.ouraring.com/hc/en-us/articles/360057065433
20. Oura – Circles: https://support.ouraring.com/hc/en-us/articles/15958088640147
21. Garmin – Training Readiness (manual): https://www8.garmin.com/manuals/webhelp/GUID-31D23DBB-57C2-4DF7-A0C9-8D1A00AB4BE7/EN-US/GUID-C21BE0C8-A08E-4DA1-B6C6-2E0E2DDDB372.html
22. Garmin Connect+: https://www.t3.com/active/fitness-trackers/garmin-connect-plus-announcement-2703 · https://www.techradar.com/health-fitness/garmin-connect-plus · https://www.tomsguide.com/wellness/smartwatches/garmin-launches-a-paywall-here-are-all-the-premium-connect-features-that-will-cost-you-usd6-99-a-month
23. Garmin – Badges: https://www.garmin.com/en-US/blog/general/newbadges/ · Challenges: https://www.garmin.com/en-US/blog/general/garmin-connect-challenges/
24. Apple Newsroom – watchOS 11: https://www.apple.com/newsroom/2024/06/watchos-11-brings-powerful-health-and-fitness-insights/
25. Apple Newsroom – watchOS 26 (Workout Buddy): https://www.apple.com/newsroom/2025/06/watchos-26-delivers-more-personalized-ways-to-stay-active-and-connected/
26. Apple Fitness+: https://www.apple.com/apple-fitness-plus/
27. Apple Watch User Guide – chia sẻ hoạt động, thi đua: https://support.apple.com/en-sg/guide/watch/apd68a69f5c7
28. Bevel – App Store (US): https://apps.apple.com/us/app/bevel-all-in-one-health-app/id6456176249
29. Athlytic – App Store (US): https://apps.apple.com/us/app/athlytic-ai-fitness-coach/id1543571755
30. Gentler Streak – App Store (US): https://apps.apple.com/us/app/gentler-streak-workout-tracker/id1576857102
31. Strava – Pricing: https://www.strava.com/pricing
32. Strava – Streaks: https://support.strava.com/hc/en-us/articles/36553427481997-Streaks-on-Strava
33. Strava – Challenges: https://support.strava.com/hc/en-us/articles/216919177-Strava-Challenges · Group Challenges: https://support.strava.com/hc/en-us/articles/360061360791-Group-Challenges

**Thói quen / tập trung / game hoá**

34. Duolingo – How the streak builds habit: https://blog.duolingo.com/how-duolingo-streak-builds-habit
35. Duolingo – How streaks keep learners committed: https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals
36. Duolingo – Friend Streak: https://blog.duolingo.com/friend-streak/
37. Yancey & Settles (2020), *A Sleeping, Recovering Bandit Algorithm for Optimizing Recurring Notifications*, KDD '20: https://research.duolingo.com/papers/yancey.kdd20.pdf
38. Gigazine (tóm tắt bài WSJ) – Duolingo ngừng nhắc sau 1 tuần: https://gigazine.net/gsc_news/en/20240618-duolingo-app-streaks
39. Deceptive Design – Streak repair: https://www.deceptive.design/articles/when-a-user-uses-duolingo-on-a-series-of-consecutive-days-this-is-called-a-streak-if-users-miss-a-day-they-can-pay-to-repair-it
40. Finch – Slate review: https://slate.com/technology/2026/09/finch-app-self-care-wellness-review.html · Pratt design critique: https://ixd.prattsi.org/2025/09/design-critique-finch-ios-app-2/ · Showcase: https://screensdesign.com/showcase/finch-self-care-pet
41. Habitica – App Store: https://apps.apple.com/us/app/habitica-gamified-taskmanager/id994882113 · Wiki "Rest in the Inn": https://habitica.fandom.com/wiki/Rest_in_the_Inn
42. Streaks – App Store (US): https://apps.apple.com/us/app/streaks/id963034692
43. Forest: https://forestapp.cc/ · https://en.wikipedia.org/wiki/Forest_(application)
44. Headspace – Run streak: https://help.headspace.com/hc/en-us/articles/215730567-How-does-the-run-streak-feature-work · bài "Building a meditation practice": https://headspace.com/articles/building-a-meditation-practice
45. Calm – Reminders: https://support.calm.com/hc/en-us/articles/360008620774-How-to-Set-Reminders · Daily Calm: https://support.calm.com/hc/en-us/articles/115005140414-Daily-Calm

**Nền tảng**

46. Apple HIG – Managing notifications: https://developer.apple.com/design/human-interface-guidelines/managing-notifications
47. Apple HIG – Live Activities: https://developer.apple.com/design/human-interface-guidelines/live-activities
48. Android – Notification channels: https://developer.android.com/develop/ui/views/notifications/channels
49. WebKit – Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
50. Chrome for Developers – Notification Triggers API: https://developer.chrome.com/docs/web-platform/notification-triggers
51. Braze – Notification channels (ý kiến ngành): https://www.braze.com/resources/articles/what-are-notification-channels-anyway

**Khoa học**

52. Mazeas A. et al. (2022). Evaluating the Effectiveness of Gamification on Physical Activity. *J Med Internet Res* 24(1):e26779: https://www.jmir.org/2022/1/e26779
53. Patel M.S. et al. (2019). Effectiveness of Behaviorally Designed Gamification Interventions With Social Incentives… (STEP UP). *JAMA Intern Med*: https://pubmed.ncbi.nlm.nih.gov/31498375/
54. Silverman J., Barasch A. (2023). On or Off Track: How (Broken) Streaks Affect Consumer Decisions. *J Consumer Research* 49(6). DOI 10.1093/jcr/ucac029: https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions
55. Dai H., Milkman K., Riis J. (2014). The Fresh Start Effect. *Management Science*: https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf
56. Lally P. et al. (2010). How are habits formed. *Eur J Soc Psychol* – tóm tắt của UCL: https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit
57. Deci E., Koestner R., Ryan R. (1999). A meta-analytic review of experiments examining the effects of extrinsic rewards on intrinsic motivation. *Psychol Bull*: https://pubmed.ncbi.nlm.nih.gov/10589297/
58. Simpson C., Mazzeo S. (2017). Calorie counting and fitness tracking technology: Associations with eating disorder symptomatology. *Eating Behaviors*: https://pubmed.ncbi.nlm.nih.gov/28214452/
59. Levinson C. et al. (2017). My Fitness Pal calorie tracker usage in the eating disorders. *Eating Behaviors*: https://pubmed.ncbi.nlm.nih.gov/28843591/
60. Nahum-Shani I. et al. (2018). Just-in-Time Adaptive Interventions (JITAIs) in Mobile Health. *Ann Behav Med*: https://pmc.ncbi.nlm.nih.gov/articles/PMC5364076
61. Mishra V. et al. (2021). Detecting Receptivity for mHealth Interventions in the Natural Environment: https://cs.dartmouth.edu/dfk/research/mishra-receptivity-highlight/mishra-receptivity-highlight.pdf

**Bình luận thiết kế**

62. UX Collective – "20 days of emotional blackmail from Duolingo" (bài cho thành viên, mới đọc tiêu đề và tóm tắt): https://uxdesign.cc/20-days-of-emotional-blackmail-from-duolingo-4f566523e3c5

## 7. Điều chưa kiểm chứng

- Nhiều ô "?" ở §1: chủ yếu là widget / Live Activity, thử thách, social của JEFIT, Alpha Progression, Ladder, Future, Whoop, Garmin. Cần mở app thật để xác nhận.
- **Giá lệch giữa các nguồn**: Hevy (2 mức tháng), Bevel (14,99 vs 5,99/tháng), Ladder, Future, Strava (một nguồn bên thứ ba ghi 59,99/năm). Giá Finch, Headspace, Calm, Duolingo, Forest chưa kiểm.
- Fitbod: trang trợ giúp nói có Live Activity, chưa rõ đồng hồ nghỉ có hiện trên đó không.
- Duolingo **ngừng nhắc sau ~7 ngày**: nguồn báo chí và người dùng, chưa có tài liệu chính thức. Thời điểm có thể đã đổi.
- Weekend Amulet đã ngừng; số liệu chỉ để tham khảo cách thiết kế.
- Số liệu Duolingo, Whoop là **số của chính công ty**, chưa được bình duyệt.
- Simpson & Mazzeo 2017 là nghiên cứu **cắt ngang**: cho thấy liên quan, không chứng minh nguyên nhân.
- Ước lượng công sức ở §5 là sơ bộ, chưa tính kiểm thử trên iPhone thật.

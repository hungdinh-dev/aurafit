# NUT-15 · NUT-21 · Nâng cấp kho thực phẩm: thêm món, thêm nguyên liệu, đủ vi chất

| | |
|---|---|
| **Mã** | `NUT-15` Thư viện món Việt chuẩn (mở rộng) · `NUT-21` Bảng thành phần đầy đủ: vitamin, khoáng chất, chất béo chi tiết, axit amin (mã đề xuất 16/12/2026) |
| **Giai đoạn** | 2 Dữ liệu VDD đã nhập (main 327d6cd); đang sửa khẩu phần "theo phần" |
| **Trạng thái** | 🟡 Xem mục 0. Bản quyền VDD vẫn chờ văn bản (mục 3) |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Chức năng liên quan** | `NUT-12` Chất xơ, natri · `NUT-13` Khẩu phần kiểu Việt · `NUT-19/20` Ảnh món, điểm món · `PLN-04` Công thức · `PLN-05` Đi chợ · `ADM-09` Admin món ăn |
| **Nguồn khảo sát** | Công cụ tra cứu của Viện Dinh dưỡng Quốc gia: [thực phẩm](https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham), [món ăn](https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an) (xem 16/12/2026). Trang mẫu "Rau muống" do PO gửi |
| **Cập nhật lần cuối** | 2026-12-16 |

---

## 00. NUT-21 đã chạy (16/12/2026)

- **Dữ liệu:** migration `20261216100000_food_micros.sql`. Bảng gốc `food_admin.food_nutrients` (51.985 dòng) và `food_catalog` **không đổi**; nhật ký bữa ăn lưu số riêng nên không bị ảnh hưởng. Bảng mới `food_admin.food_micros` dựng từ bảng gốc qua bảng ánh xạ `food_admin.nutrient_map` và hàm `food_admin.rebuild_food_micros()` (chạy lại được sau khi nhập thêm món).
- **Làm sạch:** gộp tên trùng (canxi / calcium / ca, sat (= sắt) / iron / fe, kem / zinc / zn, magie / magnesium / mg, kali / potassium / k; không món nào có hai tên). Sửa đơn vị ghi nhầm khi độ lớn của số cho thấy rõ: vitamin C món "g" và "μg" là mg; beta-caroten "mg" và "g" là μg; kali "μg" là mg; béo chuyển hoá mg đổi ra g. Ẩn (giữ dòng kèm lý do trong cột `excluded`): 9 MUFA+PUFA ghi mg, 11 axit béo lớn hơn tổng chất béo, và các số vượt trần như vitamin A 192.000 μg (Gan lợn luộc), sắt 434,9 mg (Thịt ba chỉ quay), kẽm 510 mg, B2 81 mg (Bánh trôi), vitamin E 173 mg (thịt gà).
- **Kết quả:** khoảng 21.800 giá trị cho 1.799 món và nguyên liệu: khoáng chất, vitamin, carotenoid, axit béo, 18 axit amin. Món theo phần của Viện chỉ có vài chỉ số (Phở bò tái chín: 7); nguyên liệu có tới 45.
- **App:** RPC `food_micros(p_food_id)` (chỉ người đã đăng nhập), hook `useFoodMicros` (lưu một ngày, không nhét vào bản offline), core `microLines` với % nhu cầu ngày theo FDA 2016 cho người lớn. Màn 90 có mục "Xem vi chất (N)" dưới bảng dinh dưỡng, chia nhóm, nhân theo khẩu phần.
- **Chưa làm:** purin (Viện không có số), nhu cầu theo tuổi và giới tính của Viện Dinh dưỡng, vi chất cho 240 món sẵn có của AuraFit (nguồn USDA).

### 00b. Thẻ "Giá trị dinh dưỡng" dùng chung (màn 90b, 16/12/2026)

- **Giao diện:** một thẻ thay cho thẻ năng lượng, bảng dinh dưỡng và mục Xem vi chất. Luôn hiện vòng kcal với carb, đạm, béo (gam và % năng lượng). Nút "Xem thông tin dinh dưỡng đầy đủ" mở **danh sách cố định giống nhau cho mọi món**: đa lượng (đường, xơ, béo bão hoà, béo chuyển hoá, béo không no một / nhiều nối đôi, cholesterol, nước), 10 khoáng chất, 12 vitamin. Chỉ số nguồn chưa có thì ghi "—", không ẩn dòng. Sau đó là các nhóm chỉ hiện khi có số: chất khác, carotenoid, axit béo, axit amin. Ô số lượng, đơn vị, bữa và nút Thêm chuyển xuống thanh dưới. Core: `nutritionFacts`, `factsCount`, `factDecimals` (`packages/core/src/nutrition/micros.ts`). App: `NutritionFacts.tsx`; bỏ `MicroSection.tsx`.
- **Món đơn lấy vi chất theo thực phẩm gốc của Viện:** migration `20261216110000_food_micro_base.sql` thêm bảng `food_admin.food_micro_base(food_id, base_id, grams, method, note)`. Bảng chỉ thêm dòng, không sửa `food_catalog` hay `food_micros`.
  - `builtin_serving`: 45 món sẵn có ghép tay với một nguyên liệu Viện. Ví dụ "Trứng gà luộc" lấy theo "Trứng gà ta" (mã 9001) × 50 g. Đồ uống dùng ml làm gam. Chỉ giữ dòng khi kcal / 100 g lệch không quá 25 %.
  - `vdd_single_food`: 37 món Viện chỉ gồm một thực phẩm, ví dụ "Trứng gà ta luộc" ↔ "Trứng gà ta". Số gam suy từ kcal. Mỗi đa lượng chiếm ít nhất 10 % năng lượng phải khớp trong 12 %.
  - Món đã có số riêng thì giữ số riêng; chỉ chỉ số còn thiếu mới lấy từ thực phẩm gốc. Thẻ ghi rõ "lấy theo … (Viện Dinh dưỡng, mã …), tính cho … g".
- **Ai xem được:** RPC mới `food_micros_v2(p_food_id)` cấp cho `anon` và `authenticated`, nên xem được cả khi chưa đăng nhập. RPC cũ `food_micros` giữ nguyên.
- **Còn lại:** món nhiều nguyên liệu (cần công thức, tạm gác theo PO). Có 1 dòng cũ theo luật trước: Tương ớt (VPF-000499) → 13021, 9,8 g; chờ PO quyết có xoá không. Các món sẵn có chưa ghép được vì lệch kcal hoặc không có gam: khoai lang, giá đỗ, dưa hấu, vải, dâu tây, nem chua, sữa chua có đường, giò lụa.

## 0. Cập nhật 16/12/2026: sau khi nhập dữ liệu Viện

Supabase đã có `food_catalog` 2.145 mục: 1.071 món VDD theo phần, 834 thực phẩm VDD trên 100 g, 240 món AuraFit (cách nhập: [viendinhduong/README.md](../../viendinhduong/README.md)). Mục 1–7 bên dưới là kế hoạch viết trước khi nhập; phần "thêm món" phần lớn đã xong, phần vi chất (NUT-21) vẫn đúng.

### 0.1 Vấn đề: "1 phần" của Viện không có số gam

Viện chỉ ghi dinh dưỡng cho **1 suất** của món, không ghi suất nặng bao nhiêu gam, và suất khác nhau theo vùng. Ví dụ từ nhật ký PO ngày 16/12:

| Món ghi | App lấy | Thực tế |
|---|---|---|
| Bánh bèo, 1 phần, 451 kcal | `HAP-211054` **Bánh bèo Hải Phòng** (đĩa có thịt: đạm 19 g) | Bánh bèo chén kiểu Huế nhẹ hơn nhiều. Viện có "Bánh bèo" 118 kcal/100 g nhưng app không gợi ý |
| Chả quế, 2 phần, 216 kcal | `VPF-000437`, 108 kcal/phần | Số đúng (1 phần ≈ 32 g, khớp "Chả quế" 339 kcal/100 g), nhưng app không cho biết 1 phần là bao nhiêu |

Hệ quả: người dùng không biết "1 phần" to hay nhỏ, không nhập theo gam được, và dễ chọn nhầm món cùng tên khác vùng. 51 món VDD có hơn 900 kcal một "phần" (lẩu, vịt om, pizza cỡ L, cốm 1 gói).

### 0.2 Đã sửa (nhánh `claude/add-calorie-nutrition-info-5a784e`)

1. **Ước lượng số gam 1 phần** (`packages/core` `estimateServingGrams`): mượn khối lượng từ món cùng tên có số gam (thực phẩm VDD trên 100 g hoặc món AuraFit), **chỉ khi tỉ lệ năng lượng từ đạm, carb, béo lệch không quá 8 điểm %**. Bánh bèo Hải Phòng lệch 13 điểm nên không nhận. 98 món có số gam; khi có, app hiện "1 phần (≈ 32 g)" và cho nhập theo gam.
2. **Ghi rõ nghĩa của "1 phần"** ở màn khẩu phần: vùng, kcal, có hay không có số gam, số gam là ước tính.
3. **Hiện vùng** trên thẻ kết quả tìm kiếm ("1 phần · 451 kcal · Hải Phòng · VDD").
4. **Nút "Ăn theo cân? Dùng … theo gam"** khi Viện có cùng món trên 100 g (191 món, ví dụ Bánh bèo 118 kcal/100 g).
5. **Cảnh báo phần lớn** khi 1 phần ≥ 700 kcal (134 món).

### 0.3 Việc tiếp theo, theo thứ tự

| # | Việc | Vì sao |
|---|---|---|
| A | ✅ 16/12: `docs/viendinhduong/` đã bỏ khỏi git (`.gitignore`), giữ bản local; repo chuyển sang riêng tư. Dữ liệu trong Supabase giữ nguyên (PO: Viện cho tải về tự do) | Không công khai dữ liệu gốc |
| B | Chuẩn hoá `nutrient_definitions`: 1 khoá + 1 đơn vị cho mỗi chất, đổi g/mg/μg theo hệ số, bỏ 4 khoá rác (`182-6-g`, `28-8g`, `2mg`, `85-5mg`), gộp `kcal`/`nang-luong` | Điều kiện để cộng vi chất (NUT-21) |
| C | Duyệt tay các món nghi sai: Sữa bò tươi natri 352 mg/100 g, Khoai tây chiên HP (béo = đạm), Bún ốc HP, Cốm làng vòng 2.992 kcal | Số sai đi thẳng vào tổng ngày |
| D | Bảng số gam cho món VDD phổ biến (khoảng 150 món: phở, bún, cơm suất, xôi, bánh mì) do người cân hoặc tra cứu, ghi nguồn; thay cho ước lượng ở 0.2.1 | Ước lượng chỉ phủ 98/1.071 món |
| E | Gộp nhóm VDD (khoảng 50 tên) về 11 nhóm của app | Bộ lọc theo nhóm đang có hai hệ |
| F | NUT-21: bảng thành phần đầy đủ ở màn chi tiết món (mục 4.3, 7 đợt 4) | Sau khi xong B |

## 1. Kết luận nhanh

- Kho AuraFit có **240 món, 10 chỉ số**. Viện có **853 thực phẩm sống, mỗi thực phẩm 56 chỉ số** và **1.092 món ăn (881 tên khác nhau), mỗi món 14 chỉ số**.
- Thiếu lớn nhất không phải món đường phố (AuraFit đã có phần lớn món phổ biến) mà là: **(a) món cơm nhà** (canh, luộc, kho, xào, rán; khoảng 100 món), **(b) nguyên liệu sống** để tự tạo món và tính vi chất, **(c) vitamin và khoáng chất**.
- **Dữ liệu của Viện có bản quyền** ("Copyright 2025 Bản Quyền Thuộc Viện Dinh Dưỡng Quốc Gia"). Không chép hàng loạt khi chưa có văn bản cho phép. Kế hoạch có đường thay thế dùng USDA (miễn phí, CC0) nếu Viện không đồng ý.
- Đề xuất làm theo 5 đợt trong khoảng **6 tuần**. Đợt đầu không phụ thuộc giấy phép: dựng cấu trúc dữ liệu và bổ sung vi chất cho 240 món hiện có từ USDA.

## 2. Hiện trạng

### 2.1 Kho AuraFit (`packages/core/src/nutrition/foodDb.ts`, `foodExtras.ts`)

| Nhóm | Số món | | Nhóm | Số món |
|---|---|---|---|---|
| Món nước (phở, bún, canh) | 23 | | Rau, củ | 19 |
| Món khô (bún chả, cuốn) | 15 | | Trái cây | 22 |
| Cơm | 15 | | Đồ uống | 25 |
| Bánh mì, xôi | 19 | | Ăn vặt, chè | 29 |
| Đạm (thịt, cá, trứng, đậu) | 38 | | Sữa, đồ tập gym | 20 |
| | | | Gia vị, dầu | 15 |

Chỉ số mỗi món: kcal, đạm, carb, béo, chất xơ, đường, natri (7) + béo bão hoà, cholesterol, caffeine tính qua công thức nguyên liệu có nguồn USDA (3). Không có vitamin, khoáng chất, nước, chất béo không bão hoà, axit amin. Món lưu theo **1 khẩu phần**, không lưu theo 100 g, không có tỉ lệ thải bỏ.

### 2.2 Dữ liệu của Viện

| | Thực phẩm (nguyên liệu) | Món ăn |
|---|---|---|
| Số lượng | 853, 15 nhóm | 1.092 bản ghi, 881 tên khác nhau, 22 nhóm |
| Đơn vị | 100 g phần ăn được | 1 phần ăn (không ghi số gam) |
| Chỉ số | 56: đa lượng, nước, tro, đường từng loại, 9 khoáng chất, 14 vitamin, β-caroten, chất béo theo từng axit béo, 18 axit amin, cholesterol, phytosterol, purin… | 14: kcal, đạm, béo, carb, xơ, cholesterol, canxi, sắt, kẽm, kali, natri (kèm quy ra muối), vitamin A, β-caroten, vitamin C |
| Thêm | Mã số, tỉ lệ thải bỏ, cột nguồn (TLTK) từng chỉ số | Vùng: toàn quốc 500 · miền Bắc 226 · Hà Nội 193 · Hải Phòng 173; ảnh món |

Số thực phẩm theo nhóm: rau, quả, củ làm rau 169 · thịt 150 · thuỷ sản 103 · thức ăn truyền thống 78 · quả chín 59 · gia vị, nước chấm 46 · hạt giàu đạm, béo 45 · đồ ngọt 44 · khoai củ 36 · ngũ cốc 34 · nước giải khát 24 · đồ hộp 23 · sữa 15 · dầu mỡ 15 · trứng 12.

Điểm cần lưu ý khi dùng:
- **Cột TLTK**: trên trang rau muống, nhiều chỉ số ghi nguồn 3 (bảng nước ngoài, nhiều khả năng USDA), chỉ đa lượng và một phần khoáng chất là số phân tích ở Việt Nam (nguồn 1). Vi chất của Viện vì vậy một phần cũng lấy từ USDA.
- **Món ăn lệch về miền Bắc**: nhiều phở, bún, bánh Hà Nội, Hải Phòng; ít món miền Nam (cơm tấm, hủ tiếu, bánh canh chỉ vài món). Có món mang tên quán ("Phở Thìn", "Bún chả cô Thu") và cùng món ghi nhiều lần theo số cái ("Nem rán 4 cái / 5 cái"): không lấy các bản ghi này.
- **Món ăn không có số gam** nên không quy đổi khẩu phần được. Muốn dùng phải có khối lượng phần ăn (xin Viện, hoặc tự cân theo công thức).

## 3. Bản quyền và nguồn dữ liệu

| Nguồn | Được dùng thế nào | Đề xuất |
|---|---|---|
| Viện Dinh dưỡng | Có bản quyền. Trang công cụ không ghi điều khoản cho dùng lại | **Gửi văn bản xin phép** (ninvietnam@viendinhduong.vn, ĐT 024-39717090): xin dùng trong app thương mại, ghi nguồn rõ ràng, xin file gốc (Excel) thay vì lấy từ web. Chưa có văn bản thì **không** chép hàng loạt và **không** gọi API của trang |
| USDA FoodData Central | Miền công cộng (CC0), đã dùng cho `foodExtras.ts` | Nguồn chính cho vi chất của nguyên liệu khi chưa có phép của Viện |
| Công thức AuraFit (số gam nguyên liệu × số liệu nguyên liệu) | Dữ liệu tự tính | Nguồn cho món hỗn hợp; ghi rõ là ước lượng |
| Nhu cầu khuyến nghị cho người Việt Nam (Bộ Y tế, 2016) | Văn bản chuyên môn công bố | Mốc % nhu cầu theo tuổi, giới; trích nguồn trong app |

Trong lần khảo sát này mình chỉ đọc **tên và nhóm** món để so danh sách, không lưu hay chép số liệu nào của Viện vào code.

## 4. Thiếu gì

### 4.1 Món ăn còn thiếu (khoảng 210 món, ưu tiên món cơm nhà)

So 881 tên món của Viện với 240 món AuraFit (đã gộp tên trùng, bỏ món tên quán, bỏ biến thể đếm cái):

| Nhóm | Thiếu (ví dụ) | Ước lượng |
|---|---|---|
| Canh | canh cải thịt nạc, canh rau cua, canh bí đỏ, canh sườn khoai tây cà rốt, canh khổ qua nhồi thịt, canh bầu nấu tôm, canh đu đủ thịt, cá chép nấu dưa, canh cá rô nấu cải | 20 |
| Luộc, hấp | rau muống / rau ngót / mồng tơi / bắp cải / su hào cà rốt / đậu cove / bí luộc; thịt nạc vai, thăn, chân giò, bắp bò luộc; lòng, gan, tim, dạ dày; mực hấp, cua ghẹ hấp, ốc, ngao | 25 |
| Kho, om, rim, sốt | thịt bò kho, bò sốt vang, cá thu / cá nục / cá lóc kho, đậu phụ kho thịt, thịt rim, sườn xào chua ngọt, vịt om sấu, thịt sốt cà chua | 15 |
| Xào | bò xào su su / nấm / hành tây / đậu cove, gà xào sả, su hào / bí / khoai tây / cải xào, mướp đắng xào trứng, lòng xào dưa, mực xào dứa | 20 |
| Rán, chiên, nướng | cá rô phi / cá thu rán, chả cá rán, thịt lợn rán, sườn rán, nem rán, tôm chiên; gà nướng, bò nướng, thịt xiên nướng, chân gà / cánh gà nướng, nem lụi | 20 |
| Bún, phở, miến, cháo | bún thang, bún ốc, bún ngan, phở cuốn, phở trộn, phở chiên phồng, miến lươn, miến ngan, bánh đa cua, cháo sườn, cháo thịt băm, cháo lươn, cháo trai, cháo vịt, hủ tiếu xào | 25 |
| Xôi, bánh truyền thống | xôi gấc, xôi ngô, xôi pate, bánh đúc, bánh bột lọc, bánh bèo, bánh gai, bánh dày, bánh trôi, bánh gối, bánh tôm, bánh khoai | 20 |
| Chè, tráng miệng | chè đỗ xanh / đỗ đen / đỗ đỏ, chè bưởi, chè sen, chè khúc bạch, caramen, sữa chua nếp cẩm, sữa chua trân châu, hoa quả dầm | 20 |
| Đồ uống | nước rau má, nước ép ổi / dưa hấu / táo / chanh leo / lựu, sinh tố các loại, trà hoa cúc, cà phê dừa, sữa ngô | 12 |
| Trái cây | na, vú sữa, hồng xiêm, mận, đào, dưa vàng, dưa lê, táo ta, chuối tây, trái cây sấy | 10 |
| Gỏi, nộm, đồ muối | nộm rau muống, nộm hoa chuối, gỏi xoài, gỏi ngó sen, cà pháo, dưa kiệu, hành muối | 7 |
| Đồ chế biến sẵn | lạp xưởng, giò bò, chả quế, thịt bò khô, mực khô, cá hộp sốt cà, chả mực, giò thủ | 10 |
| Đồ ăn nhanh | burger gà / cá / tôm, pizza các loại, mì Ý hải sản | 6 |

Bổ sung từ phía Nam (Viện ít có, cần nguồn khác hoặc tự tính theo công thức): bún mắm, hủ tiếu khô, bánh canh các loại, cơm tấm các kiểu, bánh khọt, bột chiên, cá lóc nướng trui, lẩu mắm…

### 4.2 Nguyên liệu sống (chưa có, đề xuất 350 thực phẩm theo 100 g)

Cần cho: tự tạo món theo cân, tính vi chất món hỗn hợp từ công thức, danh sách đi chợ có tỉ lệ thải bỏ (rau muống bỏ 37,5 %).

| Nhóm | Số lượng đề xuất | Ghi chú |
|---|---|---|
| Rau, củ làm rau | 100 | Cả sống và luộc |
| Thịt (phần thịt phổ biến, nội tạng) | 50 | Nạc vai, thăn, ba chỉ, sườn, bắp bò, ức / đùi gà… |
| Thuỷ sản | 50 | Cá đồng, cá biển, tôm, cua, ốc, ngao, mực |
| Quả chín | 50 | |
| Ngũ cốc, khoai củ | 40 | Gạo các loại, bún, phở, bánh đa, miến, khoai |
| Hạt, đậu | 30 | |
| Sữa, trứng, dầu mỡ, gia vị | 30 | |

### 4.3 Chỉ số còn thiếu (theo trang mẫu rau muống)

| Tầng | Chỉ số | Hiển thị |
|---|---|---|
| 1 · Xem hằng ngày | nước, kali, canxi, sắt, magie, kẽm, vitamin A (RAE), C, D, B12, folate, béo không bão hoà đơn / đa, béo trans | Bảng thành phần (màn 90) + % nhu cầu ngày; thẻ "Vi chất tuần" |
| 2 · Xem chi tiết | phốt pho, đồng, mangan, selen, vitamin E, K, B1, B2, B3, B5, B6, β-caroten, omega-3 (ALA, EPA, DHA), omega-6, purin, leucine | Mục "Xem thêm" ở bảng thành phần |
| 3 · Chỉ lưu | 18 axit amin, từng loại đường, từng axit béo, isoflavone, phytosterol, lutein, lycopene | Không hiện trong app bản đầu; dùng cho tính toán sau này |

Hai chỉ số đáng làm riêng vì hợp người dùng AuraFit:
- **Purin**: cảnh báo cho người bị gút (nội tạng, hải sản, bia). Viện có cột này, USDA không có.
- **Leucine**: chỉ báo chất lượng đạm cho người tập tạ, tính từ axit amin.

## 5. Thiết kế dữ liệu

Hiện kho là hằng số TypeScript đóng gói trong app (chạy offline). Với khoảng 800 mục × 50 chỉ số thì không đóng gói hết được, nên chia hai lớp:

1. **Lớp gọn trong app (offline)**: 10 chỉ số hiện có cho khoảng 500 món dùng nhiều nhất. Giữ test "kcal ≈ 4P + 4C + 9F".
2. **Lớp đầy đủ trên Supabase**, tải khi mở màn chi tiết món rồi lưu bộ nhớ đệm:

| Bảng | Cột chính |
|---|---|
| `nutrients` (danh mục, ~70 dòng) | `key`, `name_vi`, `name_en`, `unit`, `tier`, `group`, `sort` |
| `foods` (NUT-15 đã dự kiến) | `id`, `kind` (nguyên liệu / món), `name_vi`, `name_en`, `group`, `region`, `edible_pct` (100 − thải bỏ), `serving_unit`, `serving_grams`, `processing` (NOVA, cho NUT-20), `cooking`, `status` (nháp / đã duyệt), `verified_at` |
| `food_values` | `food_id`, `per100` (jsonb: khoá theo `nutrients.key`), `sources` (jsonb: nguồn từng chỉ số, ví dụ `usda:172189`, `vdd:4083`, `recipe`) |
| `food_aliases` (NUT-15) | tên vùng miền, không dấu |
| `food_recipes` | `dish_id`, `ingredient_id`, `grams`, `cooking` (để tính vi chất món hỗn hợp) |

- `meal_items` thêm cột `micros jsonb`: chụp lại vi chất lúc ghi bữa, để sửa kho sau này không làm đổi lịch sử.
- Món AI đoán: tìm món gần nhất trong kho theo tên để lấy vi chất, ghi nhãn "ước lượng". Không gọi AI thêm.
- Mọi số lưu theo **100 g**, khẩu phần chỉ là quy đổi (giữ NUT-13).

## 6. Kiểm soát chất lượng (test tự động khi nhập dữ liệu)

- Mỗi chỉ số phải có nguồn. Không có nguồn thì không vào kho.
- kcal khớp Atwater trong ±15 % (như `foodDb.test.ts`). Tổng đạm + béo + carb + nước + tro ≈ 100 g (±5 g) cho nguyên liệu.
- Khoảng hợp lý cho từng chỉ số (ví dụ natri ≤ 40.000 mg/100 g, vitamin C ≤ 2.000 mg/100 g) để bắt lỗi đơn vị mg / µg.
- Không trùng tên sau khi bỏ dấu. Món tên quán, món đếm cái bị loại.
- Món hỗn hợp tính từ công thức phải lệch không quá ±20 % kcal so với số ước lượng hiện có. Lệch hơn thì ghi chú để người duyệt xem.
- Người duyệt (PO hoặc người có chuyên môn) duyệt từng đợt trên màn Admin món ăn (A11, ADM-09) trước khi `status` thành đã duyệt.

## 7. Thứ tự làm

| Đợt | Việc | Phụ thuộc | Ước lượng |
|---|---|---|---|
| 0 | Gửi thư xin phép Viện; PO chốt danh mục chỉ số tầng 1–2 | – | 1 ngày + chờ trả lời |
| 1 | Bảng `nutrients`, `foods`, `food_values`, `food_recipes`; chuyển 240 món sang bảng (file TS thành dữ liệu mẫu + bản offline); test chất lượng | Đợt 0 (danh mục) | 3 ngày |
| 2 | Vi chất cho 240 món hiện có: khoảng 120 món đơn ghép mã USDA; khoảng 120 món hỗn hợp mở rộng công thức `foodExtras.ts` từ "chỉ nguyên liệu béo" thành đủ nguyên liệu rồi tính | Đợt 1, USDA | 5 ngày |
| 3 | Thêm 350 nguyên liệu + 210 món (bảng 4.1, 4.2). Có phép của Viện: lấy số của Viện, bổ sung USDA cho chỗ trống. Không có phép: USDA cho nguyên liệu, công thức AuraFit cho món | Đợt 1; trả lời của Viện | 8–10 ngày |
| 4 | Giao diện: bảng thành phần đầy đủ theo nhóm ở màn 90 (thay dòng "chưa có"), % nhu cầu theo tuổi, giới; thẻ "Vi chất tuần" ở Tiến độ; cảnh báo purin tuỳ chọn; vi chất cho món AI đoán | Đợt 2 | 4 ngày |
| 5 | Admin duyệt món, người dùng báo số sai | Đợt 3 | 3 ngày |

Đợt 1, 2 và 4 làm được ngay vì chỉ dùng USDA và dữ liệu tự tính. Đợt 3 đợi câu trả lời của Viện.

## 8. Câu hỏi cho PO

1. Gửi thư xin phép Viện dưới tên ai (cá nhân hay công ty)? Mình soạn sẵn thư được.
2. Chỉ số tầng 1 như bảng 4.3 đã đủ chưa? Có cần thêm purin (gút) ngay đợt đầu không?
3. Ưu tiên món miền nào trước? Dữ liệu Viện mạnh miền Bắc; người dùng hiện tại ở đâu nhiều?
4. Có cho người dùng tự tạo món từ nguyên liệu theo cân (dùng kho nguyên liệu ở 4.2) ngay trong đợt này không, hay để sau?

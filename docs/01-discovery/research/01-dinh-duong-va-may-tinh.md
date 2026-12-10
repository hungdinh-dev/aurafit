# Khảo sát: Dinh dưỡng, máy tính và lập thực đơn

**Ngày khảo sát:** 10/12/2026 · **Phạm vi:** app ghi ăn, máy tính trên web, app lập thực đơn, app Việt · **Liên quan:** NUT-01…NUT-12, HLT-01, HLT-03, ONB-03, PRG-04

> **Cách đọc**
> - Tính năng và giá lấy từ trang chính thức hoặc App Store khi có. Nguồn bên thứ ba (blog, bài đánh giá) được ghi rõ.
> - Giá đổi theo vùng, khuyến mãi, thời điểm. Chỉ dùng để so **mức giá**, không dùng làm số chính xác.
> - Ký hiệu nguồn `[A1]`, `[S4]`… tra ở mục 8.
> - Trong văn bản dùng dấu phẩy thập phân (0,5). Trong khối code dùng dấu chấm (0.5).
> - Mục "đề xuất" là thiết kế của nhóm, chưa có nguồn kiểm chứng; cần chỉnh theo dữ liệu người dùng thật.

## Tóm tắt nhanh

1. **Ghi bằng ảnh AI đã thành mặc định.** Gần như app lớn nào cũng có, thường khoá sau gói trả phí. Khác biệt nằm ở **độ chính xác với món hỗn hợp** và **sửa nhanh sau AI**.
2. **AI sai nhiều nhất đúng ở món Việt:** món nước, món trộn, đồ uống ngọt, dầu mỡ ẩn. Một nghiên cứu thấy phở bò bị ước dư 49 %, trà sữa bị ước thiếu tới 76 % [S28]. Bốn app chụp ảnh ước thiếu kcal khoảng 1/3, chủ yếu do chất béo [S29].
3. **App "coach thuật toán" (MacroFactor, Carbon) thắng nhờ TDEE thích ứng và check-in tuần có giải thích.** HLT-03 đã đúng hướng; cần thêm báo cáo "vì sao đổi" và chế độ "tự đặt".
4. **Máy tính trên web dùng chung một bộ công thức.** Điểm hay nằm ở **cách trình bày**: một bảng cho nhiều mức vận động, nhiều tốc độ, nhiều kiểu macro.
5. **Ngưỡng BMI châu Á (≥ 23 là thừa cân) và chiều cao người Việt** làm công thức "cân nặng lý tưởng" phương Tây kém hợp. Nên dùng **dải cân theo BMI 18,5–22,9** và **tỷ lệ vòng eo / chiều cao**.
6. **Lập thực đơn tốt** (Eat This Much, Fitia, MyFitnessPal Premium+) đều có: sinh theo macro, đổi món giữ macro, đồ thừa tự động, danh sách đi chợ gộp. **Chưa thấy app nào làm tốt mâm cơm gia đình Việt và đơn vị chợ Việt.**
7. **App Việt** (Caloer, Wao, Dinh dưỡng Việt của Viện Dinh dưỡng) đã có AI ảnh và món Việt; giá 459.000–599.000 đ/năm. Lợi thế của dự án phải đến từ: coach game hoá, TDEE thích ứng, câu hỏi làm rõ tính trên máy, đơn vị khẩu phần Việt.

---

## 1. Bảng so sánh tính năng

### 1.1 App ghi ăn

Ký hiệu: **✓** có · **P** chỉ ở gói trả phí · **P+** gói cao nhất · **–** không thấy trong mô tả chính thức đã đọc · **?** chưa kiểm chứng.

| App | Ảnh AI | Mã vạch | CSDL món | Công thức | Meal plan | Đi chợ | Vi chất | Nhịn ăn gián đoạn | Nước | TDEE thích ứng | Coach | Social | Giá Premium (tham khảo) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **MyFitnessPal** [A1][A3][A4] | P (Meal Scan) | P | ✓ lớn, cộng đồng | P+ (1.500+) | P+ | P+ (đồng bộ Instacart ở vài nước) | ? | P | ✓ | ? | ? | ✓ bạn bè, chia sẻ nhật ký | Premium 79,99 USD/năm · Premium+ 99,99 USD/năm |
| **Cronometer** [A5] | P (Photo Log) | ✓ | ✓ > 1 triệu, đã kiểm duyệt | ✓ tự tạo · P nhập từ link | – | – | ✓ tới 95 chất (miễn phí) | P | ? | ? | P (Crono Coach, AI) | ? | 59,99 USD/năm · 10,99 USD/tháng |
| **MacroFactor** [A6]–[A12] | ✓ (beta: chụp, chụp + mô tả) | ✓ | ✓ 1,15 triệu, đã kiểm duyệt | ✓ nhập link, chụp sách | – (ghi trước theo giờ, dán nhiều ngày) | – | ✓ | ? | ? | ✓ (lõi sản phẩm) | ✓ thuật toán, 3 kiểu chương trình | ? | ≈ 71,99 USD/năm · 11,99 USD/tháng · không có gói miễn phí (nguồn bên thứ ba) |
| **Lose It!** [A13] | ✓ Snap It (gói: ?) | ✓ | ✓ | ✓ tự tạo | ? | ? | ✓ vitamin, khoáng | ✓ | ? | ? | ? | ✓ bạn bè, nhóm | Nhiều mức trên App Store US, phổ biến 39,99 USD/năm |
| **Yazio** [A14] | ? ("AI calorie tracker", chưa rõ) | ✓ | ✓ | P (2.900+) | P | ✓ (bị chê không gộp nguyên liệu) | ? | ✓ (16:8, 5:2) | ✓ có nhắc | ? | P (Nutrition Coach) | ? | ? (App Store nhiều mức) |
| **Lifesum** [A15][A16] | P (ảnh, giọng, chữ) | ✓ | ✓ | P | P | P (bị phản ánh lỗi đồng bộ) | P (natri, xơ, cholesterol) | P (dạng chương trình) | ✓ có nhắc | ? | ? | ? | ? (App Store nhiều mức) |
| **Noom** [A17] | ✓ (ảnh, giọng, chữ) | ✓ | ✓ 1 triệu+ | ✓ | ✓ | ? | ? | ? | ✓ | ? | ✓ người hướng dẫn + bài học hành vi | ✓ nhóm cộng đồng | Từ ≈ 17 USD/tháng (gói dài) tới ≈ 70 USD/tháng (gói 1 tháng) |
| **Carbon Diet Coach** [A18] | ✓ (chụp hoặc mô tả) | ✓ + quét nhãn | ✓ | ✓ tự tạo | – | – | ? | ✓ | – | ✓ check-in tuần | ✓ thuật toán | ? | 99,99 USD/năm · 11,99 USD/tháng |
| **Fitia** [A19] | P | ? (400.000+ sản phẩm) | ✓ | ✓ 8.000+ | P (lõi sản phẩm) | P (tính lượng cần mua) | ? | P | ? | ? ("điều chỉnh bằng AI") | ✓ AI coach | P đồng bộ thực đơn gia đình | 59,99 USD/năm · gói gia đình ≈ 89,99 USD/năm |
| **Cal AI** [A20] | P (tự nhận dùng cảm biến độ sâu) | ✓ | ? | ✓ tự tạo | ? | ? | ? | ? | ? | ? | ? | ? | ? (blog: 29,99–49,99 USD/năm; dùng thử 3 ngày) |
| **SnapCalorie** [A21] | ✓ (LiDAR nếu máy có) | ✓ + quét nhãn | ✓ đối chiếu USDA | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? (bài đánh giá: 39,99 USD/năm) |
| **Caloer** (VN) [A22] | ✓ + quét nhãn | ? | ✓ "hàng nghìn" món Việt | ✓ | ✓ do chuyên gia soạn | ? | ? | ? | ✓ | ? | ? | ? | 459.000–499.000 đ/năm |
| **Wao** (VN) [A23] | ✓ (giới hạn lượt ở gói miễn phí) | ✓ (3 lượt/ngày miễn phí) | ✓ 2 triệu+ (Việt/Anh) | ? | ✓ AI | ✓ | ? | ? | ✓ | ? | – (mẹo hằng ngày) | ? | 599.000 đ/năm · 79.000 đ/tháng |
| **Dinh dưỡng Việt** (VNeNUTRITION, Viện Dinh dưỡng) (VN) [A24] | ? ("có AI") | ? | ✓ dữ liệu thành phần món Việt quốc gia | ? | ? | ? | ? | ? | ? | ? | ? (tư vấn cá nhân hoá) | ? | ? |

**Nhận xét**
- **Mã vạch và vi chất** đang bị kéo vào gói trả phí ở app lớn (MyFitnessPal). Cronometer giữ mã vạch và 95 chất miễn phí; đây là điểm người dùng hay khen.
- **TDEE thích ứng** chỉ thấy rõ ở MacroFactor và Carbon. Các app khác chủ yếu dùng mục tiêu tĩnh.
- **Meal plan + đi chợ** đã thành lớp "gói cao nhất" (MyFitnessPal Premium+, Lifesum, Yazio, Fitia).
- **App Việt** cạnh tranh bằng món Việt và giá thấp, chưa thấy TDEE thích ứng hay coach dựa trên dữ liệu.

### 1.2 App lập thực đơn

| App | Sinh tự động | Theo kcal / macro | Đổi món, tạo lại | Đồ thừa, nấu mẻ | Nhiều người | Ngân sách | Thời gian, độ khó | Tủ đồ | Đi chợ gộp | Giao hàng | Giá |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Eat This Much** [M1]–[M5] | ✓ (1 ngày miễn phí; cả tuần P) | ✓ (khác nhau theo thứ) | ✓ từng bữa / ngày / tuần; khoá bữa, khoá ngày | P đồ thừa tự động | ✓ nhân khẩu phần, chưa có mục tiêu riêng từng người | ✓ | ✓ | ✓ (gợi món dùng đồ sắp hết hạn) | P | Instacart, Amazon Fresh | ≈ 5 USD/tháng khi trả năm |
| **Mealime** [M6][M7] | ✓ (người dùng chọn công thức) | ? | ✓ | ? | ✓ số khẩu phần | ? | ? | ? | ✓ gộp, xếp theo khu cửa hàng | ? | Pro 2,99 USD/tháng |
| **Samsung Food** (trước là Whisk) [M8] | P (AI theo mục tiêu sức khoẻ) | P | P (đổi nguyên liệu, khẩu phần) | ? | ✓ chia sẻ kế hoạch và danh sách | ? | ✓ lọc theo thời gian nấu | P (gợi ý dùng đồ sắp hết hạn) | ✓ | ✓ 23 nhà bán lẻ | 6,99 USD/tháng · 59,99 USD/năm (App Store; chưa chắc là giá Food+) |
| **MyFitnessPal Premium+** [A1][A3] | ✓ | ✓ | ? | ✓ hỏi tần suất nấu và ăn lại; có Meal Prep Mode | ? | ✓ "tiết kiệm thời gian, ngân sách" | ✓ | ? | ✓ | Instacart (vài nước) | 99,99 USD/năm |
| **Fitia** [A19] | ✓ | ✓ | ✓ đổi món giữ kcal, macro | ? | ✓ đồng bộ thực đơn, khẩu phần riêng từng người | ? | ? | ? | ✓ tính lượng cần mua | ? | 59,99 USD/năm |
| **Lifesum** [A16] | ✓ theo mục tiêu, sở thích | ✓ | ? | ? | ? | ? | ? | ? | ✓ (lỗi đồng bộ) | ? | ? |
| **Yazio** [A14] | P | ✓ | ? | ? | ? | ? | ? | ? | ✓ (không gộp) | ? | ? |
| **PlateJoy** [M9] | Theo một blog của đối thủ, dịch vụ đã đóng 07/2025. **Chưa có xác nhận chính thức.** | | | | | | | | | | |

---

## 2. Mẫu UX hay theo từng luồng

Mỗi mẫu: **ý tưởng** · thấy ở đâu · vì sao hay · áp dụng cho dự án. Chỉ lấy ý tưởng, không sao chép giao diện.

### 2.1 Ghi món nhanh

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **"Đĩa" tạm dùng chung cho mọi cách ghi** | MacroFactor [A6] | Ảnh, tìm kiếm, mã vạch, mô tả đều đổ vào một đĩa có tổng macro; lưu một lần. → Màn **Xác nhận món** nên là đĩa chung cho cả 5 cách ghi (NUT-02…07). |
| **Thêm nhiều món không rời ô tìm**, đĩa thu nhỏ luôn hiện | MacroFactor [A6] | Ghi mâm cơm 4–5 món không phải mở/đóng màn nhiều lần. |
| **Hai chế độ sau khi thêm:** quay lại ô tìm (nhanh) hoặc mở đĩa (kiểm tra) | MacroFactor [A6] | Người quen tay cần tốc độ; người mới cần thấy tổng. Cho chọn trong Cài đặt. |
| **Dòng thời gian 24 giờ**, mặc định giờ hiện tại, nhấn giữ để ghi trước/sau | MacroFactor [A9] | Hợp người ăn vặt, ăn khuya. Với người Việt vẫn giữ nhãn "sáng/trưa/tối" nhưng **suy ra từ giờ**, không bắt chọn. |
| **Ảnh + một dòng mô tả** | MacroFactor [A7] | Món phức tạp chính xác hơn mà không phải gọi AI lần 2. Khớp NUT-02 + NUT-04. |
| **Món lặp theo lịch** | Cronometer (P) [A5], Eat This Much [M5] | Cà phê sáng tự hiện sẵn, chạm một lần để xác nhận. Bổ sung cho "Món của tôi" (NUT-05). |
| **Quét nhãn dinh dưỡng** khi mã vạch không có trong CSDL | Carbon, SnapCalorie, Caloer [A18][A21][A22] | Hàng Việt nhiều sản phẩm địa phương không có trong CSDL mở. Cần đường lui ngoài "nhập tay". |

### 2.2 Sửa khẩu phần

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **Bàn phím số riêng, tổng cập nhật ngay** | MacroFactor [A6] | Không mở màn mới, không mất ngữ cảnh. |
| **Tách món AI thành nguyên liệu** để sửa riêng | MacroFactor [A7] | Lỗi AI thường nằm ở 1 thành phần (cơm, dầu, nước dùng). Sửa đúng chỗ thay vì sửa cả món. |
| **Bộ giải khẩu phần:** "ăn bao nhiêu để đủ X g đạm" | Carbon [A18] | Trả lời câu hỏi thực tế khi còn thiếu macro. Dùng trong "Ăn gì bây giờ?" (NUT-10). |
| **Vật tham chiếu khi chụp** (nắm tay, cân) | MacroFactor [A7] | Giảm sai khẩu phần, chi phí 0. |
| **Khẩu phần bằng bàn tay**: lòng bàn tay = đạm, nắm tay = rau, vốc tay = tinh bột, ngón cái = chất béo | Precision Nutrition [C8] | Người không có cân vẫn ước được. Hợp đơn vị "kiểu Việt" ở mục 5. |
| **Câu hỏi làm rõ có sẵn mức điều chỉnh** | Dự án (NUT-03) | Chưa thấy app lớn nào làm rõ như vậy. Đây là **lợi thế riêng**, nên đầu tư. |

### 2.3 Xem macro trong ngày

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **Băng tóm tắt vuốt ngang:** tổng bữa này ↔ ngân sách còn lại cả ngày | MacroFactor [A6] | Hai góc nhìn ở một chỗ. Áp dụng ở màn Xác nhận món. |
| **Người dùng chọn mức chi tiết** (nhấn kcal hay macro) | MacroFactor [A6] | Tiết lộ dần; người mới không ngợp. |
| **Mục tiêu khác nhau theo thứ, tổng tuần giữ nguyên** | Cronometer Macro Scheduler (P) [A5], Carbon Flexible Calorie Planner [A18] | Ngày tập nhiều kcal hơn. Mở rộng tự nhiên của Ngân sách tuần (NUT-11). |
| **Màu theo mật độ năng lượng** (xanh / vàng / cam) | Noom [A17] | Dễ hiểu cho người mới, nhưng chuyên gia chê nghiêng về kcal hơn chất lượng. Chỉ dùng làm **gợi ý phụ**. |
| **Không tô đỏ khi vượt; vẫn check-in khi ghi thiếu** | MacroFactor ("trung lập với tuân thủ") [A11] | Giảm cảm giác thất bại; khớp tinh thần "ngày tự do" (NUT-09). |

### 2.4 Máy tính

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **Một bảng cho mọi mức vận động** | calculator.net, tdeecalculator.net [C1][C7] | Người dùng thấy ngay chọn sai mức thì lệch bao nhiêu kcal. |
| **Định nghĩa mức vận động bằng thời gian nhịp tim tăng** (15–30 phút = tập; 45–120 phút = tập nặng; 2 giờ+ = rất nặng) | calculator.net [C1] | Cụ thể hơn chữ "vừa phải". |
| **Hỏi riêng vận động thường ngày và tập có chủ đích** | Precision Nutrition [C8] | Tránh nhầm "đứng bán hàng cả ngày" với "tập gym". |
| **Công thức nằm trong "Cài đặt", có mặc định tốt** | calculator.net [C1][C3] | Người thường không phải chọn; người am hiểu chọn Katch-McArdle khi có % mỡ. |
| **Tự đổi công thức khi có % mỡ** | tdeecalculator.net [C7] | Một ô tuỳ chọn mà kết quả tốt hơn. |

### 2.5 Kết quả và đặt mục tiêu

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **Nhiều tốc độ cùng lúc**, mỗi tốc độ kèm kcal | calculator.net [C3] | Chọn bằng một chạm; thấy rõ đánh đổi. Thêm **ngày về đích** cho mỗi lựa chọn. |
| **Nhiều kiểu macro cạnh nhau** cho cùng mức kcal | tdeecalculator.net [C7] | So sánh nhanh, không phải tính lại. |
| **Ngày về đích tính cả thích nghi trao đổi chất** | Precision Nutrition (mô hình NIH Body Weight Planner) [C8][S8] | Trung thực hơn phép chia 7.700 kcal/kg. |
| **Chạm sàn kcal → gợi ý chuyển sang giữ cân** | Carbon [A18] | Không để người dùng ăn quá ít kéo dài. |
| **Check-in tuần có báo cáo "vì sao đổi" và lịch sử**; **bỏ qua tuần thiếu dữ liệu** | Carbon [A18] | Tạo niềm tin. Khớp HLT-03 ("thiếu dữ liệu → giữ nguyên"). |
| **Ba kiểu chương trình:** app dẫn dắt / cùng chỉnh (người dùng đặt macro, app chỉnh kcal) / tự đặt (app không chỉnh) | MacroFactor [A11] | Người có PT riêng vẫn dùng app được; đổi kiểu không mất dữ liệu. |

### 2.6 Meal plan

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **Tạo lại từng bữa hoặc từng ngày** thay vì cả tuần | Eat This Much [M3] | Trúng macro hơn; người dùng giữ phần đã thích. |
| **Khoá bữa / khoá ngày** trước khi tạo lại | Eat This Much [M3] | Không mất món đã chốt. |
| **Món định kỳ:** chọn 15–20 món quen, app tự định lượng | Eat This Much [M5] | Thực đơn "giống mình", ít món lạ. Nguồn tự nhiên là "Món của tôi". |
| **Ăn lệch kế hoạch → thay bằng món thật, tạo lại các bữa còn lại** | Eat This Much [M3] | Kế hoạch sống theo ngày thật, không vỡ. |
| **Hỏi "bao lâu nấu một lần, chịu ăn lại đồ thừa không"** khi thiết lập | MyFitnessPal [A3] | Phản ánh đúng thói quen nấu theo mẻ. |
| **Một thực đơn, khẩu phần riêng từng người** | Fitia [A19] | Rất hợp **mâm cơm gia đình Việt**. |
| **Ưu tiên nguyên liệu sắp hết hạn** | Samsung Food+, Eat This Much [M8][M4] | Giảm lãng phí, tiết kiệm tiền. |

### 2.7 Đi chợ

| Mẫu | Ở đâu | Vì sao hay → áp dụng |
|---|---|---|
| **Gộp nguyên liệu cả tuần, cộng dồn, nhân theo khẩu phần, xếp theo khu cửa hàng** | Mealime [M7] | Đi một vòng là xong. Với Việt Nam: xếp theo **khu chợ** (mục 4.8). |
| **Thêm đồ ngoài công thức** vào cùng danh sách | Mealime [M6] | Một danh sách duy nhất. |
| **Chia sẻ danh sách cho cả nhà** | Samsung Food [M8] | Người nấu và người đi chợ thường khác nhau. |
| **Tính lượng cần mua**, không chỉ lượng trong công thức | Fitia [A19] | Gần với cách mua thật. |

### 2.8 Mẫu nên tránh (từ phàn nàn của người dùng)

- **Đưa mã vạch vào gói trả phí** sau nhiều năm miễn phí (MyFitnessPal) [A26]. Dự án: giữ mã vạch **miễn phí** vì chi phí gần 0.
- **Sửa thực đơn làm mất danh sách đi chợ** (Mealime) [M6]; **không gộp nguyên liệu trùng** (Yazio) [A14]; **lỗi đồng bộ** thực đơn ↔ đi chợ (Lifesum) [A16].
- **Đổi giao diện ghi món mặc định**, người cũ mất cách xếp theo bữa (Lifesum) [A16].
- **Giá động, dùng thử 3 ngày tự gia hạn** (Cal AI, theo blog) [A20]. Gây mất niềm tin.
- **AI trả một con số "chắc nịch"** cho món hỗn hợp mà không cho sửa từng thành phần.

---

## 3. Đặc tả máy tính

### 3.0 Nguyên tắc chung

- **Lưu** bằng kg, cm, kcal, g, ml. **Hiển thị** kJ tuỳ chọn (1 kcal = 4,184 kJ).
- **Mọi kết quả là ước tính.** Hiện **số tròn + dải**, ví dụ "≈ 2.630 kcal (2.370–2.900)". Lý do: Mifflin-St Jeor chỉ nằm trong ±10 % so với đo thật ở khoảng 70–80 % người [S4].
- **Số ban đầu chỉ là điểm xuất phát.** TDEE thích ứng (HLT-03) sửa sau 2–3 tuần.
- **Làm tròn:** kcal tròn 10; gam tròn 1; ml tròn 50.
- **Đối tượng:** 18–80 tuổi. Dưới 18 tuổi, mang thai, cho con bú, BMI < 18,5 → **không cho chế độ giảm cân**, chỉ cho "giữ cân" và khuyên gặp chuyên gia (đề xuất).

### 3.1 Đầu vào

| Trường | Đơn vị | Bắt buộc | Dùng cho |
|---|---|---|---|
| Giới tính sinh học | nam / nữ | ✓ | Mọi công thức (hệ số khác nhau) |
| Tuổi | năm | ✓ | BMR |
| Chiều cao | cm | ✓ | BMR, BMI, WHtR, % mỡ |
| Cân nặng | kg | ✓ | BMR, protein, nước |
| Vận động | 2 câu hỏi (mục 3.3) | ✓ | TDEE |
| Mục tiêu + tốc độ | giảm / giữ / tăng | ✓ | kcal mục tiêu |
| % mỡ | % + nguồn đo | – | Katch-McArdle, Cunningham |
| Vòng cổ, eo, hông | cm | – | % mỡ (Navy), WHtR |
| Mức tập luyện | thường / tập đều / vận động viên | – | Chọn công thức BMR |

### 3.2 BMR

`W` = cân nặng (kg), `H` = chiều cao (cm), `A` = tuổi, `LBM` = khối nạc = `W × (1 − BF%/100)`.

| Công thức | Nam | Nữ | Cần | Nguồn |
|---|---|---|---|---|
| **Mifflin-St Jeor** (1990) | 10W + 6,25H − 5A + 5 | 10W + 6,25H − 5A − 161 | W, H, A | [S1][C1] |
| **Harris-Benedict sửa đổi** (Roza & Shizgal 1984) | 13,397W + 4,799H − 5,677A + 88,362 | 9,247W + 3,098H − 4,330A + 447,593 | W, H, A | [S2][C1] |
| **Katch-McArdle** | 370 + 21,6 × LBM | (như nam) | LBM | [C1] |
| **Cunningham** (1980) | 500 + 22 × LBM | (như nam) | LBM | [S3][S5] |
| **ten Haaf & Weijs** (2014), người tập thể thao | 11,936W + 587,728H(m) − 8,129A + 191,027 + 29,279 | bỏ số hạng 191,027 | W, H (mét), A | [S6] · hệ số kcal quy đổi từ kJ, **phải đối chiếu bài gốc trước khi code** |

**Khi nào dùng công thức nào**

| Tình huống | Công thức | Lý do |
|---|---|---|
| Mặc định, không biết % mỡ | **Mifflin-St Jeor** | Tổng quan hệ thống: đáng tin nhất ở người thường và người béo phì, sai số hẹp nhất [S4]. |
| Có % mỡ đáng tin (DEXA, máy đo trở kháng, Navy đo kỹ), người gầy hoặc vừa | **Katch-McArdle** | Tính theo khối nạc, hợp người gọn biết % mỡ [C1]. |
| Tập luyện nặng / vận động viên, có % mỡ | **Cunningham** | Ở 1.430 vận động viên, Cunningham không lệch có ý nghĩa (nhưng dao động lớn); Mifflin lệch có ý nghĩa [S5]. |
| Tập luyện nặng, không có % mỡ | **ten Haaf** (sau khi đối chiếu hệ số) | Chính xác nhất trong tổng quan trên: 80 % người nằm trong ±10 % [S5]. |
| So sánh, tham khảo | Harris-Benedict sửa đổi | Thường cao hơn đo thật [S2]. Không dùng làm mặc định. |
| Béo phì, hoặc % mỡ chỉ ước từ BMI | **Mifflin-St Jeor** | % mỡ ước từ BMI sai số lớn, không đủ tin để dùng công thức theo khối nạc. |

```text
function chooseBmrFormula(p):
  trusted = p.bodyFatSource in [DEXA, BIA_DEVICE, NAVY_TAPE] and 3 <= p.bodyFat <= 60
  if trusted and p.trainingLevel == 'athlete': return CUNNINGHAM
  if trusted and p.bmiAsianClass != 'obese':  return KATCH_MCARDLE
  if p.trainingLevel == 'athlete' and TEN_HAAF_VERIFIED: return TEN_HAAF
  return MIFFLIN
```

**UI:** dòng nhỏ "Công thức: Mifflin-St Jeor · Vì sao?" → giải thích 2 câu. Ai muốn thì đổi trong Cài đặt.

### 3.3 Hệ số vận động

**Bảng chuẩn** (giá trị suy ra từ bảng kết quả của calculator.net [C1]):

| Mức | Hệ số | Định nghĩa |
|---|---|---|
| Ít vận động | 1,2 | Hầu như không tập |
| Nhẹ | 1,375 | Tập 1–3 lần/tuần |
| Vừa | 1,465 | Tập 4–5 lần/tuần |
| Khá nhiều | 1,55 | Tập hằng ngày, hoặc tập nặng 3–4 lần/tuần |
| Nhiều | 1,725 | Tập nặng 6–7 lần/tuần |
| Rất nhiều | 1,9 | Tập rất nặng hằng ngày, hoặc lao động chân tay |

"Tập" = 15–30 phút nhịp tim tăng; "tập nặng" = 45–120 phút; "rất nặng" = 2 giờ trở lên [C1].

**Lưu ý:** FAO/WHO/UNU xếp lối sống ít vận động ở hệ số (PAL) 1,40–1,69; năng động 1,70–1,99; rất năng động 2,00–2,40; trên 2,40 khó duy trì lâu [S7]. Mức 1,2 của máy tính web **thấp hơn** sàn của FAO. Trên thực tế, người dùng hay **tự đánh giá cao** mức vận động, nên hai sai lệch phần nào bù nhau. Kết luận: giữ bảng 1,2–1,9 cho quen thuộc; **không cho chọn ≥ 1,725 mà không xác nhận**; để TDEE thích ứng sửa.

**Cách hỏi dễ hiểu (đề xuất): 2 câu thay cho 1 danh sách 6 mức**

Câu 1 – *"Ngày thường bạn di chuyển thế nào?"*
- Ngồi nhiều (văn phòng, học, lái xe)
- Đi lại khá nhiều (bán hàng, giáo viên, phục vụ)
- Lao động chân tay (giao hàng đi bộ, công trường, bốc vác)

Câu 2 – *"Mỗi tuần bạn tập có chủ đích (≥ 30 phút) mấy buổi?"* 0 · 1–3 · 4–5 · 6+

| Câu 1 \ Câu 2 | 0 | 1–3 | 4–5 | 6+ |
|---|---|---|---|---|
| Ngồi nhiều | 1,2 | 1,375 | 1,465 | 1,55 |
| Đi lại nhiều | 1,375 | 1,465 | 1,55 | 1,725 |
| Lao động chân tay | 1,55 | 1,725 | 1,725 | 1,9 |

Ma trận này là **đề xuất thiết kế**, chưa có nguồn kiểm chứng. Có thể hiện kèm gợi ý số bước (ví dụ "thường dưới ~5.000 bước") nếu đọc được từ Apple Health.

**Tránh cộng trùng kcal tập** (liên quan `nutrition.md` §1 mục 7)
- Năng lượng vận động đo bằng đồng hồ đeo tay sai lớn: sai số trung vị 27–93 % tuỳ thiết bị [S26].
- **Quy tắc:** nếu hệ số đã tính buổi tập (Câu 2 > 0) → **không** cộng kcal tập từ thiết bị.
- **Chế độ "Theo thiết bị"** (tuỳ chọn): hệ số chỉ theo Câu 1 (coi Câu 2 = 0) + cộng **một phần** năng lượng vận động đo được (ví dụ 50 %, đề xuất). TDEE thích ứng sẽ hiệu chỉnh phần sai.

### 3.4 TDEE, mục tiêu và tốc độ an toàn

```text
TDEE0 = BMR × activityFactor
deltaKcalPerDay = rateKgPerWeek × 7700 / 7        // ≈ 1100 × kg/tuần
target = TDEE0 − deltaKcalPerDay                  // giảm (tăng thì cộng)
```

**Tốc độ theo % cân nặng/tuần** (đề xuất thay mức kg cố định của D-013 bằng %, vẫn giữ nhãn Nhẹ / Vừa / Nhanh):

| Mục tiêu | Nhẹ | Vừa (mặc định) | Nhanh | Giới hạn | Nguồn |
|---|---|---|---|---|---|
| Giảm mỡ | 0,25 %/tuần | 0,5 %/tuần | 0,75–1 %/tuần | ≤ 1 %/tuần; ≤ 1 kg/tuần | 0,5–1 %/tuần để giữ cơ [S9]; không giảm quá ~1 kg/tuần [C2] |
| Giữ cân | – | 0 | – | – | – |
| Tăng cơ | 0,1 %/tuần | 0,25 %/tuần | 0,5 %/tuần | thặng dư ≤ 20 % TDEE | 0,25–0,5 %/tuần, thặng dư 10–20 % cho người mới/trung bình; người tập lâu chọn mức thấp [S10] |

Ví dụ: 75 kg, giảm 0,5 %/tuần = 0,375 kg/tuần (gần mức "Vừa −0,5 kg" hiện tại). 52 kg, giảm 0,5 % = 0,26 kg/tuần → gần mức "Nhẹ". Dùng % giúp người nhẹ cân không bị đẩy quá nhanh.

**Giới hạn an toàn** (kiểm theo thứ tự)

1. **Thâm hụt ≤ 25 % TDEE** và **≤ 1.000 kcal/ngày** [C9][C2].
2. **Sàn kcal = max(1.200 nữ / 1.500 nam, BMR)** — giữ quyết định trong `nutrition.md`. Căn cứ: khuyến nghị tối thiểu 1.200 / 1.500 kcal nếu không có bác sĩ theo dõi [C2]; NHLBI: chế độ ít năng lượng thường bắt đầu 1.000–1.200 kcal (nữ), 1.200–1.600 kcal (nam); dưới 800 kcal cần bác sĩ [S23].
3. **Thặng dư ≤ 20 % TDEE** [S10].
4. Khi mục tiêu bị sàn chặn → báo thật: *"Tốc độ bạn chọn cần 1.050 kcal; app giữ 1.200 kcal nên bạn về đích muộn khoảng X ngày."* (giống "báo giá" ở NUT-09).
5. Nếu sàn ≥ TDEE − 100 kcal → gợi ý **giữ cân + tăng vận động** thay vì giảm (xem ca kiểm thử C2).

**Ngày về đích**
- Quy tắc 7.700 kcal/kg là quy tắc tĩnh. Nó **đánh giá quá** tốc độ giảm dài hạn vì bỏ qua thích nghi của cơ thể [S8].
- Dùng 7.700 để đặt mục tiêu ban đầu. Ngày về đích (PRG-04) nên lấy từ **xu hướng cân thật** 4 tuần gần nhất; khi chưa đủ dữ liệu thì hiện **khoảng ngày** thay vì một ngày.

**TDEE thích ứng** (bổ sung chi tiết cho HLT-03)

```text
trend[n] = trend[n-1] + 0.1 × (weight[n] − trend[n-1])        // EWMA 10 % [S25]
tdeeObserved = avgIntake(window) − (trend[end] − trend[start]) × 7700 / days(window)   // window 14–21 ngày
tdeeNew = tdeeOld + clamp(alpha × (tdeeObserved − tdeeOld), −150, +150)   // alpha 0.3–0.5: tham số thiết kế
điều kiện: ≥ 4 lần cân trong 14 ngày VÀ ≥ 10 ngày có ghi ăn (đã có trong lifestyle.md)
```

- Hiện báo cáo "Vì sao đổi": kcal ăn trung bình, xu hướng cân, TDEE trước → sau (như Carbon [A18]).
- **Lợi ích phụ:** nếu người dùng luôn ghi thiếu (ví dụ ảnh AI ước thiếu ~1/3 [S29]), TDEE đo được cũng thấp theo. Mục tiêu vẫn **nhất quán với cách người đó ghi**. Đây là suy luận của nhóm, cần theo dõi bằng dữ liệu.

### 3.5 Macro

**Thứ tự tính: protein → chất béo → carb.** 4 kcal/g đạm, 4 kcal/g carb, 9 kcal/g béo.

**Bước 1 – Protein** (g/kg cân tham chiếu)

| Mục tiêu | Mặc định | Dải | Nguồn |
|---|---|---|---|
| Giữ cân, có tập | 1,6 | 1,4–2,0 | ISSN: 1,4–2,0 g/kg cho người tập [S11] |
| Tăng cơ | 1,8 | 1,6–2,2 | Lợi ích tăng nạc chững lại quanh 1,6 g/kg, cận trên ~2,2 [S12] |
| Giảm mỡ | 2,0 | 1,8–2,2 | Giảm mỡ nên lấy mức cao (đã có trong `nutrition.md`) |
| Rất gọn + thâm hụt sâu | – | 2,3–3,1 g/kg **khối nạc** | [S9][S11] |
| Tối thiểu | 0,8 | – | RDA, chỉ là mức tối thiểu [C6] |

- **Cân tham chiếu:** nếu BMI ≥ 25 → dùng cân nặng tại BMI 25 (đề xuất). Lý do: người thừa mỡ cần ít đạm hơn tính trên tổng cân [C9]; tránh mục tiêu đạm quá cao, khó ăn.
- **Mỗi bữa:** khoảng 0,25 g/kg, hay 20–40 g, cách nhau 3–4 giờ [S11]. Dùng cho "Ăn gì bây giờ?" và chia bữa trong thực đơn.

**Bước 2 – Chất béo**

```text
fatG = max(0.6 × weightKg, 0.20 × targetKcal / 9)    // sàn
fatG = min(fatG_preset, 0.35 × targetKcal / 9)        // trần (trừ keto)
```

Khoảng chấp nhận được: 20–35 % kcal [S13]; khi siết mỡ có thể 15–30 % [S9]. Sàn 0,6 g/kg giữ theo `nutrition.md`.

**Bước 3 – Carb**

```text
carbG = (targetKcal − 4 × proteinG − 9 × fatG) / 4
if preset not in [LOW_CARB, KETO] and carbG < 130:
    hạ fat về sàn → nếu vẫn thiếu, hạ protein về cận dưới dải → nếu vẫn thiếu, cảnh báo
```

130 g/ngày là mức carb khuyến nghị (RDA) cho người lớn [S13].

**Bước 4 – Chỉ số phụ (tuỳ chọn hiển thị)**
- Đường tự do < 10 % kcal (khuyến nghị mạnh), lý tưởng < 5 % (~25 g) [S15]. AI không phân biệt được đường tự do và đường tự nhiên → nhãn "đường (ước tính)".
- Chất xơ, natri: mục 3.10.

**Preset**

| Preset | Protein | Chất béo | Carb | Ghi chú |
|---|---|---|---|---|
| **Cân bằng** (mặc định) | theo mục tiêu | 30 % kcal | phần còn lại | |
| **Nhiều đạm** | 2,2–2,4 g/kg | 25 % kcal | phần còn lại | Siết mỡ, tập nặng |
| **Ít carb** | theo mục tiêu | phần còn lại | 25 % kcal | |
| **Ít béo** | theo mục tiêu | 20 % kcal (sàn) | phần còn lại | Precision Nutrition dùng 20 % cho "ít béo" [C8] |
| **Keto** | 1,6–2,0 g/kg | phần còn lại | 20–50 g/ngày (mặc định 30 g) | Định nghĩa keto: ~20–50 g carb/ngày [S24]. Cảnh báo: người dùng thuốc tiểu đường, mang thai → hỏi bác sĩ. |
| **Tự chỉnh** | thanh trượt g hoặc % | | | Giữ tổng kcal; báo khi chạm sàn béo/đạm |

Tham khảo: tdeecalculator.net dùng 3 kiểu đạm/béo/carb là 30/35/35, 40/40/20 và 30/20/50 [C7].

### 3.6 % mỡ cơ thể

**US Navy, đơn vị cm** [C4][S18]

```text
nam: BF% = 495 / (1.0324 − 0.19077 × log10(eo − cổ) + 0.15456 × log10(cao)) − 450
nữ:  BF% = 495 / (1.29579 − 0.35004 × log10(eo + hông − cổ) + 0.22100 × log10(cao)) − 450
fatMass = W × BF%/100 ; leanMass = W − fatMass
```

**Cách đo** (hiện kèm hình minh hoạ tự vẽ) [C4]:
- **Eo:** nam ngang rốn; nữ chỗ nhỏ nhất. Thả lỏng bụng, không hóp.
- **Cổ:** ngay dưới yết hầu, thước hơi chếch xuống phía trước.
- **Hông (nữ):** chỗ rộng nhất.
- Làm tròn 0,5 cm. Đo 2 lần, lấy trung bình (đề xuất).

**Dự phòng theo BMI** (Deurenberg 1991) [S19], chỉ dùng khi không đo vòng:

```text
BF% = 1.20 × BMI + 0.23 × tuổi − 10.8 × (nam ? 1 : 0) − 5.4      // sai số chuẩn ≈ 4.1 %
```

Ước từ BMI **không** được dùng để chọn Katch-McArdle hay Cunningham.

**Phân nhóm** (American Council on Exercise, qua calculator.net [C4])

| Nhóm | Nữ | Nam |
|---|---|---|
| Mỡ thiết yếu | 10–13 % | 2–5 % |
| Vận động viên | 14–20 % | 6–13 % |
| Khoẻ mạnh | 21–24 % | 14–17 % |
| Trung bình | 25–31 % | 18–24 % |
| Béo phì | ≥ 32 % | ≥ 25 % |

Đo vòng chỉ là ước tính; DEXA hoặc cân thuỷ tĩnh chính xác hơn [C4]. Kiểm tra hợp lệ: 3–60 %.

### 3.7 BMI và giới hạn

`BMI = kg / m²`

| Phân loại | WHO quốc tế | Thang châu Á (thường dùng ở Việt Nam) |
|---|---|---|
| Thiếu cân | < 18,5 | < 18,5 |
| Bình thường | 18,5–24,9 | 18,5–22,9 |
| Thừa cân | 25–29,9 | 23–24,9 |
| Béo phì | ≥ 30 | ≥ 25 |

- WHO (2004) **giữ thang quốc tế** nhưng thêm các **điểm hành động** cho người châu Á: 23; 27,5; 32,5; 37,5. Nguy cơ ở người châu Á bắt đầu từ BMI 22–25 tuỳ quần thể [S16].
- Mốc 23 / 25 cho người Việt lấy từ nguồn thứ cấp (bệnh viện) [V3]; chưa tìm được văn bản gốc của Bộ Y tế.
- **UI phải ghi rõ đang dùng thang nào.** Ví dụ ca A (BMI 24,5): "bình thường" theo WHO nhưng "thừa cân" theo thang châu Á.

**Giới hạn của BMI:** không phân biệt cơ và mỡ; không cho biết mỡ nằm ở đâu; kém chính xác ở người nhiều cơ, người cao tuổi; không dùng cho người dưới 18 tuổi (cần BMI theo tuổi) và khi mang thai [C5].

**Bổ sung: tỷ lệ vòng eo / chiều cao (WHtR)** [S17]

| WHtR | Ý nghĩa |
|---|---|
| 0,40–0,49 | Khoẻ mạnh |
| 0,50–0,59 | Tăng nguy cơ sức khoẻ |
| ≥ 0,60 | Nguy cơ tăng thêm |

- Thông điệp dễ nhớ: **"Giữ vòng eo dưới một nửa chiều cao."**
- Cùng ngưỡng cho mọi giới, mọi sắc tộc; áp dụng cho BMI < 35. Hữu ích cho người nhiều cơ, nơi BMI kém chính xác.
- NICE khuyên tránh từ ngữ gây lo âu như "nguy cơ cao" [S17]. UI dùng giọng trung tính, không biến BMI thành "điểm số".

### 3.8 Cân nặng lý tưởng

`i = H / 2,54 − 60` (số inch vượt 5 feet = 152,4 cm)

| Công thức | Nam | Nữ |
|---|---|---|
| Hamwi (1964) | 48,0 + 2,7 × i | 45,5 + 2,2 × i |
| Devine (1974) | 50,0 + 2,3 × i | 45,5 + 2,3 × i |
| Robinson (1983) | 52 + 1,9 × i | 49 + 1,7 × i |
| Miller (1983) | 56,2 + 1,41 × i | 53,1 + 1,36 × i |

Nguồn: [C5]. Kết quả ca A khớp tdeecalculator.net [C7].

**Giới hạn**
- Chỉ dựa vào chiều cao và giới; không tính khung xương, cơ, mức vận động [C5].
- Xây quanh mốc 152,4 cm. **Dưới mốc này `i` âm, kết quả vô nghĩa.** Nữ thanh niên Việt cao trung bình 156,2 cm (2019–2020) [V6] → nhiều người sát hoặc dưới mốc.
- 4 công thức lệch nhau tới ~7 kg ở cùng một người (ca B).

**Đề xuất:** hiện **dải cân nặng khoẻ mạnh** theo BMI 18,5–22,9: `18.5 × m² … 22.9 × m²`. Ví dụ 155 cm → 44,4–55,0 kg; 175 cm → 56,7–70,1 kg. Đưa 4 công thức IBW vào "Xem thêm". **Không** đặt mục tiêu cân mặc định theo IBW.

### 3.9 Nước mỗi ngày

**Tham chiếu**
- EFSA: tổng nước **2,0 L (nữ) / 2,5 L (nam)**, gồm cả nước trong thức ăn; với nhiệt độ vừa phải và vận động vừa; cho con bú **+700 ml** [S20].
- Học viện Quốc gia Mỹ (NASEM): tổng nước **2,7 L (nữ) / 3,7 L (nam)**; ~80 % từ đồ uống, ~20 % từ thức ăn; đa số người khoẻ đủ nước nhờ cảm giác khát [S21].
- Khi tập: mục tiêu là **không mất quá 2 % cân nặng** do mồ hôi; lượng bù phải cá nhân hoá [S22].
- Dự án đang dùng **35 ml/kg + ~500 ml ngày tập** (`lifestyle.md`).

**Công thức đề xuất**

```text
base     = clamp(35 × weightKg, floorMl, 4000)      // floorMl: 1600 nữ / 2000 nam (đề xuất, ~phần đồ uống của mức EFSA)
+ training: +500 ml cho mỗi 30–60 phút tập          // đề xuất; tinh chỉnh bằng cân trước/sau tập [S22]
+ hot day : +300–500 ml khi nhiệt độ ngoài trời ≥ 32 °C   // đề xuất, khí hậu Việt Nam
+ lactation: +700 ml [S20]
hiển thị: số tròn 50 ml + số cốc 250 ml
```

Canh và món nước (rất phổ biến ở bữa Việt) góp nước nhưng `lifestyle.md` đang không cộng đồ uống trong MVP. Giữ nguyên; xem lại sau.

### 3.10 Chất xơ, đường, natri

| Chất | Mục tiêu | Nguồn |
|---|---|---|
| Chất xơ | `max(25, 14 × kcal / 1000)` g | 14 g / 1.000 kcal [S13]; WHO ≥ 25 g chất xơ tự nhiên/ngày [S14] |
| Đường tự do | < 10 % kcal; lý tưởng < 5 % (~25 g) | [S15] |
| Muối / natri | < 5 g muối/ngày (≈ 2.000 mg natri) | WHO; người Việt ăn khoảng 8,1 g muối/ngày [V1] |

Natri từ ảnh luôn gắn nhãn **"ước tính thô"** (đã có trong NUT-12).

### 3.11 Ca kiểm thử

Ca A: nam, 30 tuổi, 175 cm, 75 kg, 15 % mỡ, eo 85 cm, cổ 38 cm, hệ số 1,55, giảm 0,5 %/tuần.
Ca B: nữ, 25 tuổi, 155 cm, 52 kg, eo 70, hông 92, cổ 31, hệ số 1,375, giảm 0,5 %/tuần.

| # | Phép tính | Kết quả mong đợi |
|---|---|---|
| A1 | BMR Mifflin | 1.698,75 |
| A2 | BMR Harris-Benedict sửa đổi | 1.762,7 |
| A3 | BMR Katch-McArdle (LBM 63,75) | 1.747 |
| A4 | BMR Cunningham | 1.902,5 |
| A5 | TDEE = Mifflin × 1,55 | 2.633 (hiển thị 2.630) |
| A6 | Mục tiêu (−0,375 kg/tuần → −413 kcal) | 2.221 (hiển thị 2.220) |
| A7 | Macro "Cân bằng" (đạm 2,0 g/kg) | Đạm 150 g · Béo 74 g · Carb 239 g |
| A8 | Macro "Nhiều đạm" (2,4 g/kg, béo 25 %) | Đạm 180 g · Béo 62 g · Carb 236 g |
| A9 | Macro "Ít carb" (carb 25 %) | Đạm 150 g · Carb 139 g · Béo 118 g |
| A10 | Macro "Keto" (carb 30 g) | Đạm 150 g · Carb 30 g · Béo 167 g |
| A11 | % mỡ Navy | 16,9 % |
| A12 | IBW Hamwi / Devine / Robinson / Miller | 72,0 / 70,5 / 68,9 / 68,7 kg |
| A13 | BMI | 24,5 → WHO "bình thường", châu Á "thừa cân" |
| A14 | Nước | 2.625 ml (ngày tập 3.125 ml) |
| A15 | Chất xơ | 31 g |
| B1 | BMR Mifflin | 1.202,75 |
| B2 | TDEE × 1,375 | 1.654 |
| B3 | Mục tiêu (−0,26 kg/tuần → −286 kcal) | 1.368 (≥ sàn 1.203) |
| B4 | % mỡ Navy | 26,5 % |
| B5 | IBW 4 công thức | 47,8 / 47,9 / 50,7 / 54,5 kg (lệch 6,7 kg) |
| B6 | Dải cân khoẻ mạnh (BMI 18,5–22,9) | 44,4–55,0 kg |
| C1 | Nữ 150 cm, IBW Devine | 43,3 kg với `i` = −0,94 → **ẩn IBW**, chỉ hiện dải BMI |
| C2 | Nữ 40 tuổi, 150 cm, 45 kg, hệ số 1,2, giảm nhanh | BMR 1.026,5; TDEE 1.232; mục tiêu < sàn 1.200 → **gợi ý giữ cân + tăng vận động** |

### 3.12 Luồng giao diện gợi ý

Dùng chung cho **máy tính công khai trên web** (không cần đăng nhập) và **onboarding** (ONB-03).

1. **Cơ thể:** giới, tuổi, cao, nặng (bộ chọn cuộn kiểu iOS).
2. **Vận động:** 2 câu ở mục 3.3.
3. **Mục tiêu:** Giảm / Giữ / Tăng → thẻ tốc độ, mỗi thẻ có kcal/ngày và ngày về đích ước tính; "Để app quyết định".
4. **Kết quả:** vòng kcal + dải; tab preset macro; nước; chất xơ; BMI (thang châu Á) + WHtR nếu có số đo; "Vì sao?" mở công thức.
5. **Tuỳ chọn nâng cao (thu gọn):** % mỡ, công thức BMR, đơn vị kJ.
6. **Lời kêu gọi:** "Lưu và theo dõi" → tạo tài khoản, chuyển thẳng kết quả vào `nutrition_targets`.

---

## 4. Đặc tả lập thực đơn

### 4.1 Mục tiêu và phạm vi

- Sinh thực đơn **ngày / tuần** từ **thư viện món** (món hệ thống + Món của tôi), khớp kcal và macro.
- Chạy bằng **luật trên máy hoặc Edge Function, 0 AI**, đúng tinh thần NUT-10. AI chỉ dùng cho việc phụ (mục 4.4).
- Ưu tiên **món Việt, mâm cơm gia đình, đơn vị chợ Việt**.

### 4.2 Đầu vào

| Nhóm | Trường | Mặc định (đề xuất) | Ghi chú |
|---|---|---|---|
| Mục tiêu | kcal, macro theo ngày | Lấy từ NUT-01, NUT-11 | Có thể khác theo thứ (ngày tập) |
| Số bữa | 2–6 | 3 | Chia kcal: 3 bữa = sáng 25 % · trưa 40 % · tối 35 %; 4 bữa = 25 / 35 / 30 / 10 (bữa phụ) |
| Chế độ ăn | thường · chay trứng sữa · thuần chay · **chay theo lịch âm** (rằm, mùng 1) · ít carb · keto · nhiều đạm | thường | Gắn với preset macro |
| Dị ứng, kiêng | tôm cua, cá, lạc, đậu nành, sữa, trứng, gluten, nội tạng, món không thích | – | Lọc cứng, không bao giờ vi phạm |
| Ngân sách | đ/ngày hoặc đ/tuần; mức tiết kiệm / vừa / thoải mái | vừa | Giá món ước tính theo vùng |
| Thời gian nấu | theo bữa: ≤ 10 / ≤ 20 / ≤ 45 phút; ngày thường khác cuối tuần | ≤ 20 phút ngày thường | |
| Kiểu bữa theo slot | nấu ở nhà · mang đi (cơm hộp) · ăn ngoài · mua sẵn | sáng = ăn ngoài, trưa = mang đi, tối = nấu | Bữa "ăn ngoài" gợi ý món hàng quán (mục 5.4) |
| Thiết bị | bếp, nồi cơm, lò vi sóng, nồi chiên không dầu, lò nướng | bếp + nồi cơm | |
| Món Việt | vùng miền ưa thích; "bữa phải có cơm"; "có canh" | có cơm, có canh | |
| Hộ gia đình | số người; mỗi người: tài khoản (có mục tiêu) hoặc "người lớn / trẻ em" | 1 | Mục 4.6 |
| Nấu mẻ | số lần nấu/tuần; ngày nấu; số lần chịu ăn lại cùng món | không | Mục 4.7 |
| Tủ đồ | nguyên liệu đang có, hạn dùng | trống | Ưu tiên dùng trước |
| Món cố định | món luôn có (cà phê sữa sáng…) | lấy từ "Món của tôi" dùng nhiều | Khoá slot |

### 4.3 Dữ liệu cần có (nháp)

- `dishes`: tên, tên khác + không dấu, vùng miền, loại bữa, thẻ chế độ ăn, dị ứng, thời gian chuẩn bị + nấu, độ khó, chi phí ước tính/khẩu phần, thiết bị, `batchable`, `storage_days`, **đơn vị khẩu phần Việt + gram**, bước co giãn (ví dụ ½ bát), dinh dưỡng/khẩu phần, nguồn số liệu.
- `dish_ingredients`: nguyên liệu, gram, **nhóm chợ**, đơn vị mua.
- `ingredients`: tên, đồng nghĩa (heo/lợn, ngô/bắp), nhóm chợ, quy đổi đơn vị (1 quả trứng ≈ x g), giá tham khảo.
- `meal_plans` → `meal_plan_days` → `meal_plan_slots`: bữa, món, hệ số khẩu phần, trạng thái (gợi ý / khoá / đã ăn / bỏ qua), nguồn (nấu mới / đồ thừa từ slot X), người ăn.
- `shopping_lists`, `shopping_items` (lượng, đơn vị mua, đã mua, món dùng), `pantry_items` (lượng, hạn dùng).

### 4.4 Thuật toán sinh (đề xuất)

```text
1. Khung ngày: với mỗi slot → kcalSlot = kcalDay × tỷ lệ; proteinSlot ≈ max(0.25 g/kg, proteinDay × tỷ lệ)
2. Lọc ứng viên mỗi slot: chế độ ăn, dị ứng, thời gian, thiết bị, kiểu bữa, vùng miền   (lọc cứng)
3. Chấm điểm ứng viên (sau khi co giãn khẩu phần thử):
     score = w1·macroFit + w2·variety + w3·costFit + w4·preference + w5·ingredientReuse
     variety: phạt món lặp trong 3 ngày, phạt cùng nguyên liệu chính 2 bữa liền
     preference: Món của tôi, 👍, nguyên liệu trong tủ hoặc sắp hết hạn
     ingredientReuse: dùng lại nguyên liệu đã có trong danh sách đi chợ → ít mặt hàng hơn
4. Chọn tham lam: slot lớn trước, slot nhỏ sau
5. Co giãn khẩu phần cả ngày:
     mỗi món có bậc [0.5×, 0.75×, 1×, 1.25×, 1.5×, 2×] hoặc bậc tự nhiên (½ bát cơm, 1 quả trứng)
     cơm / bún / bánh phở là "biến điều chỉnh" chính của bữa Việt
     tìm tổ hợp bậc làm nhỏ nhất: 3·|Δkcal|/kcal + 2·max(0, proteinTarget − protein)/proteinTarget + |Δfat|/fat + |Δcarb|/carb
     (≤ 6 slot × 6 bậc → vét cạn hoặc tìm kiếm cục bộ đều đủ nhanh)
6. Dung sai: kcal ±5 %, protein ≥ 95 %, béo và carb ±15 %
     không đạt → thay ứng viên có điểm thấp nhất, lặp ≤ 20 lần
     vẫn không đạt → giữ kết quả tốt nhất và báo rõ "lệch +80 kcal"
7. Tuần: lặp theo ngày, chèn đồ thừa (4.7), sinh danh sách đi chợ (4.8)
```

- Hệ số `w1…w5`, dung sai, tỷ lệ chia bữa: **tham số thiết kế**, chỉnh bằng thử nghiệm.
- Eat This Much ghi nhận: tạo lại theo **từng bữa hoặc từng ngày** trúng macro hơn tạo cả tuần [M3] → UI khuyến khích tạo lại theo ngày.
- **AI (sau này, tuỳ chọn):** (a) biến công thức từ link hoặc ảnh sách thành món có định lượng (Samsung Food, MacroFactor làm việc này [M8][A10]); (b) gợi ý món mới ngoài thư viện. **Không** gọi AI để sinh cả tuần: tốn hạn mức và khó kiểm soát macro.

### 4.5 Đổi món, khoá, tạo lại

- **Đổi món:** hiện 3–5 lựa chọn cùng slot có kcal và đạm trong ±10 % sau co giãn; mỗi lựa chọn ghi chênh lệch ("+40 kcal · −5 g đạm").
- **Sau khi đổi:** co giãn lại các slot **chưa khoá** trong ngày để giữ tổng (như Fitia [A19]).
- **Khoá** slot hoặc cả ngày → không bị tạo lại [M3].
- **Tạo lại:** một bữa · một ngày · cả tuần.
- **Ăn lệch kế hoạch:** nút "Tôi ăn món khác" → ghi món thật bằng 5 cách ghi → tự tạo lại các bữa còn lại trong ngày [M3].
- **👍 / 👎** từng món để học sở thích [M4].

### 4.6 Nhân khẩu phần và mâm cơm gia đình

- Phân biệt **món chung** (canh, món mặn, rau xào trong mâm) và **món riêng** (bữa sáng, cơm hộp).
- **Mâm cơm:** món chung nấu một nồi cho N người. Tổng lượng = tổng phần của từng người.
- **Phần của mỗi người** = hệ số theo mục tiêu kcal của họ. Ví dụ người 1.400 kcal ăn 0,8 phần, người 2.600 kcal ăn 1,4 phần. **Số bát cơm** là biến chỉnh chính. (Ý tưởng "một thực đơn, khẩu phần riêng" giống Fitia [A19].)
- **Thành viên không dùng app:** chọn "người lớn" hoặc "trẻ em" với hệ số mặc định (ví dụ người lớn 1,0, trẻ 6–10 tuổi 0,6 — **đề xuất, cần nguồn nhu cầu theo tuổi**).
- **Ghi nhật ký:** "Tôi ăn phần của tôi" = 1 chạm, dùng hệ số đã tính.

### 4.7 Nấu theo mẻ và đồ thừa

- Món có `batchable` và `storage_days`. Mặc định thức ăn đã nấu để tủ lạnh **tối đa 3–4 ngày**; cấp đông lâu hơn [S27].
- Người dùng chọn **ngày nấu** (ví dụ Chủ nhật, thứ Tư). Món nấu ngày D với k khẩu phần được điền vào các slot trong khoảng [D, D + storage_days − 1], ưu tiên cùng loại bữa (trưa mang đi).
- Hỏi lúc thiết lập: **bao lâu nấu một lần, chịu ăn lại cùng món mấy lần/tuần** (như MyFitnessPal [A3]).
- Danh sách đi chợ tính nguyên liệu **một lần** cho cả mẻ.
- Thẻ **"Hôm nay nấu mẻ"**: tổng lượng cần nấu; chia bao nhiêu hộp, mỗi hộp bao nhiêu gram; hộp nào ăn ngày nào.

### 4.8 Danh sách đi chợ

- **Gộp** theo nguyên liệu sau khi **chuẩn hoá đơn vị** (g, ml, quả, bó). Đơn vị không quy đổi được (ví dụ "1 nhánh gừng" và "1 thìa gừng băm") → giữ 2 dòng, gắn cờ "kiểm tra" (Mealime gặp đúng lỗi này [M7]).
- **Trừ tủ đồ.**
- **Làm tròn theo đơn vị mua kiểu Việt:** thịt, cá theo lạng (100 g) hoặc nửa cân; rau theo bó / mớ; trứng theo quả / chục; đậu phụ theo bìa; gia vị chỉ nhắc "kiểm tra còn không".
- **Nhóm theo khu chợ** (đề xuất): Thịt · Cá, hải sản · Trứng, đậu phụ · Rau · Củ quả · Trái cây · Gạo, bún, phở, mì · Đồ khô, gia vị · Sữa, đồ uống · Đông lạnh · Khác (đồ ngoài công thức).
- **Mỗi dòng:** tên, lượng cần mua, món dùng (nhấn để xem), chi phí ước tính, ô "đã mua". Thêm dòng tay được.
- **Chia sẻ** cho người trong nhà (link hoặc đồng bộ trực tiếp).
- **Sửa thực đơn không xoá danh sách:** tính phần chênh (thêm / bớt dòng), giữ trạng thái "đã mua" (tránh lỗi của Mealime [M6]).
- **Tổng chi phí ước tính** so với ngân sách tuần.

### 4.9 Lưu thực đơn và ghi nhật ký

- **Lưu tuần làm mẫu** ("Tuần siết mỡ", "Tuần bận"), nạp lại cho tuần mới, sao chép ngày (như Eat This Much lưu/nạp kế hoạch [M1], MacroFactor dán nhiều ngày [A9]).
- **Từ thực đơn sang nhật ký:** nút "Đã ăn" 1 chạm (nguồn ghi = plan). Tuỳ chọn tự ghi khi qua giờ bữa (MyFitnessPal Premium+ có tự ghi [A1]); **mặc định tắt** để nhật ký phản ánh ăn thật.
- **Xuất ảnh hoặc PDF** để gửi người nấu (Eat This Much có PDF [M1]) — để sau.

### 4.10 Tiêu chí chấp nhận (nháp)

- Sinh 1 ngày ≤ 1 giây, không gọi AI.
- ≥ 90 % ngày sinh ra đạt kcal ±5 % và đạm ≥ 95 %.
- Đổi 1 món ≤ 2 chạm; tổng ngày vẫn trong dung sai.
- Không bao giờ gợi ý món vi phạm dị ứng.
- Danh sách đi chợ không có 2 dòng trùng nguyên liệu cùng đơn vị.
- Sửa thực đơn không làm mất trạng thái "đã mua".

---

## 5. Cơ hội riêng cho thị trường Việt

### 5.1 Món hỗn hợp và món nước: điểm yếu của AI, cơ hội của dự án

- AI sai nhiều với món trộn, đặc biệt món châu Á. Phở bò bị ước dư 49 %, trà sữa ước thiếu tới 76 % [S28].
- Bốn app chụp ảnh ước thiếu trung bình 250–345 kcal/bữa, thiếu ~30 g chất béo; món nhiều mỡ khó nhất [S29].
- Bộ dữ liệu ảnh món Việt công khai còn nhỏ: VinaFood21 có 21 món, độ chính xác phân loại ~75 % [S30].
- **Cách làm:** thư viện **"món Việt chuẩn"** có biến thể + câu hỏi làm rõ soạn sẵn (tính trên máy, 0 AI, đúng NUT-03):
  - Phở / bún: cỡ tô (nhỏ / vừa / lớn), loại thịt, thêm quẩy, trứng chần, **nước béo hay trong**, **ăn hết nước hay để lại**.
  - Cơm đĩa: số lượng cơm, có mỡ hành, chả, trứng ốp, nước mắm.
  - Bánh mì: nhân, có bơ / pa tê.
- **Nguồn số liệu:** Bảng thành phần thực phẩm Việt Nam (Viện Dinh dưỡng, 2007, theo 100 g nguyên liệu) [V2]; app **Dinh dưỡng Việt** (Viện Dinh dưỡng, 04/2026) có dữ liệu thành phần **món** Việt [A24] → nguồn tham chiếu, có thể tìm hợp tác.

### 5.2 Đơn vị khẩu phần kiểu Việt

| Đơn vị | Dùng cho | Cách quy ra gam | Ghi chú |
|---|---|---|---|
| Bát / chén | cơm, canh, chè | Mặc định theo cỡ bát + **"hiệu chỉnh bát của tôi"** (cân 1 lần) | Cơm trắng ≈ 130 kcal/100 g [V5]; cỡ bát mỗi nhà khác nhau |
| Tô (nhỏ / vừa / lớn) | phở, bún, hủ tiếu, mì | Bảng gam theo cỡ cho bánh + thịt + nước | Cỡ "đặc biệt" ở quán |
| Đĩa | cơm tấm, cơm rang, xôi | Theo món | |
| Suất / hộp | cơm văn phòng, cơm hộp | Theo món | |
| Muôi / vá | canh, kho | ml → gam | |
| Thìa canh / thìa cà phê | dầu, mỡ, nước mắm, đường | ml → gam | Quan trọng với chất béo ẩn và natri |
| Lạng | thịt, cá (đi chợ) | 100 g | Miền Nam ít dùng "lạng" → hiện kèm gam |
| Miếng / lát / khúc | thịt, đậu, cá | Theo món | |
| Cái / chiếc | bánh mì, bánh bao, nem, bánh chưng | Theo món | |
| Quả | trứng, chuối, cam | Theo cỡ | |
| Cốc / ly S, M, L | trà sữa, cà phê, nước mía, sinh tố | ml + % đường + topping | |
| Gói / hộp / lon | mì gói, sữa chua, bia, nước ngọt | Theo nhãn | |
| Bàn tay | mọi món, khi không cân | Lòng bàn tay, nắm tay, vốc tay, ngón cái [C8] | Hợp người mới |

### 5.3 Mâm cơm chung

- Bữa Việt thường là **mâm chung**: cơm + canh + món mặn + rau, ăn bằng đũa, không chia đĩa riêng. App phương Tây giả định "mỗi người một đĩa".
- **Cách ghi:** chụp cả mâm → AI nhận các món → người dùng chọn **"phần của tôi"** cho từng món (¼, ⅓, ½ đĩa) + **số bát cơm** (stepper).
- **Mẫu mâm** lưu vào Món của tôi: "Mâm cơm tối nhà mình" với tỷ lệ quen thuộc.
- Kết hợp mục 4.6 khi có thực đơn gia đình.

### 5.4 Ăn ngoài, hàng quán, đồ uống

- Người thành thị Việt ăn sáng ngoài rất nhiều: lượt ăn ngoài buổi sáng ở 3 thành phố lớn cao hơn bữa trưa và bữa tối [V4]. Khoảng 30 % người ăn ngoài 3–4 lần/tuần năm 2023 [V4].
- **Cách làm:**
  - "Món hàng quán" dạng chung, không cần thương hiệu: phở, bún bò, bún chả, cơm tấm, bánh mì, xôi, bánh cuốn, hủ tiếu, bánh canh…; mặc định khẩu phần quán.
  - **Đồ uống pha chế:** cỡ ly, % đường (0 / 30 / 50 / 70 / 100), đá, topping (trân châu, thạch, kem cheese). Trà sữa là món AI sai nhiều nhất [S28].
  - Đồ uống chuỗi: chỉ dùng số liệu dinh dưỡng mà chuỗi tự công bố (nếu có); **không** dùng logo, hình ảnh của họ.
  - Gợi ý theo giờ: 6–9 giờ ưu tiên món sáng hàng quán.

### 5.5 Dầu mỡ và cách chế biến

- Hỏi nhanh **chiên / xào / luộc / hấp / nướng / kho** và **"nhiều mỡ?"**, mỗi đáp án kèm sẵn mức kcal (đúng cơ chế NUT-03).
- Lý do: app ảnh ước thiếu chất béo ~30 g/bữa [S29]; món Việt dùng nhiều mỡ hành, dầu phi tỏi, nước béo.

### 5.6 Muối và natri

- Người Việt ăn khoảng **8,1 g muối/ngày** (giảm từ 9,4 g năm 2015), WHO khuyên < 5 g [V1]. Năm khảo sát của mốc 8,1 g không thống nhất giữa các nguồn.
- Nguồn natri chính: nước mắm, nước chấm, nước dùng, đồ muối. Natri từ ảnh luôn là "ước tính thô".
- Cơ hội game hoá: nhiệm vụ coach "để lại nửa bát nước dùng", "chấm ít nước mắm" (COA-04).

### 5.7 Thể trạng người Việt

- Dùng **thang BMI châu Á** (≥ 23 thừa cân) + **WHtR** (mục 3.7).
- **Không dùng IBW** làm mục tiêu mặc định; nhiều phụ nữ cao gần hoặc dưới 152 cm (mục 3.8).
- Giới hạn tốc độ theo **% cân nặng** để người nhẹ cân không bị đẩy quá nhanh (mục 3.4).

### 5.8 Văn hoá ăn uống

- **Tết, cỗ, giỗ, liên hoan:** dùng Ngày tự do (NUT-09); gợi ý bật trước dịp lễ theo lịch âm.
- **Ăn chay rằm, mùng 1:** chế độ "chay theo lịch âm" cho thực đơn và gợi ý món.
- **Nhậu, bia:** ghi nhanh "1 lon / 1 chai / 1 cốc bia hơi"; nhắc kcal đồ nhắm.
- **Cà phê sữa đá, ăn khuya:** đưa vào "Món của tôi" theo khung giờ (đã có ở NUT-05).

### 5.9 Tìm kiếm tiếng Việt

- Tìm **không dấu** ("bun bo" → bún bò).
- **Đồng nghĩa vùng miền:** heo / lợn, bắp / ngô, chén / bát, ly / cốc, muỗng / thìa, trái / quả.
- Tên địa phương: bún bò Huế vs bún bò, hủ tiếu Nam Vang, mì Quảng.

### 5.10 Giá

- App Việt: **459.000–599.000 đ/năm**, 79.000 đ/tháng (Caloer, Wao) [A22][A23].
- App quốc tế: **60–100 USD/năm** (Cronometer, Fitia, MacroFactor, MyFitnessPal, Carbon).
- Định giá gói trả phí nên **gần mặt bằng app Việt**; giá trị khác biệt nằm ở coach và TDEE thích ứng, không nằm ở "có AI".

---

## 6. Đề xuất tính năng

Ưu tiên theo quy ước `FEATURES.md`: **Must** = có trong beta · **Should** = beta nếu kịp · **Later** = sau beta. Công sức: **S** ≤ vài ngày · **M** 1–2 tuần · **L** > 2 tuần. Chưa đặt mã.

### 6.1 Máy tính và mục tiêu

| Tên | Mô tả ngắn | Ưu tiên | Công sức | Lý do |
|---|---|---|---|---|
| Kết quả có dải ± và "Vì sao?" | kcal hiện số tròn + dải; mở ra thấy công thức, hệ số | Must | S | Mifflin chỉ trong ±10 % ở ~70–80 % người [S4]; tránh ảo tưởng chính xác |
| Hỏi vận động bằng 2 câu | Công việc + số buổi tập → hệ số; chặn cộng trùng kcal thiết bị | Must | S | Sai lớn nhất của TDEE ban đầu; đồng hồ ước năng lượng sai 27–93 % [S26] |
| Tốc độ theo % cân nặng + giới hạn an toàn | Nhẹ / Vừa / Nhanh tính theo %; thâm hụt ≤ 25 %; báo khi chạm sàn | Must | S | Bám bằng chứng [S9][S10]; an toàn cho người nhẹ cân |
| Thang BMI châu Á + WHtR + dải cân khoẻ mạnh | Thay IBW làm mục tiêu mặc định | Must | S | Người Việt BMI 23 đã thừa cân [S16][V3]; IBW hỏng dưới 152 cm |
| Check-in tuần có giải thích | Báo cáo "vì sao TDEE đổi", lịch sử thay đổi, bỏ qua tuần thiếu dữ liệu | Must | S | Bổ sung HLT-03; tạo niềm tin (Carbon, MacroFactor) |
| Chọn công thức BMR tự động | Mifflin mặc định; Katch / Cunningham khi có % mỡ tin cậy | Should | S | Chính xác hơn cho người tập [S5] |
| Preset macro | Cân bằng, Nhiều đạm, Ít carb, Ít béo, Keto, Tự chỉnh | Should | S | Đối thủ đều có; đáp ứng người ăn kiêng phổ biến |
| Máy tính % mỡ (Navy) có hướng dẫn đo | Đo cổ, eo, hông → % mỡ, khối nạc | Should | S | Cấp % mỡ cho Katch và "để app quyết" (D-013) |
| Ba kiểu chương trình | App dẫn dắt / Cùng chỉnh / Tự đặt | Should | S | Người có PT riêng vẫn dùng được [A11] |
| Lịch kcal theo thứ | Ngày tập nhiều kcal hơn, tổng tuần giữ nguyên | Should | S | Mở rộng Ngân sách tuần (NUT-11) [A5][A18] |
| Mục tiêu chất xơ, natri tự tính | Theo kcal và khuyến nghị WHO | Should | S | NUT-12 có hiển thị nhưng chưa có công thức mục tiêu |
| Máy tính công khai trên web | BMR / TDEE / macro / nước / BMI, không cần đăng nhập, lưu vào tài khoản sau | Should | M | Web-first: kéo người dùng qua tìm kiếm; dùng lại engine onboarding |

### 6.2 Ghi món và món Việt

| Tên | Mô tả ngắn | Ưu tiên | Công sức | Lý do |
|---|---|---|---|---|
| "Đĩa" chung + thêm nhiều món một lượt | Mọi cách ghi đổ vào một đĩa có tổng; thêm liên tiếp không rời ô tìm | Must | M | Bữa Việt nhiều món; giảm chạm [A6] |
| Đơn vị khẩu phần kiểu Việt | Bát, tô, đĩa, muôi, thìa, lạng, ly S/M/L, bàn tay; "hiệu chỉnh bát của tôi" | Must | M | App ngoại không có; quyết định độ chính xác thực tế |
| Thư viện "món Việt chuẩn" có biến thể | ~200 món phổ biến, mỗi món có câu hỏi làm rõ soạn sẵn | Must | L | AI sai ở món nước (phở +49 %) [S28]; 0 AI khi trả lời |
| Hỏi cách chế biến / dầu mỡ ẩn | Chiên, xào, luộc… và "nhiều mỡ?" kèm mức kcal | Must | S | App ảnh ước thiếu chất béo ~1/3 [S29] |
| Tìm kiếm không dấu + đồng nghĩa vùng miền | "bun bo" → bún bò; heo = lợn | Must | S | Cơ bản cho người Việt; chi phí thấp |
| Tách món AI thành nguyên liệu | Sửa riêng cơm, thịt, nước dùng | Should | M | Lỗi AI thường nằm ở 1 thành phần [A7] |
| Đồ uống pha chế | Cỡ ly, % đường, đá, topping | Should | M | Trà sữa sai tới 76 % [S28]; uống rất phổ biến |
| Món chung trong mâm | Ghi "phần của tôi" (¼, ⅓, ½ đĩa) + số bát cơm | Should | M | Đúng cách ăn của gia đình Việt |
| Quét nhãn dinh dưỡng | Đọc bảng dinh dưỡng khi mã vạch không có trong CSDL | Should | M | Nhiều sản phẩm Việt thiếu trong CSDL mở |
| Bộ giải khẩu phần | "Ăn bao nhiêu để đủ X g đạm" | Should | S | Dùng ngay trong "Ăn gì bây giờ?" (NUT-10) [A18] |
| Món hàng quán theo giờ | Món sáng hàng quán ưu tiên lúc 6–9 giờ | Should | S | Ăn sáng ngoài rất phổ biến [V4] |

### 6.3 Thực đơn và đi chợ

| Tên | Mô tả ngắn | Ưu tiên | Công sức | Lý do |
|---|---|---|---|---|
| Thực đơn 1 ngày tự sinh | Từ Món của tôi + thư viện món Việt, theo luật, 0 AI | Later | M | Mở rộng tự nhiên của "Ăn gì bây giờ?"; nền cho thực đơn tuần |
| Thực đơn tuần: đổi món, khoá, tạo lại | Đổi giữ macro, khoá bữa/ngày, tạo lại theo ngày | Later | L | Đối thủ lớn đều có ở gói cao nhất |
| Danh sách đi chợ gộp theo khu chợ | Gộp, làm tròn đơn vị mua Việt, trừ tủ đồ, chia sẻ, không reset khi sửa | Later | M | Tránh đúng các lỗi bị phàn nàn ở Mealime, Yazio, Lifesum |
| Nấu theo mẻ | Ngày nấu, chia hộp, đồ thừa tự điền ≤ 3–4 ngày | Later | M | Hợp dân văn phòng mang cơm [S27] |
| Thực đơn mâm cơm gia đình | Một thực đơn, khẩu phần riêng từng người | Later | L | Chưa app nào làm tốt cho bữa Việt [A19] |
| Lưu thực đơn mẫu | Lưu / nạp tuần, sao chép ngày | Later | S | Rẻ, tăng giữ chân |
| Chay theo lịch âm | Rằm, mùng 1 tự gợi món chay | Later | S | Thói quen phổ biến, đối thủ ngoại không có |
| Nhập công thức từ link / ảnh | AI chuyển công thức thành món có định lượng | Later | M | Samsung Food, MacroFactor đã có [M8][A10] |
| Tủ đồ và hạn dùng | Nguyên liệu đang có, ưu tiên dùng trước | Later | M | Giảm lãng phí [M4][M8] |

### 6.4 Khác

| Tên | Mô tả ngắn | Ưu tiên | Công sức | Lý do |
|---|---|---|---|---|
| Hẹn giờ nhịn ăn gián đoạn | 16:8, 14:10, tuỳ chỉnh; có thể là một loại nhiệm vụ hẹn giờ (TSK-01) | Later | S | Đối thủ đều có, nhưng không thuộc lõi |
| Vi chất mở rộng | Sắt, canxi, vitamin D… cho món từ CSDL chuẩn | Later | M | AI ảnh không ước được vi chất; cần dữ liệu chuẩn |

---

## 7. Điều chưa chắc chắn

- **Giá** của Lose It!, Yazio, Lifesum, Noom, Cal AI, SnapCalorie không thống nhất giữa nguồn; App Store hiện nhiều mức. Giá MacroFactor lấy từ blog bên thứ ba.
- **PlateJoy đóng cửa:** chỉ có blog của đối thủ nói vậy.
- **Hệ số ten Haaf (kcal):** quy đổi từ kJ, chưa đối chiếu được bài gốc (công thức trong bài là hình ảnh).
- **Đề xuất thiết kế chưa có nguồn:** ma trận hệ số vận động, tỷ lệ chia kcal theo bữa, dung sai thực đơn, hệ số khẩu phần trẻ em, mức nước cộng thêm khi nóng, phần trăm kcal thiết bị được cộng, cân tham chiếu tại BMI 25.
- **Ngưỡng BMI 23 / 25 cho người Việt:** từ nguồn thứ cấp; WHO 2004 chỉ đưa "điểm hành động".
- **Calo món Việt** (phở, cơm tấm…): chưa lấy được số từ bảng chính thức của Viện Dinh dưỡng.
- **App Dinh dưỡng Việt (VNeNUTRITION):** chưa rõ miễn phí hay không, quy mô dữ liệu, có API không.
- **Mốc muối 8,1 g/ngày:** nguồn ghi năm 2021 hoặc 2023.
- **Kết quả NUTRITION 2026** về app ảnh [S29] mới là tóm tắt hội nghị, chưa đăng báo.
- Không tìm thấy máy tính macro chính thức của NASM; chỉ có trang bên thứ ba dùng tên NASM.

---

## 8. Nguồn

### App ghi ăn

- [A1] MyFitnessPal – Premium / Premium+: https://www.myfitnesspal.com/premium-plus
- [A2] MyFitnessPal – Hướng dẫn Meal Planner: https://support.myfitnesspal.com/hc/en-us/articles/34603055097869-How-do-I-use-the-Meal-Planner
- [A3] iPhone in Canada – MyFitnessPal meal planning (08/2025): https://www.iphoneincanada.ca/2025/08/14/myfitnesspals-new-meal-planning-tool-is-a-great-new-addition-to-the-app/
- [A4] MyFitnessPal – App Store: https://apps.apple.com/app/341232718
- [A5] Cronometer Gold: https://cronometer.com/gold
- [A6] MacroFactor – New food logger: https://macrofactor.com/new-food-logger/
- [A7] MacroFactor – AI food logging (help): https://help.macrofactorapp.com/en/articles/258-ai-food-logging
- [A8] MacroFactor – Version 5.0.0: https://macrofactor.com/version-5-0-0/
- [A9] MacroFactor – Timeline-based food logger: https://macrofactor.com/timeline-based-food-logger/
- [A10] MacroFactor – Bản tin 04/2026 (công thức bằng AI): https://macrofactor.com/mm-april-2026/
- [A11] MacroFactor – App Store (kiểu chương trình, "adherence neutral"): https://apps.apple.com/app/id1553503471
- [A12] Giá MacroFactor (blog bên thứ ba, là đối thủ): https://nutrola.app/en/blog/why-is-macrofactor-so-expensive
- [A13] Lose It! – App Store: https://apps.apple.com/us/app/-/id297368629
- [A14] YAZIO – App Store: https://apps.apple.com/us/app/id946099227
- [A15] Lifesum – Premium gồm gì: https://help.lifesum.com/en/article/what-do-i-get-when-i-buy-premium-1vzq8pz/
- [A16] Lifesum – App Store: https://apps.apple.com/us/app/-/id286906691
- [A17] Noom – App Store: https://apps.apple.com/app/id634598719 · Healthline: https://www.healthline.com/nutrition/noom-diet-review · Fortune: https://fortune.com/article/noom-review/
- [A18] Carbon Diet Coach – App Store: https://apps.apple.com/app/id1437820611
- [A19] Fitia – App Store: https://apps.apple.com/us/app/fitia-calorie-counter-diet/id1448277011 · Premium: https://fitia.app/en/premium/ · Meal plans: https://fitia.app/en/meal-plans/ · Bài so sánh có giá: https://fitia.app/en/learn/article/best-personalized-nutrition-apps-2025/ · Garage Gym Reviews: https://www.garagegymreviews.com/fitia-app-review
- [A20] Cal AI: https://www.calai.app/ · Blog giá (bên thứ ba): https://www.eesel.ai/blog/cal-ai-pricing
- [A21] SnapCalorie – App Store: https://apps.apple.com/app/id1574239307 · TechCrunch: https://techcrunch.com/?p=2561037 · Bài đánh giá: https://macaron.im/blog/snapcalorie-review-2026
- [A22] Caloer – App Store VN: https://apps.apple.com/vn/app/id6474173293
- [A23] Wao – App Store VN: https://apps.apple.com/vn/app/id6737834587
- [A24] Ra mắt app Dinh dưỡng Việt (Báo Quốc tế, 04/2026): https://baoquocte.vn/ra-mat-ung-dung-dinh-duong-viet-378041.html
- [A25] FPT Shop – tổng hợp app tính calo: https://fptshop.com.vn/tin-tuc/giai-tri/app-tinh-calo-162169
- [A26] Garage Gym Reviews – MyFitnessPal (mã vạch thành tính năng trả phí): https://www.garagegymreviews.com/myfitnesspal-review

### App lập thực đơn

- [M1] Eat This Much – Bảng giá: https://www.eatthismuch.com/pricing
- [M2] Eat This Much – Gói trả phí gồm gì: https://help.eatthismuch.com/help/what-do-i-get-for-subscribing
- [M3] Eat This Much – Cá nhân hoá bộ sinh: https://help.eatthismuch.com/help/personalizing-the-generator
- [M4] Eat This Much – Cách hoạt động: https://www.eatthismuch.com/how-it-works
- [M5] Eat This Much – Món định kỳ: https://help.eatthismuch.com/help/setting-up-recurring-foods
- [M6] Mealime – App Store: https://apps.apple.com/US/app/id1079999103
- [M7] Mealime – Cải tiến danh sách đi chợ (Medium): https://medium.com/mealime/improvements-to-recipe-search-and-the-grocery-list-11cf68b8a87d
- [M8] Samsung Food – App Store: https://apps.apple.com/us/app/-/id1133637674 · Samsung Newsroom (IFA 2024): https://news.samsung.com/us/upgraded-samsung-food-raises-bar-for-food-experiences-ifa-2024/
- [M9] PlateJoy đóng cửa (blog đối thủ, chưa xác nhận): https://howieathealthy-website.vercel.app/blog/platejoy-alternative-2026

### Máy tính trên web

- [C1] calculator.net – BMR: https://www.calculator.net/bmr-calculator.html
- [C2] calculator.net – Calorie: https://www.calculator.net/calorie-calculator.html
- [C3] calculator.net – Macro: https://www.calculator.net/macro-calculator.html
- [C4] calculator.net – Body fat: https://www.calculator.net/body-fat-calculator.html
- [C5] calculator.net – Ideal weight: https://www.calculator.net/ideal-weight-calculator.html
- [C6] calculator.net – Protein: https://www.calculator.net/protein-calculator.html
- [C7] tdeecalculator.net: https://tdeecalculator.net/ (trang kết quả mẫu: https://tdeecalculator.net/result.php?s=metric&g=male&age=30&kg=75&cm=175&act=1.55&bf=15&f=1)
- [C8] Precision Nutrition – Nutrition calculator: https://www.precisionnutrition.com/nutrition-calculator · Hand portion guide: https://assets.precisionnutrition.com/2020/06/Handout-Hand-portion-guide.pdf
- [C9] Legion – How to calculate macros: https://legionathletics.com/how-to-calculate-macros
- [C10] Omni Calculator – Water intake: https://www.omnicalculator.com/health/water-intake

### Khoa học và khuyến nghị

- [S1] Mifflin MD, St Jeor ST, et al. Am J Clin Nutr 1990;51:241–247: https://pubmed.ncbi.nlm.nih.gov/2305711/
- [S2] Roza AM, Shizgal HM. Am J Clin Nutr 1984;40:168–182: https://pubmed.ncbi.nlm.nih.gov/6741850/
- [S3] Cunningham JJ. Am J Clin Nutr 1980: https://pubmed.ncbi.nlm.nih.gov/7435418/
- [S4] Frankenfield D, et al. J Am Diet Assoc 2005 (tổng quan hệ thống): https://pubmed.ncbi.nlm.nih.gov/15883556/
- [S5] O'Neill JER, Corish CA, Horner K. Sports Med 2023 (RMR ở vận động viên): https://pmc.ncbi.nlm.nih.gov/articles/PMC10687135
- [S6] ten Haaf T, Weijs PJM. PLoS One 2014: https://pubmed.ncbi.nlm.nih.gov/25275434/
- [S7] FAO/WHO/UNU 2004, Human energy requirements, chương 5: https://www.fao.org/4/y5686e/y5686e07.htm
- [S8] Hall KD, et al. Lancet 2011: https://pubmed.ncbi.nlm.nih.gov/21872751/ · NIH Body Weight Planner: https://www.niddk.nih.gov/bwp
- [S9] Helms ER, Aragon AA, Fitschen PJ. JISSN 2014: https://pubmed.ncbi.nlm.nih.gov/24864135
- [S10] Iraki J, et al. Sports 2019: https://pubmed.ncbi.nlm.nih.gov/31247944/
- [S11] Jäger R, et al. ISSN Position Stand: protein and exercise, 2017: https://pubmed.ncbi.nlm.nih.gov/28642676/
- [S12] Morton RW, et al. Br J Sports Med 2018: https://pubmed.ncbi.nlm.nih.gov/28698222/
- [S13] Institute of Medicine, DRI for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids (2005): https://nap.nationalacademies.org/catalog/10490 · Chất xơ (Academy of Nutrition and Dietetics): https://pubmed.ncbi.nlm.nih.gov/26514720/
- [S14] WHO – Cập nhật hướng dẫn chất béo và carbohydrate (07/2023): https://www.who.int/news/item/17-07-2023-who-updates-guidelines-on-fats-and-carbohydrates
- [S15] WHO – Hướng dẫn về đường (03/2015): https://www.who.int/news/item/04-03-2015-who-calls-on-countries-to-reduce-sugars-intake-among-adults-and-children
- [S16] WHO Expert Consultation. Lancet 2004 (BMI cho người châu Á): https://pubmed.ncbi.nlm.nih.gov/14726171
- [S17] NICE NG246 – Vòng eo / chiều cao: https://www.nice.org.uk/guidance/NG246/chapter/identifying-and-assessing-overweight-obesity-and-central-adiposity
- [S18] Hodgdon JA, Beckett MB. Naval Health Research Center 1984 – nam: https://apps.dtic.mil/sti/pdfs/ADA143890.pdf · nữ: https://apps.dtic.mil/sti/pdfs/ADA146456.pdf
- [S19] Deurenberg P, et al. Br J Nutr 1991: https://pubmed.ncbi.nlm.nih.gov/2043597
- [S20] EFSA – Giá trị tham chiếu nước (2010): https://www.efsa.europa.eu/en/press/news/nda100326
- [S21] National Academies – Nước, muối, kali (2004): https://www.nationalacademies.org/news/2004/02/report-sets-dietary-intake-levels-for-water-salt-and-potassium-to-maintain-health-and-reduce-chronic-disease-risk
- [S22] ACSM Position Stand: Exercise and fluid replacement, 2007: https://pubmed.ncbi.nlm.nih.gov/17277604/
- [S23] NHLBI – Chế độ ăn ít năng lượng (bản lưu trữ): https://webarchive.library.unt.edu/eot2008/20080920160643/http:/www.nhlbi.nih.gov/guidelines/obesity/e_txtbk/methtri/32211.htm
- [S24] StatPearls – Ketogenic diet: https://www.ncbi.nlm.nih.gov/books/NBK499830/
- [S25] The Hacker's Diet – Tính cân nặng xu hướng: https://fourmilab.ch/hackdiet/www/subsection1_4_1_0_8.html
- [S26] Shcherbina A, et al. J Pers Med 2017 (độ chính xác thiết bị đeo tay): https://pubmed.ncbi.nlm.nih.gov/28538708/
- [S27] USDA FSIS – Leftovers and food safety: https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/leftovers-and-food-safety
- [S28] Li X, et al. Nutrients 2024 (Đại học Sydney, app AI và món đa văn hoá): https://sydney.edu.au/news-opinion/news/2024/08/29/ai-food-tracking-apps-need-improvement-to-address-cultural-diversity.html
- [S29] NUTRITION 2026 (NIDDK, tóm tắt hội nghị) – app ảnh ước thiếu kcal: https://sciencedaily.com/releases/2026/07/260726015237.htm
- [S30] VinaFood21 (2021): https://arxiv.org/abs/2108.02929

### Việt Nam

- [V1] WHO Việt Nam – Giảm muối (2014): https://www.who.int/vietnam/vi/news/detail/27-09-2014-world-heart-day-2014-salt-reduction-saves-lives · VietnamPlus – 8,1 g muối/ngày: https://www.vietnamplus.vn/muc-tieu-thu-muoi-o-nguoi-viet-nam-cao-gap-khoang-16-lan-khuyen-nghi-post1131136.amp
- [V2] Bảng thành phần thực phẩm Việt Nam (tóm tắt): https://trungtamthuoc.com/bai-viet/thanh-phan-cua-thuc-pham-1-co-so-de-xay-dung-che-do-an-p1 · Viện Dinh dưỡng – nhu cầu khuyến nghị: https://viendinhduong.vn/en/lookup/de-tai-nghien-cuu-khoa-hoc/68035d13359ef722321fce06 · Thông tư 43/2014/TT-BYT: https://vbpl.vn/FileData/TW/Lists/vbpq/Attachments/44370/VanBanGoc_43_2014_TT-BYT.pdf
- [V3] BV Tâm Anh – Chỉ số BMI (thang châu Á, vòng eo): https://tamanhhospital.vn/chi-so-bmi/
- [V4] VnExpress – Ăn sáng ngoài (Decision Lab): https://e.vnexpress.net/news/travel-life/get-up-and-get-out-urbanites-in-vietnam-love-eating-out-for-breakfast-3497929.html · VietNamNet – ăn ngoài 2023 (iPOS.vn): https://vietnamnet.vn/en/more-vietnamese-going-out-to-eat-despite-economic-difficulties-2269252.html
- [V5] Long Châu – 100 g cơm bao nhiêu calo: https://nhathuoclongchau.com.vn/bai-viet/100gr-com-bao-nhieu-calo-lieu-an-com-co-tang-can-khong.html
- [V6] Chiều cao thanh niên Việt Nam (Tổng điều tra dinh dưỡng 2019–2020): https://www.sggp.org.vn/sau-10-nam-chieu-cao-trung-binh-cua-nam-thanh-nien-viet-nam-tang-37-cm-post590610.html

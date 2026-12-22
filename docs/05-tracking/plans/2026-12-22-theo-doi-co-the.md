# Kế hoạch 22/12/2026: theo dõi thay đổi cơ thể

Nguồn: yêu cầu của PO ngày 22/12/2026, kèm một phiếu InBody 270 (ảnh) và một phiếu VISBODY (PDF). Trạng thái: **giai đoạn 1 code xong 22/12, chưa phát hành** (trước đó: 2 Thiết kế). PO duyệt plan 22/12; đã vẽ giai đoạn 1 trên canvas ([trang 9 · Chưa triển khai](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#page-todo), màn CT0 → CT4), sửa hình cơ thể theo góp ý (CT1.2: hình cơ của trang Tập, có mặt trước / sau), chờ PO duyệt màn. Chưa code.
Nghiên cứu và nguồn: [07-thanh-phan-co-the.md](../../01-discovery/research/07-thanh-phan-co-the.md).

| Giai đoạn | Mã (đề xuất) | Việc | Cỡ |
|---|---|---|---|
| 1 | HLT-15 · PRG-09 | Lưu phiếu đo (nhập tay) và trang **Cơ thể**: xu hướng, so sánh hai lần | Lớn |
| 2 | HLT-17 · PRG-10 | Số đo vòng, "Vì sao thay đổi" nối với ăn, tập, ngủ, nhắc đo lại | Vừa |
| 3 | HLT-16 | Chụp phiếu hoặc chọn PDF, AI điền sẵn, người dùng xác nhận. **Góp ý 22/12: làm ngay sau giai đoạn 1**, xem [plan kết nối AI](2026-12-22-ket-noi-ai.md). **Phần AI tạm hoãn từ 22/12**; giai đoạn 1 nhập tay không phụ thuộc AI | Vừa |
| 4 | LAT-04 | Ảnh cơ thể riêng tư, so sánh trước / sau | Vừa |

## 1. Hiện trạng

| Dữ liệu | Đã có | Thiếu |
|---|---|---|
| Cân nặng | Lịch sử, đường xu hướng, tốc độ, ngày về đích (`/progress/weight`) | Sửa / xoá số đã ghi |
| Vòng eo | Ghi và xem danh sách (`/health/measures`), chưa ai dùng (0 dòng) | Biểu đồ, vị trí đo, các vòng khác |
| % mỡ | Một ô trong hồ sơ, ghi đè mỗi lần sửa | Lịch sử |
| Cơ, mỡ kg, mỡ nội tạng, từng vùng | Không có | Tất cả |
| Ảnh cơ thể | Không có | Tất cả |

## 2. Mục tiêu

Trả lời ba câu hỏi trên một màn hình:
1. **Cơ thể đang thay đổi theo hướng nào?** Giảm mỡ, tăng cơ, hay chưa rõ.
2. **Thay đổi đó có thật không**, hay chỉ là sai số của máy?
3. **Vì sao?** Giữa hai lần đo đã ăn, tập, ngủ thế nào.

Ngoài phạm vi: chẩn đoán, chấm điểm ngoại hình, xếp hạng theo số đo, đồng bộ trực tiếp với máy InBody.

## 3. Lưu gì từ phiếu

| Nhóm | Chỉ số | Dùng để |
|---|---|---|
| **A · Chính** | Cân nặng, khối mỡ, % mỡ, khối nạc, cơ xương | Biểu đồ, kết luận |
| **B · Phụ** | Cơ và mỡ 5 vùng, cấp mỡ nội tạng, nước, khối lượng cơ, BMR, tỷ lệ eo – hông | Xem chi tiết, cân đối trái / phải |
| **C · Chỉ lưu** | Protein, khoáng, điểm của máy, tuổi trao đổi chất, khoảng chuẩn in trên phiếu | Tra lại, không vẽ xu hướng |
| **Bỏ** | Bảng calo từng môn, calo khuyến nghị, cân nặng mục tiêu của máy | App đã có cách tính riêng, có nguồn |

**Nối hai loại phiếu**

| Trong app | InBody 270 | VISBODY |
|---|---|---|
| Khối mỡ | Body Fat Mass | Khối lượng mỡ |
| Khối nạc | Fat Free Mass | Khối lượng nạc |
| Cơ xương | SMM | Cơ xương |
| Khối lượng cơ | không in | Khối lượng cơ |
| Nước | Total Body Water (L) | Tổng lượng nước (kg) |

"Khối lượng cơ" và "Cơ xương" là hai đại lượng khác nhau, lưu riêng, không bao giờ vẽ chung.

## 4. Luật đọc kết quả

Tất cả nằm trong `packages/core/src/health/bodyComposition.ts`, có test. Ngưỡng ghi "quy ước AuraFit" được khai báo ở `/admin/sources`.

- **BR-1 Mỗi máy một đường.** Chuỗi = hãng + mẫu máy. Đổi máy thì bắt đầu mốc mới, app nói rõ lý do.
- **BR-2 Ngưỡng nhiễu.** % mỡ 3 điểm · mỡ 2,5 kg · khối nạc 2,5 kg · cơ xương 1,5 kg · mỡ nội tạng 2 cấp · eo, hông, đùi 2 cm · ngực 3 cm · tay, bắp chân, cổ 1 cm. Dưới ngưỡng hiện **"Chưa rõ"**, không tô xanh hay đỏ.
- **BR-3 Trạng thái cơ thể** gộp 4 tín hiệu: phiếu đo, cân nặng xu hướng, vòng eo, sức mạnh (1RM ước tính đã có). Hai tín hiệu độc lập cùng hướng thì ghi "khá chắc", một tín hiệu thì ghi "mới có dấu hiệu" (quy ước AuraFit).

| Mỡ | Cơ | Trạng thái |
|---|---|---|
| Giảm | Giữ | Giảm mỡ, giữ được cơ |
| Giảm | Tăng | Giảm mỡ, tăng cơ |
| Giảm | Giảm | Đang mất cả cơ: xem lại đạm, tốc độ giảm, buổi tập |
| Giữ | Tăng | Tăng cơ |
| Tăng | Tăng | Tăng cân cả cơ lẫn mỡ |
| Tăng | Giữ hoặc giảm | Tăng mỡ |
| Giữ | Giữ | Chưa rõ, kèm ngày nên đo lại |
| Giữ | Giảm | Có dấu hiệu mất cơ |

- **BR-4 Phiếu không tự đổi kế hoạch ăn.** Tốc độ "Để app quyết định" và công thức BMR trong công cụ TDEE đều đổi ở mốc 25 % mỡ (nam), 32 % (nữ), nên lệch vài phần mười điểm do nhiễu cũng làm nhảy số calo. App chỉ **đề nghị** cập nhật % mỡ, cho xem trước thay đổi, và chỉ đề nghị đổi nhóm khi vượt mốc quá 3 điểm hoặc hai phiếu liên tiếp cùng nằm một bên mốc.
- **BR-5 Calo vẫn theo cân nặng thật.** Hiệu chỉnh TDEE hằng tuần (HLT-03) giữ nguyên. BMR trên phiếu chỉ để xem, vì cũng là công thức.
- **BR-6 Cân nặng trên phiếu** không tự vào xu hướng cân nặng nếu 14 ngày gần ngày đo đã có lần cân khác (đo ở phòng tập, buổi tối, mặc đồ thường nặng hơn cân sáng). Có công tắc để người dùng đổi.
- **BR-7 Khoảng chuẩn ghi rõ của ai.** Khoảng in trên phiếu là của hãng. BMI theo thang châu Á của app có thể khác chữ trên phiếu, màn hình phải giải thích.
- **BR-8 Không thưởng XP, chuỗi ngày hay điểm** cho số đo cơ thể. Bạn bè không thấy.
- **BR-9 Điều kiện đo** lưu cùng phiếu: giờ đo, sau ăn mấy giờ, trước hay sau tập, creatine, chu kỳ (tuỳ chọn). Hai phiếu khác điều kiện thì hiện lưu ý.

## 5. Màn hình (sẽ vẽ trước khi code)

| Màn | Route | Nội dung |
|---|---|---|
| Cơ thể | `/progress/body` | Trạng thái một câu · 4 ô (mỡ, cơ xương, % mỡ, eo) kèm thay đổi và nhãn Rõ / Chưa rõ · biểu đồ cơ và mỡ theo thời gian · hình người 5 vùng · danh sách phiếu |
| Thêm phiếu | `/progress/body/scan` | Chọn máy, ngày đo (kể cả ngày cũ), 5 số chính, mở rộng để nhập đủ, điều kiện đo, kiểm tra số ngay khi nhập |
| Chi tiết phiếu | `/progress/body/[id]` | Mọi chỉ số, khoảng của hãng, sửa, xoá |
| So sánh | `/progress/body/compare` | Hai lần đo cạnh nhau, chênh lệch, ngưỡng nhiễu; giai đoạn 2 thêm "Giữa hai lần đo" |
| Đo vòng | `/progress/body/measure` | Hình chỉ chỗ đặt thước, đo 2 lần lấy trung bình, trái / phải |

Lối vào: hàng "Cơ thể" ở Tiến độ và tab Tôi. Trạng thái cần vẽ: chưa có phiếu, một phiếu (mốc đầu), đổi máy, chưa rõ, đang tải, lỗi.

## 6. Dữ liệu

**So sánh cách lưu**

| Cách | Được | Mất | Kết luận |
|---|---|---|---|
| A. Mỗi chỉ số một dòng trong `health_samples` | Theo D-019, giống Apple Health | Một phiếu thành 20–30 dòng, sửa / xoá khó nguyên vẹn, lặp thông tin máy | Không chọn |
| **B. Bảng `body_scans`, một dòng một phiếu** | Sửa, xoá, so sánh đơn giản; kiểm tra số ngay trong database | Thêm chỉ số chính phải thêm cột | **Chọn** |
| C. Bảng phiếu + bảng giá trị (kiểu FHIR) | Linh hoạt nhất | Truy vấn và kiểm tra phức tạp, chưa cần | Để sau |

**`body_scans`** (giai đoạn 1)
- Chung: `id`, `user_id`, `measured_at`, `local_date`, `device_brand`, `device_model`, `height_cm`, `input_method` (`manual` \| `photo` \| `pdf`), `file_path`, `ai_request_id`, `note`.
- Cột số: `weight_kg` (bắt buộc), `body_fat_mass_kg`, `body_fat_pct`, `fat_free_mass_kg`, `soft_lean_mass_kg`, `skeletal_muscle_mass_kg`, `total_body_water_kg`, `protein_kg`, `mineral_kg`, `bmr_kcal`, `visceral_fat_level`, `waist_hip_ratio`, `device_score`.
- `segments` jsonb: cơ và mỡ (kg) của tay trái, tay phải, thân, chân trái, chân phải.
- `extras` jsonb: khoảng chuẩn in trên phiếu, chỉ số riêng của hãng.
- `conditions` jsonb: điều kiện đo.
- RLS chỉ chủ sở hữu. Duy nhất theo (`user_id`, `device_brand`, `measured_at`) để không nhập trùng.
- **Không lưu** họ tên, số điện thoại, email in trên phiếu.

**Số đo vòng** (giai đoạn 2): thêm loại `girth` vào `health_samples` với `metadata.site`, `metadata.side`, cùng cách làm của `lab_result`. `waist` giữ nguyên, thêm `metadata.site` (ngang rốn hoặc giữa sườn và xương chậu).

**Ảnh cơ thể** (giai đoạn 4): bảng `body_photos`, kho riêng `body-photos`, đường dẫn có hạn ngắn, xoá thông tin vị trí khỏi ảnh. Thêm vào danh sách kho của hàm xuất dữ liệu và xoá tài khoản.

`export_my_data()` tự lấy bảng mới vì có `user_id`. Xoá tài khoản xoá theo khoá ngoại.

## 7. Kiểm tra số khi nhập

- Khối mỡ + khối nạc ≈ cân nặng (lệch tối đa 0,3 kg).
- % mỡ ≈ khối mỡ ÷ cân nặng (lệch tối đa 0,3 điểm).
- BMI trên phiếu ≈ cân nặng ÷ chiều cao² (lệch tối đa 0,2).
- Nước + protein + khoáng ≈ khối nạc (lệch tối đa 0,3 kg).
- Cơ xương < khối lượng cơ < khối nạc.
- Thiếu khối mỡ, % mỡ hoặc khối nạc thì tính từ hai số còn lại và ghi là "tính ra".
- Số lạ so với phiếu trước cùng máy: hỏi lại, không chặn.

Đã thử tay bốn phép cộng và chia đầu với cả hai phiếu mẫu: đều khớp. Dung sai là quy ước AuraFit.

## 8. Từng giai đoạn

### Giai đoạn 1 · Phiếu đo và trang Cơ thể
1. Vẽ 4 màn (Cơ thể, Thêm phiếu, Chi tiết, So sánh) trên canvas, PO duyệt.
2. Migration `body_scans`, type trong `packages/db`, tài liệu `docs/04-database/03-health.md`.
3. `packages/core`: kiểm tra số, chênh lệch, ngưỡng nhiễu, chuỗi theo máy, trạng thái cơ thể, có test.
4. Màn hình, chữ vi và en, trang `/admin/sources`.

**Xong khi**
- Cho trước phiếu InBody, khi nhập tay, thì lưu được đúng ngày trong quá khứ và xem lại đủ số.
- Cho trước hai phiếu cùng máy lệch 1 điểm % mỡ, khi mở So sánh, thì hiện "Chưa rõ".
- Cho trước một phiếu InBody và một phiếu VISBODY, khi xem biểu đồ, thì là hai đường tách nhau.
- Cho trước số nhập sai (mỡ + nạc khác cân nặng), khi lưu, thì app chỉ đúng ô cần xem lại.
- Kế hoạch calo không đổi sau khi lưu phiếu, trừ khi người dùng bấm đồng ý.

### Giai đoạn 2 · Số đo vòng và "Vì sao"
- Đo vòng: eo, hông, ngực, cổ, bắp tay, đùi, bắp chân. % mỡ theo thước dây dùng công thức US Navy đã có, là chuỗi riêng.
- "Giữa hai lần đo": calo và đạm trung bình, số ngày ghi đủ, số buổi và số hiệp, ngủ, thay đổi 1RM. Ghi là "đi cùng nhau", không khẳng định nguyên nhân. Ghi bữa dưới 60 % số ngày thì báo chưa đủ dữ liệu (quy ước AuraFit).
- Nhắc đo lại: phiếu mỗi 4 tuần, thước dây mỗi 2 tuần, tắt được, nhắc trước một ngày kèm điều kiện đo.

### Giai đoạn 3 · Đọc phiếu bằng ảnh hoặc PDF

Chi tiết mới nhất, giá và điều kiện nằm ở [plan kết nối AI](2026-12-22-ket-noi-ai.md), mục 6. Phần dưới là bản tóm tắt ban đầu.
- Luồng: chọn ảnh / PDF → hàm `analyze-body-scan` → màn xác nhận có ảnh phiếu bên cạnh → lưu. Ô không đọc được để trống, không đoán.
- Ảnh gửi ở cạnh dài khoảng 2.000 px (ảnh món đang 1.024 px, chữ trên phiếu nhỏ hơn). PDF gửi cả file vì chữ trong PDF VISBODY tách rời nhãn.
- Prompt yêu cầu không trả về tên, số điện thoại, email.
- Chi phí ước tính khoảng 0,006 USD một phiếu; giới hạn 5 phiếu một ngày.
- **Điều kiện bắt đầu:** kênh AI chạy được trên bản thật và khoá Gemini thuộc gói trả phí (D-047).
- **Xong khi** thử 10 ảnh phiếu thật: 5 số chính đúng hết, hoặc sai thì được mục 7 bắt.

### Giai đoạn 4 · Ảnh cơ thể
- Tuỳ chọn, mặc định tắt. Ba góc trước / nghiêng / sau, bóng mờ căn tư thế, thanh kéo so sánh.
- Không gửi ảnh cơ thể cho AI. Không chia sẻ.
- **Điều kiện bắt đầu:** xuất dữ liệu và xoá tài khoản chạy được trên bản thật.

## 9. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Người dùng tin tuyệt đối số máy | Nhãn "Chưa rõ", câu giải thích sai số, tối thiểu hai tín hiệu |
| Đổi phòng tập, đổi máy | BR-1, giữ mốc riêng từng máy |
| AI đọc sai số | Màn xác nhận bắt buộc, phép kiểm ở mục 7 |
| Lộ dữ liệu cơ thể | RLS, kho riêng, không lưu danh tính trên phiếu, gói Gemini trả phí |
| Bị ám ảnh số đo | Không thưởng, không xếp hạng, nhắc thưa, có thể ẩn số |
| InBody 270 chưa có số độ lặp lại | Dùng ngưỡng cao hơn số công bố của 230 / 720 / 770, xem lại khi có dữ liệu |

## 10. Lựa chọn mặc định (đổi được)

1. Nhập tay trước để có chỗ lưu số, rồi làm AI đọc phiếu **ngay sau đó** (PO góp ý 22/12), trước giai đoạn 2.
2. Giữ ảnh phiếu trong kho riêng sau khi đọc, có nút xoá.
3. Ảnh cơ thể làm cuối.

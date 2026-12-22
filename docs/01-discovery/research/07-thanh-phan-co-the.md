# Nghiên cứu: Thành phần cơ thể, số đo vòng và cách đọc thay đổi

> Ngày: 2026-12-22 · Người viết: Claude Code · Trạng thái: đề xuất, chờ PO duyệt
> Kế hoạch đi kèm: [2026-12-22-theo-doi-co-the.md](../../05-tracking/plans/2026-12-22-theo-doi-co-the.md).
> Đã có ở [01-dinh-duong-va-may-tinh.md](01-dinh-duong-va-may-tinh.md), không lặp lại: BMI thang châu Á, công thức % mỡ US Navy, bảng % mỡ ACE, tỷ lệ eo / chiều cao.

**Mức kiểm chứng:** [T] đọc toàn văn · [A] chỉ đọc tóm tắt · [2] số lấy từ nguồn thứ cấp · [NSX] nhà sản xuất tự công bố · **Quy ước AuraFit** = ngưỡng do mình đặt, không phải số công bố.

## Tóm tắt

1. **Máy chỉ đo hai thứ: cân nặng và trở kháng.** Mỡ, cơ, nước, BMR, mỡ nội tạng đều là số tính ra bằng công thức riêng của từng hãng [B1][B2].
2. **Mỗi máy là một thước riêng.** Cùng một người, hai máy khác hãng lệch nhau 5,62 kg cơ xương [B9]. Không nối hai máy vào một đường xu hướng.
3. **Thay đổi nhỏ là nhiễu.** Đo lại sau 24–72 giờ, % mỡ phải lệch hơn 2,1–2,7 điểm, mỡ hơn 1,5–2,4 kg, khối nạc hơn 1,6–2,3 kg mới là thay đổi thật [B6].
4. **Uống 2 lít nước trước khi đo làm % mỡ tăng khoảng 2 điểm** [B11], gần bằng ngưỡng nhiễu. Điều kiện đo phải được lưu cùng phiếu.
5. **Một tháng tăng cơ thường nhỏ hơn sai số của máy.** Đo mỗi 4 tuần, kết luận về cơ sau 8–12 tuần.

## 1. Các chỉ số trên phiếu là gì

| Chỉ số | Định nghĩa | Ghi chú |
|---|---|---|
| Khối nạc (FFM) | Cân nặng − mỡ | |
| Khối lượng cơ (soft lean mass) | Khối nạc − khoáng xương | VISBODY in là "Khối lượng cơ" |
| Cơ xương (SMM) | Phần cơ bám xương, đã trừ cơ tim và cơ nội tạng | VISBODY in là "Cơ xương", InBody in là SMM. **Không so với "Khối lượng cơ"** |
| BMR | 370 + 21,6 × khối nạc (Cunningham 1991) [B3] | Là công thức, không phải số đo chuyển hoá |
| SMI | Cơ tứ chi ÷ chiều cao² | |
| Cấp mỡ nội tạng | Khoảng 10 cm² mỗi cấp, suy ra từ "cấp 20 = 200 cm²" [N1] | Hãng khuyên dưới cấp 10 |
| Tỷ lệ eo – hông | Máy ước tính, không phải đo thước | |
| Điểm InBody | Hướng dẫn InBody Nhật ghi điểm không có cơ sở y khoa [N2]; quy tắc giữa các nước không khớp nhau | Lưu số in trên phiếu, không tự tính lại |
| Cân nặng mục tiêu | Cân nặng khi cơ và mỡ đều ở mức "lý tưởng" của hãng | Giả định không mất cơ |

## 2. Độ chính xác

| Máy, mẫu | % mỡ so với DXA (95 % giới hạn) | Nguồn |
|---|---|---|
| InBody 770, 1.000 người | Nam −4,2 (−10,0 đến 1,6); nữ −2,8 (−8,0 đến 2,3) | [B2] T |
| InBody 770, 226 người | −3,1 (−8,9 đến 2,6) | [B4] A |
| InBody 270, 88 người | Thấp hơn DXA, tóm tắt không ghi số | [B5] A |

- InBody thường báo % mỡ **thấp hơn** DXA. Đây là trung bình nhóm, **không dùng để quy đổi** cho một người.
- Theo dõi thay đổi 6 tuần (770 so với mô hình 4 thành phần): giới hạn ±2,67 kg khối nạc, ±3,5 điểm % mỡ [B7] T. Trung bình nhóm khớp, từng người chỉ khớp tương đối.
- Thay đổi **từng vùng** (tay, chân, thân) khớp kém [B8] A.
- Mỡ nội tạng so với CT ở 1.006 người Hàn: thấp hơn 21,4 ± 45,6 cm² [B10] T. Chỉ xem hướng, không kết luận.
- VISBODY: chưa tìm thấy kiểm chứng so với DXA. "±0,1 %" là số quảng cáo, không nêu cách thử [N3]. Một nghiên cứu 2026 so S30 với InBody 770 có được nhắc tới, nhưng chỉ xem qua bản tóm tắt bên thứ ba và chưa tự tìm lại được, nên không dùng số của nó.
- Chưa tìm thấy: nghiên cứu độ lặp lại của InBody 270 ở người lớn, kiểm chứng InBody trên người Việt.

## 3. Ngưỡng "thay đổi thật"

| Chỉ số | Số công bố hoặc tính từ bài báo | Ngưỡng dùng trong app (quy ước AuraFit) |
|---|---|---|
| % mỡ | 2,12–2,73 [B6]; 3,3 tính từ [B12] | **3 điểm** |
| Khối mỡ | 1,49–2,39 kg [B6] | **2,5 kg** |
| Khối nạc, khối lượng cơ | 1,60–2,32 kg [B6] | **2,5 kg** |
| Cơ xương | 0,9 kg, 14 người, điều kiện phòng thí nghiệm [B13] | **1,5 kg** (cơ sở yếu) |
| Cấp mỡ nội tạng | Độ lệch khi đo lại 6,2 cm² [B2] | **2 cấp** |
| Vòng eo | Tự đo ở nhà 5,3 cm; người có tập huấn 1,6 cm [V1][V2] | **2 cm**, trung bình 2 lần đo (hơi lạc quan khi tự đo) |
| Hông, đùi | Hông 1,8–2,7 cm [V1][V2]; đùi 1,5 cm [2] | **2 cm** |
| Ngực | 2,7 cm [2] | **3 cm** |
| Bắp tay, bắp chân, cổ | 1,0 · 0,6 · 1,7 cm | **1 cm** |

Cách tính từ bài báo: 2,77 × sai số đo lặp (TEM).

## 4. Điều kiện đo

Hướng dẫn InBody 270 [B1]: đo buổi sáng nếu được, sau ăn ít nhất 2 giờ, đi vệ sinh trước, không tập trước khi đo, đứng khoảng 5 phút, bỏ áo nặng và kim loại, đo lại mỗi 2–4 tuần.

| Yếu tố | Ảnh hưởng ghi nhận |
|---|---|
| Uống 2 lít nước | % mỡ +2,1 (nam), +2,6 (nữ); mỡ +2,0–2,2 kg [B11] A |
| Creatine 1 tuần | Khối nạc +1,9 kg trên InBody, +1,1 kg trên DXA [B14] A |
| Tập 30 phút trước khi đo | % mỡ giảm, cơ xương tăng (giả) [B15] A |
| Hành kinh | Cân nặng +0,45 kg, chủ yếu là nước [B16] A |

## 5. Ngưỡng tham khảo

| Chỉ số | Nam | Nữ | Loại |
|---|---|---|---|
| % mỡ, InBody | 10–20 | 18–28 | Khoảng của hãng [N4] |
| % mỡ, người Việt TP.HCM, DXA, 1.217 người | > 30 | > 40 | Ngưỡng béo phì tác giả đề xuất, suy từ BMI 30 [C1] T |
| Cơ tứ chi (AWGS 2019, BIA) | < 7,0 | < 5,7 kg/m² | Sàng lọc thiếu cơ người lớn tuổi, **không phải mục tiêu tập luyện** [C2] A |
| Vòng eo (Bộ Y tế, QĐ 2892) | ≥ 90 | ≥ 80 cm | Lâm sàng, đọc trên trang sao lưu [C3] |
| Eo / chiều cao | 0,5 | 0,5 | NICE NG246 [C4] |

- **Không dùng "FFMI 25 là trần tự nhiên"**: chính tác giả ghi là kết quả sơ bộ, và có vận động viên đạt 27,7 [C5][C6] A.
- **Không gắn nhãn "ít cơ" cho người dưới 50 tuổi**: không tìm thấy ngưỡng nào cho nhóm này.

## 6. Tốc độ thay đổi thực tế

- **Mỡ:** 0,5–1 % cân nặng mỗi tuần [D1] A. Người 75 kg giảm 0,5 %/tuần cần khoảng 7 tuần để vượt ngưỡng 2,5 kg mỡ; giảm 1 %/tuần cần khoảng 3,5 tuần (phép tính của mình, coi phần giảm toàn là mỡ).
- **Cơ:** trung bình +1,53 kg ở nam 18–40 tuổi, chương trình trung bình khoảng 10 tuần [D2] T. Tốc độ theo trình độ (McDonald, Aragon) là kinh nghiệm huấn luyện, chưa thấy nguồn bình duyệt.
- **Vừa giảm mỡ vừa tăng cơ** có thật nhưng có điều kiện: 4 tuần, thâm hụt 40 %, đạm 2,4 g/kg, tập nặng: +1,2 kg nạc, −4,8 kg mỡ [D3] A. Tính trung bình, thâm hụt khoảng 500 kcal/ngày làm mất phần tăng nạc [D4] A.

## 7. Cách đo vòng

Eo theo WHO STEPS [V3]: giữa xương sườn cuối và đỉnh xương chậu, cuối nhịp thở ra, đo sát da. Hông: chỗ rộng nhất của mông. Các vị trí khác theo Measurement Toolkit [V4]: cổ ngang thanh quản; ngực giữa xương ức; bắp tay giữa vai và khuỷu, thả lỏng; đùi giữa nếp bẹn và xương bánh chè; bắp chân chỗ to nhất.

Công thức US Navy trong app đo eo **ngang rốn** (nam), khác WHO. Phải lưu vị trí đo, không trộn hai kiểu.

## 8. Tâm lý và an toàn

Bằng chứng không thống nhất: phân tích gộp không thấy liên hệ có ý nghĩa giữa theo dõi cân nặng và triệu chứng rối loạn ăn uống (r = 0,13; khoảng tin cậy −0,02 đến 0,28) [P1] A; thử nghiệm ở 69 nữ 18–22 tuổi thấy cân hằng ngày làm tăng căng thẳng về cân nặng [P2] A. Chưa có nghiên cứu trực tiếp về ảnh tiến độ riêng tư. Biện pháp (quy ước AuraFit): không cho XP hay chuỗi ngày vì số đo cơ thể, không chấm điểm ngoại hình, ảnh là tuỳ chọn, có chế độ ẩn số.

## 9. Các app khác và cách lấy dữ liệu

- InBody, Withings, Renpho: đồng bộ từ máy của hãng. MacroFactor, Hevy: nhập tay số đo vòng, có ảnh so sánh trước / sau. App quét ảnh phiếu InBody có tồn tại (MyBody Scans) nhưng chưa thấy số liệu chính xác.
- **Lấy tự động từ InBody:** Web API cần phòng tập có thuê bao LookinBody Web (30 USD/tháng mỗi máy ở Mỹ) [N5]. Không thấy điều khoản cho Việt Nam.
- **Apple Health:** web không đọc được.
- **Mô hình dữ liệu:** HealthKit và Health Connect lưu mỗi chỉ số một bản ghi; FHIR gom nhiều giá trị vào một phiếu, có trường máy và phương pháp.
- **Gemini đọc ảnh / PDF:** nhận cả hai. Định dạng JSON được bảo đảm, **giá trị thì không** [G1]. Gói miễn phí: Google có thể dùng dữ liệu để cải thiện sản phẩm và có người đọc; gói trả phí thì không [G2]. Ước tính khoảng 0,006 USD một phiếu với 3.5 Flash-Lite (3.100 token vào, 2.000 ra) [G3].

## Nguồn

**Máy đo:** [B1] InBody 270 Manual: https://www.inbody.com/download/file/download_center/27/d_file · [B2] InBody 770 và DXA, n = 1.000: https://pmc.ncbi.nlm.nih.gov/articles/PMC12678178 · [B3] Cunningham 1991: https://doi.org/10.1093/ajcn/54.6.963 · [B4] https://pubmed.ncbi.nlm.nih.gov/33483630/ · [B5] https://nsuworks.nova.edu/cps_facarticles/1869 · [B6] McLester 2018, InBody 230 / 720 / 770, n = 67: https://pubmed.ncbi.nlm.nih.gov/30472111/ · [B7] https://doi.org/10.1017/S0007114521002579 · [B8] https://pubmed.ncbi.nlm.nih.gov/29927888/ · [B9] InBody 970 và seca 515, n = 224: https://doi.org/10.3390/nu18050767 · [B10] https://pmc.ncbi.nlm.nih.gov/articles/PMC4690100/ · [B11] https://doi.org/10.23736/S0022-4707.23.14913-9 · [B12] https://www.cambridge.org/core/product/2AAF1D292A31A858C16E01084A5CE648/core-reader · [B13] https://www.frontiersin.org/articles/10.3389/fnut.2024.1491931/full · [B14] https://doi.org/10.23736/s0022-4707.23.15058-4 · [B15] https://doi.org/10.15857/ksep.2021.00416 · [B16] https://pubmed.ncbi.nlm.nih.gov/37395124

**Nhà sản xuất:** [N1] https://inbodyusa.com/blogs/inbodyblog/visceral-fat-levels-inbody-update/ · [N2] InBody 270S, bản Nhật: https://www.inbody.co.jp/wp-content/uploads/2024/11/InBody270S_resultsheet_241111.pdf · [N3] https://visbody.com/visbody-s-series-s-20-s-30/ · [N4] https://au.inbody.com/result-sheet-interpretation/ · [N5] https://lbwebfaq.inbodyusa.com/support/solutions/articles/69000810266-lb-web-corporate-executive-account-pricing

**Ngưỡng:** [C1] https://pmc.ncbi.nlm.nih.gov/articles/PMC4446298/ · [C2] https://pubmed.ncbi.nlm.nih.gov/32033882/ · [C3] https://hoatieu.vn/phap-luat/quyet-dinh-2892-qd-byt-2022-tai-lieu-chuyen-mon-huong-dan-chan-doan-dieu-tri-benh-beo-phi-217088 · [C4] https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity · [C5] https://pubmed.ncbi.nlm.nih.gov/7496846/ · [C6] https://pubmed.ncbi.nlm.nih.gov/38665859/

**Số đo vòng:** [V1] https://www.cambridge.org/core/services/aop-cambridge-core/content/view/S0007114599001348 · [V2] https://pmc.ncbi.nlm.nih.gov/articles/PMC4855335/ · [V3] https://www.who.int/docs/default-source/ncds/ncd-surveillance/steps/part3-section5.pdf · [V4] https://measurement-toolkit.org/anthropometry/objective-methods/simple-measures-circumference

**Tốc độ thay đổi:** [D1] https://pubmed.ncbi.nlm.nih.gov/24864135/ · [D2] https://pmc.ncbi.nlm.nih.gov/articles/PMC7068252/ · [D3] https://pubmed.ncbi.nlm.nih.gov/26817506/ · [D4] https://pubmed.ncbi.nlm.nih.gov/34623696/

**Tâm lý:** [P1] https://pubmed.ncbi.nlm.nih.gov/39069082/ · [P2] https://pubmed.ncbi.nlm.nih.gov/37339756/

**Gemini:** [G1] https://aistudio.google.com/docs/structured-output · [G2] https://aistudio.google.com/docs/terms · [G3] https://aistudio.google.com/docs/pricing (xem 22/12/2026)

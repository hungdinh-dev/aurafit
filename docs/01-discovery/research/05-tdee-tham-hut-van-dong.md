# Nghiên cứu: TDEE, thâm hụt calo và calo vận động

> 12/2026 · phục vụ `PRG-05 · PRG-06` (Hôm nay v2), `HLT-03` (TDEE thích ứng), `HLT-07` (check-in tuần), `NUT-01` (mục tiêu). Bổ sung cho [01-dinh-duong-va-may-tinh.md](01-dinh-duong-va-may-tinh.md) mục 3.3–3.4, không lặp lại phần đã có ở đó.
> Cách tính calo từng buổi tập và "ngày bình thường" chi tiết hơn ở [06-calo-buoi-tap.md](06-calo-buoi-tap.md) (thay phần nền theo hệ số ở mục 3.1 cho người ghi tay).

## Tóm tắt

1. **Hình dung của PO là đúng.** App tính một mục tiêu nạp mỗi ngày = TDEE − thâm hụt theo tốc độ người dùng chọn. Chọn giảm nhanh hơn thì thâm hụt lớn hơn, nhưng luôn bị chặn bởi sàn an toàn. TDEE được hiệu chỉnh **mỗi tuần** từ cân nặng xu hướng và lượng ăn đã ghi, không đổi sau từng lần cân.
2. **TDEE là mức giữ cân, chưa phải thâm hụt.** Thâm hụt thật = nạp − tiêu hao. Ngày chưa ghi không có thâm hụt.
3. **Không nên cộng toàn bộ calo vận động vào mục tiêu ăn.** Đồng hồ đo calo vận động sai 27–93 % [R1]; cơ thể bù lại khoảng 28 % năng lượng vận động bằng cách giảm tiêu hao nền [R3]; người tập hay ăn bù [R5]. Cộng toàn bộ dễ làm hết thâm hụt mà không biết.
4. **Khuyến nghị: tách vận động sang một bên, mục tiêu ăn giữ ổn định.** TDEE thích ứng đã gồm mức vận động **thường lệ** của người dùng. Chỉ ngày vận động **lớn bất thường** mới được cộng **một nửa phần vượt**, tối đa 500 kcal.
5. **Công thức thâm hụt trên canvas Hôm nay v2 cần sửa.** `Nạp − (TDEE + vận động)` đang **cộng trùng** vận động, vì TDEE đã gồm vận động trung bình.

---

## 1. Trả lời câu hỏi của PO

### 1.1 "App đã lập plan kcal nạp theo ngày, chỉnh lại sau mỗi lần đo cân, và đã trừ sẵn nếu người dùng muốn giảm sâu, đúng không?"

Đúng, với một chỉnh nhỏ về nhịp điều chỉnh:

| Bước | App đang làm (code) | Ghi chú |
|---|---|---|
| BMR | Mifflin-St Jeor (`nutrition/energy.ts`) | Công thức dự đoán chính xác nhất cho người không béo phì nặng [S4 trong tài liệu 01] |
| TDEE ban đầu | BMR × hệ số vận động 1,2–1,9 | Chỉ là điểm xuất phát |
| Mục tiêu nạp | TDEE + chênh theo tốc độ: Nhẹ −0,25 kg/tuần ≈ −280 kcal · Vừa −0,5 ≈ −550 · Nhanh −0,75 ≈ −830 (`nutrition/targets.ts`) | **"Giảm sâu" = chọn tốc độ Nhanh**, thâm hụt đã trừ sẵn trong mục tiêu |
| Sàn an toàn | Không dưới max(BMR, 1.200 nữ / 1.500 nam) | Có |
| Hiệu chỉnh | **Chủ nhật hằng tuần**: TDEE quan sát = ăn TB − (đổi cân xu hướng × 7.700) / số ngày; mỗi tuần đổi tối đa ±150 kcal; cần ≥ 4 lần cân và ≥ 10 ngày có ghi trong 14 ngày (`health/adaptiveTdee.ts`) | Không chỉnh sau từng lần cân |

**Vì sao không chỉnh sau từng lần cân:** cân nặng một ngày dao động 1–2 kg do nước, muối, glycogen. Mỗi lần cân chỉ cập nhật **cân xu hướng** (trung bình trượt 10 % [S25 trong tài liệu 01]) và ngày về đích. Mục tiêu ăn đổi mỗi tuần một lần để người dùng không bị "giật".

### 1.2 "Phần vận động ước tính: cộng vào tổng hay tách sang bên Tập?"

| Phương án | Cách làm | Ai dùng | Ưu | Nhược |
|---|---|---|---|---|
| **A. Cộng toàn bộ** ("ăn lại calo tập") | Mục tiêu = BMR × 1,2 + calo tập đo được | MyFitnessPal, Apple Fitness | Dễ hiểu, thưởng ngay khi tập | Đồng hồ sai 27–93 % [R1][R2]; cơ thể bù ~28 % [R3]; dễ ăn hết thâm hụt; mục tiêu nhảy mỗi ngày |
| **B. Cố định** (không cộng) | Mục tiêu = TDEE thích ứng − thâm hụt; vận động tự hiện ra qua cân xu hướng | MacroFactor [R7][R8] | Không cộng trùng, không phụ thuộc thiết bị, ổn định | Ngày chạy 15 km vẫn cùng mục tiêu, dễ đói, cảm giác "tập không được gì" |
| **C. Lai** ✅ khuyến nghị | Như B, cộng **50 % phần vượt mức vận động thường lệ** vào ngày vận động lớn, tối đa 500 kcal | Đã đặc tả ở `nutrition.md` §1 mục 7; hàm `activityBonusKcal` có sẵn, chưa dùng | Ổn định ngày thường, có thưởng ngày đặc biệt, sai số thiết bị bị giảm một nửa, TDEE thích ứng sửa phần còn lại | Phức tạp hơn một chút; phải giải thích "vì sao chỉ cộng một phần" |

**Trả lời gọn:** tách vận động sang bên Tập để **hiển thị**, không cộng vào mục tiêu ăn hằng ngày. Ngày vận động lớn bất thường thì cộng một nửa phần vượt. Đây là phương án C.

---

## 2. Bằng chứng

| Chủ đề | Phát hiện | Áp dụng vào app | Nguồn |
|---|---|---|---|
| Độ chính xác đồng hồ | 7 thiết bị đeo cổ tay: nhịp tim khá chuẩn, calo sai trung vị 27–93 %, không thiết bị nào dưới 20 % | Không tin 100 % calo thiết bị; chỉ cộng một phần | [R1] |
| Độ chính xác đồng hồ (tổng quan) | Sai số đổi theo loại vận động; có nhịp tim thì tốt hơn chỉ gia tốc kế | Coi calo đi bộ / ngồi kém tin cậy hơn chạy | [R2] |
| Apple Watch | Chạy bộ: sai −7 % đến +53 %, nghiêng về đo cao | Chạy dài trên Apple Watch dễ bị cộng quá tay | [R9] |
| Bù năng lượng | 1.754 người: chỉ ~72 % năng lượng vận động thêm thực sự làm tăng tổng tiêu hao; ~28 % bị bù bằng giảm tiêu hao nền; bù nhiều hơn ở người nhiều mỡ | Lý do thứ hai để chỉ cộng một phần | [R3] |
| Tiêu hao bị giới hạn | 332 người, 5 quần thể: tổng tiêu hao tăng theo vận động ở mức thấp, chững lại ở mức cao (có tranh luận) | Người tập rất nhiều không nên được cộng tuyến tính | [R4] |
| Ăn bù khi tập | Giảm cân do tập thường ít hơn dự đoán; một phần do ăn thêm hoặc bớt vận động khác | Không "thưởng" toàn bộ calo tập bằng đồ ăn | [R5][R6] |
| Ghi thiếu | Nhóm "ăn kiêng mãi không giảm" ghi thiếu 47 % lượng ăn và khai thừa 51 % vận động | TDEE tính ngược từ ghi chép + cân tự hiệu chỉnh theo cách ghi của mỗi người | [R10] |
| Thích nghi trao đổi chất | Giảm vừa phải: ~−50 đến −100 kcal/ngày, phần lớn mất sau khi giữ cân; trường hợp cực đoan (Biggest Loser) lớn hơn nhiều | Không cần mô hình riêng; TDEE thích ứng tự bắt; ngày về đích lấy theo xu hướng thật | [R11][R12] |
| Quy tắc 7.700 kcal/kg | Đánh giá quá tốc độ giảm dài hạn | Chỉ dùng để đặt mục tiêu ban đầu | [S8 tài liệu 01] |
| Tốc độ giảm | 0,7 %/tuần giữ cơ và tăng sức mạnh tốt hơn 1,4 %/tuần trong ngắn hạn; sau 12 tháng không khác | Tốc độ theo % cân nặng, mặc định ~0,5 %/tuần, tối đa 1 % | [R13][S9 tài liệu 01] |
| Nghỉ ăn kiêng | 2 tuần thâm hụt xen 2 tuần giữ cân: giảm nhiều hơn (14,1 so với 9,1 kg) ở nam béo phì; nghiên cứu sau cho kết quả tương đương | Gợi ý tuỳ chọn "tuần giữ cân" sau 8–12 tuần, không bắt buộc | [R14] |
| Thực tiễn ngành | MacroFactor tính tiêu hao chỉ từ lượng ăn + cân xu hướng; số bước chỉ là tuỳ chọn bổ sung | Hướng B/C đã được kiểm chứng ngoài thị trường | [R7][R8] |

---

## 3. Mô hình đề xuất

### 3.1 Tiêu hao ước tính của một ngày

```text
E(d) = TDEE(d) + thưởng(d)

TDEE(d)  = tdee_kcal của dòng nutrition_targets có effective_from ≤ d mới nhất
           (đã gồm vận động thường lệ: ban đầu qua hệ số, sau đó qua hiệu chỉnh tuần)

nền(d)   = trước khi có TDEE thích ứng: (hệ số − 1,1) × BMR          // như activityBonusKcal hiện tại
           sau đó: trung bình active_kcal 28 ngày gần nhất của chính người dùng (bỏ ngày không có số liệu)
thưởng(d) = min(500, làm tròn 10( 0,5 × max(0, active_kcal(d) − nền(d)) ))
           thưởng < 50 kcal ⇒ 0   (không làm nhiễu ngày thường)
           không có số liệu vận động ⇒ 0
```

`active_kcal(d)` lấy từ `daily_summaries.active_kcal` (Apple Health / Health Connect) hoặc tổng kcal các buổi cardio, tập tạ đã ghi trong ngày, ưu tiên nguồn thiết bị nếu có cả hai để tránh cộng hai lần.

### 3.2 Mục tiêu nạp của một ngày

```text
mục_tiêu(d) = max(sàn, E(d) − thâm_hụt_kế_hoạch)
thâm_hụt_kế_hoạch = tốc độ (kg/tuần) × 7.700 / 7, có trần (mục 3.5)
```

Ngày thường thưởng = 0 nên mục tiêu không đổi. Ngày vận động lớn, mục tiêu tăng đúng bằng phần thưởng; thâm hụt kế hoạch giữ nguyên.

### 3.3 Thâm hụt của một ngày (thẻ Hôm nay)

```text
thâm_hụt(d) = nạp(d) − E(d)          // âm = thâm hụt, dương = thặng dư

nạp(d) = 0 (chưa ghi bữa nào)   ⇒ thâm_hụt = null, hiện "Chưa ghi", không vào trung bình
d = hôm nay                      ⇒ hiện "Tạm tính", không vào trung bình cho tới khi chốt ngày
```

Hiển thị gồm **3 dòng**:
- Số chính: thâm hụt (ví dụ −640 kcal).
- So với kế hoạch: "Kế hoạch −550 · vượt 90" hoặc "còn thiếu 120". Câu trả lời cho "hôm nay mình có đúng hướng không".
- Công thức: "Nạp 1.420 − tiêu hao 2.060" (thêm "+ thưởng vận động 300" khi có).

### 3.4 Thâm hụt tuần và đối chiếu với cân

```text
TB thâm hụt tuần = trung bình thâm_hụt(d) của các ngày đã ghi và đã chốt
Thâm hụt theo cân = (cân xu hướng cuối tuần − đầu tuần) × 7.700 / 7
```

Thống kê hiện cả hai: "Theo ghi chép −480 kcal/ngày · Theo cân −420 kcal/ngày". Chênh lớn kéo dài ⇒ check-in tuần giải thích: TDEE sẽ được chỉnh, hoặc nhắc ghi đủ bữa. Đây là điểm khác biệt so với app tham khảo.

### 3.5 Giới hạn an toàn (kiểm theo thứ tự)

1. Thâm hụt kế hoạch ≤ 25 % TDEE và ≤ 1.000 kcal/ngày. **Chưa có trong code.**
2. Tốc độ ≤ 1 % cân nặng/tuần. **Chưa có**: code vẫn dùng kg cố định.
3. Sàn max(BMR, 1.200 / 1.500). Đã có.
4. Bị sàn chặn ⇒ nói thật: "Tốc độ bạn chọn cần 1.050 kcal; app giữ 1.200, bạn về đích muộn khoảng X ngày."
5. Không khen thâm hụt vượt −1.000 kcal/ngày; nhiều ngày liền dưới sàn ⇒ nhắc nhẹ, không thưởng điểm (an toàn sức khoẻ, A27).

### 3.6 Ví dụ số (dữ liệu trên canvas)

TDEE 2.058, tốc độ Vừa (−550), nền vận động 250 kcal.

| Ngày | Vận động | Thưởng | Tiêu hao E | Mục tiêu | Đã nạp | Thâm hụt | So kế hoạch |
|---|---|---|---|---|---|---|---|
| Thường | 180 | 0 | 2.058 | 1.510 | 1.420 | **−638** | vượt 88 |
| Chạy 10 km | 850 | 300 | 2.358 | 1.810 | 1.900 | −458 | thiếu 92 |
| Chưa ghi | – | – | – | – | – | Chưa ghi | – |

Trên canvas hiện ghi −818 (đã cộng trùng 180 kcal vận động). Số đúng theo mô hình này là −638.

---

## 4. Hiện trạng code so với đề xuất

| Hạng mục | Code hiện tại | Cần làm |
|---|---|---|
| BMR Mifflin + hệ số | ✅ `energy.ts` | – |
| TDEE thích ứng tuần | ✅ `adaptiveTdee.ts` + `weekly-review` | Thêm hệ số làm mượt alpha 0,3–0,5 (tài liệu 01 mục 3.4) |
| Chưa ghi ≠ 0 kcal | ✅ trong hiệu chỉnh TDEE (`kcal_in = 0` coi là chưa ghi) | Dùng cùng quy ước ở thẻ thâm hụt, Thống kê. **Không cần thêm cột** |
| TDEE theo ngày | ✅ lịch sử `nutrition_targets.effective_from` | Đọc lịch sử thay vì thêm cột `tdee_kcal` vào `daily_summaries` |
| Thưởng vận động | ⚠️ hàm `activityBonusKcal` có, **chưa dùng ở đâu**; nền theo hệ số | Nền theo trung bình 28 ngày khi đã có TDEE thích ứng; dùng cho mục tiêu và thẻ thâm hụt |
| Trần thâm hụt 25 % / 1.000 | ❌ | Thêm vào `computeTargets` |
| Tốc độ theo % cân | ❌ (kg cố định, D-013) | Cần PO chốt đổi D-013 |
| Giải thích vì sao đổi mục tiêu | ❌ | `HLT-07` |
| Thâm hụt theo ghi chép vs theo cân | ❌ | Thống kê (PRG-06) |
| Gợi ý tuần giữ cân | ❌ | Tuỳ chọn, sau Beta |

## 5. Kế hoạch triển khai

| Bước | Nội dung | Phụ thuộc | Ước lượng |
|---|---|---|---|
| B1 | `@aurafit/core`: `expenditureForDay`, `deficitForDay`, `activityBaseline` (TB 28 ngày) + test | – | nhỏ |
| B2 | `computeTargets`: trần thâm hụt 25 % / 1.000; (nếu PO đồng ý) tốc độ theo % cân | PO chốt D-013 mới | nhỏ |
| B3 | Hook `useDayEnergy(day)`: TDEE theo ngày từ lịch sử mục tiêu + active_kcal + thưởng; cài đặt "Thưởng ngày vận động lớn" bật / tắt | B1 | vừa |
| B4 | Giao diện: thẻ thâm hụt 3 dòng; dòng **Vận động** riêng ("Đốt ~420 kcal · đã tính trong TDEE" hoặc "+300 kcal thưởng"); Thống kê có đường "theo cân" | B3, duyệt canvas | vừa |
| B5 | Check-in tuần có giải thích (`HLT-07`): TDEE trước → sau, ăn TB, đổi cân, vì sao | B1 | vừa |
| B6 | Gợi ý tuần giữ cân sau 8–12 tuần thâm hụt (tuỳ chọn) | B5 | nhỏ, sau Beta |

## 6. Cần PO chốt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Vận động: A cộng toàn bộ · B cố định · C lai? | **C**, bật mặc định (ngày thường thưởng = 0 nên không khác B) |
| 2 | Tỉ lệ thưởng và trần | 50 %, tối đa 500 kcal/ngày |
| 3 | Đổi tốc độ từ kg cố định sang % cân (0,25 / 0,5 / 0,75–1 %)? | Có; giữ nhãn Nhẹ / Vừa / Nhanh |
| 4 | Thêm trần thâm hụt 25 % TDEE / 1.000 kcal? | Có |
| 5 | Thẻ thâm hụt hiện cả "so với kế hoạch"? | Có |

## Nguồn

Nguồn đánh số `S…` nằm ở [01-dinh-duong-va-may-tinh.md](01-dinh-duong-va-may-tinh.md).

- [R1] Shcherbina A, et al. Accuracy in wrist-worn, sensor-based measurements of heart rate and energy expenditure. J Pers Med 2017;7(2):3: https://pubmed.ncbi.nlm.nih.gov/28538708/
- [R2] O'Driscoll R, et al. How well do activity monitors estimate energy expenditure? A systematic review and meta-analysis. Br J Sports Med 2020;54(6):332–340: https://pubmed.ncbi.nlm.nih.gov/30194221/
- [R3] Careau V, et al. Energy compensation and adiposity in humans. Curr Biol 2021;31(20):4659–4666: https://par.nsf.gov/servlets/purl/10292583
- [R4] Pontzer H, et al. Constrained total energy expenditure and metabolic adaptation to physical activity in adult humans. Curr Biol 2016;26(3):410–417: https://pmc.ncbi.nlm.nih.gov/articles/PMC4803033
- [R5] Thomas DM, et al. Why do individuals not lose more weight from an exercise intervention at a defined dose? Obes Rev 2012;13(10):835–847: https://www.pubmed.gov/22681398/
- [R6] Melanson EL, et al. Resistance to exercise-induced weight loss: compensatory behavioral adaptations. Med Sci Sports Exerc 2013: https://pubmed.ncbi.nlm.nih.gov/23470300/
- [R7] MacroFactor – Cách hiểu tiêu hao năng lượng (tính từ lượng ăn và cân xu hướng): https://help.macrofactorapp.com/FAQ/interpet_energy_expenditure
- [R8] MacroFactor – Expenditure modifiers (cập nhật theo số bước, tuỳ chọn): https://macrofactor.com/expenditure-modifiers/ · Hạn chế của thiết bị đeo: https://macrofactor.com/wearables/
- [R9] Validity of three smartwatches in estimating energy expenditure during outdoor walking and running (Apple Watch 6): https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9549133/
- [R10] Lichtman SW, et al. Discrepancy between self-reported and actual caloric intake and exercise in obese subjects. N Engl J Med 1992;327:1893–1898: https://pubmed.ncbi.nlm.nih.gov/1454084/
- [R11] Martins C, et al. Metabolic adaptation is an illusion, only present when participants are in negative energy balance. Am J Clin Nutr 2020;112(5):1212–1218 (có thư phản biện cùng tạp chí, 112(6):1653): https://pubmed.ncbi.nlm.nih.gov/32844188/
- [R12] Nunes CL, et al. Does adaptive thermogenesis occur after weight loss in adults? A systematic review. Br J Nutr 2021: https://eprints.whiterose.ac.uk/172561/
- [R13] Garthe I, et al. Effect of two different weight-loss rates on body composition and strength and power-related performance in elite athletes. IJSNEM 2011: https://www.pubmed.gov/21896944/
- [R14] Byrne NM, et al. Intermittent energy restriction improves weight loss efficiency in obese men: the MATADOR study. Int J Obes 2018;42(2):129–138: https://pmc.ncbi.nlm.nih.gov/articles/PMC5803575

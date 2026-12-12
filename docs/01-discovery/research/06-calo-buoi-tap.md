# Nghiên cứu: Tính lại calo đốt khi tập và phần ăn thêm ngày tập nhiều

> Ngày: 2026-12-12 · Người viết: Claude Code · Trạng thái: đề xuất, chờ PO duyệt
> Tiếp nối [05-tdee-tham-hut-van-dong.md](05-tdee-tham-hut-van-dong.md) (hướng C). Thiết kế: canvas AuraFit UI Preview, trang "Calo vận động v2" (C1–C3). Hồ sơ: [HLT-08](../../05-tracking/features/HLT-08-calo-van-dong.md).

## Tóm tắt

1. **Calo buổi tập phải là calo "ròng"**: trừ phần cơ thể vẫn đốt nếu ngồi yên trong thời gian đó. App hiện ghi tổng (MET × kg × giờ), nên chạy 10 km hiện 779 kcal thay vì 709. Phần nghỉ lấy theo BMR của chính người dùng (BMR ÷ 24 × giờ), không theo 1 kcal/kg/giờ, vì mức đó cao hơn thực tế khoảng 20 % [B3].
2. **Thứ tự nguồn cho một buổi**: số từ đồng hồ (calo vận động) → tốc độ (ACSM cho chạy, đi bộ; bảng 2024 cho đạp xe) → nhịp tim dự trữ → bảng MET 2024. Tập tạ chỉ dùng bảng MET (3,5 hoặc 5,0).
3. **Mục tiêu ngày thường không đổi.** Ngày vận động nhiều hơn "ngày bình thường của chính bạn", app cộng 50 % phần vượt, tối thiểu 50, tối đa 500 kcal, dồn vào carb. "Bình thường" so cùng nguồn: đồng hồ với đồng hồ, ghi tay với ghi tay.
4. **Thâm hụt trong ngày = nạp − (TDEE + phần cộng).** Ăn đúng mục tiêu mới thì thâm hụt vẫn đúng kế hoạch.
5. Với PO (74 kg, Cấp tốc 1.790 kcal): chạy 10 km ăn thêm 300, đạp 20 km thêm 190, đạp 60 km thêm 500 (trần), tạ 60 phút không thêm.

---

## 1. Vấn đề của cách tính hiện tại

| # | Hiện tại | Hệ quả |
|---|---|---|
| 1 | `estimateCardioKcal` = MET × kg × giờ (tổng) | Cộng lại phần BMR đã nằm trong TDEE. Chạy 1 giờ thừa ~70 kcal, đạp 3 giờ thừa ~210 kcal |
| 2 | Mức nghỉ ngầm định 1 MET = 1 kcal/kg/giờ | Cao hơn mức nghỉ thật 10–30 % [B3], sai nhiều hơn ở người nặng cân |
| 3 | Buổi tập tạ không có calo | Ngày tạ không được tính, khó so "ngày bình thường" |
| 4 | Số nhập tay (`kcal`) dùng nguyên | Máy chạy ở phòng tập thường hiện tổng calo; đồng hồ hiện calo vận động. Hai loại bị trộn |
| 5 | `activityBonusKcal` (50 %, trần 500) có nhưng **chưa dùng ở đâu**; nền = (hệ số − 1,1) × BMR | Nền này là vận động cả ngày (gồm bước chân), không so được với tổng buổi tập ghi tay. Người không đeo đồng hồ gần như không bao giờ được cộng (moderate: nền 756 kcal) |
| 6 | Canvas Hôm nay v2 bản trước: thâm hụt = nạp − (TDEE + vận động) | Cộng trùng vận động thường ngày. Đã sửa trên canvas 12/12 (−818 → −638) |

## 2. Ước tính một buổi tập

### 2.1 Thứ tự nguồn

| Ưu tiên | Khi nào | Cách tính | Sai số ước lượng |
|---|---|---|---|
| 1 Thiết bị | Có số calo từ Apple Health / Health Connect hoặc người dùng nhập | "Calo vận động" (active) dùng nguyên [B7]. "Tổng calo" (máy chạy, một số app) ⇒ trừ phần nghỉ | ±30 % trở lên [B8] |
| 2 Tốc độ | Chạy 6,5–25 km/h, đi bộ 3–7,5 km/h có quãng đường | ACSM: VO₂ = 0,2 × v + 3,5 (chạy), 0,1 × v + 3,5 (đi bộ), v tính m/phút; MET = VO₂ ÷ 3,5 [B2] | ±10 % trên đường bằng |
| 2 Tốc độ | Đạp xe có quãng đường | Bảng 2024: < 16 km/h 4,0 · 16–19,3 6,8 · 19,3–22,5 8,0 · 22,5–25,7 10,0 · 25,7–30,6 12,0 · trên 15,8 MET [B1] | Gió, dốc, đi nhóm làm lệch |
| 3 Nhịp tim | Có nhịp tim trung bình và nhịp nghỉ, môn cardio, nhịp ≥ nhịp nghỉ + 20 | % nhịp tim dự trữ ≈ % VO₂ dự trữ [B4]; VO₂max ≈ 15,3 × nhịp tối đa ÷ nhịp nghỉ [B5]; nhịp tối đa = 208 − 0,7 × tuổi [B6] | ±20 % |
| 4 Bảng MET 2024 | Còn lại | Tạ 3,5 (02054, nhiều bài 8–15 lần) hoặc 5,0 (02052, squat / deadlift nặng); bơi thong thả 6,0; chạy 9,8; đi bộ 3,5; đạp xe chung 7,5 [B1] | ±25 %; tạ khó đo nhất [B10] |

Chạy, đi bộ: tốc độ đứng trước nhịp tim (phương trình ACSM khá sát). Đạp xe, bơi: nhịp tim đứng trước tốc độ (bảng tốc độ thô, phụ thuộc gió, dốc). Tập tạ: không dùng nhịp tim vì nhịp tăng không tương ứng với oxy dùng.

### 2.2 Công thức

```text
tổng(buổi)  = MET × cân nặng (kg) × giờ                    // hoặc số thiết bị
nghỉ(buổi)  = BMR ÷ 24 × giờ                                // BMR Mifflin của chính người dùng
ròng(buổi)  = max(0, tổng − nghỉ)                           // "calo vận động" hiện cho người dùng
khoảng      = ròng × (1 ± sai số theo nguồn), làm tròn 10
```

## 3. Calo vận động của một ngày

```text
Có số "calo vận động cả ngày" từ thiết bị (daily_summaries.active_kcal):
    A(d) = active_kcal(d)   (đã gồm bước chân và buổi tập)
    + buổi ghi tay mà thiết bị không ghi buổi nào trùng giờ
Không có thiết bị:
    A(d) = Σ ròng(buổi) các buổi ghi trong ngày (cardio + tạ + thể thao)
```

## 4. Ngày bình thường và phần ăn thêm

```text
bình_thường = trung bình A của 28 ngày gần nhất, cùng nguồn            (khi đã có ≥ 14 ngày số liệu)
            trước đó: có thiết bị ⇒ (hệ số − 1,1) × BMR
                      ghi tay     ⇒ Σ ròng các buổi trong lịch tập khảo sát ÷ 7

vượt        = max(0, A(d) − bình_thường)
cộng(d)     = làm tròn 10 (50 % × vượt); < 50 ⇒ 0; > 500 ⇒ 500; người dùng tắt được
mục_tiêu(d) = mục tiêu kế hoạch + cộng(d)          carb(d) = carb + cộng(d) ÷ 4
E(d)        = TDEE(d) + cộng(d)                    thâm_hụt(d) = nạp(d) − E(d)
```

Vì sao 50 %: đồng hồ ước cao, sai 27–93 % [B8]; vận động thêm thì cơ thể bù khoảng 28 % ở chỗ khác [B9]; ăn bù hết dễ xoá thâm hụt. Vì sao trần 500: ngày đạp 60 km vẫn không thành ngày ăn tự do. Sau khi TDEE thích ứng chạy (HLT-03), trung bình vận động đã nằm trong TDEE đo được nên "bình thường" dùng trung bình 28 ngày là khớp.

## 5. Ví dụ số (PO: nam 28 tuổi, 172 cm, 74 kg, vận động vừa, Cấp tốc)

BMR 1.680 · TDEE 2.604 · mục tiêu 1.790 · thâm hụt kế hoạch 814 · phần nghỉ 70 kcal/giờ. Lịch khảo sát: tạ 4 buổi × 60 phút ⇒ bình thường 110 kcal/ngày (ghi tay). Có đồng hồ: bình thường 650 (ví dụ).

| Ngày | Cách tính | Tổng | Ròng | Cộng (ghi tay) | Mục tiêu | Đồng hồ ghi cả ngày (ví dụ) | Cộng (đồng hồ) |
|---|---|---|---|---|---|---|---|
| Nghỉ | – | – | 0 | 0 | 1.790 | 520 | 0 |
| Tạ 60 phút | Bảng 3,5 MET | 259 | 189 | 0 (vượt 79 ⇒ 40 < 50) | 1.790 | 700 | 0 |
| Chạy 10 km / 60 phút | ACSM, 10,5 MET | 779 | **709** | **+300** | 2.090 | 1.330 | +340 |
| Đạp 20 km / 67 phút | Bảng 2024, 6,8 MET | 562 | 484 | +190 | 1.980 | 1.120 | +240 |
| Đạp 60 km / 3 giờ | Bảng 2024, 8,0 MET | 1.776 | 1.566 | +500 (trần) | 2.290 | 2.050 | +500 |

So sánh ngày chạy 10 km:

| Cách | Ăn | Thâm hụt thật (E = 2.904) |
|---|---|---|
| App hiện tại (không cộng) | 1.790 | −1.114, sâu hơn kế hoạch 300 |
| Cộng hết số buổi tập (779) | 2.569 | −335, mất 60 % thâm hụt |
| **Đề xuất** | **2.090** | **−814, đúng kế hoạch** |

## 6. Hiện trạng code so với đề xuất

| Hạng mục | Code | Cần làm |
|---|---|---|
| MET theo tốc độ (ACSM, bảng đạp xe) | ✅ `health/cardio.ts` `estimateMet` (số đạp xe khớp bảng 2024) | Giữ |
| Calo buổi cardio | ⚠️ `estimateCardioKcal` trả tổng | Thêm `netKcal = tổng − BMR/24 × giờ`; hiện số ròng |
| Nhịp tim | ⚠️ có `avg_hr`, nhịp tối đa Tanaka, nhịp nghỉ | Thêm ước tính theo nhịp tim dự trữ |
| Tập tạ | ❌ không có calo | Ước theo thời lượng buổi (`started_at`, `ended_at`) × 3,5 / 5,0 MET |
| Số nhập tay | ⚠️ dùng nguyên | Thêm loại "calo vận động / tổng calo" |
| Chống trùng thiết bị và ghi tay | ⚠️ `pickSource` cho mẫu sức khoẻ | Bỏ buổi ghi tay trùng giờ buổi thiết bị |
| Phần cộng ngày tập nhiều | ⚠️ `activityBonusKcal` chưa dùng, nền theo hệ số | Nền theo nguồn (mục 4), dùng cho mục tiêu, macro, thẻ thâm hụt |
| Cài đặt bật / tắt | ❌ | Hồ sơ → Dinh dưỡng |

## 7. Kế hoạch triển khai

| Bước | Nội dung | Phụ thuộc |
|---|---|---|
| E1 | `@aurafit/core`: `sessionEnergy()` (nguồn, tổng, nghỉ, ròng, khoảng), `hrReserveMet()`, MET tạ, test theo bảng mục 5 | – |
| E2 | `dayActive()` gộp thiết bị + ghi tay, chống trùng; `usualActive()` 28 ngày / lịch khảo sát; sửa `activityBonusKcal` nhận `usual` | E1 |
| E3 | Mục tiêu ngày: `targetForDay()` = kế hoạch + cộng; carb + cộng ÷ 4; dùng ở Hôm nay, Nhật ký, thẻ thâm hụt, Thống kê | E2, PRG-06 |
| E4 | Giao diện: màn ghi buổi tập (C2), thẻ Hôm nay (C3), trang Cách tính (C1), cài đặt bật / tắt | E3, PO duyệt |
| E5 | Ghi `D-xxx`: calo ròng, thứ tự nguồn, 50 % / 500 / 50 | PO duyệt |

## 8. Cần PO chốt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Hướng C (50 % phần vượt, 50–500 kcal) bật mặc định? | Có |
| 2 | Tập buổi tối sau bữa cuối: phần cộng chuyển sang sáng hôm sau? | Không ở bản đầu; chỉ ghi chú |
| 3 | Cấp tốc có dùng cùng 50 % không? | Có: giữ sức cho buổi tập, thâm hụt kế hoạch không đổi |
| 4 | Hiện khoảng sai số (640–780) trên màn ghi buổi tập? | Có, chữ nhỏ |

## Nguồn

- [B1] Herrmann SD, et al. 2024 Adult Compendium of Physical Activities: a third update of the energy costs of human activities. J Sport Health Sci 2024;13(1):6–12: https://pubmed.ncbi.nlm.nih.gov/38242596/ · bảng: https://pacompendium.com/
- [B2] American College of Sports Medicine. ACSM's Guidelines for Exercise Testing and Prescription, phương trình chuyển hoá đi bộ, chạy: https://www.acsm.org/education-resources/books/guidelines-exercise-testing-prescription
- [B3] Byrne NM, et al. Metabolic equivalent: one size does not fit all. J Appl Physiol 2005;99(3):1112–9: https://pubmed.ncbi.nlm.nih.gov/15831804/
- [B4] Swain DP, Leutholtz BC. Heart rate reserve is equivalent to %VO₂ reserve, not to %VO₂max. Med Sci Sports Exerc 1997;29(3):410–4: https://doi.org/10.1097/00005768-199703000-00018
- [B5] Uth N, et al. Estimation of VO₂max from the ratio between HRmax and HRrest – the heart rate ratio method. Eur J Appl Physiol 2004;91:111–5: https://doi.org/10.1007/s00421-003-0988-y
- [B6] Tanaka H, Monahan KD, Seals DR. Age-predicted maximal heart rate revisited. J Am Coll Cardiol 2001;37(1):153–6: https://pubmed.ncbi.nlm.nih.gov/11153730/
- [B7] Apple Developer. HKQuantityTypeIdentifier.activeEnergyBurned (không gồm năng lượng nghỉ): https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/activeenergyburned
- [B8] Shcherbina A, et al. Accuracy in wrist-worn, sensor-based measurements of heart rate and energy expenditure. J Pers Med 2017;7(2):3: https://pubmed.ncbi.nlm.nih.gov/28538708/
- [B9] Careau V, et al. Energy compensation and adiposity in humans. Curr Biol 2021;31(20):4659–66: https://doi.org/10.1016/j.cub.2021.08.016
- [B10] Methods to assess energy expenditure of resistance exercise: a systematic scoping review. Sports Med 2024: https://link.springer.com/article/10.1007/s40279-024-02047-8

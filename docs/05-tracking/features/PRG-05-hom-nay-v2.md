# PRG-05 · PRG-06 · Hôm nay v2: xem ngày trước, bộ lọc ngày, thâm hụt calo

| | |
|---|---|
| **Mã** | `PRG-05` Xem ngày trước & bộ lọc ngày · `PRG-06` Thâm hụt calo (thẻ Hôm nay + biểu đồ). Mã mới 💡, thêm vào `FEATURES.md` khi duyệt |
| **Giai đoạn** | 8 Đã phát hành (web, 12/12/2026); chờ PO thử và trả lời câu hỏi mở |
| **Trạng thái** | 🔨 Còn việc mở (xem To-do) |
| **Ưu tiên** | Must |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Mốc** | Beta mở rộng (đề xuất) |
| **Chức năng liên quan** | `PRG-01` Màn Hôm nay · `PRG-02` Biểu đồ ngày / tuần / tháng / năm · `NUT-01` Mục tiêu từ TDEE · `NUT-08` Nhật ký ngày · `NUT-11` Ngân sách tuần · `HLT-03` Chỉnh TDEE · `HLT-06` Tổng hợp theo ngày |
| **Thiết kế** | Canvas AuraFit UI Preview, trang "Hôm nay v2": [H1 TodayV2](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TodayV2) · [H2 đang xem hôm kia](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TodayV2Past) · [H3 ngày chưa ghi](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TodayV2Unlogged) · [H4 chọn ngày](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-DatePickerV2) · [H5 thống kê](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-StatsV2) |
| **Nhánh / PR** | Làm trên `claude/icon-ui-redesign-30d179`, đẩy thẳng lên `main` và `dev` ngày 12/12/2026 (không có PR) |
| **Cập nhật lần cuối** | 2026-12-12 |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh và vấn đề
- Màn Hôm nay chỉ hiện **ngày hiện tại**. Muốn xem hôm qua, hôm kia phải vào Nhật ký; không so được với các ngày trước ngay trên màn chính.
- **Không có số thâm hụt calo**, trong khi người dùng giảm / giữ cân quan tâm nhất tới "hôm nay mình thâm hụt bao nhiêu, tuần này ra sao".
- App tham khảo (ảnh chụp 12/12/2026) có dải 7 ngày, Ngày / Tuần và biểu đồ thâm hụt, nhưng có lỗi nghiệp vụ: **ngày chưa ghi bị tính là thâm hụt −2.609 kcal**, làm biểu đồ sai và gây hiểu nhầm.

### 1.2 Mục tiêu và cách đo
| Mục tiêu | Chỉ số | Hiện tại | Đích |
|---|---|---|---|
| Người dùng xem lại ngày trước từ Hôm nay | % phiên có chạm dải ngày | 0 (chưa có) | ≥ 30% người dùng tuần |
| Ghi bù ngày bị quên | Số bữa ghi cho ngày đã qua / tuần | Chưa đo | Tăng 20% sau 4 tuần |
| Hiểu thâm hụt | % người mở Thống kê từ thẻ thâm hụt | 0 | ≥ 15% |
| Biểu đồ đúng | Ngày chưa ghi bị tính vào trung bình | – | 0 |

### 1.3 Câu chuyện người dùng
| ID | Là … | Tôi muốn … | Để … |
|---|---|---|---|
| US-1 | người đang giảm cân | xem hôm qua, hôm kia ngay trên Hôm nay | so sánh và nhớ mình đã ăn gì |
| US-2 | người hay quên ghi | thấy ngày nào chưa ghi và ghi bù | số liệu tuần không bị lệch |
| US-3 | người theo dõi calo | thấy thâm hụt hôm nay và 7 ngày | biết mình có đúng hướng không |
| US-4 | người thích số liệu | lọc Ngày / Tuần / Tháng / Năm hoặc chọn khoảng ngày | xem xu hướng dài hơn |
| US-5 | người mới | hiểu thâm hụt tính thế nào | tin con số app đưa ra |

### 1.4 Phạm vi
- **Trong phạm vi:** dải 7 ngày trên Hôm nay; trạng thái "đang xem ngày khác"; trạng thái ngày chưa ghi + ghi bù; Ngày / Tuần trên thẻ calo (Tuần = ngân sách tuần); thẻ thâm hụt 7 ngày; bảng chọn ngày (lọc nhanh + lịch tháng + khoảng ngày); màn Thống kê có bộ lọc Ngày / Tuần / Tháng / Năm, ô tóm tắt, biểu đồ calo nạp, biểu đồ thâm hụt, tỉ lệ macro.
- **Ngoài phạm vi (lần này):** quảng cáo / Premium khoá số liệu (khác app tham khảo); vi chất (vitamin, khoáng); xuất báo cáo PDF; so sánh với bạn bè.

### 1.5 Yêu cầu chức năng
| ID | Yêu cầu | Ưu tiên | Câu chuyện |
|---|---|---|---|
| FR-1 | Dải 7 ngày dưới tiêu đề: thứ + ngày, ngày chọn là vòng mint, hôm nay chữ mint, chấm dưới số (mint = đã ghi, xám = chưa ghi), ngày tương lai mờ và không bấm được | Must | US-1 |
| FR-2 | Mũi tên / vuốt để sang tuần trước; không đi quá tuần hiện tại | Must | US-1 |
| FR-3 | Tiêu đề đổi theo ngày chọn: Hôm nay · Hôm qua · Hôm kia · Thứ …; dòng nhỏ phía trên là ngày đầy đủ | Must | US-1 |
| FR-4 | Khi xem ngày khác hôm nay: thanh "Đang xem T5, 10/12. Vẫn ghi và sửa được." + nút "Về hôm nay" | Must | US-1 |
| FR-5 | Mọi thẻ (điểm, calo, macro, thâm hụt, nước, ngủ, tập, nhiệm vụ) hiện số của ngày đang chọn | Must | US-1 |
| FR-6 | Ngày chưa ghi: thẻ calo thay bằng "Ngày này chưa ghi bữa nào" + nút "Ghi bù bữa ăn" (mở Thêm món với ngày đó) | Must | US-2 |
| FR-7 | Thẻ calo có Ngày / Tuần. Ngày: vòng Đã nạp + Mục tiêu, Vận động, Còn lại (hoặc Vượt, màu cam) + 4 macro. Tuần: ngân sách tuần đã dùng / tổng, 7 đoạn theo ngày, TB mỗi ngày đã ghi, số ngày trong mục tiêu, còn cho tuần | Must | US-3 |
| FR-8 | Thẻ "Thâm hụt calo": số của ngày chọn, nhãn (tạm tính / đạt mục tiêu / thâm hụt nhẹ / thặng dư), công thức, biểu đồ 7 cột quanh trục 0, đường mục tiêu −500, ngày chọn có viền | Must | US-3, US-5 |
| FR-9 | Biểu tượng lịch trên đầu Hôm nay mở bảng chọn ngày: lọc nhanh (Hôm nay, Hôm qua, Hôm kia, 7 ngày qua, 30 ngày qua, Tháng này, Tùy chọn), lịch tháng có chấm đã ghi / chưa ghi, chọn một ngày hoặc khoảng ngày | Must | US-4 |
| FR-10 | Một ngày ⇒ mở Hôm nay ở ngày đó. Khoảng ngày ⇒ mở Thống kê với khoảng đó | Must | US-4 |
| FR-11 | Thống kê: bộ lọc Ngày / Tuần / Tháng / Năm, mũi tên kỳ trước / sau, chạm tên kỳ để mở bảng chọn ngày | Must | US-4 |
| FR-12 | Thống kê có 4 ô tóm tắt (TB nạp, TB thâm hụt, ngày trong mục tiêu, ngày chưa ghi), biểu đồ calo nạp so với mục tiêu, biểu đồ thâm hụt, tỉ lệ macro so với mục tiêu | Must | US-4 |
| FR-13 | Chế độ Ngày ở Thống kê: calo theo bữa (Sáng, Trưa, Tối, Phụ) và thanh Đã nạp so với Tiêu hao | Should | US-5 |
| FR-14 | Biểu tượng biểu đồ trên đầu Hôm nay mở Thống kê ở tuần hiện tại | Must | US-4 |

### 1.6 Quy tắc nghiệp vụ
| ID | Quy tắc |
|---|---|
| BR-1 | **Thâm hụt = calo nạp − tiêu hao ước tính E**, với **E = TDEE thích ứng + thưởng vận động**. Âm = thâm hụt (mint), dương = thặng dư (cam). Không cộng toàn bộ calo vận động: TDEE đã gồm vận động thường lệ ([nghiên cứu](../../01-discovery/research/05-tdee-tham-hut-van-dong.md) mục 3). |
| BR-1a | **Thưởng vận động** = 50 % phần active kcal vượt mức nền, làm tròn 10, tối đa 500, dưới 50 ⇒ 0. Nền = (hệ số − 1,1) × BMR khi chưa có TDEE thích ứng, sau đó là TB active kcal 28 ngày của người dùng. Người dùng tắt được. Mục tiêu nạp ngày đó tăng bằng phần thưởng. |
| BR-1b | Thẻ thâm hụt hiện thêm **so với kế hoạch** (thâm hụt − thâm hụt kế hoạch): "vượt X" hoặc "thiếu X". |
| BR-2 | Dùng **TDEE của chính ngày đó** (dòng `nutrition_targets` có `effective_from` ≤ ngày, mới nhất), không dùng mục tiêu kcal (`kcal_target` đã trừ sẵn thâm hụt kế hoạch). |
| BR-3 | **Ngày chưa ghi bữa nào không có thâm hụt** và không vào trung bình. Hiện "chưa ghi". |
| BR-4 | **Hôm nay luôn là "tạm tính"** (cột mờ), không vào trung bình tuần / tháng cho tới khi chốt ngày lúc 03:00 (theo `COA-01`). |
| BR-5 | Đường mục tiêu trên biểu đồ = thâm hụt kế hoạch theo tốc độ người dùng chọn (Vừa ≈ −550 kcal/ngày), sau khi áp trần 25 % TDEE / 1.000 kcal và sàn an toàn. Giữ cân ⇒ đường ở 0. |
| BR-5a | Thống kê tuần trở lên hiện thêm **thâm hụt theo cân** = đổi cân xu hướng × 7.700 / số ngày, cạnh thâm hụt theo ghi chép. |
| BR-6 | Ngày tự do (`is_free_day`) vẫn hiện thâm hụt nhưng có nhãn "Ngày tự do" và tính vào ngân sách tuần như `NUT-09`. |
| BR-7 | Không cho chọn ngày tương lai. Không lùi quá ngày tạo tài khoản. |
| BR-8 | Năm: mỗi cột là TB mỗi ngày đã ghi trong tháng; tháng không có ngày nào ghi ⇒ "chưa có dữ liệu". |
| BR-9 | Luôn kèm câu "Chỉ để tham khảo, cân nặng xu hướng mới là thước đo chính" (an toàn sức khoẻ, `A27`). |

### 1.7 Yêu cầu phi chức năng
- Đổi ngày trên dải ≤ 300 ms khi đã có cache; dữ liệu 7 ngày gần nhất tải sẵn cùng lúc.
- Màu không phải nơi duy nhất mang nghĩa: cột có nhãn, chấm có chú thích, ngày chọn có viền.
- Vùng chạm ≥ 44 px; dải ngày đọc được bằng VoiceOver ("Thứ Sáu 11/12, chưa ghi").
- Chạy được sáng / tối, vi / en, web 375 px trở lên.

### 1.8 Giả định và phụ thuộc
- `useDayNutrition(day)` đã nhận ngày bất kỳ ⇒ thẻ calo đổi ngày không cần API mới.
- TDEE theo ngày lấy từ lịch sử `nutrition_targets`; ngày chưa ghi = `kcal_in = 0` (quy ước đã dùng trong `adaptiveTdee`). Không cần đổi schema.
- Mô hình tính và nguồn khoa học: [05-tdee-tham-hut-van-dong.md](../../01-discovery/research/05-tdee-tham-hut-van-dong.md).
- Dùng bộ icon nét của [UI-01](UI-01-icon-sach.md).

## 2. As-is – Hiện trạng
- `apps/mobile/app/(tabs)/today.tsx`: chỉ ngày hiện tại (`today`), tiêu đề cố định "Hôm nay", không có dải ngày, không có nút lịch / thống kê ở đầu trang.
- Thẻ calo `NutritionCard` (`src/features/nutrition/components/NutritionCard.tsx`): vòng + macro của hôm nay, không có Ngày / Tuần.
- Không có số hay biểu đồ thâm hụt ở bất kỳ màn nào.
- `app/progress/index.tsx` + `src/features/progress/api.ts` (`useSeries(range, metric)`) đọc `daily_summaries` cho biểu đồ tiến độ; chưa có chỉ số thâm hụt.
- `daily_summaries` có `kcal_in` (0 khi chưa ghi), `kcal_target`, `active_kcal`. TDEE theo ngày nằm ở lịch sử `nutrition_targets`.
- `packages/core/src/nutrition/energy.ts` có sẵn `activityBonusKcal` (thưởng 50 % vận động vượt mức) nhưng **chưa dùng ở đâu**; `computeTargets` chưa có trần thâm hụt 25 % TDEE.
- Ngân sách tuần (`NUT-11`) đã đặc tả, chưa có giao diện ở Hôm nay.

## 3. To-be – Sau khi làm
| Hạng mục | As-is | To-be |
|---|---|---|
| Ngày đang xem | Chỉ hôm nay | Bất kỳ ngày đã qua (dải 7 ngày + bảng chọn ngày) |
| Đầu trang | Tiêu đề + nút streak / khiên | Ngày + tiêu đề động, icon Thống kê, Lịch, Thông báo; streak / khiên chuyển xuống cạnh điểm ngày |
| Thẻ calo | Vòng + macro hôm nay | Ngày / Tuần; Tuần là ngân sách tuần |
| Thâm hụt | Không có | Thẻ 7 ngày trên Hôm nay + biểu đồ ở Thống kê |
| Ngày chưa ghi | Hiện 0 | Hiện "chưa ghi", có nút ghi bù, không tính trung bình |
| Thống kê | Biểu đồ tiến độ | Bộ lọc Ngày / Tuần / Tháng / Năm + khoảng ngày tùy chọn |

## 4. Workflow – Luồng người dùng

```mermaid
flowchart TD
  T[Hôm nay] -->|chạm ngày trên dải| D[Hôm nay ở ngày đó]
  D -->|Về hôm nay| T
  D -->|ngày chưa ghi| G[Ghi bù bữa ăn] --> D
  T -->|icon Lịch| P[Bảng chọn ngày]
  P -->|một ngày| D
  P -->|khoảng ngày| S[Thống kê theo khoảng]
  T -->|icon Thống kê hoặc Chi tiết ở thẻ thâm hụt| S2[Thống kê tuần này]
  S2 -->|đổi Ngày / Tuần / Tháng / Năm| S2
  S2 -->|chạm tên kỳ| P
```

## 5. Thiết kế giao diện
| Artboard | Nội dung | Trạng thái duyệt |
|---|---|---|
| H1 TodayV2 | Dải ngày, Ngày / Tuần, thẻ thâm hụt; bấm Play để đổi ngày | Chờ duyệt |
| H2 TodayV2Past | Đang xem hôm kia, thanh "Về hôm nay" | Chờ duyệt |
| H3 TodayV2Unlogged | Ngày chưa ghi, nút Ghi bù | Chờ duyệt |
| H4 DatePickerV2 | Lọc nhanh, lịch tháng, khoảng ngày | Chờ duyệt |
| H5 StatsV2 | Bộ lọc 4 kỳ, ô tóm tắt, 2 biểu đồ, macro | Chờ duyệt |

Còn thiếu trước khi duyệt xong: bản sáng, trạng thái đang tải (skeleton), lỗi mạng.

## 6. Dữ liệu, API, cấu hình
- **Không đổi schema.** TDEE theo ngày đọc từ lịch sử `nutrition_targets`; "chưa ghi" = `kcal_in = 0`; vận động từ `daily_summaries.active_kcal` hoặc tổng kcal buổi cardio / tập trong ngày (ưu tiên nguồn thiết bị để không cộng hai lần).
- **Core:** `expenditureForDay`, `deficitForDay`, `activityBaseline` (TB 28 ngày) trong `@aurafit/core` + test; dùng lại `activityBonusKcal`. `computeTargets` thêm trần thâm hụt 25 % TDEE / 1.000 kcal.
- **Client:**
  - `useSelectedDay()` – trạng thái ngày đang xem (store nhỏ, mặc định hôm nay, quay về hôm nay khi mở app ngày mới).
  - `useWeekSummaries(weekStart)` – 7 dòng `daily_summaries` cho dải ngày, thẻ thâm hụt, ngân sách tuần.
  - `useDayEnergy(day)` – TDEE của ngày + active kcal + thưởng ⇒ E, mục tiêu, thâm hụt (BR-1 → BR-4).
  - `useSeries` thêm chỉ số `deficit` và khoảng `custom(from, to)`.
- **Màn:** `today.tsx` (dải ngày, tiêu đề, thẻ mới), `NutritionCard` (Ngày / Tuần), component mới `DayStrip`, `DeficitCard`, `DateRangeSheet`; `progress/index.tsx` (bộ lọc, biểu đồ thâm hụt).
- **i18n:** thêm khoá vào `today.json`, `progress.json` (vi + en).

## 7. Tiêu chí chấp nhận
| ID | Cho trước | Khi | Thì |
|---|---|---|---|
| AC-1 | Đang ở Hôm nay | chạm ngày T5 trên dải | tiêu đề "Hôm kia" (nếu đúng), mọi thẻ hiện số T5, có thanh "Về hôm nay" |
| AC-2 | Đang xem T5 | chạm "Về hôm nay" | quay lại hôm nay, thanh biến mất |
| AC-3 | T6 chưa ghi bữa nào | chọn T6 | thẻ calo hiện "chưa ghi" + Ghi bù; thẻ thâm hụt "Chưa có số liệu"; cột T6 là "chưa ghi" |
| AC-4 | Tuần có 1 ngày chưa ghi | mở Thống kê tuần | TB thâm hụt chỉ tính các ngày đã ghi và đã chốt; ô "Ngày chưa ghi" = 1 |
| AC-5 | Hôm nay đã ghi 1.420 kcal, TDEE 2.058, vận động 180 (dưới nền 250), tốc độ Vừa | xem thẻ thâm hụt | hiện −638 kcal "tạm tính", "vượt kế hoạch 88", công thức "Nạp 1.420 − tiêu hao 2.058", cột hôm nay mờ |
| AC-5a | Hôm nay chạy 10 km, active 850, nền 250 | xem Hôm nay | thưởng +300 kcal, mục tiêu 1.810, công thức có dòng "+ thưởng vận động 300" |
| AC-6 | Ở bảng chọn ngày | chọn "7 ngày qua" rồi xác nhận | mở Thống kê với khoảng 6/12 – 12/12 |
| AC-7 | Bất kỳ | chạm ngày tương lai | không có phản hồi, VoiceOver đọc "chưa tới" |
| AC-8 | Người dùng giữ cân | xem biểu đồ | đường mục tiêu ở 0, không phải −500 |

## 8. Kiểm thử
| Loại | Nội dung | Trạng thái |
|---|---|---|
| Unit | `deficit()` với ngày chưa ghi, hôm nay, ngày tự do, giữ cân | ⬜ |
| Unit | Tính ngân sách tuần, TB bỏ ngày chưa ghi | ⬜ |
| Tay trên web | Đổi ngày, ghi bù, đổi bộ lọc, khoảng ngày; sáng / tối; 375 px | ⬜ |
| Truy cập | VoiceOver dải ngày và biểu đồ; phóng chữ 200% | ⬜ |

## 9. To-do
- [x] 2026-12-12 Vẽ H1–H5 trên canvas
- [x] 2026-12-12 Viết BRD, as-is, to-be
- [x] 2026-12-12 Nghiên cứu TDEE / thâm hụt / calo vận động, viết mô hình tính
- [ ] PO xác nhận hướng C (đã code theo C, xem mục 11) và duyệt BR-1 → BR-5a
- [x] 2026-12-12 Sửa thẻ thâm hụt trên canvas theo BR-1, BR-1b (bỏ cộng trùng vận động, vạch kế hoạch −550, dòng "Ngày tập nhiều")
- [ ] Vẽ bản sáng + skeleton + lỗi
- [ ] Ghi `D-xxx`: cách tính vận động, trần thâm hụt, (nếu đồng ý) tốc độ theo % cân
- [x] 2026-12-12 Lõi: `dayEnergy`, `activityBonus`, `usualActivityKcal`, `dayActiveKcal` (`packages/core/src/nutrition/activityBonus.ts`) + test; trần thâm hụt trong `computeTargets`
- [x] 2026-12-12 `useDayEnergy` / `useEnergyRange` (một truy vấn cho cả khoảng ngày) + cài đặt bật / tắt (`useActivityBonusSetting`)
- [x] 2026-12-12 `DayStrip`, `TodayHeader`, trạng thái ngày đang xem, "Về hôm nay"
- [x] 2026-12-12 `NutritionCard` Ngày / Tuần, dòng "Ngày vận động nhiều"
- [x] 2026-12-12 `DeficitCard`, `DeficitBars`
- [x] 2026-12-12 `DateRangeSheet` (bảng trượt lên, kéo xuống để đóng)
- [x] 2026-12-12 Trang `/progress/stats`: bộ lọc + biểu đồ nạp / thâm hụt
- [x] 2026-12-12 "Ghi bù" lưu đúng ngày đã chọn: mọi đường thêm món từ `/food/add` (tìm, ảnh, chữ, mã vạch, món của tôi, lặp bữa), cả từ Nhật ký ngày cũ, thẻ điểm, chi tiết bữa (`nutrition/logDate.ts`)
- [x] 2026-12-12 i18n vi / en; typecheck, lint, test đạt; chạy web: dải ngày, xem ngày cũ, bảng chọn ngày (mở, kéo đóng)
- [ ] Kiểm thử mục 8 trên máy thật với tài khoản có dữ liệu (bản web xem thử không có dữ liệu Supabase)
- [ ] Q-3 "Ẩn số": chưa làm. Chuông thông báo đang là chỗ giữ chỗ
- [ ] Thẻ điểm khi xem ngày cũ vẫn mở điểm hôm nay
- [ ] Cập nhật `FEATURES.md` (thêm PRG-05, PRG-06), `screen-map.md`, `BOARD.md`, `CHANGELOG.md`

## 10. Rủi ro và câu hỏi mở
| ID | Câu hỏi / rủi ro | Ai trả lời | Trạng thái |
|---|---|---|---|
| Q-1 | Mục tiêu thâm hụt cố định −500 hay theo tốc độ? ⇒ Theo tốc độ (BR-5), chờ PO xác nhận | PO | Đã có đề xuất |
| Q-2 | Calo vận động: cộng toàn bộ (A), cố định (B) hay lai (C, đề xuất)? Nguồn ưu tiên thiết bị, không cộng cardio nhập tay trùng giờ. Chi tiết cách tính ở [HLT-08](HLT-08-calo-van-dong.md); canvas đã vẽ theo C | PO | Chờ PO xác nhận C |
| Q-4 | Đổi tốc độ từ kg cố định sang % cân nặng (0,25 / 0,5 / 0,75–1 %/tuần)? Đổi D-013 | PO | Mở |
| Q-3 | Có hiện thâm hụt cho người bật "Ẩn số" (`COA-10`) không? (đề xuất: ẩn) | PO | Mở |
| R-1 | Người dùng có tiền sử ăn uống rối loạn có thể bị kích thích bởi số thâm hụt lớn ⇒ áp quy tắc an toàn `A27`, không khen thâm hụt quá −1.000 | PO | Mở |

## 11. Quyết định
- 2026-12-12 (mặc định khi code theo câu trả lời của PO trong chat, chờ PO xác nhận): hướng C bật sẵn, cộng 50 % phần vận động vượt mức thường, tối thiểu 50, tối đa 500 kcal, dồn vào carb; hiện khoảng sai số.

## 12. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| 2026-12-12 | 0 Ý tưởng | PO gửi ảnh app tham khảo, yêu cầu xem ngày trước + biểu đồ thâm hụt + bộ lọc chuẩn | PO |
| 2026-12-12 | 2 Thiết kế | Vẽ H1–H5 trên trang "Hôm nay v2" của canvas | Claude Code |
| 2026-12-12 | 2 Thiết kế | Sửa H1, H5 theo hướng C: thâm hụt = nạp − (TDEE + phần cộng), mục tiêu 1.510, T4 là ngày chạy 10 km (+300) | Claude Code |
| 2026-12-12 | 3 Duyệt | Tạo hồ sơ, chờ PO duyệt | Claude Code |
| 2026-12-12 | 1 BRD | PO hỏi TDEE / thâm hụt / vận động ⇒ nghiên cứu, sửa BR-1 (bỏ cộng trùng vận động), thêm BR-1a, BR-1b, BR-5a; bỏ đề xuất đổi schema | Claude Code |
| 2026-12-12 | 5 Đang code → 6 Review | Code Hôm nay v2, Thống kê, ghi bù đúng ngày (subagent + tích hợp); chạy thử web | Claude Code |
| 2026-12-12 | 8 Đã phát hành | Commit, đẩy lên `main` + `dev`, Cloudflare Pages tự build bản web | Claude Code |
| 2026-12-29 | 8 Phát hành | Giai đoạn 0 "Số đúng": phần chưa ghi không tính là 0, ngày không ghi ăn là "Chưa đủ dữ liệu", thẻ "Ghi bù" cho 7 ngày gần nhất (ẩn được), thẻ hỏi nhẹ khi hai ngày liền ghi khá ít. Đã phát hành 29/12 (`420343a`). Bản vẽ Hôm nay mới (H7) chờ PO duyệt | Claude Code |

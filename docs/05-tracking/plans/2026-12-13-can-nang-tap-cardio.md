# Kế hoạch 13/12/2026: cân nặng, trang Tiến độ, Tập 30 ngày, cardio, ghi bù buổi tập

Nguồn: yêu cầu của PO ngày 13/12/2026 (5 mục). Trạng thái: **2 Thiết kế**, chưa code. Bản vẽ trên canvas
"AuraFit UI Preview", trang "Cân nặng, Tập 30 ngày, cardio, ghi bù (đề xuất 13/12/2026)".

| # | Mã | Việc | Loại | Giai đoạn |
|---|---|---|---|---|
| 1 | PRG-08 | Trang Xu hướng cân nặng | ✨ | 2 Thiết kế |
| 2 | OPS-01 | Trang Tiến độ trống: bật lại tác vụ chốt ngày | 🐛 vận hành | ✅ Đã sửa 13/12 |
| 3 | WRK-27 | Tập: 30 ngày xem theo khối lượng (set, bài, phút, kcal) | ✨ | 2 Thiết kế |
| 4 | HLT-09 | Cardio: lối vào ở trang Tập, ước tính kcal rõ nguồn | 🛠️ | 2 Thiết kế |
| 5 | WRK-26 | Ghi bù buổi tập đã qua, sửa ngày giờ, hỏi khi bắt đầu sau 0 giờ | ✨ | 2 Thiết kế |

## 1. PRG-08 · Xu hướng cân nặng

**Hiện trạng (code):** đã có ghi cân (`app/health/log.tsx`), cân xu hướng EMA α = 0,1
(`packages/core/src/health/weightTrend.ts`), tốc độ kg/tuần, ngày về đích (`nutrition/eta.ts`, chỉ dùng
ở khảo sát). Chưa có trang lịch sử cân nặng đầy đủ; chip "Cân nặng" ở Tiến độ đọc `daily_summaries`
nên cũng trống (xem mục 2).

**Thiết kế (W1–W3):** cân xu hướng + mũi tên tăng/giảm + một câu nhận xét; 4 ô số có huy hiệu (7 ngày,
30 ngày, tốc độ %/tuần so với dải 0,5–1 %, còn lại tới mục tiêu + ngày dự kiến); biểu đồ vùng 7 ngày /
30 ngày / 3 tháng / 1 năm với chấm cân thật, đường xu hướng, đường mục tiêu, chạm để xem từng ngày;
bảng theo tuần; giải thích vì sao số cân dao động; trạng thái đang tăng và ít dữ liệu; bảng ghi cân.

**Kỹ thuật:** đọc thẳng `health_samples` (`useWeighIns`), không phụ thuộc `daily_summaries`.

## 2. OPS-01 · Trang Tiến độ không có dữ liệu

**Nguyên nhân (đã kiểm tra 13/12):** biểu đồ và ô "Điểm ngày · 18 tuần" đọc `daily_summaries` /
`daily_scores` (`src/features/progress/api.ts`). Hai bảng này chỉ được ghi bởi edge function `close-day`
chạy mỗi giờ qua pg_cron. Sau khi dựng lại project Supabase ngày 10/12, bước tạo lịch chạy và secret
(`supabase/README.md` §5) chưa làm lại: `cron.job` = 0, `cron.job_run_details` = 0, Vault chỉ có
`project_url`, thiếu `cron_secret`; `daily_summaries` = 0 dòng, `daily_scores` = 0 dòng, trong khi
`meal_entries` có dữ liệu. Không phải lỗi RLS hay múi giờ. Thống kê v2 và Hôm nay vẫn có số vì đọc
thẳng bữa ăn, sức khoẻ, buổi tập.

**Cũng bị ảnh hưởng:** chip Cân nặng ở Tiến độ, đầu vào độ sẵn sàng của buổi tập, `weekly-review`
(TDEE thích ứng HLT-03), thẻ điểm ngày ở tổng kết buổi tập.

**Đã sửa 13/12/2026 (PO cho phép):** tạo `cron_secret`, lên lịch `close-day-hourly` (phút 05 mỗi giờ) và
`weekly-review-hourly-sunday`; chạy khô trả 200; chạy bù `max_backfill_days: 5` chốt 10–12/12 cho cả
3 tài khoản (8 ngày, 0 lỗi). `daily_summaries` và `daily_scores` giờ có 8 dòng. Các bước đã làm:
1. Tạo secret `cron_secret` trong Vault và 2 lịch `close-day-hourly`, `weekly-review-hourly-sunday`
   theo README §5.
2. Chạy `close-day` một lần, cho bù từ 10/12 (`max_backfill_days`).
3. Sửa dòng trạng thái cũ trong `supabase/README.md`.

**Sửa code nên làm thêm:** Tiến độ không bao giờ có hôm nay và chỉ có một ngày sau 03:00 hôm sau; nên
lấp ngày chưa chốt bằng số tạm tính (như Hôm nay) hoặc ghi "chốt lúc 03:00" thay vì "Chưa có dữ liệu";
thêm kiểm tra ở Admin báo khi `cron.job` trống.

## 3. WRK-27 · Tập: 30 ngày theo khối lượng

**Hiện trạng:** `computeTrainStats` (`src/features/workout/train/stats.ts`) có tổng theo cửa sổ (set làm
việc, tấn, phút tạ, phút cardio, kcal) và cờ tạ/cardio theo ngày, chưa có số set / bài / phút theo từng
ngày. Dữ liệu đủ: `workout_sessions`, `set_logs` (`is_warmup`, `completed_at`), cardio trong
`health_samples`.

**Thiết kế (T1–T2):** thẻ "30 ngày qua" có nút Lịch | Khối lượng; chip Set / Bài tập / Phút / kcal;
30 cột theo ngày (tạ trắng, cardio xanh, ngày nghỉ gạch nhỏ, ngày bỏ lỡ có viền), đường trung bình mỗi
buổi, chạm cột để xem chi tiết; tổng 30 ngày và so với 30 ngày trước; số set mỗi tuần theo nhóm cơ so
với dải 10–20 set.

**Kỹ thuật:** thêm hàm thuần gom `set_logs` theo ngày (set làm việc, số bài khác nhau, phút buổi) +
phút cardio, có test; kcal tạ ghi rõ "ước tính" (hiện chỉ là 3,5 MET × thời lượng).

## 4. HLT-09 · Cardio

**Hiện trạng:** đã có màn ghi cardio (`app/health/cardio-log.tsx`: 10 môn, ngày, giờ, thời lượng, quãng
đường, nhịp tim, kcal từ đồng hồ, RPE, ghi chú; ghi bù tới 365 ngày) và cách tính kcal ròng
(`packages/core/src/health/cardio.ts`: thiết bị → tốc độ → nhịp tim → MET). Lịch 30 ngày đã tô ngày
cardio từ dữ liệu thật. **Vấn đề:** chỉ vào được từ Tôi → Cardio hoặc Nhật ký sức khoẻ → Cardio, trang
Tập không có nút nào, nên PO không tìm thấy. Chưa nhập từ Apple Health.

**Thiết kế (T3–T4):** nút "Ghi cardio" cạnh "Bắt đầu buổi tập" và trong thẻ 30 ngày; màn ghi cardio bản
cải tiến với ước tính trực tiếp, dòng nguồn ước tính, công thức, phần được ăn thêm cho đúng ngày; sau khi
lưu buổi cardio hiện ở lịch sử Tập, ở Hôm nay và trên lịch 30 ngày.

**Cần PO biết:** đạp xe 10 km trong 40 phút (15 km/h) theo bảng hiện tại chỉ là 4,0 MET, khoảng
150 kcal ròng, và không được cộng thêm phần ăn (dưới ngưỡng 50 kcal). Bản vẽ dùng 35 phút (17,1 km/h,
khoảng 250 kcal, ăn thêm khoảng 80 kcal).

## 5. WRK-26 · Ghi bù buổi tập, sửa ngày giờ

**Hiện trạng:** ngày của buổi tập lấy theo nửa đêm của máy khi bấm bắt đầu (`workout/api.ts`); không có
mốc 03:00 như điểm ngày; không sửa được ngày, giờ, thời lượng sau khi lưu; chỉ cardio ghi bù được. Dữ liệu
thật đã bị đúng lỗi này: một buổi bắt đầu 01:34 ngày 13/12, 18 set, dài 5 phút; và một buổi từ 10/12 vẫn
đang "in_progress".

**Đề xuất (theo Hevy, Apple Health, Garmin, MacroFactor, StrengthLog):**
1. Nút "Ghi buổi đã tập" cạnh "Bắt đầu buổi tập"; chạm ngày trống trên lịch cũng ghi được.
2. Form: ngày (Hôm nay / Hôm qua / Chọn), giờ bắt đầu, thời lượng, tự tính giờ kết thúc.
3. Mở trong khoảng 00:00–03:59 thì mặc định Hôm qua; bấm "Bắt đầu buổi tập" lúc đó thì hỏi "Ghi cho
   hôm qua?" (có "đừng hỏi lại" cho người hay tập khuya). Không tự chuyển ngày âm thầm.
4. Điền nhanh set bằng cách chép buổi gần nhất cùng giáo án; set chép hiện xám đến khi xác nhận.
5. "Ghi nhanh": chỉ ngày, loại, thời lượng, RPE, nhóm cơ; bổ sung set sau.
6. "Sửa thời gian" cho buổi đã lưu: chuyển sang hôm qua một chạm, cảnh báo trùng giờ, báo 2 ngày sẽ được
   tính lại.
7. Buổi ghi bù có nhãn "Ghi bù": tính set, khối lượng, calo vận động, chuỗi, điểm ngày; không tính số
   liệu thời gian (nghỉ giữa set).
8. Dọn buổi "in_progress" bị bỏ dở: hỏi kết thúc hoặc huỷ.

**Thiết kế (B1–B5):** nơi ghi, form đầy đủ, ghi nhanh, hộp hỏi lúc 00:05, sửa thời gian buổi đã lưu.

## Câu hỏi cho PO
1. Mốc ngày: dùng 04:00 cho cả hộp hỏi và điểm ngày (hiện điểm chốt 03:00), hay giữ 03:00?
2. Ghi bù / sửa ngày được lùi tối đa bao nhiêu ngày (đề xuất 30)? PR từ buổi ghi bù có tính không?
3. Nhóm cơ: dải 10–20 set/tuần cho mỗi nhóm có hợp không? "Tay" gộp tay trước + tay sau?
4. Thứ tự làm: đề xuất 5 → 4 → 3 → 1.

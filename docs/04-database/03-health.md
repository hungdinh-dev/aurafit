# DB – Sức khoẻ

**Phiên bản hiện tại:** v1.13 (chưa áp lên Supabase, đang chạy v1.10) · **Chức năng:** HLT-01 → HLT-06 · **Mốc:** M3

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1 | 2026-11-13 | `…_health_init.sql` (M3) | Thiết kế đầu tiên |
| v1.9 | 2026-12-22 | `20261222100000_body_scans.sql` | Thêm `body_scans` (HLT-15) |
| v1.10 | 2026-12-29 | `20261229090000_body_scan_place.sql` | `body_scans.place` (nơi đo) |
| v1.11 | 2026-12-29 | `20261229100000_late_logging.sql` | View tuần / tháng / năm: ngày chưa ghi không tính là 0. Chưa áp lên Supabase |
| v1.12 | 2026-12-29 | `20261229100200_tdee_reviews.sql` | Thêm `tdee_reviews` và hàm `decide_tdee_review()` (HLT-03). Chưa áp lên Supabase |
| v1.13 | 2026-12-29 | `20261229110100_weekly_rhythm.sql` | `health_samples.type` thêm `feeling` (cảm giác buổi sáng, check-in sáng); `decide_tdee_review()` nhận `undo` trong 24 giờ. Chưa áp lên Supabase |

## Bảng

### `health_samples` – mọi số đo sức khoẻ, mọi nguồn (D-019)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK | |
| `type` | text | `weight` \| `water` \| `sleep_session` \| `steps` \| `active_energy` \| `resting_hr` \| `cardio_session` \| `heart_rate` \| `blood_pressure` \| `waist` \| `lab_result` \| `mood` \| `feeling` (v1.13) |
| `value` | numeric(10,2) | Theo đơn vị chuẩn |
| `unit` | text | `kg` \| `ml` \| `min` \| `count` \| `kcal` \| `bpm` \| `mmHg` \| `cm` \| `mmol/L` \| `%` \| `umol/L` \| `score`. Mỗi loại chỉ nhận đơn vị của nó |
| `start_at` | timestamptz | |
| `end_at` | timestamptz null | Dữ liệu có khoảng (giấc ngủ) |
| `local_date` | date | Giấc ngủ tính cho **ngày thức dậy** |
| `source` | text | `manual` \| `apple_health` (sau này `garmin`, `google_fit`) |
| `source_id` | text null | Mã bản ghi ở nguồn |
| `metadata` | jsonb | Chất lượng ngủ 1–5, giai đoạn ngủ, thiết bị… |
| `created_at` | timestamptz | |

- **Chống trùng**: unique (`user_id`, `source`, `source_id`) khi `source_id` có giá trị.
- **Ưu tiên nguồn** khi cùng loại, cùng ngày: thiết bị > nhập tay. Tính lúc tổng hợp, không xoá dữ liệu gốc.
- `mood` (1–5) là tâm trạng ghi ở phần Sức khoẻ. `feeling` (số nguyên 1–5, 1 = rất mệt, 5 = rất khoẻ) là câu hỏi "sáng nay thấy thế nào" của check-in sáng. Cả hai có đơn vị `score` và không tính vào điểm.

### `daily_summaries` – tổng hợp theo ngày (chỉ server ghi)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id` | uuid | PK (`user_id`, `local_date`) |
| `local_date` | date | |
| `kcal_in`, `protein_g`, `carb_g`, `fat_g`, `sugar_g` | numeric | Từ `meal_items`. `kcal_in` = 0: chưa ghi món nào |
| `kcal_target` | int | Mục tiêu hiệu lực hôm đó |
| `water_ml` | int | 0: chưa ghi |
| `sleep_min`, `sleep_quality`, `wake_time` | | |
| `steps`, `active_kcal`, `resting_hr` | | |
| `weight_kg` | numeric(5,1) null | Lần cân cuối trong ngày; thiết bị ưu tiên hơn nhập tay |
| `weight_trend_kg` | numeric(5,2) | Cân nặng xu hướng: `weightTrend` của `@aurafit/core` trên các lần cân của 180 ngày |
| `is_free_day` | bool | |
| `updated_at` | timestamptz | |

- `close-day` ghi khi chốt ngày, và ghi lại trong 7 ngày sau đó khi dữ liệu của ngày thay đổi (ghi bù, sửa, xoá).
- Biểu đồ nước, giấc ngủ, cân nặng, bước chân đọc từ bảng này (D-018). Tuần / tháng / năm là **view** tính từ đây (`weekly_summaries`, `monthly_summaries`, `yearly_summaries`), không lưu riêng.
- Kcal và chất của mọi biểu đồ đọc từ `intake_series()` (`02-nutrition.md`), nên có cả hôm nay và phần vừa ghi bù.
- Trung bình trong view bỏ qua ngày chưa ghi (v1.11): `avg_kcal_in`, `avg_protein_g` tính trên ngày có ghi món, `avg_water_ml` trên ngày có ghi nước. `days` là số ngày đã chốt của kỳ, không phải mẫu số của các trung bình đó.

### `tdee_reviews` – xem lại mức tiêu hao mỗi Chủ nhật (HLT-03, v1.12)

Một dòng cho mỗi người mỗi Chủ nhật, kể cả khi không đề nghị gì. `weekly-review` ghi từ 20:00 theo giờ của người dùng, và tính lại dòng đó khi buổi hẹn tuần hỏi, tới hết Thứ Tư, nếu người dùng chưa trả lời (v1.13, `11-weekly-rhythm.md`). **Server chỉ đề nghị, không đổi mục tiêu** (D-050): người dùng đồng ý thì app mới ghi một dòng `nutrition_targets` với `reason = 'manual'`.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id`, `user_id` | uuid | Xoá tài khoản thì xoá theo |
| `review_date` | date | Chủ nhật theo giờ của người dùng. Duy nhất theo (`user_id`, `review_date`) |
| `status` | text | `proposed` (có đề nghị) \| `no_change` (mức hiện tại vẫn hợp) \| `held` (có chênh nhưng chưa nên đổi) \| `not_enough_data` |
| `reasons` | text[] | `too_short`, `too_few_weigh_ins`, `too_few_logged_days`, `within_margin`, `eating_under_target`, `at_floor`, `step_limited`, `bounded`, `declined_recently` |
| `tdee_current_kcal` | int | TDEE của mục tiêu đang dùng |
| `tdee_estimated_kcal`, `margin_kcal` | int null | Ước tính từ cân nặng và phần ăn thật; sai số là một độ lệch chuẩn |
| `tdee_proposed_kcal` | int null | Có khi và chỉ khi `status = 'proposed'` |
| `facts` | jsonb | `windowStart`, `windowEnd`, `weighIns`, `loggedDays`, `avgIntakeKcal`, `learningDays` |
| `decision`, `decided_at` | text null, timestamptz null | `accepted` \| `declined` |
| `created_at` | timestamptz | |

- `decide_tdee_review(p_id, p_decision) → boolean`: chủ dữ liệu trả lời đề nghị của mình, mỗi đề nghị một lần. `false`: không có đề nghị nào đang chờ với mã đó. Hàm chỉ ghi câu trả lời, không đổi mục tiêu.
- `p_decision = 'undo'` (v1.13): rút lại câu trả lời trong 24 giờ, đề nghị mở lại. Hàm cũng không đụng tới mục tiêu: app tự ghi lại mục tiêu cũ. `false`: chưa trả lời, hoặc đã quá 24 giờ.
- Dữ liệu ăn và cân (v1.13): 8 ngày cuối đọc thẳng từ `meal_entries`, `meal_items` và các lần cân, để phần ghi bù được tính cả khi `close-day` không còn tính lại ngày đó; ngày cũ hơn lấy từ `daily_summaries`. `intake_day_marks`: `skip` = coi như không biết, `complete` = tính là ngày đủ dù ăn rất ít.
- Chưa có mục tiêu, hoặc mục tiêu không có TDEE: không có dòng.
- Người dùng giữ nguyên thì trong 14 ngày không đề nghị lại cùng chiều (`held`, `declined_recently`).
- Điều kiện và cách tính: `../02-features/lifestyle.md` §2, `packages/core/src/health/adaptiveTdee.ts`. Học từ ngày nào, từ mục tiêu nào: `supabase/functions/weekly-review/adaptive.ts`.

### `body_scans` – phiếu đo cơ thể (HLT-15)

Một dòng cho mỗi phiếu InBody / VISBODY / máy khác. Không lưu tên, số điện thoại, email in trên phiếu. Chưa có cột cho tệp ảnh / PDF.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id`, `user_id` | uuid | Xoá tài khoản thì xoá theo |
| `measured_at`, `local_date` | timestamptz, date | Duy nhất theo (`user_id`, `device_brand`, `measured_at`) |
| `device_brand`, `device_model` | text | Chỉ so các phiếu cùng loại máy |
| `place` | text null, 1–60 ký tự | Nơi đo, người dùng tự ghi. Hai nơi khác nhau: vẫn so sánh, kèm cảnh báo. Trống: không cảnh báo |
| `input_method` | text | `manual` \| `photo` \| `pdf` |
| `weight_kg` | numeric(5,2) | Bắt buộc |
| `body_fat_mass_kg`, `body_fat_pct`, `fat_free_mass_kg`, `skeletal_muscle_mass_kg` | numeric null | Cơ xương (SMM) khác `soft_lean_mass_kg` |
| `soft_lean_mass_kg`, `total_body_water_kg`, `protein_kg`, `mineral_kg`, `bmr_kcal`, `visceral_fat_level`, `waist_hip_ratio`, `device_score`, `height_cm` | null | Số phụ trên phiếu. `height_cm` dùng để tính BMI; trống thì lấy chiều cao trong hồ sơ |
| `segments` | jsonb | Cơ và mỡ của 5 vùng |
| `extras` | jsonb | `calculated`: các số app tự tính vì ô để trống |
| `conditions` | jsonb | Bữa ăn, buổi tập, creatine lúc đo. `creatine`: `true` = có, `"no"` = không; thiếu hoặc `false` (dữ liệu cũ) = chưa ghi |

Cân nặng của phiếu, khi người dùng đồng ý, nằm ở `health_samples` với `source_id = 'body_scan:<id>'`; xoá phiếu thì xoá theo.

## RLS

- `body_scans`: chủ dữ liệu toàn quyền, `anon` không đọc được.

- `health_samples`: chủ dữ liệu toàn quyền.
- `daily_summaries`: chủ dữ liệu chỉ đọc.
- `tdee_reviews`: chủ dữ liệu chỉ đọc, trả lời qua `decide_tdee_review()`; `anon` không có quyền.

## Index

- `health_samples(user_id, type, local_date)`.
- `body_scans(user_id, measured_at desc)`.
- `daily_summaries` dùng khoá chính.
- `tdee_reviews` dùng khoá duy nhất (`user_id`, `review_date`).

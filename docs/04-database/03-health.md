# DB – Sức khoẻ

**Phiên bản hiện tại:** v1 (thiết kế, chưa migrate) · **Chức năng:** HLT-01 → HLT-06 · **Mốc:** M3

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1 | 2026-11-13 | `…_health_init.sql` (M3) | Thiết kế đầu tiên |
| v1.9 | 2026-12-22 | `20261222100000_body_scans.sql` | Thêm `body_scans` (HLT-15) |
| v1.10 | 2026-12-29 | `20261229090000_body_scan_place.sql` | `body_scans.place` (nơi đo). **Chưa áp** |

## Bảng

### `health_samples` – mọi số đo sức khoẻ, mọi nguồn (D-019)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK | |
| `type` | text | `weight` \| `water` \| `sleep_session` \| `steps` \| `active_energy` \| `resting_hr` |
| `value` | numeric(10,2) | Theo đơn vị chuẩn |
| `unit` | text | `kg` \| `ml` \| `min` \| `count` \| `kcal` \| `bpm` |
| `start_at` | timestamptz | |
| `end_at` | timestamptz null | Dữ liệu có khoảng (giấc ngủ) |
| `local_date` | date | Giấc ngủ tính cho **ngày thức dậy** |
| `source` | text | `manual` \| `apple_health` (sau này `garmin`, `google_fit`) |
| `source_id` | text null | Mã bản ghi ở nguồn |
| `metadata` | jsonb | Chất lượng ngủ 1–5, giai đoạn ngủ, thiết bị… |
| `created_at` | timestamptz | |

- **Chống trùng**: unique (`user_id`, `source`, `source_id`) khi `source_id` có giá trị.
- **Ưu tiên nguồn** khi cùng loại, cùng ngày: thiết bị > nhập tay. Tính lúc tổng hợp, không xoá dữ liệu gốc.

### `daily_summaries` – tổng hợp theo ngày (chỉ server ghi)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id` | uuid | PK (`user_id`, `local_date`) |
| `local_date` | date | |
| `kcal_in`, `protein_g`, `carb_g`, `fat_g`, `sugar_g` | numeric | Từ `meal_items` |
| `kcal_target` | int | Mục tiêu hiệu lực hôm đó |
| `water_ml` | int | |
| `sleep_min`, `sleep_quality`, `wake_time` | | |
| `steps`, `active_kcal`, `resting_hr` | | |
| `weight_kg` | numeric(5,1) null | Lần cân của ngày |
| `weight_trend_kg` | numeric(5,2) | Trung bình trượt có trọng số |
| `is_free_day` | bool | |
| `updated_at` | timestamptz | |

- Cập nhật khi có dữ liệu mới (trigger gọi hàng đợi) và chốt lại trong `close-day`.
- Biểu đồ tuần / tháng / năm đọc từ bảng này (D-018). Tuần / tháng / năm là **view** tính từ đây, không lưu riêng.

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

## Index

- `health_samples(user_id, type, local_date)`.
- `body_scans(user_id, measured_at desc)`.
- `daily_summaries` dùng khoá chính.

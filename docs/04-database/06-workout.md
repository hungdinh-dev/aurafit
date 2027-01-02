# DB – Tập luyện

**Phiên bản hiện tại:** v1.8 · **Chức năng:** WRK-01 → WRK-20 · **Mốc:** M5

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1.8 | 2026-12-30 | `20261230090000_training_rules.sql` | `workout_sessions` thêm `idle_gap_min`; trigger xoá lời nhắc đang chờ khi buổi kết thúc; thời gian tự kết thúc theo quy tắc tập luyện admin phát hành (WRK-46, WRK-26, ADM-22). Xem §2. Đã áp 30/12 |
| v1.7 | 2026-12-29 | `20261229100100_personal_record_history.sql` | `personal_records` thêm `is_first`, index theo ngày đạt, hàm `replace_personal_records()` (WRK-07). Buổi quên bấm kết thúc tự kết thúc (WRK-26, không đổi schema). Xem §2. Đã áp 29/12 |
| v1.6 | 2026-12-21 | `20261221090000_session_start_time.sql` | `planned_sessions` thêm `start_time` (giờ bắt đầu, phút chẵn) và `remind_before_min` (nhắc trước 5–240 phút). `training_day_overrides` thêm action `instead` và cột `replacement_session_id` (WRK-35, WRK-36). Xem §2 |
| v1.3 | 2026-11-13 | `…_workout_beta_extras.sql`, `…_workout_seed_templates.sql` (M5) | Bổ sung cho WRK-13 → WRK-20 (D-048): ngưỡng khối lượng, RIR, lịch xoay vòng, thời gian nghỉ mặc định, bài dự phòng, kho dụng cụ phòng gym, tải đặc biệt, giáo án mẫu. Xem §6 |
| v1.2 | 2026-11-13 | `…_workout_muscle_heads.sql` (M5) | Thêm cấp **phần cơ**: bảng `muscle_heads` (37 phần) và `exercise_muscle_heads`. `muscle_recovery` chuyển khoá sang `head_code`. `exercise_muscles` thành **view** tổng hợp từ cấp phần cơ |
| v1.1 | 2026-11-13 | `…_workout_library.sql`, `…_workout_seed_library.sql`, `…_workout_recovery.sql` (M5) | Thêm nhóm cơ, cơ chi tiết, dụng cụ, bảng nối bài tập – cơ / dụng cụ, media có giấy phép, cache hồi phục cơ. Bỏ cột `primary_muscle`, `secondary_muscles`, `equipment` dạng text trong `exercises` (thay bằng bảng nối) |
| v1 | 2026-11-13 | – | Thiết kế đầu tiên |

## 1. Danh mục (dùng chung, chỉ đọc)

### `muscle_groups` – 9 nhóm cơ của thư viện (D-042)

| `code` | `name_vi` | `name_en` |
|---|---|---|
| `chest` | Ngực | Chest |
| `back` | Lưng | Back |
| `shoulders` | Vai | Shoulders |
| `biceps` | Tay trước | Biceps |
| `triceps` | Tay sau | Triceps |
| `forearms` | Cẳng tay | Forearms |
| `abs` | Bụng | Abs |
| `glutes` | Mông | Glutes |
| `legs` | Chân | Legs |

Cột: `code` PK, `name_vi`, `name_en`, `sort_order`.

### `muscles` – 18 cơ chi tiết cho bản đồ hồi phục

| `code` | Tên | Nhóm | Mặt | Cỡ | Hồi phục cơ bản |
|---|---|---|---|---|---|
| `chest` | Ngực | chest | trước | lớn | 72 giờ |
| `front_delts` | Vai trước | shoulders | trước | vừa | 48 giờ |
| `side_delts` | Vai giữa | shoulders | cả hai | vừa | 48 giờ |
| `rear_delts` | Vai sau | shoulders | sau | vừa | 48 giờ |
| `biceps` | Tay trước | biceps | trước | nhỏ | 48 giờ |
| `triceps` | Tay sau | triceps | sau | nhỏ | 48 giờ |
| `forearms` | Cẳng tay | forearms | cả hai | nhỏ | 36 giờ |
| `abs` | Bụng | abs | trước | nhỏ | 36 giờ |
| `obliques` | Bụng chéo | abs | trước | nhỏ | 36 giờ |
| `traps` | Cơ thang | back | sau | vừa | 48 giờ |
| `lats` | Xô | back | sau | lớn | 72 giờ |
| `upper_back` | Lưng giữa | back | sau | lớn | 60 giờ |
| `lower_back` | Lưng dưới | back | sau | lớn | 72 giờ |
| `glutes` | Mông | glutes | sau | lớn | 72 giờ |
| `quads` | Đùi trước | legs | trước | lớn | 72 giờ |
| `hamstrings` | Đùi sau | legs | sau | lớn | 72 giờ |
| `adductors` | Đùi trong | legs | trước | vừa | 48 giờ |
| `calves` | Bắp chân | legs | sau | nhỏ | 48 giờ |

Cột: `code` PK, `group_code` FK, `name_vi`, `name_en`, `view` (`front` \| `back` \| `both`), `size` (`large` \| `medium` \| `small`), `base_recovery_hours`.

### `equipment` – 9 loại dụng cụ (D-042)

`barbell` (Tạ đòn) · `dumbbell` (Tạ đơn) · `cable` (Cáp) · `machine` (Máy) · `smith_machine` (Máy Smith) · `bodyweight` (Trọng lượng cơ thể) · `pullup_bar` (Xà đơn) · `band` (Dây kháng lực) · `kettlebell` (Tạ ấm).

Cột: `code` PK, `name_vi`, `name_en`, `home_friendly bool`, `sort_order`.

### `exercises`

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `slug` | text unique | `barbell_bench_press` |
| `name_vi`, `name_en` | text | |
| `group_code` | text FK `muscle_groups` | Nhóm hiển thị trong thư viện |
| `category` | text | `strength` \| `warmup` \| `mobility` |
| `mechanic` | text | `compound` \| `isolation` |
| `level` | text | `beginner` \| `intermediate` \| `advanced` |
| `movement_pattern` | text | `push_h` \| `push_v` \| `pull_h` \| `pull_v` \| `squat` \| `hinge` \| `lunge` \| `core` \| `carry` – dùng để đổi bài tương đương |
| `measure` | text | `reps` \| `time` \| `distance` |
| `progression_group`, `progression_level`, `unlock_criteria` | | Chuỗi bậc calisthenics |
| `default_rep_min`, `default_rep_max` | smallint | |
| `load_step_kg` | numeric(4,2) | Bước tăng tạ nhỏ nhất |
| `steps_vi`, `steps_en` | text[] | Hướng dẫn từng bước – **AuraFit tự viết** |
| `tips_vi`, `tips_en` | text[] | Lỗi hay gặp |
| `is_published` | bool | |

### `muscle_heads` – 37 phần cơ (v1.2, D-044)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `code` | text PK | `chest_upper`, `chest_middle`, `chest_lower`, `triceps_long`… |
| `muscle_code` | text FK `muscles` | Vùng chứa phần này |
| `name_vi`, `name_en` | text | "Ngực trên" |
| `base_recovery_hours` | smallint null | null = dùng giá trị của vùng |
| `sort_order` | smallint | Thứ tự hiển thị trong sheet chi tiết |

Danh sách đầy đủ 37 phần: `02-features/muscle-recovery.md` §1b.

### `exercise_muscle_heads` – bài tập nhấn vào phần cơ nào (v1.2)

PK (`exercise_id`, `head_code`).
- `stimulus` numeric(3,2): 0–1, ví dụ đẩy ngực dốc lên: ngực trên 1,0 · ngực giữa 0,6 · ngực dưới 0,2.
- `role`: `primary` \| `secondary` – để hiển thị chip cơ chính / cơ phụ.

### `exercise_muscles` – view cấp vùng (v1.2)

**View**, không còn là bảng. Lấy từ `exercise_muscle_heads`: mỗi vùng nhận mức kích thích cao nhất trong các phần của nó. Thư viện bài tập và màn chi tiết đọc view này.

### `exercise_equipment` – lọc "Bài tập theo dụng cụ"

PK (`exercise_id`, `equipment_code`). Một bài có thể có nhiều dụng cụ (ví dụ ghế + tạ đơn).

### `exercise_media` – GIF / video hướng dẫn (D-041)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `exercise_id` | uuid FK cascade | |
| `kind` | text | `gif` \| `mp4` \| `webp` \| `image` |
| `storage_path` | text | File lưu trong Supabase Storage (bucket `exercise-media`), **không link thẳng sang web khác** |
| `width`, `height`, `duration_ms` | int | |
| `variant` | text | `default` \| `kai` \| `mira` (sau này có bản nhân vật) |
| `source` | text | `own` \| `licensed` \| `open_license` |
| `provider` | text | Tên nhà cung cấp |
| `license` | text | Tên / mã giấy phép |
| `attribution` | text null | Dòng ghi công nếu giấy phép yêu cầu |
| `is_primary` | bool | |

**Không có dòng nào được thêm nếu chưa ghi rõ `source` và `license`.**

## 2. Dữ liệu người dùng

### `equipment_profiles`

`id`, `user_id`, `name`, `kind` (`gym` \| `home` \| `bodyweight`), `equipment_codes text[]` (mã trong `equipment`), `is_default`, `created_at`.

### `programs`

`id`, `user_id`, `goal_type` (`lose_fat` \| `recomp` \| `maintain` \| `gain_muscle`; giáo án cho `recomp` tạo như `gain_muscle`), `split` (`full_body` \| `upper_lower` \| `ppl`), `days_per_week`, `session_minutes`, `total_weeks`, `started_on`, `status` (`active` \| `completed` \| `archived`), `generator_version`, `created_at`.

### `planned_sessions`

`id`, `program_id` FK cascade, `user_id`, `week_no`, `day_of_week`, `name`, `is_deload`, `equipment_profile_id` FK null.

v1.6 (WRK-35):

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `start_time` | time null | Giờ định bắt đầu buổi, theo giờ địa phương của người dùng (`profiles.timezone`), phút chẵn (không có giây). Null = chưa đặt giờ |
| `remind_before_min` | smallint null | Nhắc trước bao nhiêu phút, 5–240. Null = không nhắc. Edge Function `send-reminders` đọc hai cột này cho buổi của hôm nay và tạo thông báo `workout_reminder` trong khoảng [giờ bắt đầu − số phút nhắc, giờ bắt đầu). **Giới hạn:** cron chạy 15 phút một lần, nên khoảng nhắc ngắn hơn 15 phút có thể rơi giữa hai lần chạy và bị bỏ lỡ khi app đang đóng. DB vẫn cho 5–240; app chỉ đưa lựa chọn từ 30 phút |

App sửa hai cột này bằng quyền chủ dữ liệu sẵn có (policy `planned_sessions_owner_all`, giống khi đổi `day_of_week`).

### `training_day_overrides` – thay đổi theo từng ngày (v1.5, WRK-24)

Một dòng cho mỗi ngày đã đổi; hoàn tác = xoá dòng. `action` là cách xử lý buổi đã lên lịch ngày đó:

| `action` | Ý nghĩa |
|---|---|
| `replace` | Bỏ buổi (môn thể thao tính thay buổi tập) |
| `shift` | Buổi này và mọi buổi sau lùi một ngày tập |
| `lighter` | Giữ buổi, bớt 1 set mỗi bài |
| `keep` | Giữ nguyên (chỉ ghi nhận hoạt động) |
| `move` | Dời buổi sang `to_date` |
| `swap` | Đổi chỗ với buổi của `to_date` |
| `instead` | (v1.6, WRK-36) Hôm nay tập buổi `replacement_session_id` thay cho buổi đã lên lịch. Không có `to_date` |

- `replacement_session_id` uuid null, FK `planned_sessions` **on delete cascade** (xoá buổi thay thế thì xoá luôn dòng đổi). Ràng buộc: có giá trị **khi và chỉ khi** `action = 'instead'`; buổi thay thế phải là buổi của chính người dùng (kiểm trong policy `training_day_overrides_owner_all`).
- `to_date` vẫn chỉ có với `move` / `swap` (ràng buộc `training_day_overrides_target_check` giữ nguyên).
- Index `training_day_overrides_replacement_idx` cho khoá ngoại mới.
- **Tập bù (WRK-47, không đổi cấu trúc):** các dòng cùng `batch_id`: ngày lỡ `replace`, ngày tập bù `instead` buổi đã lỡ, và nếu có buổi bị thay thì ngày trống `instead` buổi đó. `planned_session_id` của ngày lỡ cho biết buổi nào đã dời.

### `planned_exercises`

`id`, `planned_session_id` FK cascade, `exercise_id` FK, `sort_order`, `sets`, `rep_min`, `rep_max`, `target_load_kg`, `rest_sec`, `is_extra`.

### `workout_sessions`

`id`, `user_id`, `planned_session_id` FK null, `equipment_profile_id` FK null, `local_date`, `started_at`, `ended_at`, `readiness`, `readiness_applied`, `status` (`in_progress` \| `completed` \| `cancelled`), `feeling`, `logged_later` (bool, mặc định false – v1.4, WRK-26: buổi ghi bù hoặc đã sửa giờ hơn 15 phút; vẫn tính như buổi thường, chỉ thống kê thời gian thực bỏ qua).

Buổi `in_progress` không có set mới đủ lâu (WRK-26; mặc định 3 giờ, từ v1.8 admin đổi được 2–12 giờ, khoá `training` ở `09-admin.md`): `close-day` kết thúc buổi ở set cuối (`completed`), hoặc `cancelled` nếu chưa ghi set nào. Quy tắc ở `packages/core/src/workout/sessionEnd.ts`, app dùng chung. Buổi `completed` của giáo án xoay vòng đang chạy thì `programs.next_rotation_index` tiến một bước như khi bấm kết thúc. App và server chỉ sửa khi buổi còn `in_progress`, nên giờ kết thúc đã ghi không bị đè.

v1.8 (WRK-46):

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `idle_gap_min` | smallint null, 0–1440 | Khoảng lặng dài nhất không có set nào (phút), lúc kết thúc buổi và trước khi sửa giờ. Buổi bị kết thúc vì bỏ quên (`close-day` hoặc app): số phút từ set cuối tới lúc kết thúc, tối đa 1440. Null = không ghi (app cũ, buổi không có set); thống kê khi đó tính từ các set |

Khi một buổi rời trạng thái `in_progress` (bất kỳ máy nào, hoặc server), trigger `workout_sessions_drop_idle_push` xoá dòng `workout_idle` đang chờ trong `scheduled_pushes` của người đó.

### `set_logs`

`id`, `session_id` FK cascade, `user_id`, `exercise_id` FK, `set_no`, `load_kg`, `reps`, `duration_sec`, `rpe`, `is_warmup`, `completed_at`.

### `personal_records`

`id`, `user_id`, `exercise_id`, `kind` (`max_load` \| `est_1rm` \| `max_reps` \| `max_time` \| `progression_level`), `value`, `set_log_id`, `achieved_at`, `is_first` (v1.7). Server ghi.

- Mỗi buổi, mỗi bài, mỗi loại tối đa một dòng: giá trị tốt nhất của buổi, khi nó vượt mọi buổi trước.
- `is_first = true`: giá trị đầu tiên của loại đó, tức mốc xuất phát. Không đếm và không hiện là kỷ lục mới.
- Là dữ liệu suy ra từ `set_logs` của các buổi `completed` (`packages/core/src/workout/personalRecords.ts`). Mỗi đêm `close-day` dựng lại các bài tập trong 7 ngày gần nhất và các bài có set vừa bị xoá, nên set sửa, xoá hoặc ghi bù đều được tính đúng.
- `replace_personal_records(p_user, p_exercises, p_rows)`: thay toàn bộ dòng của các bài được nêu; chỉ `service_role` gọi được. Dòng `progression_level` không bị đụng tới.

### `muscle_recovery` – cache hồi phục theo phần cơ (chỉ server ghi)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id`, `head_code` | | PK (v1.2: đổi từ `muscle_code` sang `head_code`) |
| `fatigue` | numeric(5,2) | 0–100 tại `updated_at` |
| `last_trained_at` | timestamptz | |
| `recovered_at` | timestamptz | Dự kiến lúc hồi phục ≥ 80 % |
| `updated_at` | timestamptz | |

- Tính bằng `packages/core/workout/recovery` từ `set_logs` 7 ngày gần nhất.
- Màu vùng trên bản đồ = phần cơ có `fatigue` cao nhất trong vùng.
- "Vì sao?" không cần bảng riêng: đọc lại `set_logs` 7 ngày + `exercise_muscle_heads`.
- App tự tính lại theo thời gian thực từ cache này. Server cập nhật khi kết thúc buổi tập và trong `close-day`.
- Công thức: `02-features/muscle-recovery.md`.

## 3. RLS

- `muscle_groups`, `muscles`, `muscle_heads`, `equipment`, `exercises`, `exercise_muscle_heads`, `exercise_equipment`, `exercise_media`: mọi người đã đăng nhập được đọc; chỉ service role ghi.
- `equipment_profiles`, `programs`, `planned_*`, `workout_sessions`, `set_logs`: chủ dữ liệu toàn quyền.
- `personal_records`, `muscle_recovery`: chủ dữ liệu chỉ đọc.
- Storage `exercise-media`: công khai đọc (đã có giấy phép phân phối), chỉ service role ghi.

## 4. Index

- `exercises(group_code, is_published)`.
- `exercise_equipment(equipment_code)`.
- `exercise_muscle_heads(head_code)`.
- `set_logs(user_id, completed_at desc)`.
- `set_logs(user_id, exercise_id, completed_at desc)`.
- `personal_records(user_id, achieved_at desc)` (v1.7).

## 4b. Bổ sung v1.3 (D-048)

| Thay đổi | Cột / bảng | Chức năng |
|---|---|---|
| Thêm cột vào `muscles` | `default_sets_min` (10), `default_sets_max` (20), `overreach_sets` (25) – ngưỡng mặc định số set hiệu quả/tuần | WRK-13 |
| Bảng mới `muscle_volume_targets` | PK (`user_id`, `muscle_code`); `sets_min`, `sets_max`, `source` (`default` \| `auto` \| `manual`), `updated_at`. Người dùng hoặc app chỉnh theo thời gian | WRK-13 |
| Thêm cột vào `set_logs` | `rir` smallint null (0–5); `rpe` đã có | WRK-14 |
| Thêm cột vào `programs` | `schedule_mode` (`weekday` \| `rotation`), `next_rotation_index` | WRK-15 |
| Thêm cột vào `planned_sessions` | `rotation_index` smallint null (A = 0, B = 1…); `day_of_week` chỉ dùng khi `weekday` | WRK-15 |
| Thêm cột vào `exercises` | `default_rest_sec` (đa khớp 150, đơn khớp 75) | WRK-16 |
| Thêm cột vào `planned_exercises` | `backup_exercise_id` uuid FK null; `target_rir` smallint null | WRK-17, WRK-14 |
| Thêm cột vào `equipment_profiles` | `inventory` jsonb: `{ "bars": [{"type":"olympic","kg":20}], "plates_kg": [25,20,15,10,5,2.5,1.25], "dumbbells_kg": [2,4,…,30], "machines": {"<exercise_slug>": {"step_kg":5,"min_kg":5,"max_kg":100}}, "bands": [{"color":"red","kg_equiv":11}] }` | WRK-18 |
| Thêm cột vào `set_logs` | `added_load_kg` numeric null (tạ đeo thêm), `side` (`both` \| `left` \| `right`), `bands` jsonb null (danh sách dây dùng) | WRK-19 |
| Bảng mới `program_templates` (dùng chung) | `id`, `slug`, `name_vi`, `name_en`, `level`, `days_per_week`, `split`, `equipment_kind`, `description_vi/en` | WRK-20 |
| Bảng mới `program_template_sessions` | `id`, `template_id` FK, `rotation_index`, `name_vi`, `name_en` | WRK-20 |
| Bảng mới `program_template_exercises` | `id`, `session_id` FK, `exercise_id` FK, `sort_order`, `sets`, `rep_min`, `rep_max`, `target_rir`, `rest_sec`, `backup_exercise_id` | WRK-20 |

- RLS: 3 bảng `program_template*` là dữ liệu dùng chung, chỉ đọc; `muscle_volume_targets` chủ dữ liệu toàn quyền.
- `muscles.default_sets_*` là giá trị khởi điểm theo các phân tích gộp về liều–đáp ứng (`feature-backlog.md` [1][2]), không phải ngưỡng cố định cho mọi người.

## 5. Dữ liệu khởi tạo

[seed/exercises_v1.csv](seed/exercises_v1.csv) – **146 bài**: 90 bài gốc (10 bài mỗi nhóm cơ) và 56 bài thêm 12/2026 để mỗi loại dụng cụ đều có bài cho các nhóm cơ chính:
- có tên Việt / Anh, cơ chính, cơ phụ, dụng cụ, mức độ, có tập ở nhà được không;
- media gắn sau khi chốt nguồn có giấy phép (D-041);
- hệ số theo **phần cơ** cho 90 bài sẽ thêm vào `seed/exercise_muscle_heads_v1.csv` ở M5. Trước khi có, mức kích thích của vùng chia đều cho các phần trong vùng. Riêng nhóm ngực (12/2026): mọi bài có hệ số theo độ dốc ghế, migration `20261228090000` (đã áp 28/12).

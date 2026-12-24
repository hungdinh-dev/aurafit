# DB – Hồ sơ & cài đặt

**Phiên bản hiện tại:** v1 (thiết kế, chưa migrate) · **Chức năng:** ONB-01 → ONB-06 · **Mốc:** M0–M1

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1.5 | 2026-12-24 | `20261224090000_profile_accent.sql` | Thêm `profiles.accent` (UI-05); đã áp lên Supabase 24/12 |
| v1 | 2026-11-13 | `…_profile_init.sql` (M0), `…_profile_onboarding.sql` (M1) | Thiết kế đầu tiên |

## Bảng

### `profiles` – 1 dòng / người dùng

| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| `user_id` | uuid | PK, FK `auth.users` | |
| `username` | citext | unique, 3–20 ký tự `[a-z0-9_.]` | Dùng để kết bạn |
| `display_name` | text | | |
| `locale` | text | `vi` \| `en`, mặc định `vi` | |
| `timezone` | text | mặc định `Asia/Ho_Chi_Minh` | Dùng tính `local_date` |
| `sex` | text | `male` \| `female` | Cho công thức BMR |
| `birth_date` | date | | Tuổi tính từ đây, không lưu tuổi |
| `height_cm` | numeric(5,1) | 100–250 | |
| `activity_level` | text | `sedentary` \| `light` \| `moderate` \| `active` \| `very_active` | Hệ số TDEE |
| `experience_level` | text | `beginner` \| `intermediate` \| `advanced` | Cho giáo án |
| `body_fat_pct` | numeric(4,1) | null được | Không bắt buộc |
| `character` | text | `kai` \| `mira` | D-032 |
| `character_name` | text | mặc định theo nhân vật | |
| `accent` | text | null được; khoá bảng màu (`violet`…) hoặc `#RRGGBB` viết hoa | Màu riêng của tài khoản (UI-05). Null = theo màu mặc định của app. Quyền UPDATE riêng; không có trong `public_profiles` |
| `onboarding_completed_at` | timestamptz | | null = chưa xong |
| `created_at`, `updated_at` | timestamptz | | |

- Tạo tự động bằng trigger khi có `auth.users` mới.
- Cân nặng **không** nằm ở đây, mà ở `health_samples` (có lịch sử).

### `goals` – lịch sử mục tiêu

| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| `id` | uuid | PK | |
| `user_id` | uuid | FK | |
| `goal_type` | text | `lose_fat` \| `recomp` \| `maintain` \| `gain_muscle` | D-024; `recomp` = giảm mỡ + tăng cơ (NUT-18, migration `20261214000000`) |
| `pace` | text | `slow` \| `medium` \| `fast` \| `hard` \| `auto` | D-013. Từ NUT-17 là % cân nặng/tuần (giảm 0,25 / 0,5 / 0,75 / 1 %, tăng 0,1 / 0,25 / 0,5 %); `hard` (Cấp tốc) chỉ cho giảm mỡ, BMI ≥ 23, kiểm tra ở `@aurafit/core` |
| `target_weight_kg` | numeric(5,1) | null được | Cho "Về đích ngày…" |
| `target_date` | date | null được; chỉ khi có `target_weight_kg` và sau `effective_from` | Hạn chót "Muốn đạt trước khi nào?" (NUT-17). Null = không vội |
| `effective_from` | date | | Mục tiêu hiện tại = dòng mới nhất ≤ hôm nay |
| `created_at` | timestamptz | | |

### `coach_settings` – 1 dòng / người dùng

| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| `user_id` | uuid | PK | |
| `strictness` | text | `gentle` \| `standard` \| `hardcore` | |
| `strictness_changed_at` | timestamptz | | Giới hạn đổi 1 lần/tuần |
| `voice` | text | `bestie` \| `coach` \| `drama`, mặc định `bestie` | D-033 |
| `free_days_per_week` | smallint | 0–3 | D-035 |
| `free_day_mode` | text | `compensate` \| `no_compensate`, mặc định `compensate` | |
| `quiet_start`, `quiet_end` | time | | Mặc định theo giờ ngủ |
| `work_start`, `work_end` | time | null được | Giờ làm việc không nhắc (D-034) |
| `photo_quota_per_day` | smallint | mặc định 15 | Hạn mức AI |
| `activity_bonus_enabled` | boolean | not null, mặc định `true` | "Cộng calo ngày vận động nhiều" (HLT-08 FR-7): ngày vận động hơn mức thường cộng 50 % phần vượt, 50–500 kcal. Có quyền UPDATE riêng cho `authenticated` (migration `20261214010000`) |
| `updated_at` | timestamptz | | |

## RLS

- Chủ dữ liệu toàn quyền trên cả 3 bảng.
- Bạn bè chỉ đọc `username`, `display_name`, `character`, `character_name` qua view `public_profiles`, không đọc bảng gốc.

## Index

- `profiles(username)` unique.
- `goals(user_id, effective_from desc)`.

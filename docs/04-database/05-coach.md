# DB – Huấn luyện viên (game hoá)

**Phiên bản hiện tại:** v1.12 · **Chức năng:** COA-01 → COA-08 · **Mốc:** M4

> Toàn bộ bảng trong file này **chỉ server ghi** (Edge Function `close-day`, chạy bằng pg_cron). App chỉ đọc. Đây là thay đổi quan trọng nhất so với bản cũ.

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1.12 | 2026-12-30 | `20261230090000_training_rules.sql` | Thông báo đẩy hẹn giờ thêm `workout_idle` (cột `scheduled_pushes.params`, công tắc `finish_workout`). Chưa áp lên máy chủ |
| v1.11 | 2026-12-29 | `20261229110000_notes.sql` | Thông báo: thêm `note_reminder` (chủ đề mới `notes`), `weekly_meeting`. Đã áp 29/12 |
| v1.10 | 2026-12-29 | `20261229100200_tdee_reviews.sql` | Thông báo: thêm `tdee_proposed`, `intake_check`. Đã áp 29/12 |
| v1.9 | 2026-12-29 | `20261229100000_late_logging.sql` | Ghi bù 7 ngày (D-050): `daily_scores.result` thêm `incomplete`, cột `*_pts` tới 100, khoá mới trong `breakdown`, `shield_ledger.reason` thêm `refund`, hàm `apply_recompute_days()`. Đã áp 29/12 |
| v1.8 | 2026-12-21 | `20261221090000_session_start_time.sql` | Thông báo: thêm loại `workout_reminder` (chủ đề `workout`), xem §Thông báo |
| v1 | 2026-11-13 | `…_coach_init.sql` (M4) | Thiết kế đầu tiên |

## Bảng

### `daily_scores` – điểm ngày, 1 dòng / ngày

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id`, `local_date` | | PK |
| `nutrition_pts` | smallint | Điểm gốc 40 |
| `sleep_pts` | smallint | Điểm gốc 20 |
| `training_pts` | smallint | Điểm gốc 15 |
| `water_pts` | smallint | Điểm gốc 10 |
| `tasks_pts` | smallint | Điểm gốc 10 |
| `weight_pts` | smallint | Điểm gốc 5 |
| `penalty_pts` | smallint | Trừ khi vượt số ngày tự do |
| `total` | smallint | 0–100 |
| `result` | text | `excellent` \| `pass` \| `fail` \| `incomplete` (v1.9: chưa ghi món nào, `total` = 0; không đạt cũng không trượt) |
| `strictness` | text | Mức khắt khe lúc chấm (giữ lịch sử) |
| `is_free_day` | bool | |
| `shield_used` | bool | |
| `breakdown` | jsonb | Chi tiết để giải thích điểm, xem bảng dưới |
| `closed_at` | timestamptz | Lúc chốt lần đầu; tính lại không đổi cột này |

Phần chưa ghi (giấc ngủ, nước, cân nặng khi đến hạn, nhiệm vụ) không bị 0 điểm: điểm gốc của phần đó chia theo tỉ lệ cho các phần còn lại, nên một cột `*_pts` có thể vượt điểm gốc, tối đa 100 (v1.9). Luật chấm: `../02-features/gamification.md` §3.

Các khoá của `breakdown`:

| Khoá | Ý nghĩa |
|---|---|
| `record` | Bản ghi của ngày trong core (`DayRecord`): từng tiêu chí, ngày tự do, ngày nghỉ, `missing` = các phần chưa ghi (v1.9). `close-day` dựng lại lịch sử 37 ngày từ đây |
| `detail` | Điểm chi tiết của dinh dưỡng và giấc ngủ |
| `events`, `quests` | Sự kiện của ngày (kết quả, streak, phần thưởng); nhiệm vụ và XP của nhiệm vụ |
| `free_day`, `rest_day`, `tasks_redistributed` | Ngày tự do, ngày nghỉ (COA-09), không có nhiệm vụ nên đã chia lại điểm |
| `xp_gained` | XP đã cho ngày này, chỉ tăng |
| `streak_outcome`, `streak_after` (v1.9) | Ngày này làm gì với streak (`extended`, `held`, `pending` = đang đợi ghi bù, `protected`, `lost`, `none`); streak sau ngày đó |
| `coverage_pct` (v1.9) | Độ đầy đủ: phần trăm điểm gốc có dữ liệu để chấm |
| `excellent_rewarded` (v1.9) | Đã cho mảnh khiên ⭐ của ngày |
| `recomputed_at` (v1.9) | Lần tính lại gần nhất. Không có = chưa phải tính lại |
| `engine` | Luôn là `core` |

Ngày chốt trước v1.9 không có các khoá mới: hiểu là "chưa biết", không phải 0.

### `coach_state` – trạng thái hiện tại, 1 dòng / người dùng

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id` | uuid PK | |
| `xp` | bigint | Không bao giờ giảm |
| `level` | int | |
| `streak` | int | |
| `best_streak` | int | |
| `shields` | smallint | 0–3 |
| `shield_fragments` | smallint | 0–2 |
| `aura_score` | numeric(5,2) | Trung bình 30 ngày |
| `aura_tier` | text | `gray` \| `green` \| `blue` \| `purple` \| `gold` \| `red` |
| `mood` | text | `radiant` \| `sleepy` \| `thirsty` \| `hungry` \| `fired_up` \| `sad` \| `neutral` |
| `updated_at` | timestamptz | |

### `shield_ledger` – sổ cái khiên (kiểm tra được mọi thay đổi)

`id`, `user_id`, `delta_shields`, `delta_fragments`, `reason` (`excellent_day` \| `monthly_gift` \| `starter` \| `protect_streak` \| `free_day` \| `boss_reward` \| `refund`), `local_date`, `created_at`.

`refund` (v1.9): hoàn chiếc khiên đã dùng cho một ngày mà sau khi ghi bù thì đạt.

### `stat_snapshots` – chỉ số cứng theo ngày

PK (`user_id`, `local_date`, `stat`). `stat` ∈ `diet_discipline`, `protein`, `sleep`, `water`, `training`, `strength`, `body_progress`, `self_growth`; `value numeric(5,2)`.

### `quests` – nhiệm vụ huấn luyện viên

`id`, `user_id`, `local_date`, `code` (ví dụ `water_before_10`), `params jsonb`, `xp_reward`, `completed_at`.

### `boss_battles` – Boss tuần

`id`, `user_id`, `week_start date`, `boss_code` (`sugar_demon` \| `sloth` \| `night_owl` …), `hits_required`, `hits`, `won_at`, `reward jsonb`. Unique (`user_id`, `week_start`).

### `badges` (dùng chung) và `user_badges`

- `badges`: `code` PK, `name_key`, `description_key` (khoá i18n), `icon`, `rarity`.
- `user_badges`: PK (`user_id`, `badge_code`), `earned_at`.

### Thông báo (`notifications`, `notification_preferences`) – v1.5 → v1.11

Chi tiết từng lần đổi: `CHANGELOG.md` (migration `20261216000000`, `20261219000000`, `20261219100000`, `20261221090000`, `20261229100200`, `20261229110000`). Chữ hiển thị do app dịch từ `kind` + `params`.

| `kind` | Chủ đề (`private.notification_topic`) | Ai tạo |
|---|---|---|
| `meal_reminder`, `water_reminder`, `weigh_reminder` | `meal`, `water`, `weigh` | App (RLS) hoặc `send-reminders` |
| `intake_check` (v1.10, NUT-01) | `meal` | `close-day`: hai ngày liền ghi dưới sàn an toàn, hỏi có quên ghi món nào không. Tối đa một lần mỗi tuần. `params`: `from`, `to` |
| `workout_reminder` (v1.8, WRK-35) | `workout` | App (RLS) hoặc `send-reminders`: trước giờ bắt đầu của buổi hôm nay (`planned_sessions.start_time` − `remind_before_min`) |
| `note_reminder` (v1.11, NOT-01) | `notes` | Database (`queue_note_reminders()`, `10-notes.md`) lúc tới giờ người dùng đã đặt cho ghi chú. `params`: `note_id`, `title` (tối đa 120 ký tự), `time` (`HH:MM` hoặc null), `date`, `today` (`false` = ngày mai) |
| `streak_milestone`, `streak_protected`, `level_up`, `badge_earned`, `aura_tier_up`, `perfect_week` | `achievements` | `close-day` |
| `boss_spawned`, `boss_defeated` | `boss` | `close-day` |
| `tdee_proposed` (v1.10, HLT-03) | `weekly` | `weekly-review`: có đề nghị mức tiêu hao mới (`tdee_reviews`, `03-health.md`). `params`: `tdeeFrom`, `tdeeTo` |
| `weekly_meeting` (v1.11, HLT-07) | `weekly` | `weekly-review`: buổi hẹn tuần đang mở và tuần đó không có đề nghị calo (`11-weekly-rhythm.md`). `params` trống |
| `target_adjusted` | `weekly` | Không còn ai tạo (D-050: app không tự đổi mục tiêu). Giữ cho dòng đã có trong hộp thư |
| `friend_request`, `friend_accepted` | `friends` | Trigger kết bạn |

- Bốn loại nhắc của app (`meal`, `water`, `weigh`, `workout`) cùng tính vào giới hạn `notification_preferences.max_reminders_per_day` (mặc định 3). `note_reminder` không tính: người dùng tự đặt từng giờ.
- `muted_topics` (tắt hẳn) và `push_muted_topics` (chỉ để trong hộp thư) nhận thêm chủ đề `workout` từ v1.8, `notes` từ v1.11.
- **Giờ yên lặng**: thông báo chờ tới hết giờ yên lặng rồi gửi gộp một lần. Riêng `note_reminder` được đẩy đúng giờ, mỗi ghi chú một thông báo.

#### Thông báo đẩy hẹn giờ (`scheduled_pushes`)

Mỗi người tối đa một dòng cho mỗi loại; app ghi và xoá (chỉ chủ dữ liệu, tối đa 6 giờ tới), `send-push` xoá khi gửi. Không vào hộp thư.

| `kind` | Công tắc trong `push_muted_topics` | Mở | Ghi chú |
|---|---|---|---|
| `rest_done` | `rest_timer` | `/today` | Hết giờ nghỉ (WRK-22) |
| `focus_done` | `focus_timer` | `/tasks/focus` | Hết phiên tập trung (TSK-02) |
| `workout_idle` (v1.12, WRK-46) | `finish_workout` | `/train`, hoặc `link` app ghi | "Buổi tập còn đang chạy". Rơi vào giờ yên lặng thì bỏ, không gửi bù. Giữ trên dịch vụ đẩy 30 phút (hai loại kia 120 giây) |

Cột `params` (v1.12): jsonb object dưới 500 byte, mặc định `{}`. Với `workout_idle`: `title` (tên buổi, có thể thiếu), `minutes` (số phút chưa có set). Tắt công tắc thì dòng đang chờ bị xoá và dòng mới bị bỏ, không báo lỗi. Dòng `workout_idle` cũng bị xoá khi buổi kết thúc (`06-workout.md`).

## Chốt ngày và ghi bù (`close-day`, v1.9)

Chạy mỗi giờ. Ai vừa qua 03:00 theo giờ của mình thì ngày hôm trước (D) được chốt, lần lượt:

1. Buổi tập quên bấm kết thúc được kết thúc (WRK-26, `06-workout.md`).
2. Kỷ lục của các bài vừa tập được dựng lại từ các set (WRK-07, `06-workout.md`).
3. Bảy ngày trước đó (D−7 … D−1) được tính lại từ dữ liệu gốc, ghi bằng `apply_recompute_days()`.
4. D được chốt từ trạng thái vừa tính lại, ghi bằng `apply_close_day()` (mỗi ngày chỉ chốt một lần).

Bước 1–3 lỗi thì ghi vào log và D vẫn được chốt. Chỉ khi trạng thái đã đổi giữa chừng, hoặc không biết bước 3 đã ghi xong chưa, người đó đợi lần chạy sau.

Khi tính lại (`packages/core/src/coach/recompute.ts`):

- Việc **phải làm** của ngày (buổi tập theo lịch, nhiệm vụ, có cần cân không) giữ như lần chốt đầu; việc **đã làm** luôn đọc lại.
- Ngày tập được cộng thêm mục tiêu nước, cùng một luật với app (`isTrainingDay` trong `packages/core`): có buổi tập đã xong, hoặc lịch của chương trình có buổi. Chưa có chương trình thì theo các ngày tập gym trong lần khảo sát mới nhất (`survey_responses`).
- Điểm và kết quả theo dữ liệu, lên hoặc xuống. XP, cấp, streak cao nhất, mảnh khiên, nhiệm vụ, huy hiệu, boss đã hạ không bị lấy lại.

`apply_recompute_days(p jsonb) → boolean`, chỉ `service_role` gọi được, một giao dịch, dùng chung khoá với `apply_close_day()`:

- `p.base` là `coach_state` lúc bắt đầu tính. Trạng thái hiện tại đã khác thì trả `false` và không ghi gì; lần chạy sau tính lại từ đầu.
- Chỉ nhận ngày đã chốt; có một ngày chưa chốt thì báo lỗi và không ghi gì.
- Ghi `daily_summaries`, `daily_scores`, `stat_snapshots`, nhiệm vụ đã xong, boss, sổ cái khiên, huy hiệu và `coach_state`.
- Cấu trúc của `p`: `RecomputePayload` trong `supabase/functions/close-day/types.ts`.

## RLS

- Chủ dữ liệu **chỉ đọc** mọi bảng ở trên. Không có policy insert/update cho người dùng.
- `badges`: mọi người đã đăng nhập được đọc.
- Bạn bè đọc `streak`, `aura_tier`, `mood` qua view `public_coach_state` (cho streak đôi, hiển thị bạn bè).

## Index

- `daily_scores` dùng khoá chính.
- `shield_ledger(user_id, created_at)`.
- `quests(user_id, local_date)`.

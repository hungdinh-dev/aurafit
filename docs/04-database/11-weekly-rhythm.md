# DB – Nhịp tuần

**Phiên bản hiện tại:** v1 (chưa áp lên Supabase) · **Chức năng:** PRG-07 (việc của tuần), HLT-07 (buổi hẹn tuần), HLT-03 (dữ liệu cho ước tính calo)

> App được tự ghi ba bảng này, vì `close-day` không đọc chúng: không dòng nào ở đây làm đổi điểm, XP, streak hay khiên.

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1 | 2026-12-29 | `20261229110100_weekly_rhythm.sql` | Thêm `weekly_plans`, `weekly_meetings`, `intake_day_marks`. Chưa áp lên Supabase |

## Bảng

`week_start` luôn là **Thứ Hai**.

### `weekly_plans` – việc đã chọn cho một tuần (PRG-07)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id`, `week_start` | uuid, date | PK |
| `tasks` | jsonb | Mảng 1–4 việc, tối đa 1.000 byte. Ví dụ `{ "code": "bedtime", "target": 5, "atMin": 1395 }`. Mã và ý nghĩa: `packages/core/src/coach/weeklyTasks.ts` |
| `source` | text | `edit` (sửa tay trong Kế hoạch) \| `meeting` (chốt ở buổi hẹn tuần) |
| `created_at`, `updated_at` | timestamptz | |

- Tuần chưa có dòng: app dùng việc của tuần gần nhất đã lưu, chưa lưu lần nào thì dùng việc mặc định của core.
- Tiến độ không lưu ở đây. App đếm từ những gì đã ghi, nên sửa bữa ăn thì tiến độ đổi theo.

### `weekly_meetings` – buổi hẹn tuần đã xong (HLT-07)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id`, `week_start` | uuid, date | PK. Tuần được nhìn lại, không phải tuần tới |
| `choice` | text | Cho tuần tới: `keep` (giữ) \| `add` (thêm một việc) \| `lighter` (nhẹ hơn) \| `thin` (tuần thiếu dữ liệu, chọn một việc) |
| `finding` | text null | Điều đã cho xem: `sleep_kcal`, `weekend_kcal`, `training_protein`, `training_sleep`. Là mối liên hệ, không phải nguyên nhân |
| `finding_answer` | text null | Người dùng thấy đúng không: `yes` \| `no` |
| `facts` | jsonb | Các con số đã hiện, để đọc lại vẫn như cũ. Tối đa 4 KB, tính trên chữ JSON mà Postgres lưu (có dấu cách sau `:` và `,`) |
| `completed_at` | timestamptz | |

### `intake_day_marks` – người dùng nói gì về nhật ký ăn của một ngày

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id`, `local_date` | uuid, date | PK |
| `mark` | text | `skip` = hôm đó ghi thiếu, bỏ qua \| `complete` = ăn ít thật, đã ghi đủ |
| `created_at` | timestamptz | |

Chỉ dùng cho ước tính mức tiêu hao (`weekly-review`) và trung bình tuần. **Không bao giờ** ảnh hưởng điểm hay streak. `complete` ở ngày chưa ghi món nào không có tác dụng.

## Buổi hẹn tuần và server

Edge Function `weekly-review` (`supabase/README.md` §4):

- **Tối Chủ nhật từ 20:00** (giờ của người dùng): ghi `tdee_reviews` như trước. Tuần đó không có đề nghị calo thì gửi lời mời `weekly_meeting` khi: buổi hẹn đang mở theo `meetingDue` của core (tuần 1 của kế hoạch đã bắt đầu, tuần này chưa hẹn), tuần này có ít nhất một ngày ghi món, và không trong ngày nghỉ (COA-09). Mỗi tuần một lần. Người dùng xoá lời mời thì không gửi lại.
- **Trong buổi hẹn**, từ Chủ nhật tới hết Thứ Tư, app gọi `{ "action": "review", "week_end": "<Chủ nhật>" }`: server tính lại tuần đó với những gì vừa ghi bù và vừa đánh dấu. Đề nghị đã được trả lời thì giữ nguyên.

## RLS

- Chủ dữ liệu xem, thêm, sửa. Chỉ `intake_day_marks` được xoá (bỏ đánh dấu). `anon` không có quyền.
- `export_my_data()` tự lấy cả ba bảng theo cột `user_id`; xoá tài khoản thì xoá theo.

## Index

- Cả ba bảng dùng khoá chính.

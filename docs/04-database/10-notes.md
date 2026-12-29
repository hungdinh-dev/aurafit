# DB – Ghi chú

**Phiên bản hiện tại:** v1 (chưa áp lên Supabase) · **Chức năng:** NOT-01, NOT-02 (mã đề xuất)

> Ghi chú không thuộc phần tập luyện. Lịch chung hiện ghi chú bên cạnh buổi tập, nhưng hai bên không dùng chung bảng nào.

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1 | 2026-12-29 | `20261229110000_notes.sql` | Bảng `notes`, hàm `queue_note_reminders()`, hai loại thông báo mới. Chưa áp lên Supabase |

## Bảng

### `notes` – mỗi dòng một ghi chú

| Cột | Kiểu | Ai ghi | Ghi chú |
|---|---|---|---|
| `id` | uuid PK | App (chỉ lúc tạo) | App tự sinh mã: gửi lại không tạo dòng thứ hai, "Hoàn tác" đưa đúng ghi chú vừa xoá trở lại |
| `user_id` | uuid | Tự điền | Người đang đăng nhập. Xoá tài khoản thì xoá theo |
| `title` | text, 1–300 ký tự | App | Database bỏ khoảng trắng hai đầu trước khi kiểm tra |
| `due_date` | date null | App | Ngày của ghi chú |
| `due_time` | time null | App | Giờ địa phương, phút chẵn. Phải có ngày. Trống = cả ngày |
| `remind_before_min` | int null | App | Nhắc trước bao nhiêu phút: 0, 10, 30, 60 hoặc 1440 (một ngày). Phải có ngày. Trống = không nhắc |
| `remind_at` | timestamptz null | **Server** | Lúc sẽ nhắc. Trống = không còn gì để nhắc |
| `reminded_at` | timestamptz null | **Server** | Lúc đã xử lý lời nhắc |
| `done_at` | timestamptz null | App | Lúc đánh dấu xong |
| `created_at`, `updated_at` | timestamptz | App, trigger | `created_at` giữ thứ tự khi hoàn tác |

App không có quyền ghi `remind_at`, `reminded_at`, `user_id`, `updated_at`. Vì `id` không sửa được, app tạo ghi chú bằng lệnh thêm có bỏ qua dòng trùng (`ignoreDuplicates`), không dùng upsert ghi đè.

### Lúc nào nhắc (trigger `private.notes_before_write`)

- Giờ của ghi chú trừ `remind_before_min`, theo múi giờ của người dùng (`profiles.timezone`). Ghi chú không có giờ: tính từ **08:00** (quy tắc của mình).
- Lúc nhắc đã qua nhưng ghi chú chưa tới giờ: nhắc đúng giờ của ghi chú. Cả hai đã qua: không nhắc.
- Đổi ngày, giờ hoặc mức nhắc thì tính lại và được nhắc lần nữa. Sửa chữ, đánh dấu xong rồi bỏ đánh dấu thì không nhắc lại.
- Đổi múi giờ trong hồ sơ: các lời nhắc chưa tới được dời theo, 08:00 vẫn là 08:00 trên đồng hồ của người dùng.
- Cùng quy tắc với `reminderAt` trong `packages/core/src/notes`, để app hiện trước được giờ nhắc.

### Từ lời nhắc tới thông báo: `queue_note_reminders() → integer`

`send-push` gọi hàm này đầu tiên trong mỗi lượt chạy. `private.push_work_due()` (kiểm tra mỗi phút) trả `true` khi có ghi chú tới giờ, nên không cần thêm lịch cron.

- Lấy tối đa 500 ghi chú đang mở có `remind_at` đã tới, ghi `reminded_at`, rồi tạo thông báo `note_reminder` (`05-coach.md`, phần Thông báo) và trả về số thông báo đã tạo.
- Trễ hơn **3 giờ** (ví dụ cron ngừng chạy): chỉ đánh dấu, không gửi. Ghi chú vẫn hiện là quá hạn trong app.
- Người đã tắt chủ đề `notes`: chỉ đánh dấu, không tạo thông báo.
- Hai lượt chạy chồng nhau không gửi hai lần: lượt sau bỏ qua dòng đang bị khoá, và `dedupe_key` (`note:<id>:<thời điểm nhắc>`) là duy nhất.
- Tới giờ là đẩy, **kể cả trong giờ yên lặng**, vì người dùng tự đặt giờ đó. Mỗi ghi chú một thông báo, không gộp.

Ghi chú là chữ riêng tư. Tiêu đề (tối đa 120 ký tự) chỉ nằm trong thông báo của chính chủ, không vào nhật ký của server.

## RLS

- Chủ dữ liệu xem, thêm, sửa, xoá ghi chú của mình, với các cột ghi ở bảng trên. `anon` không có quyền.
- `queue_note_reminders()`: chỉ `service_role`.
- `export_my_data()` tự lấy bảng này theo cột `user_id`.

## Index

- `notes(user_id, done_at, due_date)`: danh sách đang mở và đã xong.
- `notes(remind_at)`, chỉ gồm ghi chú còn phải nhắc: câu kiểm tra mỗi phút gần như không tốn gì.

# DB – Quản trị

**Phiên bản hiện tại:** v3 · **Chức năng:** ADM-02, ADM-03, ADM-06, ADM-07, ADM-12, ADM-16, ADM-17, ADM-22

> File này có phần đo lường sử dụng (v1) và các trang quản trị nhóm A (v2). Các bảng quản trị làm trước đó (`admin_users`, `app_config_versions`, `app_config_drafts`, `admin_audit_log`, `survey_responses`) mô tả ở `supabase/README.md` §8.

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1 | 2026-12-29 | `20261229100300_usage_events.sql` | Thêm `usage_events`. Đã áp 29/12 |
| v2 | 2026-12-29 | `20261229130000_admin_pages.sql` | Thêm `feedback_handling`, 8 hàm `admin_*` cho 7 trang quản trị, index theo ngày. Đã áp 29/12 |
| v3 | 2026-12-30 | `20261230090000_training_rules.sql` | Cấu hình thêm khoá `training`; hàm `admin_training_gaps()` (ADM-22). Chưa áp lên máy chủ |

## Bảng

### `usage_events` – màn nào được mở, lỗi nào xảy ra (ADM-02)

Mỗi dòng là một màn được mở, một thao tác có tên hoặc một lỗi của người đã đăng nhập. **Không lưu món ăn, cân nặng, ghi chú, chữ tìm kiếm hay tham số trên đường dẫn.**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | bigint | Tự tăng |
| `user_id` | uuid | Mặc định là người đang đăng nhập. Xoá tài khoản thì xoá theo |
| `kind` | text | `screen` \| `action` \| `error` |
| `name` | text, 1–80 ký tự | Mẫu của màn, ví dụ `exercises/[slug]`, hoặc mã cố định. Ràng buộc chỉ nhận chữ không dấu, số và `_ ( ) . / : [ ] -`, nên câu có dấu cách hoặc dấu tiếng Việt bị từ chối |
| `detail` | text null, tối đa 300 ký tự | Chỉ có ở dòng `error`: tên lỗi, câu báo lỗi đã làm sạch, dòng mã đầu tiên |
| `app_version` | text, tối đa 40 ký tự | Bản build của app |
| `created_at` | timestamptz | |

- `close-day` xoá dòng cũ hơn **180 ngày** mỗi lần chạy.
- `export_my_data()` tự lấy bảng này theo cột `user_id`.

## Quy tắc tập luyện (v3, ADM-22)

`app_config_versions` và `app_config_drafts` nhận thêm khoá `training` (cùng cơ chế nháp, phát hành, lịch sử, quay lại với `survey` và `theme`). `get_client_config()` trả thêm `training` (`{version, body}` hoặc null).

`body`: `{"remind": true, "remindAfterMin": 45, "autoEndHours": 3}` – bật hỏi và nhắc; số phút không có set mới (15–120, bước 5); số giờ server tự kết thúc buổi (2–12). Đây là quy tắc của mình, không phải số khoa học. Giới hạn kiểm ở `packages/core/src/workout/trainingRules.ts`; database chỉ kiểm khoá. Chưa phát hành hoặc body không hợp lệ thì app và `close-day` dùng mặc định.

`admin_training_gaps()` (vai trò owner, admin, content_editor): xét 50 buổi `completed` mới nhất trong 90 ngày, có ít nhất một set và không phải ghi bù. Khoảng lặng = `idle_gap_min`, thiếu thì là khoảng dài nhất giữa hai set hoặc từ set cuối tới `ended_at`. Trả `{sessions, days: 90, asked: [{minutes, sessions}]}` cho các ngưỡng 15, 20 … 120. Chỉ có số đếm, không id, không tên, không số người.

## RLS

- Chủ dữ liệu được thêm và đọc dòng của mình; không sửa, không xoá.
- `anon` không có quyền. Tổng hợp cho quản trị chạy bằng `service_role`.

## Index

- `usage_events(created_at)` – để xoá dòng cũ.
- `usage_events(user_id, created_at desc)`.

## Trang quản trị nhóm A (v2)

### `feedback_handling` – xử lý phản hồi (ADM-16)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `feedback_id` | uuid, khoá chính | Trỏ tới `feedback`, xoá phản hồi thì xoá theo |
| `status` | text | `new` \| `in_progress` \| `done`, mặc định `new`. Chưa có dòng = `new` |
| `note` | text null, tối đa 500 ký tự | Ghi chú nội bộ |
| `handled_by` | uuid null | Admin xử lý; xoá tài khoản admin thì để trống |
| `handled_at` | timestamptz | |

RLS bật, không có policy, `anon` và `authenticated` không có quyền. Tách khỏi `feedback` và không có cột `user_id` để `export_my_data()` không trả ghi chú nội bộ cho người dùng.

### Hàm (RPC)

Tất cả là `security definer`, kiểm tra vai trò trước (`not_admin`), trả `jsonb`, chỉ `authenticated` được gọi. "Ngày" là ngày theo giờ Việt Nam. Giá trị không biết là `null`, không phải 0. Không hàm nào trả số liệu sức khoẻ, tên món, chữ trong ghi chú, ảnh hay địa chỉ email đầy đủ.

| Hàm | Vai trò | Trả về |
|---|---|---|
| `admin_overview(p_days)` | owner, admin, analyst, support | Tài khoản, người hoạt động theo ngày, bữa ăn theo nguồn, lượt AI và chi phí, màn được mở, việc cần làm |
| `admin_ai_usage(p_days)` | owner, admin, analyst | Tổng lượt, lỗi, token, chi phí, p50 / p95, theo ngày, theo loại và model, số báo AI sai, 20 lượt không thành công mới nhất |
| `admin_system_health()` | owner, admin | Cron, phản hồi HTTP, chốt ngày, push, xoá tài khoản, dung lượng database và kho ảnh, lỗi app 7 ngày |
| `admin_feedback_list(p_status, p_kind, p_before, p_limit)` | owner, admin, support | Số lượng theo trạng thái, danh sách phản hồi mới nhất trước |
| `admin_feedback_update(p_id, p_status, p_note)` | owner, admin, support | Phản hồi sau khi cập nhật. Ghi chú gửi trống thì xoá ghi chú cũ |
| `admin_users_list(p_query, p_filter, p_offset, p_limit)` | owner, admin, support | Danh sách tài khoản (mã `u_xxxx`, email đã che). Tìm chỉ khớp đúng cả email, username hoặc id |
| `admin_sign_ins(p_days, p_before, p_limit)` | owner, admin | Lần đăng nhập thành công từ `auth_events`, đánh dấu thiết bị mới |
| `admin_audit_list(p_action, p_before, p_limit)` | owner, admin | Nhật ký thao tác quản trị, lọc theo nhóm `config`, `feedback`, `users` |

`days` chỉ nhận 7, 30, 90 (khác thì `invalid_range`); bộ lọc lạ thì `invalid_filter`; `p_limit` nằm trong 1–100.

**Người hoạt động trong ngày** (quy tắc của mình): có ít nhất một dòng ngày đó ở `meal_entries`, `health_samples`, `workout_sessions` (không tính buổi huỷ) hoặc `task_logs`.

**Nhật ký:** cập nhật phản hồi ghi `feedback.update` (trạng thái, ghi chú có đổi hay không, không lưu chữ ghi chú). Mỗi lần tìm người dùng ghi `users.search` (tìm bằng gì, có thấy không, không lưu chữ đã tìm).

### Index thêm

`ai_requests(created_at)`, `meal_entries(local_date)`, `health_samples(local_date)`, `workout_sessions(local_date)`, `task_logs(local_date)`, `notifications(created_at)`.

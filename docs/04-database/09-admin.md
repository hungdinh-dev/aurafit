# DB – Quản trị

**Phiên bản hiện tại:** v1 (chưa áp lên Supabase) · **Chức năng:** ADM-02

> File này chỉ có phần đo lường sử dụng. Các bảng quản trị làm trước đó (`admin_users`, `app_config_versions`, `app_config_drafts`, `admin_audit_log`, `survey_responses`) mô tả ở `supabase/README.md` §8.

## Lịch sử phiên bản

| Phiên bản | Ngày | Migration | Thay đổi |
|---|---|---|---|
| v1 | 2026-12-29 | `20261229100300_usage_events.sql` | Thêm `usage_events`. Chưa áp lên Supabase |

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

## RLS

- Chủ dữ liệu được thêm và đọc dòng của mình; không sửa, không xoá.
- `anon` không có quyền. Tổng hợp cho quản trị chạy bằng `service_role`.

## Index

- `usage_events(created_at)` – để xoá dòng cũ.
- `usage_events(user_id, created_at desc)`.

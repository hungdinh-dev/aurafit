# Áp dụng backend đợt 3–4 lên Supabase

Brief cho phiên Claude Code CLI chạy trong thư mục này (cùng phiên đã dựng database theo `.claude/aurafit-db-setup.md`). Trả lời người dùng bằng tiếng Việt.

## Quy tắc

- Project: `benfpcvucjkcfsjvuflv`. Chỉ dùng server MCP `supabase` trong `.mcp.json` (tool `mcp__supabase__*`). Không dùng connector claude.ai "Supabase" (tài khoản cũ).
- Gọi `mcp__supabase__get_project_url` trước: phải ra `https://benfpcvucjkcfsjvuflv.supabase.co`, khác thì dừng và báo.
- Không commit, không push, không đổi nhánh, không stash. Chỉ sửa `packages/db` (bước 5) và báo lại.
- Không đưa secret vào chat hay git. Secret do người dùng tự đặt trong Dashboard.
- Mỗi bước: làm xong thì báo ngắn kết quả rồi mới sang bước sau. Lỗi thì dừng, báo lỗi nguyên văn.

## Các bước

1. **Kiểm tra trạng thái.** `list_migrations`: phải đã có 15 migration cũ (đến `20261210041000_data_api_grants`). Trong Vault đã có `project_url`; hỏi người dùng đã đặt `cron_secret` (Vault) và `CRON_SECRET` (Edge Function secrets) chưa – nếu chưa thì làm bước 2–3 trước, bỏ qua bước 4 và nhắc lại cuối cùng.

2. **Áp dụng 3 migration theo thứ tự** (đọc kỹ từng file trước khi áp dụng, dùng `apply_migration` với đúng tên file không có phần số):
   - `supabase/migrations/20261210050000_workout_session_reflection.sql` – thêm `workout_sessions.session_rpe`, `note`.
   - `supabase/migrations/20261210060000_account_privacy.sql` – bảng `consent_records`, `auth_events`, `account_deletions`; các RPC `record_sign_in`, `my_sessions`, `revoke_my_session`, `my_sign_in_history`, `export_my_data`; **tạo lại policy `meal_entries_select` và `meal_items_select`** (bạn bè không thấy bữa của người chọn "Story: Chỉ mình tôi").
   - `supabase/migrations/20261210070000_feedback.sql` – bảng `feedback` (chỉ insert, giới hạn 20/ngày).
   Sau đó chạy thử bằng `execute_sql` (chỉ đọc): `select proname from pg_proc where proname in ('my_sessions','revoke_my_session','my_sign_in_history','record_sign_in','export_my_data');` và kiểm tra quyền xoá: `select has_table_privilege('postgres', 'auth.sessions', 'DELETE');` (`revoke_my_session` cần quyền này – nếu `false` thì báo, đừng tự sửa).

3. **Deploy 2 Edge Function** `export-data` và `delete-account` từ `supabase/functions/` (đọc `supabase/config.toml`: `export-data` có `verify_jwt = true`, `delete-account` có `verify_jwt = false` vì tự kiểm JWT hoặc cron secret). Nếu cần gói file như lần trước thì dùng `supabase/scripts/bundle-functions.mjs`. Sau đó `list_edge_functions` để xác nhận cả hai ACTIVE. Secret tuỳ chọn `ACCOUNT_DELETION_GRACE_DAYS` (mặc định 30) – không cần đặt nếu giữ 30 ngày.

4. **Lên lịch 2 cron** (chỉ khi `cron_secret` đã có trong Vault): chạy đúng 2 câu `select cron.schedule(...)` trong phần chú thích cuối file `20261210060000_account_privacy.sql` (`auth-events-cleanup-daily` lúc 03:20 và `delete-account-purge-daily` lúc 03:40 giờ Việt Nam). Sau đó `select jobname, schedule from cron.job;` để xác nhận.

5. **Tạo lại type** `@aurafit/db` (`generate_typescript_types`), ghi đè file type trong `packages/db` như lần trước, rồi chạy `npx tsc --noEmit` trong `apps/mobile` và báo kết quả (không tự sửa code app nếu có lỗi – chỉ báo).

6. **Advisors.** `get_advisors` loại security và performance; báo những cảnh báo MỚI liên quan tới các bảng/hàm vừa thêm.

7. **Việc người dùng tự làm trong Dashboard** (chỉ nhắc, không làm thay):
   - Authentication → Providers / Sign In: bật **Manual linking** (nút "Liên kết Google" cần).
   - Authentication → Emails: xem mẫu email "Change email address" và bật "Secure email change"; link đổi email quay về `/auth/callback` (đã có trong Redirect URLs).
   - Nếu chưa làm: `cron_secret` trong Vault, `CRON_SECRET`, `GEMINI_API_KEY`, `AI_*` trong Edge Function secrets, rồi quay lại bước 4.

Cuối cùng báo tóm tắt: migration nào đã áp dụng, function nào ACTIVE, cron nào đã lên lịch, type đã tạo lại chưa, cảnh báo advisors mới, và việc người dùng còn phải làm.

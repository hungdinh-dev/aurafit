# Dựng database AuraFit trên project Supabase mới

Brief cho phiên Claude Code CLI chạy trong thư mục này. Trả lời người dùng bằng tiếng Việt.

## Bối cảnh

- Project Supabase mới, còn trống: `benfpcvucjkcfsjvuflv` (Singapore, tài khoản Supabase **mới**).
- Chỉ dùng server MCP `supabase` khai báo trong `.mcp.json` ở gốc repo (tool `mcp__supabase__*`, đã khoá vào project mới bằng `project_ref`).
- **Không bao giờ** dùng connector claude.ai tên "Supabase" (tool dạng `mcp__claude_ai_Supabase__*`). Connector đó đăng nhập tài khoản **cũ**, đang giữ `logix`, `brain-rizz` và `aurafit` cũ (`xtqdgpwgeifjvwcudtom`, đang pause). Không đụng tới các project đó.
- Worktree này đang ở nhánh `claude/aurafit-web-app-plan-01d119` và có nhiều thay đổi chưa commit. Không commit, không push, không đổi nhánh, không stash, không sửa file ngoài phạm vi việc này.
- Không đưa secret vào chat hay git.

## Các bước

1. Gọi `mcp__supabase__get_project_url`. Phải ra `https://benfpcvucjkcfsjvuflv.supabase.co`, nếu khác thì dừng lại và báo. Sau đó gọi `list_tables` và `list_migrations` để chắc database đang trống.
2. Áp 13 file trong `supabase/migrations/` theo thứ tự tên file bằng `apply_migration`. Tham số `name` là tên file, bỏ phần timestamp và đuôi `.sql`. Gặp lỗi đầu tiên thì dừng và báo.
3. Nạp seed bằng `execute_sql`, theo thứ tự: `supabase/seed/01_catalog.sql`, `02_exercises.sql`, `03_program_templates.sql`. File lớn thì chia thành nhiều phần. Xong thì đếm số dòng để đối chiếu: 37 nhóm cơ, 7 template, xem thêm `supabase/README.md` §2.
4. Deploy 4 Edge Function trong `supabase/functions/` (`analyze-meal`, `analyze-text`, `close-day`, `weekly-review`), kèm các file import từ `_shared/`. Đặt `verify_jwt` theo `supabase/config.toml`: `true` cho `analyze-meal` và `analyze-text`, `false` cho `close-day` và `weekly-review`.
5. Cron:
   - `20261113001000_close_day_cron.sql` và `20261116020000_cron_token_check.sql` tạo hàm `private.invoke_edge_function`. Hàm này đọc vault secret `project_url` và `cron_secret`; còn các function đọc secret `CRON_SECRET`.
   - `project_url` không phải bí mật, nên tự đặt được: `https://benfpcvucjkcfsjvuflv.supabase.co`.
   - Người dùng tự đặt trong Dashboard: vault `cron_secret`; Edge Function secret `CRON_SECRET` (cùng giá trị với `cron_secret`), `GEMINI_API_KEY`, và các biến `AI_*` có trong `.env.example`.
   - Chờ người dùng báo "xong" rồi mới bật hai lịch đang bị comment trong migration: `close-day-hourly` (`'5 * * * *'`) và `weekly-review-hourly-sunday` (`'15 * * * 0,1'`).
6. Chạy `get_advisors` cho cả `security` lẫn `performance`. Vấn đề thật thì sửa bằng một file migration mới trong `supabase/migrations/` rồi áp. Mục nào để lại thì liệt kê và giải thích.
7. Chạy `generate_typescript_types`, so với types trong `packages/db`. Chỉ cập nhật nếu schema khác.
8. Thử từ phía app. `apps/mobile/.env` (đã bị git bỏ qua) có sẵn URL và publishable key mới. Nạp file đó trong bash rồi gọi:
   - `curl "$EXPO_PUBLIC_SUPABASE_URL/rest/v1/profiles?select=user_id&limit=1" -H "apikey: $EXPO_PUBLIC_SUPABASE_ANON_KEY"`. Phải ra HTTP 200 và `[]`, không phải 404.
   - Gọi thêm một bảng catalog công khai đã có seed.
9. Báo lại cho người dùng:
   - đã áp những gì, số dòng seed, các function đã deploy, trạng thái cron, kết quả advisor;
   - những việc người dùng còn phải làm trong Dashboard: bật Google provider với redirect URI `https://benfpcvucjkcfsjvuflv.supabase.co/auth/v1/callback`, mẫu email OTP, Site URL và Redirect URLs cho domain Cloudflare Pages sau này. Xem `docs/03-design/m0-checklist.md` và `docs/03-design/backend-config-plan.md`.

## Xong khi

- Toàn bộ migration và seed đã áp.
- 4 function đã deploy.
- Cron đã chạy, hoặc ghi rõ đang chờ người dùng đặt secret.
- Advisor sạch hoặc có giải thích.
- Gọi REST từ phía app trả về 200.

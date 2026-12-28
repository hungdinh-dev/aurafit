# Cấu hình backend cho bản web: Auth & phân quyền (đề xuất – chờ xác nhận)

> Cập nhật: 09/12/2026 · Đi kèm `web-first-plan.md`. Áp dụng cho **cả hai hướng làm web** (Expo web hoặc Vite): backend không phụ thuộc cách làm giao diện.
> Project Supabase: `aurafit` (`benfpcvucjkcfsjvuflv`, tài khoản mới 12/2026; project cũ `xtqdgpwgeifjvwcudtom` đang tạm dừng). Các mục ghi "kiểm tra" cần thử lại trên Dashboard lúc làm vì giao diện / giới hạn của Supabase và Google có thể đổi.

---

## 0. Hiện trạng (đã kiểm tra trên nhánh `dev` + project thật)

| Phần | Trạng thái |
|---|---|
| RLS | **49/49 bảng** bật RLS, **76 policy**, mặc định chặn; policy dùng `(select auth.uid())` |
| Bảng chỉ server ghi | 12 bảng: `daily_scores`, `coach_state`, `shield_ledger`, `stat_snapshots`, `quests`, `boss_battles`, `user_badges`, `daily_summaries`, `ai_requests`, `personal_records`, `muscle_recovery`, `duo_streaks` |
| Catalog | Bài tập, cơ, dụng cụ, giáo án mẫu, mẫu nhiệm vụ, huy hiệu, mã vạch: chỉ đọc cho người đã đăng nhập |
| Bạn bè | Chỉ đọc bữa `is_shared` **hôm nay** (+ món, cảm xúc); thông tin bạn qua 2 view `public_profiles`, `public_coach_state` |
| Storage | `meal-photos`, `task-photos`: riêng tư, thư mục `<user_id>/`, ≤ 5 MB, chỉ ảnh. `exercise-media`: ai cũng đọc, chỉ server ghi |
| Edge Function | `analyze-meal`, `analyze-text`: bắt buộc JWT + hạn mức AI/ngày. `close-day`, `weekly-review`: mã cron lưu trong Vault |
| Supabase Security Advisor | **0 cảnh báo** (chạy 09/12/2026) |
| Auth | Email OTP 6 số (hết hạn 10 phút); Google **chưa bật**; JWT 1 giờ; xoay refresh token. Site URL / Redirect URLs mới chỉ có `aurafit://`, `exp://**` – **chưa có địa chỉ web** |

Kết luận: phần phân quyền dữ liệu đã chắc. Việc cần làm cho web tập trung vào **auth, ai được đăng ký, email, CORS, header bảo mật** và vài chỗ còn thiếu (§2.2).

---

## 1. Auth

### 1.1 Cách đăng nhập

| Cách | Trên web | Ghi chú |
|---|---|---|
| **Email OTP** (mã 6 số) | **Đang tắt từ 28/12/2026** (D-029), trước đó là cách chính | Gõ mã ngay trong app, không phải bấm link trong email → chạy ổn cả trong PWA đã cài trên iPhone |
| **Google** | Cách phụ | Chuyển trang sang Google rồi quay về `/auth/callback` (luồng PKCE). Trong PWA đã cài trên iOS có thể lỗi quay về → thử sớm |
| Sign in with Apple | Chưa cần | Chỉ bắt buộc khi lên App Store |

Phía client (Expo web hay Vite đều giống): `flowType: 'pkce'`, `detectSessionInUrl: true` **chỉ trên web**, route `/auth/callback` đổi `code` lấy phiên, OTP dùng `verifyOtp({ email, token, type: 'email' })`.

### 1.2 URL Configuration

Dashboard → Authentication → URL Configuration, và sửa `supabase/config.toml` cho khớp:

| Mục | Giá trị |
|---|---|
| **Site URL** | `https://<tên-miền>` (thay `aurafit://`). App native luôn tự truyền địa chỉ quay về nên không bị ảnh hưởng |
| **Redirect URLs** | `https://<tên-miền>/auth/callback` |
| | Preview Cloudflare Pages, **giới hạn theo project**: `https://*.aurafit-cxp.pages.dev/**` (địa chỉ thật của project, xem `web-deploy-cloudflare.md`). Không dùng `https://*.pages.dev/**` vì mọi project Pages của người khác cũng khớp |
| | Máy phát triển: `http://localhost:8091/**` (Expo web, cấu hình `aurafit-web-dev`) |
| | Giữ cho native: `aurafit://auth/callback`, `exp://**` |

### 1.3 Google Cloud

- Client loại **Web** đã hướng dẫn ở `m0-checklist.md` là đủ cho web: redirect URI `https://benfpcvucjkcfsjvuflv.supabase.co/auth/v1/callback`.
- Màn đồng ý (consent screen) ở chế độ **Testing** chỉ cho Gmail trong danh sách Test users đăng nhập → thêm Gmail từng người beta, hoặc chuyển sang **In production** (chỉ xin email + profile cơ bản thường không phải chờ Google duyệt – kiểm tra lúc làm).
- Điền tên app, logo, tên miền, link chính sách riêng tư trên màn đồng ý.

### 1.4 Ai được đăng ký – quan trọng khi có link công khai

Link web ai cũng mở được → ai cũng tạo được tài khoản → tốn quota email và **tiền AI** (mỗi tài khoản có 15 ảnh/ngày).

| Giai đoạn | Cách làm |
|---|---|
| **Beta kín** (đề xuất) | Bảng `beta_allowlist` (email) + **Auth Hook "Before User Created"**: email không có trong bảng thì bị từ chối. Một cơ chế dùng chung cho cả OTP lẫn Google |
| Cách không cần code (dự phòng) | Tắt "Allow new users to sign up", mời từng người ở Authentication → Users → Invite. Cần thử với một tài khoản xem đăng nhập Google bằng email đã được mời có qua không |
| **Beta mở rộng** | Giữ hook, đổi sang mã mời hoặc mở hẳn; bật **CAPTCHA** (Cloudflare Turnstile) cho đăng ký và gửi OTP để chặn bot spam email |

### 1.5 Email

- **Máy gửi mặc định của Supabase chỉ dùng để thử**: gửi được rất ít email mỗi giờ, và theo chính sách hiện tại chỉ gửi tới email thành viên trong team project (kiểm tra lại). Nghĩa là **bạn bè beta sẽ không nhận được mã OTP** nếu không cấu hình SMTP riêng.
- Cấu hình **Custom SMTP** (Resend, Brevo hoặc Amazon SES) với tên miền gửi riêng có SPF + DKIM, ví dụ `no-reply@<tên-miền>` → thêm một lý do nên mua tên miền sớm.
- Mẫu email **Magic Link / OTP**, **Confirm signup**, **Invite**: song ngữ vi/en, có `{{ .Token }}`. Bản Magic Link và Confirm signup đã soạn ở `supabase/templates/` (chỉ mã 6 số, không link: link mở bằng Safari nên không đăng nhập được app đã cài trên iPhone); dán vào Dashboard → Authentication → Emails → Templates.
- **Rate limits** (Authentication → Rate Limits): đặt số email/giờ theo gói SMTP; giữ giới hạn xác minh OTP và làm mới token mặc định.

### 1.6 Phiên đăng nhập trên web

- supabase-js giữ phiên trong `localStorage` của trình duyệt.
- Rủi ro chính: lỗi XSS đọc được token. Chặn bằng CSP (§4), không nhúng script của bên thứ ba, không hiển thị HTML lấy từ dữ liệu người dùng.
- Giữ JWT 1 giờ + xoay refresh token.
- Cài đặt có thêm nút **"Đăng xuất khỏi mọi thiết bị"** (`signOut({ scope: 'global' })`).

---

## 2. Phân quyền dữ liệu

### 2.1 Ma trận quyền hiện có

| Nhóm dữ liệu | Chưa đăng nhập | Chủ dữ liệu | Bạn bè | Server (Edge Function, cron) |
|---|---|---|---|---|
| Hồ sơ, mục tiêu, cài đặt huấn luyện viên | – | Đọc; chỉ sửa cột được phép (column grants) | Username, tên, nhân vật qua `public_profiles` | Toàn quyền |
| Bữa ăn, món | – | Đọc / ghi | Đọc bữa `is_shared` hôm nay + món + cảm xúc | Toàn quyền |
| Sức khoẻ, daily tasks, buổi tập, set | – | Đọc / ghi | – | Toàn quyền |
| Điểm, streak, khiên, XP, nhiệm vụ, boss, huy hiệu, tổng hợp ngày, PR, hồi phục cơ | – | **Chỉ đọc** | Streak, bậc Aura, tâm trạng qua `public_coach_state` | Ghi |
| `ai_requests` | – | Chỉ đọc | – | Ghi |
| `nutrition_targets` | – | Đọc; chỉ thêm dòng `manual` | – | Ghi |
| Kết bạn, lời mời, streak đôi | – | Phần liên quan tới mình; tìm bạn chỉ qua RPC username chính xác (không liệt kê được) | – | Toàn quyền |
| Catalog | – | Chỉ đọc | – | Ghi |
| Ảnh `meal-photos`, `task-photos` | – | Thư mục của mình | **Chưa có** (§2.2 – P1) | Toàn quyền |
| `exercise-media` | Đọc | Đọc | Đọc | Ghi |

### 2.2 Cần bổ sung

| # | Việc | Vì sao | Ai làm |
|---|---|---|---|
| **P1** | **Ảnh story của bạn bè**: thêm policy SELECT trên `storage.objects` (bucket `meal-photos`) khi ảnh thuộc bữa `is_shared` hôm nay của bạn bè – cùng điều kiện với `meal_entries`. Client tạo signed URL ngắn hạn như với ảnh của mình | Migration ghi "bạn bè xem ảnh qua signed URL do server cấp" nhưng chưa có chỗ nào cấp → story hiện **không tải được ảnh** của bạn | Claude: migration + test |
| **P2** | **Xoá tài khoản**: Edge Function `delete-account` (bắt buộc JWT) → xoá ảnh trong `meal-photos/<uid>/`, `task-photos/<uid>/` → `auth.admin.deleteUser` → mọi bảng tự xoá theo `on delete cascade`. Có màn xác nhận trong Cài đặt | Quyền của người dùng với dữ liệu sức khoẻ; App Store bắt buộc sau này | Claude |
| **P3** | `revoke all` quyền trên schema `public` khỏi role `anon` + default privileges cho bảng tạo sau | RLS đã chặn; thêm một lớp để bảng mới không vô tình lộ cho người chưa đăng nhập | Claude: migration |
| **P4** | Tắt `pg_graphql` nếu không dùng | Bớt một cổng API (có thể đọc cấu trúc schema) | Claude: migration |
| **P5** | Bảng `beta_allowlist` + hàm cho hook "Before User Created" (§1.4) | Chặn đăng ký ngoài danh sách | Claude: migration; chủ dự án bật hook trên Dashboard |
| **P6** | (W4) Bảng `push_subscriptions` – app không đọc, không ghi trực tiếp, chỉ qua 2 hàm đăng ký / huỷ; Edge Function `send-push` nhận mã cron (người dùng chỉ gọi được "gửi thử" cho máy của mình) và `send-reminders` chỉ nhận mã cron. **Đã viết 19/12/2026** (`20261219000000_web_push.sql`, có kiểm tra PGlite), **đã áp lên Supabase và deploy 2 hàm 19/12/2026** | Nhắc nhở trên web | Claude |
| **P7** | Thêm kiểm tra PGlite cho P1–P6 vào bộ ~60 kiểm tra RLS hiện có | Giữ chuẩn hiện tại của repo | Claude |

---

## 3. Edge Functions

| Việc | Chi tiết |
|---|---|
| **CORS** | Đang để `Access-Control-Allow-Origin: *`. App xác thực bằng Bearer token (không dùng cookie) nên không có lỗ CSRF, nhưng nên chỉ cho phép các origin trong secret `ALLOWED_ORIGINS` (tên miền chính, preview Cloudflare Pages, localhost) và trả về đúng origin đó |
| `verify_jwt` | Giữ như `config.toml`: `analyze-*` true; `close-day`, `weekly-review` false (tự kiểm tra mã cron). Thêm `delete-account` true; `send-push`, `send-reminders` false + mã cron |
| Hạn mức AI | Đã có: 15 ảnh, 50 lần mô tả chữ mỗi ngày, đếm theo `ai_requests`. Giữ nguyên; xem chi phí thật mỗi tuần |
| Thông báo lỗi | Kiểm tra `_shared/http.ts` không trả chi tiết lỗi nội bộ cho client |

---

## 4. Khoá, biến môi trường, header bảo mật

| Ở đâu | Gì | Ghi chú |
|---|---|---|
| Cloudflare Pages (Production + Preview) | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | **Chỉ publishable key.** Không bao giờ đặt service role / secret key ở client |
| Supabase secrets | `GEMINI_API_KEY` (gói trả phí trước beta – D-047), `AI_*`, `ALLOWED_ORIGINS`, (W4) `VAPID_PRIVATE_KEY` | |
| Vault | `project_url`, `cron_secret` | Đã có |
| `apps/mobile/public/_redirects` | Không cần luật rewrite: Pages tự trả `index.html` cho đường dẫn lạ khi không có `404.html` (luật `/* /index.html 200` bị Cloudflare từ chối vì lặp vô hạn) | Cho app một trang. Chi tiết: `web-deploy-cloudflare.md` |
| `apps/mobile/public/_headers` | `Content-Security-Policy`: script `'self'` + `'wasm-unsafe-eval'` (quét mã vạch); connect `'self'` + `https://benfpcvucjkcfsjvuflv.supabase.co`; img `'self' data: blob:` + Supabase Storage; `frame-ancestors 'none'` · `Referrer-Policy: strict-origin-when-cross-origin` · `Permissions-Policy: camera=(self), microphone=(), geolocation=()` · `X-Content-Type-Options: nosniff` | CSP quan trọng vì phiên nằm trong `localStorage`. Expo web (React Native Web) chèn style vào trang nên cần `style-src 'self' 'unsafe-inline'` – kiểm tra khi bật |

---

## 5. Môi trường

- Hiện chỉ có **một** project `aurafit` dùng cho cả phát triển lẫn thật.
- Trước khi có người dùng thật: tạo project thứ hai `aurafit-dev` (gói miễn phí cho phép 2 project) cho localhost + preview Cloudflare Pages; `aurafit` chỉ dành cho production. Migration áp lên dev trước, prod sau.
- Lên **gói Pro** khi beta mở rộng: gói miễn phí tự tạm dừng project khi lâu không hoạt động; Pro có sao lưu hằng ngày.

---

## 6. Thứ tự làm

| Bước | Việc | Ai |
|---|---|---|
| B1 | Chốt / mua tên miền; tạo project Cloudflare Pages nối repo | Chủ dự án |
| B2 | Custom SMTP + tên miền gửi (SPF, DKIM); dán mẫu email OTP / Invite vi-en | Chủ dự án (Claude soạn mẫu) |
| B3 | Bật Google provider; điền màn đồng ý; thêm Gmail người beta | Chủ dự án |
| B4 | URL Configuration (Site URL, Redirect URLs); sửa `config.toml` cho khớp | Chủ dự án + Claude |
| B5 | Migration P1, P3, P4, P5 + test PGlite; áp lên Supabase sau khi bạn duyệt | Claude |
| B6 | Edge Function `delete-account`; CORS theo `ALLOWED_ORIGINS`; deploy | Claude |
| B7 | Bật hook "Before User Created"; nhập email người beta vào `beta_allowlist` | Chủ dự án |
| B8 | `public/_headers` + `_redirects` (đã có); nhập env trên Cloudflare Pages | Claude + chủ dự án |
| B9 | Kiểm tra trọn vẹn: OTP + Google trên iPhone Safari và PWA; email ngoài danh sách bị từ chối; bạn bè thấy ảnh story; xoá tài khoản xoá sạch dữ liệu + ảnh; Security Advisor vẫn 0 cảnh báo | Claude + chủ dự án |
| B10 | (W4) `push_subscriptions`, `send-push`, khoá VAPID. Code xong 19/12/2026; cùng ngày đã tạo khoá VAPID, đặt secret, áp migration, deploy `send-push` + `send-reminders`, đặt 2 lịch cron. Biến Cloudflare `EXPO_PUBLIC_VAPID_PUBLIC_KEY` đã đặt; "Gửi thử" tới iPhone thật đã nhận được. Còn: thử màn hình khoá, nhắc tự động, đồng hồ, Android – `supabase/README.md` §5b | Claude + chủ dự án |

B1–B9 thuộc giai đoạn **W2** của `web-first-plan.md` (trước khi gửi link beta).

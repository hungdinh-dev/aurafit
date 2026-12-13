# AuraFit – Báo cáo theo ngày và rà soát hiện trạng

> Lập ngày 13/12/2026 · Phạm vi: 04/06/2026 → 13/12/2026 (15 ngày có commit hoặc sự kiện) · Nguồn: `git log --all`, `docs/05-tracking/*`, `docs/04-database/CHANGELOG.md`, `docs/FEATURES.md`, `supabase/README.md`, danh sách migration trên Supabase.
> Mã chức năng theo `docs/FEATURES.md` và hồ sơ trong `docs/05-tracking/features/`. Hash là commit ngắn.

## 1. Tóm tắt

- **AuraFit** là app sức khoẻ hằng ngày có game hoá: ghi bữa ăn (tay, ảnh/chữ qua AI, mã vạch), so với TDEE và mục tiêu, cân nặng, nước, ngủ, tập tạ, cardio, thói quen, điểm ngày, chuỗi, nhân vật Kai/Mira.
- **Stack:** monorepo npm (`apps/mobile` Expo SDK 58 + Expo Router + TypeScript, `packages/core` logic thuần có test, `packages/db` type DB), Supabase (Postgres + RLS, 6 Edge Function, pg_cron), AI Gemini.
- **Chạy ở đâu:** bản web/PWA trên Cloudflare Pages: https://aurafit-cxp.pages.dev (nhánh `main`) và https://dev.aurafit-cxp.pages.dev (nhánh `dev`). Dữ liệu ở Supabase `benfpcvucjkcfsjvuflv` (Singapore, gói Free). Bản iOS gốc chưa phát hành (chưa có TestFlight).
- **Đã đi tới đâu:** xong M0 và phần lớn các màn beta; ngày 10–13/12 chuyển sang web trước, ra các bản v2 (Hôm nay, Tập, Mục tiêu, Sức khoẻ, Thêm món) và admin tối thiểu. 25 migration đã áp lên Supabase.
- **Đang làm (13/12):** Xu hướng cân nặng (PRG-08), Tập 30 ngày theo khối lượng (WRK-27), lối vào cardio (HLT-09), ghi bù / sửa giờ buổi tập (WRK-26).
- **Điểm yếu chính:** tài liệu trạng thái tụt sau code; trang Tiến độ phụ thuộc tác vụ chốt ngày (đã hỏng 10–13/12); Apple Health mới là khung chờ.

## 2. Theo ngày

### 13/12/2026
- **Hôm nay:** icon nút cùng hàng với tiêu đề lớn, vầng sáng nhân vật không bị cắt đáy, nút lịch dùng GlassButton (UI-01 · PRG-05) – `da7fbb0`.
- **Nhật ký/Dinh dưỡng:** Thêm món v2: lưới thẻ 2 cột, tab Khám phá cả cơ sở dữ liệu, chip Giàu đạm / Ít calo / Nhiều xơ / Nhóm món, bảng "Lọc theo dinh dưỡng" có thanh kéo hai đầu (RangeSlider mới, `foodFilters` có test) (NUT) – `da7fbb0`.
- **Web/PWA:** trang mở từ trang khác không còn khoảng trống thừa ở trên (thanh tiêu đề 44 pt, không cộng tai thỏ hai lần); tiêu đề Thêm món không nằm dưới thanh trạng thái – `da7fbb0`.
- **Tiến độ / Hạ tầng:** sửa sự cố OPS-01: tác vụ pg_cron chốt ngày và secret Vault `cron_secret` bị thiếu từ lúc dựng lại project Supabase ngày 10/12, nên trang Tiến độ không có dữ liệu. Đã tạo lại `cron_secret`, lịch `close-day-hourly` (phút :05 mỗi giờ) và `weekly-review-hourly-sunday`; chạy khô trả 200; chạy bù chốt 10–12/12 (8 ngày, 0 lỗi). Không đổi code (PRG-02 · PRG-03).
- **Tài liệu:** kế hoạch `plans/2026-12-13-can-nang-tap-cardio.md`, thêm dòng vào BOARD, ghi chú "sau mỗi lần dựng lại phải chạy lại §5" trong `supabase/README.md` – `c7dee21`.
- **Thiết kế:** vẽ trên canvas "AuraFit UI Preview" (https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v, trang track3): Xu hướng cân nặng W1–W3, Tập 30 ngày theo khối lượng T1–T2, cardio T3–T4, ghi bù buổi tập B1–B5.
- **Đang làm 13/12:** WRK-26 ghi bù buổi tập đã qua / sửa ngày giờ / hỏi khi bắt đầu sau 0 giờ · WRK-27 Tập 30 ngày theo set, bài, phút, kcal · HLT-09 nút ghi cardio ở trang Tập, kcal rõ nguồn · PRG-08 trang Xu hướng cân nặng.
- **Deploy:** `da7fbb0` lên `main` và `dev` (cả hai bản web).

### 12/12/2026
- **Hôm nay:** Hôm nay v2: dải ngày xem ngày trước, bảng chọn ngày, thẻ dinh dưỡng ngày/tuần, thẻ và cột thâm hụt calo; trang Thống kê có bộ lọc kỳ. Mọi đường thêm món ghi vào đúng ngày đang xem (ghi bù) (PRG-05 · PRG-06) – `d2ea350`.
- **Nhật ký/Dinh dưỡng:** Mục tiêu v2: "Giảm mỡ + tăng cơ", tốc độ theo % cân nặng, thời hạn (kịp / trễ), chế độ Cấp tốc (BMI ≥ 23), trần thâm hụt; trang Kế hoạch chi tiết có nguồn và nút "áp dụng" (NUT-17 · NUT-18 · PRG-07) – `d2ea350`.
- **Sức khoẻ:** calo buổi tập ròng theo nguồn (đồng hồ > tốc độ > nhịp tim > MET 2024) có khoảng sai số; phần ăn thêm ngày tập nhiều (50 % phần vượt, 50–500 kcal, bật sẵn, tắt được trong Cài đặt); trang giải thích (HLT-08) – `d2ea350`.
- **Tập:** Tập v2: mô hình phục hồi ở đầu trang, thẻ chỉ số 30 ngày mở bảng chi tiết, lịch nhiệt, khối lượng, set, cân (WRK-25) – `d2ea350`.
- **Giao diện chung:** bộ icon nét sạch, bỏ ô nền (UI-01); hiệu ứng cho mọi trang: số cuộn, cột mọc, đường tự vẽ, bảng kéo để đóng, tắt khi Giảm chuyển động; sửa lỗi web bảng không trượt lên do `transform` dạng mảng (UI-02) – `d2ea350`.
- **Database:** 2 migration, đã áp lên Supabase: `20261214000000_goal_plan_v2` (thêm `recomp`, `hard`, `goals.target_date`), `20261214010000_activity_bonus_setting` (`coach_settings.activity_bonus_enabled`).
- **Hạ tầng/CI:** sửa lỗi lint ở `scripts/build-sounds.mjs` làm CI đỏ – `d2ea350`.
- **Tài liệu:** bộ theo dõi `docs/05-tracking/` (quy trình, mẫu, BOARD, CHANGELOG, 6 hồ sơ chức năng); nghiên cứu 05 (TDEE, thâm hụt, vận động – sửa công thức cộng trùng) và 06 (calo buổi tập); thiết kế canvas Hôm nay v2, Mục tiêu v2, Calo vận động v2, Tập v2, Icon sạch.
- **Deploy:** phát hành web các trang v2 lên `main`, `dev`.

### 11/12/2026
- **Nhật ký/Dinh dưỡng:** thêm món thủ công không cần AI: 239 món Việt có sẵn, tìm không dấu, khay món, sửa khẩu phần (gam/phần), tạo món – `a3d3011`; sửa crash khi xoá ô lượng và bàn phím tự đóng trên web – `478efcb`; chất béo bão hoà, cholesterol, caffeine, rượu cho mỗi món; hình minh hoạ món – `191f9c0`.
- **Sức khoẻ:** Sức khoẻ v2: thực phẩm chức năng (lịch uống, nhắc, tỉ lệ tuân thủ), trang Tim & mỡ máu, huyết áp, vòng eo, xét nghiệm máu, tâm trạng + bài thở – `191f9c0`; nhật ký và báo cáo cardio, nhịp tim (vùng tim, WHO 150 phút) – `a3d3011`.
- **Tập:** bản đồ cơ 9c (41 vùng trước/sau) cho Hồi phục, Bản đồ cơ theo ngày/tuần/tháng (WRK-10 · WRK-12); báo cáo sức mạnh và tiến bộ từng bài (1RM, tải cao nhất) – `a3d3011`, `5587a91`; thư viện bài tập v2 (ô nhóm cơ, chip dụng cụ, bài yêu thích), thêm 56 bài (tổng 146) (WRK-01 · WRK-09) – `3c79c05`.
- **Chung:** âm thanh hiệu ứng (tắt được), hỏi trước khi rời màn chưa lưu – `3c79c05`.
- **Web/PWA:** đăng nhập luôn hiện chọn tài khoản Google, email chỉ gửi mã 6 số (ONB-01) – `4281fc0`; chỉ báo đang tải khi khởi động (PWA-06) – `5a02080`; tự hồi phục khi script của bản deploy đến sau `index.html` (PWA-04) – `3500c80`.
- **Onboarding:** khảo sát vào app v2 trước khi đăng ký: 10 câu, 4 phần, dựng kế hoạch 12 tuần, lưu bằng đăng nhập; làm lại khảo sát từ Cài đặt (ONB-03) – `bf8fa29`.
- **Admin:** admin tối thiểu: sửa khảo sát (bản nháp, xuất bản có phiên bản, quay lại), màu chủ đạo có kiểm tra tương phản – `bf8fa29`; bố cục rộng ≥ 1024 px, trang Công thức & nguồn giải thích mọi con số, có tab và ô trạng thái – `b93aa60`, `ac1938b`.
- **Database:** sửa `export_my_data()` lỗi mọi lần gọi (ACC-05) – `0648eab`. Áp lên Supabase trong ngày: `cardio_sessions`, `workout_session_reflection`, `account_privacy`, `feedback`, `export_my_data_fix`, `admin_config_survey`, `health_tracking_v2`, `exercise_favorites` (8 migration).
- **Hạ tầng:** bỏ qua thư mục ảnh tham khảo `assets/ui-idea` – `4f33064`.

### 10/12/2026
- **Web/PWA:** web app đợt 1–4 trên Expo web: theme sáng/tối, trang Giao diện (cỡ chữ, tương phản), service worker, banner cài app / offline / cập nhật, hướng dẫn cài (PWA-01 · PWA-04 · PWA-05) – `bcfce03`; sửa lề trên khi mở từ màn hình chính iPhone, Welcome đọc là màn đăng nhập – `4068e78`; skeleton khi tải ở mọi màn, phản hồi khi đăng xuất (PWA-06) – `7641321`; xem thử bản build ở máy (`npm run preview:web`) – `f2eca9f`.
- **Màn mới:** chi tiết bữa, sửa món, Món của tôi, tổng kết buổi tập, chi tiết điểm, độ sẵn sàng; Tài khoản & bảo mật, phiên đăng nhập, dữ liệu & quyền riêng tư (xuất dữ liệu, xoá tài khoản 30 ngày), trợ giúp & phản hồi; máy tính TDEE/BMR (ACC-01 · ACC-02 · ACC-05 · ACC-06 · ACC-07 · HLP-01 · CAL-02) – `bcfce03`.
- **Database / Hạ tầng:** dựng lại project Supabase `benfpcvucjkcfsjvuflv`: áp 15 migration (13 cũ + `meal_items_single_select_policy`, `data_api_grants`). Lưu ý: bước tạo cron và `cron_secret` không được làm lại (xem 13/12).
- **Deploy:** deploy đầu tiên lên Cloudflare Pages → https://aurafit-cxp.pages.dev; merge web app vào `main` – `bf16f9b`.
- **Tài liệu:** kế hoạch web trước (chốt Expo web + Cloudflare Pages), hướng dẫn deploy Cloudflare – `0ac804d`; nghiên cứu 01–04 (dinh dưỡng, tập luyện & game hoá, admin, PWA/Liquid Glass); rà soát dự án 37 màn; đề xuất mở rộng 12/2026 (61 mã mới 💡).

### 16/11/2026
- **Hạ tầng/Deploy:** hoàn tất M0: đóng gói và deploy 4 Edge Function (`analyze-meal`, `analyze-text`, `close-day`, `weekly-review`), lịch pg_cron chốt ngày, type DB lấy từ project thật; checklist M0 – `3dfb77c`, PR #3 `b901241`.
- **Database:** migration `20261116020000_cron_token_check` (mã cron trong Vault, không chép tay) – `3dfb77c`.
- **Hạ tầng/CI:** GitHub Actions bị khoá vì vấn đề thanh toán tài khoản GitHub (ghi trong `m0-checklist.md`).

### 14/11/2026
- **Hạ tầng:** merge PR #2 (bản beta: monorepo, logic lõi, backend, app Expo) – `e076529`.

### 13/11/2026
- **Tài liệu:** viết lại toàn bộ tài liệu: tầm nhìn, discovery, 61 chức năng beta (`FEATURES.md`), quyết định D-001 → D-048, thiết kế DB v1.3, lộ trình M0 → M7, 35 màn mockup – `2b3d4f2`, PR #1 `4accad2`.
- **Hạ tầng:** dựng monorepo mới, bỏ code cũ (giữ ở tag `legacy-v0`), CI typecheck + lint + test – `9acdc66`.
- **Logic lõi:** dinh dưỡng (BMR/TDEE, mục tiêu, sàn an toàn, macro, ngân sách tuần), sức khoẻ (cân xu hướng, TDEE thích ứng, ngủ, nước), ngày người dùng chốt 03:00 – `b64353d`; huấn luyện viên (điểm ngày, chuỗi, khiên, XP/Aura, nhiệm vụ, boss tuần, huy hiệu) và tập (1RM, tăng tải, RIR, sẵn sàng, 90 bài, 7 giáo án mẫu) – `a0674ac`. Tất cả có test.
- **App:** nền Expo SDK 58, Expo Router, tab gốc, đăng nhập Google + OTP email, UI kit Liquid Glass, i18n Việt/Anh – `bf2445b`; các màn chức năng: Hôm nay, Nhật ký, thêm món (ảnh/chữ/mã vạch), sức khoẻ, nhiệm vụ + hẹn giờ tập trung, nhiệm vụ coach, Tập, buổi tập, giáo án, phòng gym, hồi phục, tiến độ, bạn bè, Tôi – `c296074`.
- **Database:** 11 migration, 49 bảng, RLS mọi bảng, seed (90 bài, 37 phần cơ, 24 huy hiệu), Edge Function, gói `@aurafit/db` – `03066a6`; đọc món của bữa bạn bè chia sẻ, 19 index khoá ngoại; áp lên project Supabase cũ – `c296074`.

---

**Giai đoạn bản cũ (06/2026, tag `legacy-v0`, code đã bỏ ngày 13/11, không dùng lại)**

### 13/06/2026
- **Tập:** màn Workout chia theo bài tập – `199dbd5` (gắn tag `legacy-v0`).

### 11/06/2026
- **Tài liệu:** cập nhật lộ trình và ý tưởng – `c607e76`, `2cf7bf9`.

### 10/06/2026
- **Database:** mở rộng schema bản cũ (`20260610000000_expand_database_schema`) – `bd0cd52`.
- **Khác:** logo, `.gitignore`, báo cáo 10/6 – `a2fe662`, `4938386`, `8a1f2a5`.

### 09/06/2026
- **Tài liệu:** cập nhật lộ trình, báo cáo 9/6; ảnh nền – `d740a42`, `45c5b65`, `1b1a2e3`, `7218107`.

### 08/06/2026
- **Hạ tầng:** sắp lại thư mục component; đưa `.env` ra khỏi git; ảnh nền chính – `eb4eeca`, `503a8d0`, `d2a83d5`, `453cc0d`.

### 06/06/2026
- **App:** cho AI truy cập Supabase, màn workout đơn giản – `08f7ab3`.

### 05/06/2026
- **App:** trang landing, màu nền, router, kết nối Supabase (đăng nhập/đăng xuất), i18n – `ba25a2a`, `7839811`, `a77aac8`, `fa7a1f5`, `8cc8827`.
- **Tài liệu:** lộ trình, mô hình, walkthrough – `291a78f`, `5423b42`.

### 04/06/2026
- **Hạ tầng:** commit đầu tiên, monorepo cho mobile và web-3d – `0da46aa`, `083dcc6`.

## 3. Rà soát hiện trạng

### 3.1 Trạng thái theo nhóm chức năng (đối chiếu route `apps/mobile/app/**`)

| Nhóm | Có trong code | Trạng thái |
|---|---|---|
| Đăng nhập Google + OTP email | `(auth)/*`, `auth/callback` | Đã chạy trên live (OTP chỉ tới email trong team Supabase, chưa có SMTP riêng) |
| Khảo sát vào app v2, kế hoạch 12 tuần | `survey/*` | Đã chạy trên live |
| Hôm nay v2, Thống kê | `(tabs)/today`, `progress/stats` | Đã chạy trên live |
| Nhật ký, thêm món (tay, AI ảnh/chữ, mã vạch, Món của tôi, ngày tự do, lọc dinh dưỡng) | `(tabs)/diary`, `food/*`, `diary/*` | Đã chạy trên live (AI cần key Gemini) |
| Mục tiêu v2, Kế hoạch chi tiết | `plan/index` | Đã chạy trên live, chờ PO trả lời Q-1 → Q-3 |
| Sức khoẻ: nước, cân, ngủ, đo, tâm trạng, TPCN, tim & mỡ, cardio, calo vận động | `health/*`, `food/heart` | Đã chạy trên live; Apple Health chỉ là khung chờ |
| Tập: Tập v2, buổi tập, giáo án, phòng gym, thư viện 146 bài, hồi phục 9c, báo cáo sức mạnh | `(tabs)/train`, `workout/*`, `exercises/*`, `recovery/*`, `progress/strength`, `progress/exercise/*` | Đã chạy trên live |
| Tiến độ (biểu đồ, heatmap điểm ngày) | `progress/index` | Đã chạy; có dữ liệu lại từ 13/12 |
| Coach / game hoá (điểm, nhiệm vụ, tuyên dương, sẵn sàng) | `coach/*` | Đã chạy (điểm do `close-day` ghi) |
| Nhiệm vụ, hẹn giờ tập trung | `tasks/*` | Đã chạy trên live |
| Bạn bè (kết bạn, story bữa ăn, streak đôi) | `friends/*` | Có màn, chưa thấy ghi nhận thử với nhiều người |
| Tài khoản, phiên, quyền riêng tư, xoá tài khoản, trợ giúp | `settings/*`, `help/index` | Đã chạy trên live |
| Công cụ TDEE/BMR | `tools/*` | Đã chạy trên live |
| PWA: cài app, offline, cập nhật, skeleton | `install`, service worker | Đã chạy trên live |
| Admin: khảo sát, màu, công thức & nguồn | `admin/*` | Đã chạy (chỉ tài khoản có vai trò) |
| Xu hướng cân nặng, Tập 30 ngày theo khối lượng, lối vào cardio, ghi bù buổi tập | – | Đang làm 13/12 (PRG-08, WRK-27, HLT-09, WRK-26) |
| Thông báo (NTF), thực đơn (PLN), Premium (PRM), web công khai (WEB), admin đầy đủ (ADM-01 → 18), NUT-13 → 16, COA-09 → 11 | – | Mới đặc tả / đề xuất |
| App iOS gốc (TestFlight), Sign in with Apple, Android | Code Expo có, chưa build phát hành | Chưa làm |

### 3.2 Chỗ lệch giữa tài liệu và code
- `docs/FEATURES.md`: mục 1–8 vẫn ghi 📝 cho mọi mã, dù hầu hết đã có màn chạy trên live; mục 10 ghi 💡 cho PWA-01/04/05/06, ACC-01/02/05/06/07, HLP-01, CAL-01/02 đã làm xong.
- Các mã mới chưa có trong `FEATURES.md`: PRG-05 → 08, NUT-17, NUT-18, HLT-08, HLT-09, WRK-25 → 27, UI-01, UI-02, OPS-01.
- `docs/TONG_HOP.md` còn ghi 13/11 "chưa viết code", nền tảng "iOS trước, TestFlight"; thực tế đã chuyển sang web trước.
- `supabase/README.md`: ghi "13 migrations" (thực tế 25), sơ đồ chỉ có 4 Edge Function (thực tế 6, thiếu `export-data`, `delete-account`), type DB "tới `20261116020000`" (đã tạo lại sau đó).
- `docs/04-database/CHANGELOG.md` nhảy từ v1.3.2 (16/11) sang v1.4 (12/12), thiếu 10 migration ngày 10–11/12 (cardio, quyền riêng tư, phản hồi, admin, sức khoẻ v2, bài yêu thích…). File module `04-database/0x-*.md` chưa mô tả các bảng mới (TPCN, admin, cardio, yêu thích).
- Tên file migration đặt ngày tương lai (`20261214*` tạo ngày 12/12; `20261215*` đang thêm) – thứ tự vẫn đúng nhưng dễ nhầm khi đọc lịch sử.
- `BOARD.md` ghi "cập nhật lần cuối 12/12" nhưng đã có dòng 13/12; WRK-26/27, HLT-09, PRG-08 còn ở "2 Thiết kế" trong khi đã bắt đầu code.

### 3.3 Vấn đề đã biết, rủi ro
- **Bài học sự cố cron:** dựng lại Supabase ngày 10/12 làm mất lịch pg_cron và `cron_secret`; 3 ngày không ai phát hiện vì Hôm nay vẫn có số. Chưa có cảnh báo khi `cron.job` trống; cần xem các lần chạy tự động lúc :05 ngày 14/12.
- **Tiến độ chỉ có ngày đã chốt:** không bao giờ có hôm nay, và ngày hôm qua chỉ xuất hiện sau 03:00; người dùng thấy "Chưa có dữ liệu".
- **Apple Health là khung chờ** (HLT-05): chưa nhập cân, bước, cardio từ đồng hồ.
- **Kcal buổi tập tạ chỉ theo thời lượng** (3,5–5 MET × phút), không theo số set hay khối lượng.
- **Buổi tập kẹt `in_progress`:** có buổi từ 10/12 chưa kết thúc; buổi bắt đầu sau 0 giờ bị tính sang ngày mới (một buổi 01:34 ngày 13/12). WRK-26 xử lý.
- **Tên "AuraFit" trùng một hãng đồng hồ** nên có thể đổi tên; web giữ `aurafit-cxp.pages.dev` tới khi có tên miền theo tên mới (khi đổi, người dùng phải đăng nhập và cài lại PWA).
- **Ai cũng đăng ký được** (chưa có danh sách cho phép), dùng chung hạn mức AI; Supabase Free có thể tạm dừng khi ít hoạt động.
- **Cloudflare Pages build mọi commit lên `main` bất kể CI.**
- Nhiều câu hỏi mở chờ PO (Q-1 → Q-4 ở PRG-05, NUT-17, HLT-08, WRK-25, UI-01; mốc ngày 03:00 hay 04:00).

### 3.4 Test và CI
- **Test:** 21 thư mục `__tests__` trong `apps/mobile/src` với 63 file (62 file test + 1 fixture); `packages/core` có 48 file `*.test.ts` đặt cạnh code. Tổng 110 file test đã commit. Lần đếm gần nhất ghi trong commit `bcfce03` (10/12): jest 703/703, core 368/368.
- **CI:** 1 workflow `.github/workflows/ci.yml` (typecheck, lint, test; chạy khi có PR và khi push `main`). Theo `m0-checklist.md`, GitHub Actions từng bị khoá vì thanh toán nên CI có thể đỏ dù code không lỗi; ngày 12/12 đã sửa một lỗi lint do CI báo. Cần kiểm tra lại CI có chạy thật không.

## 4. Việc tiếp theo đề xuất
1. Làm xong và phát hành 4 việc đang làm theo thứ tự đã đề xuất: WRK-26 → HLT-09 → WRK-27 → PRG-08; PO chốt mốc 03:00 hay 04:00.
2. Thêm kiểm tra sức khoẻ hệ thống ở Admin (một phần ADM-17): báo khi `cron.job` trống hoặc `close-day` lỗi; xem `cron.job_run_details` ngày 14/12.
3. Cho Tiến độ lấp ngày chưa chốt bằng số tạm tính (như Hôm nay), hoặc ghi rõ "chốt lúc 03:00".
4. Dọn tài liệu một lượt: trạng thái trong `FEATURES.md`, thêm mã mới, `TONG_HOP.md`, `supabase/README.md`, `04-database/CHANGELOG.md` và file module DB.
5. PO trả lời các câu hỏi mở và thử các trang v2 trên iPhone; đo FPS hiệu ứng trên máy thật.
6. Xác nhận CI GitHub Actions chạy được; nếu không, chạy `typecheck`, `lint`, `test` trước mỗi lần push `main`.
7. Chốt tên app và tên miền trước khi mời thêm người beta; cân nhắc danh sách cho phép đăng ký và SMTP riêng cho mã email.
8. Lên kế hoạch Apple Health (cần bản iOS gốc / TestFlight) để có kcal và cân từ đồng hồ.

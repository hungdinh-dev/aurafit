# Lịch sử phát triển

Mới nhất ở trên. Mỗi lần phát hành hoặc chuyển giai đoạn quan trọng thêm một dòng. Lịch sử schema database riêng ở [../04-database/CHANGELOG.md](../04-database/CHANGELOG.md).

**Loại:** 🎨 Thiết kế · ✨ Chức năng mới · 🛠️ Sửa / cải tiến · 🐛 Sửa lỗi · 🗄️ Database · 📄 Tài liệu · 🚀 Phát hành

## 2026-12

| Ngày | Loại | Mã | Nội dung | Commit / link |
|---|---|---|---|---|
| 2026-12-18 | ✨ | WRK-32 (một phần) | Hình và video hướng dẫn bài tập: 282 bài có hình (223 bài dùng hình vẽ nét Everkinetic CC BY-SA 4.0, tư thế đầu ↔ cuối chạy luân phiên, chạm để đổi, đứng yên khi bật Giảm chuyển động; 59 bài dùng ảnh wger), 69 bài có nút "Xem video" (tải từ wger.de khi bấm, ghi dung lượng). Danh sách thư viện hiện hình nhỏ của bài thay hình cơ. Dưới hình ghi tác giả và giấy phép; trang **Nguồn hình bài tập** (/exercises/credits) liệt kê mọi tác giả. Hình nằm trong web app (public/exercise-media, 12 MB), tạo bằng supabase/seed/build-exercise-media.mjs từ bảng ghép tay exercise-media-match.json. CSP thêm media-src wger.de | `claude/workout-schedule-ui-redesign-de5f9c` |
| 2026-12-17 | 🗄️ | WRK-32 (một phần) | Thư viện bài tập 146 → 915 bài: thêm 769 bài từ free-exercise-db (Unlicense), có tên tiếng Việt, nhóm cơ, dụng cụ, số lần mặc định; ô **Giãn cơ** (123 bài) riêng, nhóm cơ chỉ còn bài sức mạnh; thêm dụng cụ bóng tạ, bóng tập, con lăn, khác; danh sách hiện 60 bài một lần. Hướng dẫn bài mới tạm bằng tiếng Anh, chưa có ảnh. Dữ liệu đã ghi vào Supabase | `claude/workout-schedule-ui-redesign-de5f9c` |
| 2026-12-17 | ✨ | WRK-29 → 32 (một phần) | Trang Tập mới (canvas T1b): lịch tuần lên đầu, mỗi ngày ghi Push / Pull / Legs / Upper / Lower; thẻ ngày có danh sách bài (tên tiếng Anh, tên Việt bên dưới, hiệp × lần, kg) và link "Sửa bài và mức tạ"; thẻ Vận động gọn, "Chi tiết" mở thẻ đầy đủ; giữ Phục hồi cơ bắp có hình. Trang **Lịch tập** (L1–L4): 7 ngày của giáo án, sửa bài từng ngày, bảng mức tạ (hiệp, lần, kg, nghỉ), thêm bài từ thư viện, lưu áp dụng từ tuần này. Thư viện bài tập hiện và tìm theo tên tiếng Anh. Tên buổi và giáo án chuyển sang tiếng Anh | `claude/workout-schedule-ui-redesign-de5f9c` |
| 2026-12-16 | 🗄️ | NUT-15 | Đã nhập 2.185 nguồn, công bố 2.145 mục, gộp 2 và giữ 38 mục cần xác minh. App phân biệt ô trống với số 0. Chưa phát hành. | [Hồ sơ](../viendinhduong/README.md) |
| 2026-12-15 | 🛠️ | PWA-04 | PWA nhận bản mới nhanh hơn: mở lại app (kể cả app cài trên màn hình chính) là kiểm tra bản mới nếu đã qua 1 phút, thay vì 30 phút; Cài đặt có dòng **Kiểm tra cập nhật** (web) hiện mã bản đang chạy, hỏi máy chủ bản mới nhất và tải lại khi có bản mới | – |
| 2026-12-15 | 🐛 | PLN-02 · PLN-05 · COA-09 | Sửa 4 lỗi khi thử trên web thật: thực đơn mới tạo không còn báo chất béo "lệch" (bộ tạo phạt mạnh khi carb / chất béo ra ngoài ±15 %, trừ kiểu chay và low-carb; ngày lệch chất béo ở kiểu thường từ ~8 % còn ~1 %); thanh dưới thực đơn tuần không còn bị chật (nút "Tạo lại" ngắn, chú thích một dòng); danh sách đi chợ tiếng Anh ghi đơn vị (pc / pcs) và "½ head" số ít; kết thúc chế độ nghỉ đổi màn hình ngay, không đợi tải lại | – |
| 2026-12-15 | ✨ | KNW-01 → 03 (đề xuất) · PRG-05 · NUT-08 | **Cẩm nang** thay tab Nhật ký (canvas K1–K3): 4 chủ đề (Bài tập → thư viện, Dinh dưỡng thể thao, Thực phẩm & calo → tìm món, Kiến thức nền), tìm bài không dấu, bài hợp mục tiêu, lưu bài trên máy; 9 bài đầu có nguồn; ô "Với bạn" (đạm theo cân nặng và kế hoạch, nước, TDEE). Nhật ký thành trang `/diary` mở từ nút "Nhật ký" ở thẻ Bữa ăn, đúng ngày đang xem (H1c, 2b) | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-15 | ✨ | CAL-03 · CAL-04 · CAL-05 | Công cụ tính: Macro (preset, g/kg theo quy tắc của app, chia bữa), Chỉ số cơ thể (BMI thang châu Á, % mỡ US Navy, cân hợp lý, eo/chiều cao), Nước – đạm – chất xơ. Không cần tài khoản | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-15 | ✨ | NTF-01 → 04 · COA-09 · COA-10 | Thông báo trong app (hộp thư, cài đặt theo chủ đề, giới hạn nhắc mỗi ngày, màn xin quyền; chưa có push thật). Chế độ nghỉ tối đa 14 ngày: giữ streak, không tính điểm, tắt nhắc. Ẩn số: kcal/cân nặng và streak/điểm ở Hôm nay, Nhật ký, thông báo. Chuông ở Hôm nay có chấm chưa đọc | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-15 | ✨ | WRK-23 · WRK-24 | Lịch tập linh hoạt: tuần chạm được ở Tập, lịch tháng, đổi lịch một ngày (thể thao, bận, mệt, đổi buổi) có gợi ý xử lý buổi tập theo nhóm cơ môn đó dùng, môn thể thao cố định hằng tuần, hoàn tác. Hôm nay theo đúng ngày đã đổi | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-15 | ✨ | PLN-01 → 05 | Thực đơn tuần theo mục tiêu kcal và đạm (±5 %), khoá, đổi món tương đương, tạo lại ngày, "Đã ăn" ghi Nhật ký; 19 công thức món nhà Việt tính dinh dưỡng từ nguyên liệu; danh sách đi chợ theo quầy, ước tính tiền. Vào từ Cẩm nang và Công cụ | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-15 | 🗄️ | NTF · COA · WRK · PLN | 3 migration mới, **đã áp lên Supabase** 15/12, đã deploy `close-day` và `weekly-review` bản mới: `20261216000000_notifications_rest_mode`, `20261216010000_training_calendar`, `20261216020000_meal_plans` | [../04-database/CHANGELOG.md](../04-database/CHANGELOG.md) |
| 2026-12-15 | 🎨 | – | Canvas: các màn trên đã chuyển từ "Chưa triển khai" về trang nhóm; chỉ còn Premium và Passkey; bảng "0 · Theo dõi" cập nhật | canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v) |
| 2026-12-15 | ✨ | PRG-05 · HLT-08 · HLT-01 | Hôm nay (canvas H1b): thẻ **Vận động** dưới Bữa ăn thay thẻ Mục tiêu vận động (thẻ cũ vẫn ở Tập) – viền ngọn lửa dày, đổ màu từ đáy lên theo kcal đã đốt / mục tiêu, xanh khi đạt; mục tiêu, bước chân, còn thiếu; thanh Tập tạ và Cardio (kcal theo nguồn buổi, gợi ý phút đi bộ dốc, "+" ghi cardio). Đầu trang gọn: ảnh nhân vật nhỏ, điểm ngày + chuỗi + khiên một hàng, bỏ dòng Aura và thẻ lời Kai (còn 1 dòng). Nước: nút −250 cạnh +250 để sửa bấm nhầm (giảm / xoá lần ghi tay gần nhất trong ngày) | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-14 | 📄 | – | Thêm `docs/DOC-PM.md`: lộ trình đọc tài liệu cho PM (đọc gì, thứ tự, bỏ qua gì, nguồn nào đúng khi lệch nhau). Sửa trạng thái cũ: `docs/README.md` (giai đoạn Build, DB đã migrate), `TONG_HOP.md` thêm mục 0 Hiện trạng, ghi chú "đã cũ" ở `screen-map.md` và `ui-preview/README.md` | – |
| 2026-12-14 | 📄 | – | Đối chiếu `FEATURES.md` với code: sửa trạng thái (90 mã ✅, 12 mã 🟡), thêm NUT-17/18, HLT-08/09, WRK-23…27, PRG-05…08, UI-01/02, OPS-01 và mã đề xuất HLT-10…14, WRK-28, ADM-19…21, UI-03 cho phần đã có trong app. Canvas AuraFit UI Preview chia trang theo mã chức năng, thêm bảng "0 · Theo dõi", xoá 33 màn chép lại; quy tắc vẽ trong `CLAUDE.md` | canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v) |
| 2026-12-14 | ✨ | HLT-08 · PRG-05 · WRK | Thẻ "Mục tiêu vận động" ở Hôm nay và Tập: phần kcal vận động TDEE của plan đã tính sẵn ((hệ số − 1,1) × BMR), đã làm được bao nhiêu (vận động trong ngày + bước chân), gợi ý tập tạ / bước chân / đi bộ dốc cho phần còn thiếu, chỉnh độ dốc và tốc độ (lưu trên máy), cảnh báo khi plan cần đi bộ quá 60 phút/ngày. Ghi cardio: ô độ dốc máy chạy cho đi bộ / chạy, công thức ACSM có độ dốc (`metadata.incline_pct`) | `claude/eating-below-bmr-weight-loss-7c04d1` |
| 2026-12-14 | ✨ | PRG-05 | Hôm nay: thẻ "Bữa ăn" dưới thẻ calo – thanh tỉ lệ calo theo bữa, 4 ô Sáng / Trưa / Tối / Phụ (kcal + món); nút "Chi tiết" mở từng bữa (giờ, món, đạm, kcal; chạm món để mở, "+" thêm món đúng ngày đang xem), "Thu gọn" để đóng | `main`, `dev` |
| 2026-12-13 | ✨ | WRK-26 | Ghi buổi đã tập: chọn ngày (tới 30 ngày trước), giờ bắt đầu, thời lượng; chép set từ buổi trước, xác nhận từng set; Ghi nhanh (thời lượng, RPE, nhóm cơ); nhãn "Ghi bù". Sửa thời gian buổi đã lưu (chuyển sang hôm trước một chạm, cảnh báo trùng giờ). Bấm bắt đầu lúc 00:00–02:59 thì hỏi "Ghi lại buổi hôm qua?". Kết thúc / huỷ buổi bị bỏ dở. Migration `20261215000000_workout_session_logged_later` | `main`, `dev` |
| 2026-12-13 | ✨ | WRK-27 · HLT-09 | Tập: thẻ 30 ngày có Lịch \| Khối lượng (Set, Bài tập, Phút, kcal ước tính; cột theo ngày, so với 30 ngày trước, set mỗi tuần theo nhóm cơ 10–20). Nút "Ghi cardio" ở trang Tập; màn ghi cardio hiện nguồn ước tính, công thức và phần được ăn thêm cho đúng ngày | `main`, `dev` |
| 2026-12-13 | ✨ | PRG-08 | Trang Xu hướng cân nặng: cân xu hướng, tăng/giảm, tốc độ kg và %/tuần, ngày chạm mục tiêu, biểu đồ 7 ngày–1 năm có đường kế hoạch, theo tuần, bảng ghi cân (hôm nay / hôm qua). Vào từ Hôm nay, Tiến độ, thẻ cân ở Tập, Nhật ký sức khoẻ | `main`, `dev` |
| 2026-12-13 | 📝 | – | Báo cáo theo ngày và rà soát hiện trạng: [reports/BAO-CAO-THEO-NGAY.md](reports/BAO-CAO-THEO-NGAY.md) | – |
| 2026-12-13 | 🐛 | OPS-01 · PRG-02 · PRG-03 | Supabase: bật lại tác vụ chốt ngày mỗi giờ (`cron_secret` + `close-day-hourly`, `weekly-review-hourly-sunday`) chưa làm lại sau khi dựng lại project 10/12; chạy bù 10–12/12 (8 ngày). Trang Tiến độ (biểu đồ, Điểm ngày) có dữ liệu trở lại | Supabase (không đổi code) |
| 2026-12-13 | ✨ | NUT | Thêm món v2: lưới thẻ món 2 cột, tab Khám phá (cả cơ sở dữ liệu), chip Giàu đạm / Ít calo / Nhiều xơ / Nhóm món, bảng "Lọc theo dinh dưỡng" (calo, đạm, carb, chất béo, chất béo bão hoà, chất xơ; thanh kéo hai đầu + công tắc từng dòng) | `main`, `dev` |
| 2026-12-13 | 🐛 | UI-01 · PRG-05 · NUT | Hôm nay: icon cùng hàng với tiêu đề, vầng sáng nhân vật không bị cắt đáy. Web: hết khoảng trống thừa trên các trang mở từ trang khác (thanh tiêu đề 44 pt, không cộng tai thỏ hai lần); tiêu đề Thêm món không còn nằm dưới thanh trạng thái | `main`, `dev` |
| 2026-12-12 | 🚀 | PRG-05 · PRG-06 · NUT-17 · NUT-18 · PRG-07 · HLT-08 · WRK-25 · UI-01 · UI-02 | Phát hành web các trang v2: Hôm nay v2 + Thống kê, ghi bù đúng ngày, khảo sát mục tiêu v2 + trang Kế hoạch chi tiết, calo vận động ròng + phần cộng ngày vận động nhiều, Tập v2 có mô hình phục hồi ở đầu trang, icon sạch, hiệu ứng cho mọi trang | `main`, `dev` |
| 2026-12-12 | 🗄️ | NUT-17 · HLT-08 | 2 migration mới, **đã áp lên Supabase**: `20261214000000_goal_plan_v2.sql`, `20261214010000_activity_bonus_setting.sql` | [../04-database/CHANGELOG.md](../04-database/CHANGELOG.md) |
| 2026-12-12 | 🐛 | UI-02 | Web: bảng chi tiết không trượt lên, cột không mọc (khung hình CSS rỗng vì `transform` dạng mảng); kéo nhanh để đóng bảng bị mất | `main` |
| 2026-12-12 | 🎨 | WRK-25 | Tập v2: thêm hiệu ứng (số cuộn, bảng kính mờ trượt lên, kéo xuống để đóng, vuốt đổi trang, biểu đồ tự vẽ) | Canvas, trang "Tập v2" |
| 2026-12-12 | 🎨 | WRK-25 | Tập v2 theo video mẫu: thẻ chỉ số 30 ngày, chạm mở bảng chi tiết, lịch 30 ngày, khối lượng, hiệp, cân | Canvas, trang "Tập v2" |
| 2026-12-12 | 🎨 | HLT-08 · PRG-06 | Tính lại calo buổi tập (ròng, theo nguồn) và phần ăn thêm ngày tập nhiều; sửa thẻ thâm hụt ở Hôm nay v2, Thống kê | Canvas, trang "Calo vận động v2"; `01-discovery/research/06-calo-buoi-tap.md` |
| 2026-12-12 | 🎨 | NUT-17 · NUT-18 · PRG-07 | Thiết kế khảo sát mục tiêu v2 (Giảm mỡ + tăng cơ, thời hạn, Cấp tốc) và trang Kế hoạch chi tiết có giải thích, nguồn | Canvas, trang "Mục tiêu & Kế hoạch chi tiết v2" |
| 2026-12-12 | 📄 | PRG-06 · HLT-03 | Nghiên cứu TDEE, thâm hụt, calo vận động; sửa công thức thâm hụt (bỏ cộng trùng vận động) | `01-discovery/research/05-tdee-tham-hut-van-dong.md` |
| 2026-12-12 | 📄 | – | Bộ tài liệu theo dõi chức năng `docs/05-tracking/` (quy trình, mẫu hồ sơ, bảng, lịch sử) | nhánh `claude/icon-ui-redesign-30d179` |
| 2026-12-12 | 🎨 | PRG-05 · PRG-06 | Thiết kế Hôm nay v2: dải ngày, bảng chọn ngày, Thống kê có bộ lọc, thẻ và biểu đồ thâm hụt | Canvas, trang "Hôm nay v2" |
| 2026-12-12 | 🎨 | UI-01 | Thiết kế icon sạch: bỏ ô nền, bộ icon nét 24 px | Canvas, trang "Icon sạch" |
| 2026-12-11 | 🛠️ | PWA-04 | Web tự hồi phục khi script của bản deploy đến sau `index.html` | `3500c80` |
| 2026-12-11 | 🛠️ | PWA-06 | Chỉ báo đang tải khi app khởi động | `5a02080` |
| 2026-12-11 | ✨ | WRK-01 · WRK-09 | Thư viện bài tập v2, âm thanh, hỏi khi rời màn chưa lưu | `3c79c05` |
| 2026-12-11 | ✨ | HLT | Sức khoẻ v2: thực phẩm chức năng, tim mạch & mỡ máu, xét nghiệm, huyết áp, vòng eo, tâm trạng; hình minh hoạ món | `191f9c0` |
| 2026-12-11 | ✨ | ADM | Admin: trang nguồn có tab, ô trạng thái; bố cục rộng; trang công thức & nguồn | `ac1938b`, `b93aa60` |
| 2026-12-11 | ✨ | ONB-03 | Khảo sát vào app v2 trước khi đăng ký, admin tối thiểu (khảo sát + màu) | `bf8fa29` |
| 2026-12-11 | 🐛 | NUT | Thêm món: hết crash khi xoá lượng, bàn phím không tự đóng trên web | `478efcb` |
| 2026-12-11 | 🛠️ | ONB-01 | Đăng nhập: luôn hiện chọn tài khoản Google, email chỉ gửi mã | `4281fc0` |
| 2026-12-11 | 🐛 | ACC-06 | Sửa `export_my_data()` lỗi mọi lần gọi | `0648eab` |
| 2026-12-11 | ✨ | WRK-10 · HLT | Bản đồ cơ 9c, báo cáo tập, báo cáo cardio, thêm món thủ công | `a3d3011` |
| 2026-12-10 | 🛠️ | PWA-06 | Skeleton khi tải ở mọi màn, phản hồi khi đăng xuất | `7641321` |
| 2026-12-10 | 🐛 | PWA-01 | Sửa lề trên khi mở từ màn hình chính iPhone; Welcome là màn đăng nhập | `4068e78` |
| 2026-12-10 | 🚀 | – | Web app đợt 1–4: Expo web, theme, PWA, tài khoản, công cụ; kế hoạch deploy | `bcfce03`, `bf16f9b` |

## 2026-11

| Ngày | Loại | Mã | Nội dung | Commit / link |
|---|---|---|---|---|
| 2026-11-16 | 🚀 | – | Hoàn tất M0: deploy Edge Functions, lịch cron, type DB thật | `3dfb77c` |
| 2026-11-13 | ✨ | – | Các màn chức năng, áp Supabase, sửa story bữa ăn bạn bè | `c296074` |
| 2026-11-13 | 🗄️ | – | Backend: schema Supabase v1.3, seed, Edge Functions, `@aurafit/db` | `03066a6` |
| 2026-11-13 | ✨ | – | Nền Expo (SDK 58, Expo Router, tab gốc); logic lõi dinh dưỡng, sức khoẻ, huấn luyện viên, tập có test | `bf2445b`, `b64353d`, `a0674ac` |
| 2026-11-13 | 📄 | – | Viết lại tài liệu: tầm nhìn, discovery, chức năng, thiết kế, DB v1.3, mockup | `2b3d4f2` |

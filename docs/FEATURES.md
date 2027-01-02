# AuraFit – Danh mục toàn bộ chức năng

File tổng hợp **mọi chức năng** của AuraFit. Mỗi chức năng có mã, độ ưu tiên, mốc triển khai, file đặc tả và các bảng database liên quan. Đặc tả chi tiết nằm ở `02-features/`, thiết kế database ở `04-database/`.

**Trạng thái:** ✅ Đã chạy trên web (có thể còn chờ PO thử, xem [BOARD.md](05-tracking/BOARD.md)) · 🟡 Mới một phần · 🔨 Đang làm · 📝 Đã đặc tả, chưa code · 💡 Đề xuất, chưa code · ⏸️ Sau MVP

**Đối chiếu với code:** 14/12/2026, nhánh `main` commit `7ddd6f5` (đang chạy ở aurafit-cxp.pages.dev). Màn tương ứng với từng mã: bảng "0 · Theo dõi" trên canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v). Mã ghi **(đề xuất)** là phần đã có trong app nhưng chưa có mã trước đó; PM chốt thì bỏ chữ "đề xuất".

**Ưu tiên:** Must = có trong beta · Should = beta nếu kịp · Later = sau beta

**Phát hành 29/12:** tab Kế hoạch ([P6](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-PlanLive)), check-in sáng ([CI1](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-CheckinSheet)), Buổi hẹn tuần ([HT1](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-WeeklyMeet) đến HT6), Ghi chú ([GC1](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TodayNotes) đến GC3) và lịch chung ([LC1](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-CalendarAll)). Bản vẽ Hôm nay mới (H7) **không làm**: PO giữ màn đang chạy và sẽ có kế hoạch riêng cho màn này. [Kế hoạch](05-tracking/plans/2026-12-29-ra-soat-va-ke-hoach.md)

## 1. Onboarding & Hồ sơ – [đặc tả](02-features/onboarding-profile.md) · [DB](04-database/01-profile.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| ONB-01 | Đăng nhập bằng Google, giữ phiên. Mã email tắt từ 28/12 (D-029) | Must | M0 | `profiles` | ✅ |
| ONB-02 | Ngôn ngữ Việt / Anh, đổi trong Cài đặt | Must | M0 | `profiles.locale` | ✅ |
| ONB-03 | Onboarding ngắn: thông số cơ thể, mức vận động, mục tiêu + tốc độ (hoặc "để app quyết") | Must | M1 | `profiles`, `goals` | ✅ |
| ONB-04 | Chọn huấn luyện viên: mức khắt khe + giọng văn | Must | M1 | `coach_settings` | ✅ |
| ONB-05 | Chọn nhân vật Kai / Mira, đặt tên | Must | M1 | `profiles` | 🟡 chọn trong Cài đặt, không còn là bước vào app |
| ONB-06 | Hỏi dần trong tuần đầu (hồ sơ dụng cụ, % mỡ, Apple Health, ngày tự do) | Should | M1–M5 | nhiều bảng | 🟡 **7 ngày đầu** ở tab Kế hoạch: món đầu tiên, check-in, buổi tập, đủ ba bữa, dụng cụ, vòng eo, Buổi hẹn tuần; app tự đánh dấu khi thấy đã làm (phát hành 29/12). Chưa hỏi: % mỡ, Apple Health, ngày tự do |
| ONB-07 | Sign in with Apple | Later (bắt buộc trước khi lên App Store) | – | `auth` | ⏸️ |

## 2. Dinh dưỡng ⭐ – [đặc tả](02-features/nutrition.md) · [DB](04-database/02-nutrition.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| NUT-01 | Mục tiêu kcal/macro từ TDEE, sàn an toàn, lưu lịch sử mục tiêu | Must | M1 | `nutrition_targets` | ✅ hai ngày liền ghi dưới mức tối thiểu thì app hỏi nhẹ "ghi thiếu hay ăn ít hơn" ở Hôm nay và trong hộp thư (phát hành 29/12) |
| NUT-02 | Ghi món bằng **ảnh + AI** (model rẻ, có hạn mức) | Must | M2 | `meal_entries`, `meal_items`, `ai_requests` | 🟡 PO nối xong 22/12: đọc ảnh trên máy, hoặc Gemini miễn phí cho tài khoản Owner – [tài liệu](02-features/ai-iphone.md). Chưa mở Gemini cho mọi người dùng; trang chào và khảo sát đã sửa cho đúng với điều app làm được hôm nay (phát hành 29/12) |
| NUT-03 | Câu hỏi làm rõ ≤ 3, trả lời tính trên máy (không gọi AI lần 2) | Must | M2 | `meal_items` | 🟡 có code theo luồng AI cũ; chưa thử với luồng Gemini mới |
| NUT-04 | Ghi món bằng **mô tả chữ / giọng nói** | Must | M2 | `meal_entries`, `ai_requests` | 🟡 có màn gõ chữ; luồng Gemini mới chỉ nhận ảnh món, chưa nhận mô tả chữ |
| NUT-05 | **Món của tôi**: lưu món / combo, chọn lại 1 chạm | Must | M2 | `saved_foods`, `saved_food_items` | ✅ |
| NUT-06 | Gần đây / Lặp lại bữa hôm qua | Must | M2 | `meal_entries` | ✅ |
| NUT-07 | Quét **mã vạch** | Must | M2 | `barcode_products` | ✅ |
| NUT-08 | Nhật ký ngày: dòng thời gian ảnh, sửa / xoá | Must | M2 | `meal_entries`, `meal_items` | ✅ |
| NUT-09 | **Ngày tự do** 0–3/tuần + báo giá + bù trong tuần | Must | M2 | `free_days`, `coach_settings` | ✅ |
| NUT-10 | **Ăn gì bây giờ?** – gợi ý từ món của bạn, 0 AI | Must | M2 | `saved_foods` | ✅ |
| NUT-11 | **Ngân sách tuần** | Must | M2 | `nutrition_targets`, `daily_summaries` | ✅ |
| NUT-12 | Chất xơ, natri (tuỳ chọn hiển thị) | Should | M2 | `meal_items` | ✅ |
| NUT-17 | **Mục tiêu có thời hạn**: cân đích + ngày, tốc độ theo % cân nặng/tuần, mức Cấp tốc có cảnh báo – [hồ sơ](05-tracking/features/NUT-17-ke-hoach-muc-tieu.md) | Must | 12/2026 | `goals.target_date`, `goals` | ✅ |
| NUT-18 | Mục tiêu **Giảm mỡ + tăng cơ** (recomp) + kinh nghiệm tập tạ | Must | 12/2026 | `goals`, `programs` | ✅ |

## 3. Sức khoẻ – [đặc tả](02-features/lifestyle.md) · [DB](04-database/03-health.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| HLT-01 | Nước: ghi 1 chạm (+250, có nút −250 khi bấm nhầm, 15/12) + nhắc thông minh | Must | M3 | `health_samples` | ✅ |
| HLT-02 | Cân nặng: ghi, cân nặng xu hướng, nhắc cân | Must | M3 | `health_samples`, `daily_summaries` | ✅ đường xu hướng tính theo số ngày đã qua, không theo số lần cân; sửa nút trừ ở bảng Ghi cân nặng trên web; **check-in sáng**: cân nặng, giấc ngủ, cảm giác trong một bảng, lưu xong có một câu trả lời (CI1) (phát hành 29/12) |
| HLT-03 | Chỉnh TDEE hằng tuần theo xu hướng cân nặng | Must | M3 | `nutrition_targets`, `tdee_reviews` (mới) | ✅ công thức cũ sẽ hạ nhầm calo nên đã bỏ. Công thức mới chỉ đề nghị ở tab Kế hoạch và Buổi hẹn tuần, bạn đồng ý thì từ ngày mai calo mới đổi, hoàn tác được trong 24 giờ; cân gõ nhầm hoặc đổi cân không bị hiểu là ăn dư (phát hành 29/12) |
| HLT-04 | Giấc ngủ: nhập tay (giờ ngủ, giờ dậy, chất lượng) | Must | M3 | `health_samples` | ✅ nhập nhanh trong check-in sáng (phát hành 29/12) |
| HLT-05 | Kết nối **Apple Health** (Apple Watch, Garmin qua Apple Health) | Must | M3 | `health_samples` | 🟡 mới là màn chờ, chưa nhập dữ liệu (web không đọc được Apple Health) |
| HLT-06 | Tổng hợp theo ngày cho biểu đồ | Must | M3 | `daily_summaries` | ✅ |
| HLT-08 | **Calo vận động ròng** + phần ăn thêm ngày tập nhiều; thẻ **Mục tiêu vận động** ở Tập (14/12); ở Hôm nay thay bằng thẻ **Vận động** dưới Bữa ăn: viền lửa đổ từ đáy theo kcal đã đốt, thanh Tập tạ / Cardio (15/12) – [hồ sơ](05-tracking/features/HLT-08-calo-van-dong.md) | Must | 12/2026 | `coach_settings.activity_bonus_enabled`, `health_samples` | ✅ Hôm nay và Tập cùng đọc lịch tập; chưa có giáo án thì không coi hôm nay là ngày tập (phát hành 29/12) |
| HLT-09 | **Ghi cardio** từ trang Tập, ước tính kcal rõ nguồn, độ dốc máy chạy | Must | 12/2026 | `health_samples` (`cardio_session`) | ✅ |
| HLT-10 | (đề xuất) **Thực phẩm chức năng / thuốc**: lịch uống, nhắc, tỉ lệ tuân thủ | Should | 12/2026 | `supplements`, `supplement_logs` | ✅ chưa có màn vẽ |
| HLT-11 | (đề xuất) **Tim mạch & chất béo**: chất béo bão hoà, cholesterol, caffeine, rượu theo ngày (`/food/heart`) | Should | 12/2026 | `meal_items`, `saved_foods` | ✅ chưa có màn vẽ |
| HLT-12 | (đề xuất) **Đo cơ thể & xét nghiệm**: huyết áp, vòng eo, mỡ máu, đường huyết (`/health/measures`) | Should | 12/2026 | `health_samples` | ✅ chưa có màn vẽ |
| HLT-13 | (đề xuất) **Tâm trạng + bài thở** (`/health/mood`) | Should | 12/2026 | `health_samples` (`mood`) | ✅ chưa có màn vẽ |
| HLT-14 | (đề xuất) **Báo cáo cardio**: vùng nhịp tim, so với 150 phút/tuần của WHO (`/health/cardio`) | Should | 12/2026 | `health_samples` | ✅ chưa có màn vẽ |
| HLT-15 | (đề xuất) **Phiếu đo cơ thể**: nhập tay phiếu InBody / VISBODY, sửa, xoá, kiểm tra số (`/progress/body/scan`, `/progress/body/[id]`) | Must | 12/2026 | `body_scans` | 🟡 phát hành 22/12; 2 phiếu thật của PO đã có trong tài khoản. Phát hành 29/12: nơi đo, chiều cao trên phiếu, creatine có thêm "Chưa ghi" |
| HLT-16 | (đề xuất) **Chụp phiếu hoặc chọn PDF**, AI điền sẵn, người dùng xác nhận | Must | ngay sau HLT-15 | `body_scans` | 🟡 viết lại và phát hành 29/12: đọc 5 số chính ngay trên máy, đối chiếu mỡ + nạc = cân nặng, số nào không chắc thì để trống; đúng 5/5 trên 2 ảnh InBody 270 thật, máy khác chưa thử (chỉ bản web). Chưa có: ngày đo, từng vùng, PDF. Không gửi phiếu cho Gemini miễn phí |
| HLT-17 | (đề xuất) **Số đo vòng**: eo, hông, ngực, tay, đùi | Should | 2027 | `health_samples` | ⬜ giai đoạn 2, chưa vẽ |

## 4. Daily Tasks – [đặc tả](02-features/daily-tasks.md) · [DB](04-database/04-tasks.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| TSK-01 | Nhiệm vụ 4 loại: đánh dấu, đếm, hẹn giờ, tự động | Must | M3 | `task_definitions`, `task_logs` | ✅ |
| TSK-02 | Hẹn giờ làm việc tập trung + giờ làm việc không làm phiền | Must | M3 | `focus_sessions`, `coach_settings` | ✅ |
| TSK-03 | Thư viện mẫu: đọc sách, thiền, giới hạn MXH… | Must | M3 | `task_definitions` | ✅ |

## 5. Huấn luyện viên (game hoá) – [đặc tả](02-features/gamification.md) · [DB](04-database/05-coach.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| COA-01 | Điểm ngày 0–100, chốt 03:00 ở server | Must | M4 | `daily_scores` | ✅ phần chưa ghi không bị tính là 0; ngày không ghi ăn là "Chưa đủ dữ liệu"; ⭐ cần ghi cả giấc ngủ và nước (phát hành 29/12) |
| COA-02 | Streak, mảnh khiên, khiên | Must | M4 | `coach_state`, `shield_ledger` | 🟡 ghi bù trong 7 ngày thì chuỗi được tính lại, khiên đã tốn được hoàn (phát hành 29/12). Mức Khắc nghiệt chưa có cách dùng khiên, chờ PO chốt |
| COA-03 | Level/XP (không mất) + Aura 30 ngày (có thể tụt) + chỉ số cứng | Must | M4 | `coach_state`, `stat_snapshots` | ✅ |
| COA-04 | Nhiệm vụ huấn luyện viên hằng ngày | Must | M4 | `quests` | ✅ |
| COA-05 | Boss tuần | Must | M4 | `boss_battles` | ✅ |
| COA-06 | Nhân vật Kai/Mira: hào quang theo Aura, nét mặt theo dữ liệu | Must | M4 | `coach_state` | 🟡 có nhân vật, chưa có bộ nét mặt theo dữ liệu |
| COA-07 | 3 giọng văn vi/en + nhắc theo ngữ cảnh, giờ yên lặng | Must | M4 | `coach_settings` | ✅ |
| COA-08 | Màn tuyên dương + huy hiệu | Must | M4 | `badges`, `user_badges` | ✅ |

## 6. Tập luyện – [đặc tả](02-features/workout.md) · [DB](04-database/06-workout.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| WRK-01 | Thư viện bài tập gym / nhà / calisthenics | Must | M5 | `exercises` | ✅ |
| WRK-02 | Hồ sơ dụng cụ | Must | M5 | `equipment_profiles` | ✅ |
| WRK-03 | Sinh giáo án dài + ngắn hạn | Must | M5 | `programs`, `planned_sessions`, `planned_exercises` | ✅ thêm **bản 20 phút** của buổi hôm nay: giữ bài chính, bớt hiệp và bớt nghỉ (phát hành 29/12) |
| WRK-04 | Buổi tập: ghi set, đồng hồ nghỉ có thông báo, đổi bài, thêm/bớt set | Must | M5 | `workout_sessions`, `set_logs` | ✅ |
| WRK-05 | Autoregulation theo khoảng rep + tăng tải | Must | M5 | `planned_exercises`, `set_logs` | ✅ |
| WRK-06 | Readiness – buổi tập tự điều chỉnh | Must | M5 | `workout_sessions` | ✅ cần ít nhất 2 yếu tố có số liệu mới chấm; thiếu thì ghi "chưa đủ dữ liệu" và không khuyên thử kỷ lục (phát hành 29/12) |
| WRK-07 | PR, 1RM ước tính (chỉ tính khi set ≤ 10 rep – EXT-09), bậc calisthenics | Must | M5 | `personal_records` | 🟡 trước ghi ✅ nhưng chưa kỷ lục nào được lưu. Nay máy chủ dựng lại từ mọi buổi đã tập, có danh sách ở trang Sức mạnh (phát hành 29/12); bậc calisthenics chưa có |
| WRK-08 | Cây kỹ năng calisthenics đầy đủ | Later | v1.1 | `exercises` | ⏸️ |
| WRK-09 | **Thư viện bài tập** theo 9 nhóm cơ và 9 loại dụng cụ; GIF hướng dẫn có giấy phép; 90 bài đầu tiên (10/nhóm) | Must | M5 | `muscle_groups`, `equipment`, `exercises`, `exercise_muscles`, `exercise_equipment`, `exercise_media` | ✅ |
| WRK-10 | **Bản đồ hồi phục cơ 2D** (trước / sau, màu theo % hồi phục, thời gian còn lại) – [đặc tả](02-features/muscle-recovery.md) | Must | M5 | `muscles`, `muscle_recovery` | ✅ |
| WRK-11 | **Chi tiết phần cơ + "Vì sao?"**: chạm một vùng → hình phóng to chia phần (ví dụ ngực trên / giữa / dưới), mỗi phần một màu; lịch sử bài tập gây mỏi 7 ngày gần nhất | Must | M5 | `muscle_heads`, `exercise_muscle_heads`, `set_logs` | ✅ |
| WRK-12 | **Bản đồ cơ chi tiết** theo ảnh mẫu: trước + sau cạnh nhau, thân đen viền mảnh, ~40 khối cơ màu đặc; chế độ **Khối lượng tuần** (set/tuần từng phần) và **Phục hồi**; chạm để xem số liệu | Must | M5 | `muscle_heads`, `exercise_muscle_heads`, `set_logs` | ✅ |
| WRK-13 | **Ngưỡng khối lượng** theo nhóm cơ trên bản đồ Khối lượng tuần: dưới mức kích thích / hiệu quả / nguy cơ quá tải, khởi điểm ~10–20 set/tuần (EXT-01) | Must | M5 | `muscles`, `muscle_volume_targets` | ✅ |
| WRK-14 | **Ghi RIR / RPE** cho từng set, tuỳ chọn 1 chạm; dùng cho tự chỉnh tạ (EXT-02) | Must | M5 | `set_logs.rpe`, `set_logs.rir` | ✅ |
| WRK-15 | **Lịch xoay vòng A/B/C** không phụ thuộc thứ trong tuần; lỡ buổi thì buổi sau lùi (EXT-05) | Must | M5 | `programs.schedule_mode`, `planned_sessions.rotation_index` | ✅ |
| WRK-16 | **Thời gian nghỉ mặc định theo loại bài**: đa khớp ≥ 2 phút, đơn khớp 60–90 giây (EXT-07) | Must | M5 | `exercises.default_rest_sec` | ✅ |
| WRK-17 | **Bài dự phòng 1 chạm** khi máy bận, giữ nguyên set/rep (EXT-12) | Must | M5 | `planned_exercises.backup_exercise_id` | ✅ |
| WRK-18 | **Hồ sơ phòng gym chi tiết** (bước tạ thật từng máy, bánh tạ có sẵn) + **máy tính lắp bánh tạ** (EXT-13) | Must | M5 | `equipment_profiles.inventory` | ✅ |
| WRK-19 | **Tạ đeo thêm, rep từng bên, dây kháng lực nhiều sợi** (EXT-14) | Must | M5 | `set_logs.added_load_kg`, `set_logs.side`, `set_logs.bands` | ✅ |
| WRK-20 | **7 giáo án mẫu** soạn theo nguyên tắc khoa học: toàn thân A/B, trên/dưới, đẩy/kéo/chân, 5×5, tại nhà, calisthenics, nữ ưu tiên thân dưới (EXT-26) | Must | M5 | `program_templates`, `program_template_sessions`, `program_template_exercises` | ✅ |
| WRK-23 | **Lịch tập tuần / tháng** chạm được (màn 68, 71) | Should | – | `planned_sessions`, `training_day_overrides` | ✅ |
| WRK-24 | **Đổi lịch ngày**: lý do, môn thể thao cố định, cách xử lý buổi tập (màn 69, 70) | Should | – | `training_day_overrides`, `recurring_activities` | 🟡 môn thể thao chưa tính vào phục hồi và calo |
| WRK-25 | **Tập v2**: phục hồi ở đầu trang, thẻ chỉ số 30 ngày mở bảng chi tiết – [hồ sơ](05-tracking/features/WRK-25-tap-v2.md) | Must | 12/2026 | đọc `set_logs`, `muscle_recovery` | ✅ |
| WRK-26 | **Ghi bù buổi đã tập**, sửa ngày giờ, hỏi khi bắt đầu sau 0 giờ | Must | 12/2026 | `workout_sessions.logged_later` | ✅ còn: chạm ngày trống trên lịch, kiểu "Kết hợp"; thẻ buổi dở chuyển vào chuông trang Tập (T1d, vẽ 19/12); phát hành 28/12: ngày có nhiều buổi thì mở buổi nhiều set nhất, buổi chưa ghi set nào chỉ huỷ được; quên bấm kết thúc thì sau 3 giờ không có set mới máy chủ tự kết thúc ở set cuối (phát hành 29/12); phát hành 30/12: chọn giờ bắt đầu và giờ kết thúc bằng bánh cuộn 5 phút, chạm dòng giờ ở đầu trang tóm tắt để sửa, set nằm trong khoảng giờ mới giữ nguyên giờ thật (màn B5b, B5c, 65e); số giờ máy chủ chờ trước khi tự kết thúc đặt ở ADM-22 |
| WRK-27 | **30 ngày theo khối lượng** (set, bài, phút, kcal ước tính) | Must | 12/2026 | đọc `set_logs` | ✅ |
| WRK-28 | (đề xuất) **Báo cáo sức mạnh**, tiến bộ từng bài (`/progress/strength`, từng bài: nay trong `/exercises/[slug]`, WRK-43) | Should | 12/2026 | `personal_records`, `set_logs` | ✅ chưa có màn vẽ |
| WRK-29 | (đề xuất) **Tập: lịch tuần ở đầu trang**, mỗi ngày ghi tên buổi (Push / Pull / Legs / Upper / Lower / Nghỉ), chạm ngày xem bài; thẻ **Vận động** gọn ngay dưới (màn T1b, 17/12) | Must | 12/2026 | đọc `planned_sessions`, `planned_exercises` | ✅ phát hành 17/12 · phát hành 26/12: thẻ buổi tập gọn lại, còn Đổi buổi, Sửa bài, Khác |
| WRK-30 | (đề xuất) **Lịch tập cố định**: bài từng ngày, set, rep, mức tạ (cùng mức hoặc từng set), nghỉ, RIR, tự tăng tạ, bài dự phòng (màn L1–L3, `/workout/schedule`) | Must | 12/2026 | `planned_sessions`, `planned_exercises` (+ mức tạ từng set) | 🟡 code 17/12: bài, set, rep, mức tạ, nghỉ, thứ tự; 21/12 (L2b, L2c): kéo ⋮⋮ đổi thứ tự, khi lưu báo số buổi bị ảnh hưởng; còn: tạ từng set, RIR, tự tăng tạ, bài dự phòng |
| WRK-31 | (đề xuất) **Thêm bài từ thư viện vào buổi**: lọc nhóm cơ, dụng cụ, gợi ý theo set còn thiếu (màn L4) | Must | 12/2026 | `exercises`, `planned_exercises` | 🟡 code 17/12 (thư viện chế độ chọn); còn: gợi ý set còn thiếu |
| WRK-32 | (đề xuất) **Thư viện ~800 bài**: tên Anh là tên chính, tên Việt là dòng mô tả, tìm bằng cả hai; nguồn đề xuất free-exercise-db (Unlicense) | Must | 12/2026 | `exercises`, `exercise_media` | 🟡 915 bài (146 chọn lọc + 769 từ free-exercise-db), tên Anh chính + tên Việt, tìm cả hai, ô Giãn cơ (17/12); 554 bài có hình (480 hình động Open Exercises Dataset CC BY 4.0, còn lại vẽ nét Everkinetic / ảnh wger), đảo màu ở chế độ tối, 70 bài có video wger, trang Nguồn hình (18–19/12); còn: hướng dẫn tiếng Việt, hình cho 361 bài còn lại. **Không dùng ảnh free-exercise-db** (không rõ bản quyền) |
| WRK-33 | (đề xuất 19/12) **Lịch tập gợi ý từ ngày tập trong khảo sát**: chọn T2 T3 T4 T6 T7 → Push · Pull · Legs · Nghỉ · Upper · Lower; xem **Tuần | Tháng** dạng lịch; đổi buổi một ngày (chỉ ngày này / mọi tuần), dời, cho nghỉ; thể thao cố định và nơi tập mặc định nằm ở đây (màn L1b, L1c, L1d) | Must | 12/2026 | `survey_responses` (ngày tập), `programs`, `planned_sessions`, `training_day_overrides` | 🟡 phát hành 20/12 (T1c, T1d, L1b, L1c, L1d, 6b), chờ PO thử bằng tài khoản · phát hành 2/1/2027: đổi buổi một ngày chọn được mọi buổi của giáo án; Kho dụng cụ không còn đổi nơi tập mặc định |
| WRK-34 | (đề xuất 19/12) **Buổi tập dạng danh sách**: cả buổi trên một trang, bài xong thu gọn có ✓, bài đang tập mở sẵn các hiệp, chạm bài khác để mở; thay lật từng bài bằng mũi tên (màn 6b) | Must | 12/2026 | `workout_sessions`, `set_logs` | 🟡 phát hành 20/12 (T1c, T1d, L1b, L1c, L1d, 6b), chờ PO thử bằng tài khoản; vẽ 6c 21/12: hình tư thế từng bài, kéo ⋮⋮ bài chưa tập; phát hành 26/12: kéo được mọi bài chưa có set nào, kể cả bài đang mở, lên đầu danh sách |
| WRK-35 | (đề xuất 21/12) **Lịch giờ kiểu lịch Notion**: xem 1 ngày / 3 ngày / Tuần theo giờ, đặt giờ bắt đầu từng buổi (mọi tuần hoặc một ngày), nhắc trước giờ tập, rồi vào danh sách bài có hình (màn L1e, L1f2, L2b) | Should | 12/2026 | `planned_sessions` (+ giờ bắt đầu), `training_day_overrides` (+ giờ riêng một ngày), thông báo `workout_reminder` | ✅ phát hành 21/12: lịch giờ 3 ngày (L1e), đặt giờ bằng bánh xe + nhắc trước (L1f2), danh sách bài có hình (L2b); nhắc đẩy khi app đóng qua `send-reminders`. Chế độ Tuần và Tháng: phát hành 22/12 (WRK-37). Lịch giờ chuyển ra lịch chung `/calendar` (NOT-03), Lịch tập giữ Tuần và Tháng (phát hành 29/12) |
| WRK-36 | (đề xuất 21/12) **Đổi buổi hôm nay**: chọn buổi khác của giáo án (Push → Pull), đổi chỗ với ngày của buổi đó hoặc bỏ buổi hôm nay trong tuần, xem trước tuần mới; chỉ tuần này (màn T1f) | Must | 12/2026 | `training_day_overrides` (+ `instead`, `replacement_session_id`) | ✅ phát hành 21/12, đã thử bằng tài khoản thật (đổi, lưu, hoàn tác) · phát hành 26/12: chọn được mọi buổi của giáo án kể cả khi buổi đó không còn trong tuần, xem trước bài và mức tạ của buổi được chọn · phát hành 2/1/2027: buổi bị thay dời sang ngày trống gần nhất (chọn sẵn) hoặc bỏ tuần này |
| WRK-37 | (đề xuất 22/12) **Lịch giờ đủ tuần, tháng và lịch sử tập**: mặc định 7 ngày, thêm chế độ Tháng, hiện buổi đã tập ở giờ thật; xanh = đã tập, tím = chưa tập, đỏ = đã lỡ; buổi chưa đặt giờ nằm ở giờ hay tập, viền nét đứt | Must | 12/2026 | `workout_sessions`, `health_samples` (chỉ đọc) | ✅ phát hành 22/12, đã kiểm tra trên web thật (tuần, tuần trước, tháng); nay nằm trong lịch chung (NOT-03) (phát hành 29/12) |
| WRK-38 | (đề xuất 26/12) **Ngày đã tập mang tên buổi đã tập**: tập Lower vào ngày xếp Upper thì ngày đó là Lower, Upper tự chuyển sang ngày của Lower; bảng "Hôm đó bạn tập buổi nào?" có xem trước tuần; hoàn tác đổi lịch phải xác nhận khi đã có buổi tập (màn T1g, C1) | Must | – | `workout_sessions` (chỉ đọc tên buổi), `training_day_overrides` | ⬜ vẽ 26/12, chờ PO duyệt; không cần migration |
| WRK-39 | (đề xuất 26/12) **Sửa buổi đã lưu**: nút Sửa buổi ở tóm tắt và thẻ ngày; sửa kg × rep, thêm / bỏ hiệp, thêm bài đã quên (điền theo lần trước), đổi tên buổi, xoá buổi (màn 65b, H1) | Must | – | `workout_sessions`, `set_logs` | 🟡 riêng nút **Đổi bài** ở tóm tắt buổi (chuyển cả bài sang bài khác, giữ kg và rep) đã phát hành 28/12; phần còn lại vẽ 26/12, chờ PO duyệt; không cần migration. Kỷ lục, khối lượng, phục hồi tính lại; điểm ngày đã chốt giữ nguyên |
| WRK-40 | **Thiết lập lịch tập** (PO chốt hướng 26/12): trang mới 3 bước. 1 Buổi tập: bài và mức tạ cố định cho Push, Pull, Legs, Upper, Lower, dấu + để thêm Full Body, Chest, Back, Shoulders, Arms, Glutes, Core (có sẵn bài), gợi ý bài cho nhóm cơ còn thiếu, chép được từ buổi đã tập. 2 Xếp lịch dạng lịch tuần: ngày tập từ khảo sát, giáo án của bạn hoặc AuraFit gợi ý, khung giờ và môn cố định, bắt đầu tuần sau (tuần này giữ lịch cũ) hoặc hôm nay. 3 Kết quả: xem trước cả lịch rồi Dùng lịch này. Trang Lịch tập chỉ còn để xem (`/workout/setup`, `/workout/setup-session`, `/workout/schedule`) | Must | – | `programs`, `planned_sessions` (giờ, nhắc), `planned_exercises` (mức tạ); bản nháp lưu trên máy | 🟡 phát hành 26/12, chờ PO thử trên điện thoại; không cần migration |
| WRK-41 | (đề xuất 26/12) **Mức tạ điền sẵn**: từng hiệp lấy đúng kg × rep của hiệp đó lần trước, kể cả bài đổi hoặc thêm giữa buổi; sau buổi hỏi có giữ mức tạ cho buổi sau (màn 6d, S1) | Must | – | `set_logs` (đọc), `planned_exercises` (+ mức tạ từng hiệp, chung với WRK-30) | ⬜ vẽ 26/12, chờ PO duyệt; phần điền sẵn không cần migration |
| WRK-42 | (đề xuất 26/12) **Trang Tập gọn**: chỉ để xem lịch tuần và vào buổi tập; phục hồi còn một dòng, vận động còn một thanh chạm để mở; bài tập có ảnh, hiện 4 bài đầu (màn T1h) | Must | 12/2026 | – | ✅ phát hành 28/12, chờ PO thử trên điện thoại |
| WRK-43 | (đề xuất 28/12) **Biểu đồ tiến bộ từng bài** trong tab Lịch sử của trang bài tập: xem theo Ngày (3 tháng), Tuần (6 tháng), Tháng (1 năm); tạ nặng nhất, 1RM ước tính, khối lượng (bài không tạ: rep hoặc thời gian giữ); chạm hoặc kéo để chọn điểm rồi mở buổi tập; thay trang `/progress/exercise` (màn 11b) | Must | 12/2026 | `set_logs`, `workout_sessions` (chỉ đọc) | ✅ phát hành 28/12, chờ PO thử trên điện thoại; không cần migration |
| WRK-44 | (đề xuất 28/12) **Báo cáo tuần**: tổng quan so với tuần trước, từng buổi so với giáo án, nhóm cơ theo số hiệp (chưa tập / dưới 10 / 10–20 / trên 20, tách trực tiếp và cơ phụ; phân biệt chưa tập đủ, giáo án ít, giáo án chưa có), đếm compound và isolation, tối đa 3 gợi ý; app không tự đổi giáo án; hình cơ thể hai mặt có đường chỉ vào từng nhóm cơ, mức tạ tăng giảm so với lần tập trước, bài mới (màn BT1c, BT1b, thẻ ở TD1b) | Should | – | đọc `set_logs`, `planned_exercises` | ✅ phát hành 28/12 (`/progress/week`), chờ PO thử trên điện thoại; không cần migration |
| WRK-45 | (đề xuất 28/12) **Sự phát triển nhóm cơ**: % sức mạnh (mỗi bài chỉ so với chính nó, quy tắc của app), hiệp mỗi tuần, từng bài bằng kg thật; chọn phần ngực trên / giữa / dưới; mục Bài tương tự ở trang bài tập (màn BT2, BT3, 11c) | Should | – | đọc `set_logs` | ✅ phát hành 28/12 (`/progress/muscle`, tab nhóm cơ của `/progress/strength`), chờ PO thử trên điện thoại. Hệ số phần ngực cho mọi bài ngực: migration dữ liệu `20261228090000` đã áp |
| WRK-46 | **Quên bấm kết thúc**: khi kết thúc sau một khoảng dài không có set, app hỏi "Bạn tập xong lúc nào?" và điền sẵn giờ ước tính; khi máy đang khoá thì nhắc một lần bằng thông báo (màn 65c, 65d, 93c, 54d) | Should | 12/2026 | `workout_sessions.idle_gap_min`, `scheduled_pushes`, `notification_preferences` | ✅ phát hành 30/12. Mốc nhắc và cách ước tính là quy tắc của app (đặt ở ADM-22, ghi ở trang Nguồn & công thức); chưa thử thông báo trên iPhone thật |
| WRK-47 | **Tập bù buổi đã lỡ**: ở ngày đã lỡ bấm "Tập bù", chọn hôm nay hoặc một ngày còn lại trong tuần; buổi đang ở ngày đó dời sang ngày trống gần nhất, hết ngày trống thì bỏ tuần này; ngày lỡ thành "Nghỉ · đã dời sang …"; một lần Hoàn tác trả lại tất cả | Must | 01/2027 | `training_day_overrides` | ✅ phát hành 2/1/2027. Chưa có màn vẽ (dùng lại kiểu bảng Đổi buổi) |
| WRK-48 | **Nhắc ngày lễ** (PO thu gọn 2/1/2027: chỉ nhắc, không tự xếp lại buổi, không đổi điểm): từ 20 giờ tối hôm trước kỳ nghỉ có buổi tập thì nhắc một lần qua thông báo; thẻ "Mai nghỉ lễ" ở Hôm nay cả ngày hôm đó; tên ngày lễ hiện trên trang Tập và Lịch tập (Tuần, Tháng). Lịch lễ 2027 nằm trong code (`packages/core/src/time/holidays.ts`), nhập tay mỗi năm khi có thông báo chính thức (khoảng tháng 10) | Should | 01/2027 | `training_day_overrides`, `planned_sessions` (chỉ đọc), `notifications` | ✅ phát hành 2/1/2027 (`send-reminders` và `send-push` bản 5). Chưa thấy thông báo thật trên iPhone: lần đầu là tối 3/2/2027. Chưa có màn vẽ (PO chọn code luôn); không cần migration |

## 7. Hôm nay & Tiến độ – [đặc tả](02-features/progress-insights.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| PRG-01 | Màn **Hôm nay** | Must | M2→M4 | đọc nhiều bảng | ✅ |
| PRG-02 | Biểu đồ ngày / tuần / tháng / năm | Must | M6 | `daily_summaries` | ✅ cùng đọc một nguồn với Thống kê, tính trung bình trên ngày có ghi ăn (phát hành 29/12) |
| PRG-03 | Heatmap theo điểm ngày | Must | M6 | `daily_scores` | ✅ |
| PRG-04 | Tổng kết tuần + "Về đích ngày…" | Must | M6 | `daily_summaries`, `goals` | ✅ |
| PRG-05 | **Hôm nay v2**: xem ngày trước, Ngày / Tuần, thâm hụt calo, thẻ Bữa ăn, thẻ Vận động, đầu trang gọn (điểm + chuỗi + khiên một hàng, lời Kai 1 dòng; 15/12) – [hồ sơ](05-tracking/features/PRG-05-hom-nay-v2.md) | Must | 12/2026 | đọc nhiều bảng | ✅ |
| PRG-06 | **Thống kê** có bộ lọc kỳ Ngày / Tuần / Tháng / Năm | Must | 12/2026 | `daily_summaries` | ✅ cùng đọc một nguồn với Tiến độ (phát hành 29/12) |
| PRG-07 | **Kế hoạch**: tab `/plan` (tuần mấy trên 12, đề nghị mức calo, ba việc tuần này, ba chặng, ăn mỗi ngày) và trang chi tiết `/plan/details` | Must | 12/2026 | `goals`, `nutrition_targets`, `weekly_plans` (mới) | ✅ tab Kế hoạch thay chỗ Cẩm nang (phát hành 29/12) |
| PRG-08 | **Xu hướng cân nặng** (`/progress/weight`) | Must | 12/2026 | `health_samples` | ✅ còn: sửa / xoá số cân đã ghi |
| PRG-09 | (đề xuất) **Cơ thể**: trạng thái, xu hướng mỡ và cơ, so sánh hai lần đo (`/progress/body`, `/progress/body/compare`) | Must | 12/2026 | `body_scans`, `health_samples` | 🟡 phát hành 22/12 cùng HLT-15. Phát hành 29/12: cảnh báo khi hai phiếu đo ở hai nơi, BMI theo chiều cao trên phiếu |
| PRG-10 | (đề xuất) **Vì sao cơ thể thay đổi**: nối với ăn, tập, ngủ; nhắc đo lại | Should | 2027 | `weekly_meetings` (mới) | 🟡 Buổi hẹn tuần nêu một điều đi cùng nhau (ngủ ít và ăn nhiều, cuối tuần, ngày tập), hỏi lại chứ không khẳng định (phát hành 29/12). Chưa nối với phiếu đo cơ thể |
| PRG-11 | (đề xuất 26/12) **Tab Tiến độ** bốn phần: Tập (phục hồi, 30 ngày qua, tuần này, báo cáo) · Cơ thể (cân nặng, giấc ngủ, phiếu đo) · Ăn uống (calo, protein, nước) · Điểm (18 tuần, tổng kết tuần); thay trang Tiến độ cũ trong Tôi (màn TD1–TD4) | Must | 12/2026 | đọc `daily_summaries`, `daily_scores`, `health_samples`, `body_scans` | ✅ phát hành 28/12, chờ PO thử trên điện thoại |

## 8. Bạn bè – [đặc tả](02-features/social.md) · [DB](04-database/07-friends.md)

| Mã | Chức năng | Ưu tiên | Mốc | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| FRD-01 | Kết bạn bằng username / link mời / QR | Must | M6 | `friendships`, `invites` | 🟡 có màn, chưa thử với nhiều người |
| FRD-02 | Story bữa ăn hôm nay + thả cảm xúc | Must | M6 | `meal_entries.shared`, `meal_reactions` | 🟡 như FRD-01 |
| FRD-03 | Streak đôi | Must | M6 | `duo_streaks` | 🟡 như FRD-01 |

## 9. Sau beta

Danh sách ứng viên mở rộng có nguồn khoa học (mã `EXT-xx`, chưa chốt): [02-features/feature-backlog.md](02-features/feature-backlog.md).

| Mã | Chức năng | Khi nào |
|---|---|---|
| LAT-01 | Widget màn hình khoá + Live Activity (đồng hồ nghỉ trên Dynamic Island) | v1.1 |
| LAT-02 | Nhân vật hoạt hình (Rive) + trang phục | v1.1 |
| LAT-03 | AuraFit Wrapped tháng / năm | v1.2 |
| LAT-04 | Ảnh tiến độ có bóng mờ căn tư thế | v1.2 |
| LAT-05 | Tuổi tim mạch (Nes et al. 2014) | v1.2 |
| LAT-06 | Bản đồ cơ 3D (nâng cấp từ bản 2D WRK-10) | Sau v1 |
| LAT-07 | Android | Sau v1 |
| LAT-08 | Social mở rộng (phòng gym, diễn đàn, chat, guild), gói trả phí | Sau v1 |

**Tổng beta:** 61 chức năng Must/Should, chia vào 8 mốc M0 → M7 (xem `03-design/mvp-roadmap.md`).

## 10. Mở rộng 12/2026 (đề xuất 12/2026; nhiều mã đã code, xem cột Trạng thái)

Nguồn và lý do: [03-design/expansion-2026-12.md](03-design/expansion-2026-12.md). Cột **Giai đoạn** theo `launch-plan.md`: Beta kín · Beta mở rộng · v1.0 · v1.x. Màn tương ứng: [03-design/screen-map.md](03-design/screen-map.md), mục "Màn mới 12/2026".

### 10.1 Bổ sung vào nhóm cũ

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| NUT-13 | **Khẩu phần kiểu Việt** (tô, chén, đĩa, miếng, ly) quy đổi gam + chip nhanh ½ · 1 · 1½ · 2 | Must | Beta mở rộng | `food_portions` (mới) | ✅ |
| NUT-14 | **Đĩa chung / mâm chung**: thêm nhiều món một lượt, phần của mình trong mâm gia đình | Should | Beta mở rộng | `meal_items` | 💡 |
| NUT-15 | [Thư viện món Việt](viendinhduong/README.md) theo phần và theo 100 g, tìm không dấu và phân biệt vùng. Kế hoạch tiếp: [NUT-15-21](05-tracking/features/NUT-15-21-kho-thuc-pham-vi-chat.md) | Must | Beta mở rộng | `food_catalog`, `food_admin.food_sources` | 🟡 Supabase có 2.145 mục. App đã kiểm thử, chưa phát hành. Còn 38 mục cần xác minh. |
| NUT-21 | **Bảng thành phần đầy đủ**: nước, vitamin, khoáng chất, chất béo chi tiết, purin, axit amin; % nhu cầu ngày; mỗi chỉ số có nguồn (đề xuất 16/12; 🟡 16/12: vi chất của món và nguyên liệu Viện Dinh dưỡng đã hiện ở màn 90; 90b: danh sách cố định cho mọi món, "—" khi chưa có số, xem được khi chưa đăng nhập, món đơn như trứng gà luộc lấy vi chất theo thực phẩm gốc của Viện; chưa có purin, chưa có món nhiều nguyên liệu) – [hồ sơ](05-tracking/features/NUT-15-21-kho-thuc-pham-vi-chat.md) | Should | Beta mở rộng | `nutrients`, `food_values` (mới), `meal_items.micros` | 💡 |
| NUT-16 | **Hỏi cách chế biến / dầu mỡ ẩn** trong câu hỏi làm rõ (AI hay ước thiếu chất béo) | Must | Beta mở rộng | `meal_items` | ✅ tự chọn bằng tay; câu hỏi từ AI theo NUT-03 |
| NUT-19 | **Ảnh món của bạn**: thêm, đổi, xoá ảnh cho bữa ghi tay / mã vạch, Món của tôi và món trong kho; không gọi AI (đề xuất 16/12) – [hồ sơ](05-tracking/features/NUT-19-20-anh-mon-diem-mon.md) | Should | Beta mở rộng | `meal_entries.photo_path`, `saved_foods.photo_path` (mới), `food_photos` (mới) | ✅ ảnh riêng cho món của bạn chạy từ 16/12 (màn 90); ảnh của cả bữa làm ở NUT-24 |
| NUT-20 | **Điểm món / điểm bữa** 0–100 tính trên máy: dinh dưỡng (ngưỡng WHO), mức chế biến (NOVA), cách nấu, độ no; thẻ riêng Hợp mục tiêu theo kế hoạch; màn Vì sao; màn Chi tiết món có bảng thành phần, khẩu phần, nguồn số liệu (đề xuất 16/12) – [hồ sơ](05-tracking/features/NUT-19-20-anh-mon-diem-mon.md) | Must | Beta mở rộng | – (tính trên máy) | 🟡 điểm từng món và màn Vì sao chạy từ 16/12 (màn 90, 91); điểm cả bữa chưa làm |
| NUT-22 | **Chuyển món sang bữa khác** ở thẻ Bữa ăn (Hôm nay): kéo tay nắm ⋮⋮ thả vào bữa khác hoặc chạm tay nắm để chọn bữa, hỏi xác nhận trước khi chuyển, Hoàn tác 10 giây; bữa bị rỗng thì tự xoá (giữ nếu có ảnh). Số cả ngày không đổi (đề xuất 17/12, canvas H6b · H6c) | Must | Beta mở rộng | `meal_items.meal_entry_id`, `meal_entries` | ✅ |
| NUT-23 | **Ảnh hệ thống cho món trong kho**: mỗi món một ảnh chung cho mọi người, chỉ admin đổi (tải từng món hoặc nạp lô file đặt tên theo mã món); người dùng chỉ đặt ảnh riêng cho Món của tôi. Thẻ "Thêm món" và màn Chi tiết món dùng cùng một ảnh (đề xuất 17/12; 17/12: thẻ ngoài dùng chung ảnh với màn Chi tiết; 10 ảnh vẽ tạm cho món phổ biến trên web; code xong: bảng `food_images` + bucket công khai `food-images` (migration 20261217095536, đã chạy trên Supabase 17/12), nút "Đổi ảnh cho mọi người" ở Chi tiết món chỉ hiện với admin (owner / admin / content_editor), ảnh thu về 800 px JPEG; script `apps/mobile/scripts/upload-food-images.mjs` nạp lô theo mã món; `food_photos` chỉ nhận khoá `mine:` từ nay, ảnh cũ người dùng đặt cho món kho không còn hiện; 28/12: thay 10 ảnh vẽ tạm bằng **383 ảnh thật không bản quyền** (CC0 hoặc phạm vi công cộng, Wikimedia Commons) cho 1.355 trên 2.145 món, chỉ trên bản web, một ảnh dùng chung cho các biến thể của cùng món; 790 món chưa có ảnh phù hợp giữ biểu tượng; ảnh admin tải lên vẫn được ưu tiên; đã phát hành 28/12 `6e27d79`; 28/12: thay **209 ảnh kém bằng ảnh minh hoạ do AI tạo** (Z-Image-Turbo, 871 món), ghi rõ ở trang Nguồn, 174 ảnh còn lại là ảnh thật, đã phát hành 28/12 `86adace`) | Should | Beta mở rộng | `food_images` (mới), bucket `food-images` (mới, công khai) | 🟡 |
| NUT-24 | **Ảnh bữa ăn** (tối đa 3 ảnh mỗi bữa) ngoài các món đã ghi, nén trên máy trước khi tải (đề xuất 17/12; code xong 17/12: Chi tiết bữa có ảnh lớn + dải 3 ảnh nhỏ, thêm / xem / đặt ảnh bìa / xoá; ảnh ≤ 1024 px JPEG ~150 KB + ảnh nhỏ 320 px `<tên>.thumb.jpg`; ảnh bìa vẫn là `photo_path`; migration 20261217161643 đã chạy trên máy chủ 17/12) | Should | Beta mở rộng | `meal_entries.extra_photo_paths` (mới, tối đa 2), bucket `meal-photos` | 🟡 |
| NUT-25 | **Gom món theo buổi**: bấm món hoặc tên buổi ở Hôm nay mở một trang có đủ mọi món của buổi, dù thêm ở nhiều lần; sửa, thêm (đúng buổi, đúng ngày), vuốt trái để xoá có hỏi lại và Hoàn tác 10 giây; xoá món cuối không để lại bữa rỗng. Mỗi lần thêm vẫn lưu riêng nên giữ được giờ ăn, không đổi database (đề xuất 23/12, canvas 61d · 61e · 61f · H6d) | Must | Beta mở rộng | `meal_entries`, `meal_items` | 🟡 phát hành 23/12, chờ PO thử với tài khoản thật |
| HLT-07 | **Check-in tuần có giải thích** vì sao TDEE và mục tiêu đổi | Must | Beta mở rộng | `weekly_meetings`, `intake_day_marks`, `weekly_plans` (mới) | ✅ **Buổi hẹn tuần** `/plan/meeting`, 4 bước, khoảng 2 phút: ngày ghi thiếu, khá hơn ở đâu, một điều đáng chú ý, tuần tới đổi gì (phát hành 29/12) |
| COA-09 | **Chế độ nghỉ** (ốm, đi xa, bận): giữ streak, tắt nhắc, mục tiêu tạm "giữ"; tuỳ chọn **streak theo tuần** (4/7 ngày) | Should | Beta mở rộng | `coach_state`, `rest_periods` | 🟡 giữ streak, không tính điểm, tắt nhắc; chưa có streak theo tuần và mục tiêu "giữ" |
| COA-10 | **Ẩn số**: ẩn kcal, cân nặng; ẩn streak / điểm / Aura | Should | Beta mở rộng | `coach_settings` | 🟡 Hôm nay, Nhật ký, thông báo; Tiến độ và Tôi chưa ẩn |
| COA-11 | Kỷ lục streak + tổng ngày đạt, mốc streak sớm, "khởi đầu mới" thứ Hai | Should | v1.0 | `coach_state` | 💡 |
| WRK-21 | Cột **"Lần trước"** + điền sẵn khi ghi set | Must | M5 | `set_logs` | ✅ |
| WRK-22 | **Đồng hồ nghỉ theo mốc thời gian** (`endsAt`) + Wake Lock trên web; báo khi khoá máy bằng push từ server | Must | M5 | `workout_sessions` | 🟡 đồng hồ theo mốc thời gian đã có; push khi hết giờ nghỉ đã bật trên server 19/12/2026 (`scheduled_pushes` + `send-push`), chưa thử lúc khoá máy trên iPhone thật |

### 10.2 Nền tảng web cài được – PWA

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| PWA-01 | **Cài app vào màn hình chính**: hướng dẫn iOS / Android, banner, gợi ý cài trước khi đăng nhập, phát hiện trình duyệt nhúng (Zalo, Messenger) | Must | Beta kín | – | ✅ |
| PWA-02 | **Offline & đồng bộ**: hàng chờ ghi bữa, ảnh lưu tạm chờ AI, xử lý xung đột | Should | Beta mở rộng | – | 🟡 hàng chờ ghi bữa, banner mất mạng; chưa kiểm tra xung đột trên máy; ảnh chờ AI chưa làm |
| PWA-03 | **Xin quyền đúng lúc** (thông báo, camera) + đường thay thế khi bị từ chối | Must | Beta mở rộng | – | 🟡 thông báo: màn mồi xin quyền từ một lần chạm, hướng dẫn cài lên màn hình chính trên iPhone, hướng dẫn bật lại khi bị chặn; camera chưa có màn mồi riêng |
| PWA-04 | **Có bản cập nhật**: toast tải lại, không tự tải lại giữa buổi tập | Must | Beta kín | – | ✅ |
| PWA-05 | **Giao diện**: hệ thống / sáng / tối, cỡ chữ, giảm trong suốt, tăng tương phản, giảm chuyển động, đơn vị | Must | Beta kín | – (lưu trên máy) | ✅ |
| PWA-06 | **Trạng thái dùng chung**: rỗng, skeleton, AI đang phân tích, lỗi, hết hạn mức | Must | Beta mở rộng | – | ✅ các trạng thái AI của luồng mới do PO thử |

### 10.3 Công cụ tính

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| CAL-01 | Trang **Công cụ** | Should | v1.0 | – | ✅ TDEE, chỉ số cơ thể, macro, nước, bánh tạ |
| CAL-02 | **TDEE / BMR**: tự chọn công thức (Mifflin-St Jeor, Katch-McArdle khi có % mỡ), dải ±, "Vì sao?", lộ trình, sàn an toàn. Dùng chung lõi tính với NUT-01 | Must | Beta kín | `nutrition_targets` | ✅ |
| CAL-03 | **Macro**: preset, protein theo g/kg, chất béo tối thiểu, chia theo bữa | Should | v1.0 | `nutrition_targets` | ✅ chưa lưu làm mục tiêu |
| CAL-04 | **Chỉ số cơ thể**: BMI thang châu Á, % mỡ (US Navy), dải cân khoẻ mạnh, tỉ lệ eo / chiều cao | Should | v1.0 | `health_samples` | ✅ |
| CAL-05 | **Nước, protein, chất xơ** mỗi ngày | Should | v1.0 | – | ✅ nước theo quy tắc của app (35 ml/kg) |

### 10.4 Thực đơn

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| PLN-01 | **Tạo thực đơn**: mục tiêu, số bữa, kiểu ăn, dị ứng, ăn ngoài, thời gian nấu, ngân sách, mâm gia đình | Later | v1.x | `meal_plans` | ✅ `/meal-plan/setup` |
| PLN-02 | **Thực đơn tuần**: khoá, đổi, tạo lại, đồ thừa, "Đã ăn" ghi Nhật ký 1 chạm | Later | v1.x | `meal_plan_items` | ✅ `/meal-plan` |
| PLN-03 | **Đổi món tương đương** giữ tổng ngày ±5 % | Later | v1.x | – | ✅ `/meal-plan` |
| PLN-04 | **Công thức** + chi tiết, nhân khẩu phần, đơn vị chợ | Later | v1.x | – (dữ liệu tĩnh trong app) | ✅ `/recipes` |
| PLN-05 | **Danh sách đi chợ** gộp theo quầy, đánh dấu, chia sẻ | Later | v1.x | `meal_plan_grocery_checks` | ✅ `/meal-plan/grocery` |

### 10.5 Thông báo

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| NTF-01 | **Hộp thư thông báo trong app** – kênh chính trên web | Must | Beta mở rộng | `notifications` | ✅ |
| NTF-02 | **Cài đặt thông báo** theo loại và kênh, giờ yên lặng, tối đa 3 nhắc/ngày, gộp tóm tắt | Must | Beta mở rộng | `notification_preferences` | ✅ mỗi loại chọn một trong ba mức **Đẩy ra máy / Chỉ hộp thư / Tắt** (19/12/2026, `push_muted_topics`); thêm chủ đề **Ghi chú** (phát hành 29/12); hai đồng hồ (hết giờ nghỉ, hết phiên tập trung) có công tắc riêng; thêm công tắc **Quên kết thúc buổi tập** (phát hành 30/12); công tắc thông báo đẩy theo từng máy và nút "Gửi thử"; tin đến trong giờ yên lặng được gộp thành một thông báo. Chưa thử lưu lựa chọn trên iPhone thật |
| NTF-03 | **Web push** cho bản cài (iOS 16.4+, Android) + thẻ mồi xin quyền; badge số việc còn lại | Should | v1.0 | `push_subscriptions`, `scheduled_pushes` | 🟡 code xong (đăng ký máy, gửi từ server có mã hoá, service worker, hẹn giờ); **đã bật trên server 19/12/2026** (migration, khoá VAPID, cron); "Gửi thử" tới iPhone thật (iOS 18.7) đã nhận được. Chưa thử: màn hình khoá, chạm thông báo, Android, máy tính. Badge đang là số thông báo chưa đọc, không phải số việc còn lại |
| NTF-04 | **Nhắc thông minh**: chỉ nhắc khi việc chưa xong, tự lùi khi bị phớt lờ, xoay mẫu câu, ẩn số liệu trên màn khoá | Should | v1.0 | `notifications` | 🟡 nhắc bữa trưa, nước, cân khi việc chưa xong, có giới hạn mỗi ngày; server tự nhắc cả khi không mở app (`send-reminders`, đã bật 19/12/2026, chưa thấy lượt nhắc thật nào); chữ trên màn khoá không có số liệu sức khoẻ; chưa tự lùi khi bị phớt lờ, chưa xoay mẫu câu |

### 10.6 Tài khoản, bảo mật, Premium, trợ giúp

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| ACC-01 | **Tài khoản & bảo mật**: cách đăng nhập, mức an toàn tài khoản | Must | Beta kín | `profiles` | ✅ |
| ACC-02 | **Phiên & thiết bị**, đăng xuất từ xa | Must | Beta kín | `auth.sessions` | ✅ |
| ACC-03 | **Lịch sử đăng nhập của tôi**, "Không phải tôi" | Should | v1.0 | `auth_events` | ✅ |
| ACC-04 | **Passkey + xác minh 2 bước** (TOTP, mã dự phòng) | Later | v1.x | `auth.mfa_factors` | 💡 |
| ACC-05 | **Tải dữ liệu của tôi** (JSON kèm link ảnh 7 ngày; chưa có CSV). Hàm máy chủ `export-data` mới được đưa lên 23/12, trước đó bấm vào sẽ báo lỗi | Must | v1.0 | `export_my_data()` | 🟡 chờ thử với tài khoản thật |
| ACC-06 | **Xoá tài khoản** với ân hạn 30 ngày. Hàm máy chủ `delete-account` mới được đưa lên 23/12, trước đó bấm vào sẽ báo lỗi. Lịch tự xoá khi hết 30 ngày chạy 3:40 sáng mỗi ngày, bật 23/12 | Must | Beta kín | `account_deletions` | 🟡 chờ thử với tài khoản thử nghiệm |
| ACC-07 | **Đồng ý xử lý dữ liệu** (dữ liệu sức khoẻ là dữ liệu nhạy cảm) + nhật ký đồng ý + quyền chia sẻ | Must | Beta kín | `consent_records` | ✅ |
| PRM-01 | **Paywall minh bạch** + dùng thử 7 ngày có nhắc trước | Later | v1.x | `subscriptions` | 💡 |
| PRM-02 | **Quản lý gói**: gia hạn, đổi, huỷ, lịch sử thanh toán | Later | v1.x | `subscriptions`, `billing_events` | 💡 |
| HLP-01 | **Trợ giúp & phản hồi**: câu hỏi thường gặp, báo lỗi, báo món sai, pháp lý, miễn trừ y tế | Must | Beta kín | `feedback`, `support_tickets` | ✅ |

### 10.7 Web công khai và desktop

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| WEB-01 | **Trang giới thiệu** công khai | Should | v1.0 | – | 💡 |
| WEB-02 | **Công cụ TDEE công khai** (SEO), dẫn về app | Should | v1.0 | – | 💡 |
| WEB-03 | **Bố cục desktop** của app (side menu, lưới) | Later | v1.x | – | 💡 |

### 10.8 Trang quản trị – [nghiên cứu](01-discovery/research/03-admin-quan-tri.md)

Nguyên tắc: admin không đọc trực tiếp bảng sức khoẻ; mọi thao tác đi qua Edge Function `admin-api` (kiểm quyền, MFA, ghi audit trước, che dữ liệu). Không ai xem được ảnh bữa ăn, trừ ảnh bị báo cáo.

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| ADM-01 | Đăng nhập quản trị, bắt buộc MFA / passkey, phiên tối đa 8 giờ | Must | Beta mở rộng | `admin_users`, `admin_sessions` | 💡 |
| ADM-02 | Tổng quan: DAU/WAU/MAU, giữ chân, bữa ghi, chi phí AI, việc cần xử lý | Must | Beta mở rộng | `usage_events` | 🟡 `/admin/overview`: người hoạt động, tài khoản, bữa ghi, lượt gọi AI, việc đang chờ, màn được mở (chỉ người đã bật thống kê sử dụng). Chưa có: DAU/WAU/MAU, giữ chân, phễu (mới 3 tài khoản) (phát hành 29/12) |
| ADM-03 | Người dùng + chi tiết (đã che); mở xem dữ liệu sức khoẻ có lý do, có hạn; "Xem như" cần mã đồng ý | Must | Beta mở rộng | `profiles`, `admin_audit_log` | 🟡 `/admin/users`: danh sách che e-mail và mã, tìm chính xác (ghi audit log), bộ lọc. Chưa có: trang chi tiết, khoá tài khoản, mở dữ liệu sức khoẻ, "Xem như" (phát hành 29/12) |
| ADM-04 | Vai trò & phân quyền (10 vai trò, ma trận quyền, quyền có thời hạn, người thứ hai duyệt) | Should | v1.0 | `admin_roles`, `admin_permissions`, `admin_role_permissions`, `admin_user_roles`, `admin_approvals` | 🟡 có bảng `admin_users` và kiểm vai trò trong RPC; chưa có màn quản lý vai trò |
| ADM-05 | Cài đặt xác thực: nhà cung cấp, OTP, phiên, chống tấn công | Should | v1.0 | `app_settings` | 💡 |
| ADM-06 | Lịch sử đăng nhập toàn hệ thống + cảnh báo bất thường | Must | Beta mở rộng | `auth_events` | 🟡 `/admin/sign-ins`: lần đăng nhập thành công trong 90 ngày, đánh dấu thiết bị mới. Chưa có: lần đăng nhập thất bại, cảnh báo (phát hành 29/12) |
| ADM-07 | Nhật ký hoạt động (audit log chỉ ghi thêm, diff trước/sau) | Must | Beta mở rộng (bảng có từ beta kín) | `admin_audit_log` | 🟡 `/admin/audit`: ai làm gì trong trang quản trị. Chưa có: so sánh trước / sau (phát hành 29/12) |
| ADM-08 | Thông báo & chiến dịch: mẫu, phân khúc, lịch, A/B, thống kê | Should | v1.0 | `notification_templates`, `segments`, `notification_campaigns` | 💡 |
| ADM-09 | Món ăn & mã vạch người dùng gửi, món Việt chuẩn | Should | v1.0 | `food_submissions`, `barcode_products` | 💡 |
| ADM-10 | Bài tập, media (có giấy phép), giáo án mẫu, nhiệm vụ, huy hiệu, lời thoại coach | Should | v1.0 | `exercises`, `exercise_media`, `coach_lines` | 💡 |
| ADM-11 | Kiểm duyệt báo cáo (story, ảnh bị báo cáo) | Must | Beta mở rộng | `reports`, `moderation_actions` | 💡 |
| ADM-12 | Theo dõi AI: lượt gọi, chi phí, độ trễ, lỗi, tỉ lệ người dùng sửa, hạn mức | Must | Beta mở rộng | `ai_requests` | 🟡 `/admin/ai`: lượt gọi, chi phí ước tính, tỉ lệ lỗi, p50 / p95, theo loại và model, lỗi mới nhất, số báo cáo "AI tính sai". Chưa có: sửa hạn mức, tỉ lệ người dùng sửa kết quả (phát hành 29/12) |
| ADM-13 | Feature flag & cấu hình từ xa | Should | v1.0 | `feature_flags`, `remote_config` | 💡 |
| ADM-14 | Gói & thanh toán | Later | v1.x | `subscriptions`, `billing_events` | 💡 |
| ADM-15 | Yêu cầu quyền riêng tư (đếm hạn theo luật), đồng ý, sổ sự cố 72 giờ | Must | Beta mở rộng | `privacy_requests`, `consent_records`, `data_incidents` | 💡 |
| ADM-16 | Hỗ trợ & phản hồi (ticket) | Should | v1.0 | `feedback`, `feedback_handling` | 🟡 `/admin/feedback`: hộp góp ý, trạng thái mới / đang xử lý / đã xong, ghi chú nội bộ. Chưa có: trả lời người gửi từ app (phát hành 29/12) |
| ADM-17 | Sức khoẻ hệ thống: dịch vụ, cron, Edge Functions, hàng đợi push | Must | Beta mở rộng | `cron.job_run_details`, `usage_events` | 🟡 `/admin/system`: cron job, phản hồi của Edge Function, chốt ngày, hàng đợi push, xoá tài khoản, dung lượng database và kho ảnh so với gói Free, lỗi app 7 ngày. Chưa có: cảnh báo (phát hành 29/12) |
| ADM-18 | Cài đặt chung: múi giờ chốt ngày, thời hạn lưu giữ, văn bản pháp lý, bảo trì | Should | v1.0 | `app_settings` | 💡 |
| ADM-19 | (đề xuất) **Khảo sát vào app**: sửa, xếp câu hỏi, xuất bản theo phiên bản, quay lại bản cũ (màn A23) | Must | 12/2026 | `app_config_drafts`, `app_config_versions`, `admin_audit_log` | ✅ |
| ADM-20 | (đề xuất) **Màu & giao diện**, kiểm tra tương phản (màn A24) | Should | 12/2026 | `app_config_versions` | ✅ |
| ADM-21 | (đề xuất) **Công thức & nguồn dữ liệu** khoa học (`/admin/sources`) | Should | 12/2026 | – | ✅ chưa có màn vẽ |
| ADM-22 | **Quy tắc tập luyện**: bật / tắt nhắc kết thúc buổi, mốc nhắc 15–120 phút (mặc định 45), mốc máy chủ tự kết thúc buổi 2–12 giờ (mặc định 3); nháp, xuất bản, quay lại bản cũ như ADM-19, ADM-20; bảng thử mốc trên các buổi thật, chỉ hiện số đếm (màn A28, A28b) | Should | 12/2026 | `app_config_versions`, `app_config_drafts`, hàm `admin_training_gaps` | ✅ phát hành 30/12: `/admin/training` |

Admin hiện có trong app dùng RPC `admin_*` kiểm vai trò trong database (chưa có Edge Function `admin-api`, chưa có MFA), vào từ Cài đặt → Quản trị, hoặc menu trái khi cửa sổ rộng từ 1024 px. Bảy trang mới (ADM-02, 03, 06, 07, 12, 16, 17) không trả về dữ liệu sức khoẻ, tên món hay e-mail đầy đủ; migration `20261229130000_admin_pages.sql`.

### 10.9 Giao diện chung & vận hành

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| UI-01 | **Icon sạch**: bỏ ô nền, icon nét 24 px – [hồ sơ](05-tracking/features/UI-01-icon-sach.md) | Must | 12/2026 | – | ✅ còn vài icon sót |
| UI-02 | **Hiệu ứng chuyển động** cho mọi trang – [hồ sơ](05-tracking/features/UI-02-hieu-ung.md) | Should | 12/2026 | – | ✅ chưa đo FPS máy thật |
| UI-03 | (đề xuất) **Âm thanh hiệu ứng** (xong set, hết giờ nghỉ, xong buổi), bật / tắt ở Giao diện; phát chung với nhạc của app khác, theo công tắc im lặng của iPhone | Should | 12/2026 | – | ✅ sửa lỗi làm tắt nhạc: đã phát hành 28/12, chờ PO nghe thử trên iPhone |
| UI-04 | (đề xuất 21/12) **Bộ chọn cuộn**: bánh xe giờ / phút kiểu đồng hồ iPhone (nấc 5 phút), thước kéo ngang cho kg (nấc theo kho dụng cụ, chấm lần trước và kỷ lục), dải rep kéo ngang có vùng mục tiêu, bánh xe nghỉ phút : giây; rung nhẹ mỗi nấc, vẫn có −/+ và chạm số để gõ (màn L1f2, 31b, L3b) | Should | 12/2026 | – | 🟡 phát hành 21/12: bánh xe giờ, thước kg, dải rep, bánh xe nghỉ trên web. Còn: rung (chỉ có trên máy thật), chạm số để gõ |
| UI-05 | (đề xuất 23/12) **Màu riêng cho từng tài khoản**: chọn trong 8 màu có sẵn hoặc tự chọn màu (app tự chỉnh độ sáng để chữ đạt 4,5 : 1) ở Giao diện, lưu theo tài khoản; màu admin (ADM-20) là mặc định cho người chưa chọn (màn 40b, 40c, 40d, A24b) | Should | 12/2026 | `profiles.accent` | 🟡 đã phát hành 24/12, chờ thử tài khoản thật |
| UI-06 | (đề xuất 26/12) **Thanh tab dạng viên**, 5 tab: chỉ tab đang mở có màu và có chữ; nút chụp trên nền kính (màn TB2) | Must | 12/2026 | – | ✅ phát hành 28/12, chờ PO thử trên điện thoại |
| UI-07 | (đề xuất 28/12) **Sửa lỗi giao diện sau đợt rà 14 điểm**. Nhóm A: ô nhập nhìn thấy rõ và báo lỗi tại ô, nút quay lại còn sau khi tải lại trang, dòng Tập luyện ở Hôm nay theo lịch tập, chữ mời cài app, tên bài tiếng Anh trước, hoàn tác khi xoá set hoặc bỏ bài (màn M1, 30c, H1e, 37b, B2b, 6e). Nhóm B, C: mới vẽ | Should | 12/2026 | – | 🟡 nhóm A đã phát hành 28/12, chờ PO thử trên điện thoại; nhóm B, C chờ duyệt |
| UI-08 | **Tuỳ chỉnh nhanh trên đầu trang**: một nút mở bảng nhỏ gồm bật / tắt âm thanh, đổi ngôn ngữ, đổi màu; dùng lại cài đặt đang có (màn H1f, H1g, H1h) | Should | 12/2026 | – | 🟡 đã phát hành 28/12, chờ PO thử trên iPhone |
| OPS-01 | **Tác vụ chốt ngày** chạy mỗi giờ (pg_cron → `close-day`) | Must | 12/2026 | `daily_summaries`, `daily_scores` | ✅ bật lại 13/12; mỗi đêm tính lại 7 ngày gần nhất từ dữ liệu gốc (phát hành 29/12) |
| OPS-02 | (đề xuất) **Nút báo lỗi cho bản dev**: chỉ hiện khi chạy bản phát triển; chụp màn hình, trạng thái app, log console và các thao tác gần nhất; che thông tin nhạy cảm; tạo báo cáo lỗi có các bước tái hiện. Khác HLP-01 (form góp ý của người dùng) | Should | – | – | 💡 |

### 10.10 Cẩm nang (đề xuất 15/12/2026)

Cẩm nang từng là một tab (15/12). Từ 29/12 tab đó là **Kế hoạch** (PRG-07), Cẩm nang mở từ tab Tôi, `/handbook` (phát hành 29/12). Nhật ký (NUT-08) mở bằng nút "Nhật ký" trên thẻ Bữa ăn ở Hôm nay (canvas H1c → 2b).

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| KNW-01 | (đề xuất) **Cẩm nang**: 4 chủ đề (Bài tập → thư viện bài tập, Dinh dưỡng thể thao, Thực phẩm & calo → tìm món, Kiến thức nền), tìm bài, bài hợp mục tiêu, bài đã lưu | Should | 12/2026 | – | ✅ từ tab riêng; nay mở từ tab Tôi, `/handbook` (phát hành 29/12) |
| KNW-02 | (đề xuất) **Trang chủ đề và bài viết**: lọc theo nhóm, tóm tắt, nội dung, bảng thực phẩm, nguồn, đọc tiếp, lưu (trên máy), chia sẻ. 9 bài đầu, nội dung nằm trong code | Should | 12/2026 | – | ✅ chưa có người duyệt nội dung |
| KNW-03 | (đề xuất) **Ô "Với bạn"** trong bài: đạm theo cân nặng và kế hoạch, nước, TDEE và mức thâm hụt | Should | 12/2026 | – | ✅ |

### 10.11 Ghi chú và lịch chung (đề xuất 29/12/2026) – [đặc tả](02-features/notes-calendar.md) · [DB](04-database/10-notes.md)

| Mã | Chức năng | Ưu tiên | Giai đoạn | Bảng DB | Trạng thái |
|---|---|---|---|---|---|
| NOT-01 | (đề xuất) **Ghi chú**: danh sách việc tự thêm ở Hôm nay và `/notes`; không cần ngày giờ, gõ "18h", "mai" thì app tự hiểu; đánh dấu xong, xoá có hoàn tác | Must | 12/2026 | `notes` (mới) | ✅ (phát hành 29/12) |
| NOT-02 | (đề xuất) **Nhắc đúng giờ**: nhắc đúng lúc hoặc trước 10, 30, 60 phút, một ngày; nhắc cả trong giờ yên lặng vì bạn tự đặt giờ | Must | 12/2026 | `notes`, `notifications` | ✅ (phát hành 29/12) |
| NOT-03 | (đề xuất) **Lịch chung** `/calendar`: buổi tập, cardio, môn cố định, ghi chú và Buổi hẹn tuần trên cùng một lịch theo giờ; chạm giờ trống để thêm ghi chú | Must | 12/2026 | chỉ đọc | ✅ (phát hành 29/12) |

**Tổng đề xuất:** 61 mã mới (10 bổ sung nhóm cũ + 51 nhóm mới). Bảng DB ghi "(mới)" chưa có trong `04-database/`; cần thiết kế khi mã được chốt.

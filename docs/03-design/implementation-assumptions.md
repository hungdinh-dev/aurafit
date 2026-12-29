# Giả định khi triển khai (cần chủ dự án duyệt)

Những chỗ tài liệu chưa nói rõ, code đã chọn một giá trị để chạy được. Mỗi giả định có chú thích nguồn ngay trong code. Đổi giá trị nào thì sửa code tương ứng và gạch dòng ở đây.

Cập nhật: 13/11/2026 · nhánh `feat/beta-build`; 29/12/2026: H1, H2, C2, C9–C11, W5–W7, A6 (D-050).

## 1. Dinh dưỡng & sức khoẻ (`packages/core/src/nutrition`, `health`, `time`)

| # | Giả định | Ở đâu |
|---|---|---|
| N1 | Hệ số vận động 1,2 / 1,375 / 1,55 / 1,725 / 1,9 | `nutrition/energy.ts` |
| N2 | Không rõ giới tính: BMR dùng hằng số giữa (−78) và sàn an toàn cao hơn 1.500 kcal. kcal làm tròn 10, sàn làm tròn lên | `nutrition/energy.ts`, `targets.ts` |
| N3 | Đạm 2,2 / 1,6 / 1,8 g/kg cho giảm / giữ / tăng; đạm và béo tính theo cân nặng ứng với BMI 25 khi người dùng nặng hơn; béo = max(0,6 g/kg, 25 % kcal) | `nutrition/targets.ts` |
| N4 | Chất xơ 14 g / 1.000 kcal; natri tối đa 2.000 mg | `nutrition/targets.ts` |
| N5 | "App tự quyết" tốc độ: giảm mỡ dựa % mỡ, không có thì dùng ngưỡng BMI châu Á 23 / 27,5; bám kế hoạch kém thì chậm một bậc. Tăng cơ: người mới vừa, trung cấp trở lên chậm | `nutrition/targets.ts` |
| N6 | Ngày tự do: mặc định ăn vượt 50 % mục tiêu (khớp ví dụ +1.100 kcal); báo chậm về đích chỉ áp dụng khi giảm mỡ | `nutrition/freeDay.ts` |
| N7 | Ngân sách tuần: ăn vượt thường luôn được bù; chế độ bù chỉ ảnh hưởng ngày tự do | `nutrition/weeklyBudget.ts` |
| H1 | Xu hướng cân nặng: trung bình trượt hệ số 0,1 mỗi ngày, cách nhau n ngày thì hệ số là 1 − 0,9ⁿ; buổi cân đầu tiên trong ngày | `health/weightTrend.ts`, `dailySummary.ts` |
| H2 | Đề nghị TDEE mới (không tự đổi): bỏ qua chênh < 75 kcal hoặc trong sai số (giảm 1,5 độ lệch chuẩn, tăng 1); tối đa 150 kcal mỗi lần; cần 21 ngày, 4 lần cân, 10 ngày ghi ăn, muốn giảm thì 12 ngày; giữ trong 1,1–2,5 × BMR; bỏ lần cân gõ nhầm (lệch quá 4 độ lệch chuẩn, khoảng 3 kg), cân nhảy rồi ở yên thì xét cả khả năng đổi cân | `health/adaptiveTdee.ts` |
| H3 | Nước: mục tiêu 1,5–4 L; khoảng nhắc tối đa 150 / 120 / 90 phút theo mức khắt khe | `health/water.ts` |
| T1 | Ngày chốt lúc 03:00 sáng hôm sau theo múi giờ người dùng | `time/timezone.ts` |

## 2. Huấn luyện viên (`packages/core/src/coach`)

| # | Giả định |
|---|---|
| C1 | ⭐ cần 95 điểm ở mọi mức khắt khe, và đã ghi giấc ngủ, nước (29/12/2026) |
| C2 | Tính điểm một phần: thời lượng ngủ và nước tuyến tính; giờ dậy đạt/không đạt trong ±30 phút. Không có nhiệm vụ, hoặc một trụ chưa được ghi, thì điểm của trụ đó chia theo tỉ lệ cho các trụ còn lại |
| C3 | Ngày được khiên bảo vệ giữ streak nhưng không cộng thêm |
| C4 | Ví khiên đầy thì mảnh thêm bị mất; quà khiên hằng tháng bắt đầu từ tháng sau khi đăng ký |
| C5 | XP lên cấp L → L+1 = 400 × 1,08^(L−1) |
| C6 | Ngưỡng Aura 40 / 55 / 70 / 82 / 92; tốc độ giảm theo mức khắt khe = chu kỳ bán rã 20 / 12 / 7 ngày; trọng số chỉ số trong Aura do code chọn |
| C7 | Boss tuần: thắng khi đạt 5/7 ngày; boss "lười" cần đủ mọi buổi tập đã lên lịch |
| C8 | Thứ tự ưu tiên tâm trạng nhân vật: buồn → rực rỡ → đói → khát → buồn ngủ → hừng hực |
| C9 | "Ghi đủ ngày" = có ít nhất 2 bữa. Không ghi món nào = chưa đủ dữ liệu: không đạt, không trượt (`coach/dayFacts.ts`) |
| C10 | Ghi bù được 7 ngày; mỗi đêm tính lại 7 ngày đó (`coach/recompute.ts`). XP của một ngày chỉ tăng, thứ đã nhận không lấy lại |
| C11 | Chỉ dùng khiên khi một ngày vừa thành trượt, không dùng ngược cho ngày cũ hơn |

## 3. Tập luyện (`packages/core/src/workout`)

| # | Giả định |
|---|---|
| W1 | Set chỉ tính vào khối lượng tuần khi RIR ≤ 4 |
| W2 | Mã 37 phần cơ (`chest_upper`, `biceps_long`…) do code đặt; DB seed dùng đúng bộ mã này |
| W3 | Hàng chèo ngồi trong ví dụ buổi kéo: nghỉ 120 s thay vì 90 s để theo quy tắc bài đa khớp |
| W4 | Tạ khởi điểm để trống – còn chờ câu hỏi WO-1 |
| W5 | Buổi tập không có set mới trong 3 giờ tự kết thúc ở set cuối; chưa ghi set nào thì huỷ (`workout/sessionEnd.ts`) |
| W6 | Độ sẵn sàng cần ít nhất 2 yếu tố có dữ liệu mới cho điểm (`workout/readiness.ts`) |
| W7 | Kỷ lục: mỗi buổi, mỗi bài, mỗi loại tối đa một dòng; giá trị đầu tiên là mốc xuất phát (`workout/personalRecords.ts`) |

**Hạn chế đã biết:** thư viện chưa có squat không tạ nên giáo án calisthenics thiếu bài đùi trước; giáo án 5×5 tập ngực/vai ~1,5 lần/tuần (dưới quy tắc ≥ 2 lần).

## 4. Backend (`supabase/`)

Phần bổ sung ngoài tài liệu DB (bảng `task_templates`, `exercises.home_friendly`, `set_logs.distance_m`, `ai_requests.error`, bucket `task-photos`, view tổng hợp tuần/tháng/năm, 5 hàm server) được liệt kê ở `supabase/README.md` §9 và `docs/04-database/CHANGELOG.md`.

## 5. App (`apps/mobile`) – phần còn tạm / chưa làm

| # | Điểm | Ghi chú |
|---|---|---|
| A1 | Nhân vật Kai/Mira, bản đồ cơ | Hình tạm (hào quang + chữ cái; ô theo nhóm cơ). Props đã cố định: `CharacterAvatar` (`src/features/coach/components`), `MuscleMap` (`src/features/recovery/components`) – thay hình thật vào sau |
| A2 | Apple Health | Màn + adapter có sẵn, HealthKit chưa cài (cần development build); nhập tay chạy được |
| A3 | Nhắc nhở | Chỉ nhắc uống nước được lên lịch; nhắc cân, nhắc bữa mới là công tắc |
| A4 | Mục tiêu ban đầu | Lưu với `reason = manual` vì app chỉ được chèn loại này; nên chuyển sang RPC server tính `initial` |
| A5 | Mã vạch lạ | Chưa tra Open Food Facts phía server; màn gợi ý "mô tả bằng chữ" |
| A6 | Phục hồi cơ, PR | Phục hồi tính trên máy từ set đã ghi, server chưa ghi `muscle_recovery`. Kỷ lục: server ghi `personal_records` lúc chốt ngày (code 29/12/2026) |
| A7 | Buổi tập đang chạy | Giữ trong bộ nhớ, mất khi tắt app – cần lưu cục bộ |
| A8 | Readiness | Chưa có yếu tố thời lượng ngủ (thiếu cột mục tiêu ngủ) |
| A9 | Rep từng bên | Chỉ ghi bên yếu hơn; lời mời bạn bè là mã chữ + chia sẻ, chưa có ảnh QR |
| A10 | Khối lượng tuần | Hiện theo 18 cơ thay vì 9 nhóm như mockup |
| A11 | Onboarding | Chưa có mức vận động "rất cao"; giờ chỉnh bằng nút ±15/30 phút thay vì bộ chọn giờ |

# Rà soát ý tưởng và 37 màn mockup

> Ngày: 10/12/2026 · Phạm vi: ý tưởng sản phẩm, 37 màn trong `docs/03-design/ui-preview/`, đối chiếu `FEATURES.md`, `screen-map.md`, `design-language.md`, `web-first-plan.md`, `backend-config-plan.md`, `decisions.md`.
> Cách làm: đọc mã nguồn từng màn (không chạy artifact), đối chiếu đặc tả, đo tương phản bằng công thức WCAG 2.x trên mã màu trong file. Không mở web: mọi khả năng nền tảng không có sẵn trong tài liệu dự án đều ghi **cần kiểm chứng**.
> Số màn dùng theo `canvas.json` (1–35, 9b, 9c). Mức độ: **Cao** = chặn luồng lõi, sai dữ liệu, không chạy trên web, hoặc thiếu việc bắt buộc · **Vừa** = gây nhầm, thêm thao tác, lệch đặc tả · **Thấp** = tinh chỉnh.

---

## 0. Bảy phát hiện chính

1. **Luồng lõi vẽ mỏng hơn luồng phụ.** Dinh dưỡng chỉ 4/12 chức năng có màn đầy đủ; tập luyện 14/19. Màn Xác nhận món (4) không sửa được món AI đoán sai; Nhật ký (2) không sửa/xoá được bữa.
2. **Không màn nào có trạng thái tải, lỗi, mất mạng, chưa cấp quyền.** Đăng nhập (15) thiếu gửi lại mã, mã sai, email ngoài danh sách beta.
3. **Hai thang khối lượng mâu thuẫn:** màn 13 (4 bậc: < 6 / 6–11 / 12–17 / ≥ 18) và màn 35 (3 vùng: < 10 / 10–20 / > 20). Cùng "Vai 12 set" là "Khá cao" ở 13 nhưng "Hiệu quả" ở 35. Mâu thuẫn này đã vào code (`useRecovery.ts`).
4. **Hai thang màu phục hồi:** 9/9b/9c dùng hồng–tím, còn 11/12/13/14 và đặc tả dùng đỏ. Các bậc cạnh nhau chỉ chênh 1,1–1,5:1 độ sáng.
5. **Chữ và tính năng giả định iOS gốc vẫn nằm trong màn:** "Khoá màn hình vẫn đếm tiếp", "thông báo + rung" (24), Apple Health "Đã kết nối" (22, 30), bước chân tự động (23).
6. **Thiếu màn bắt buộc cho beta có người ngoài:** xoá tài khoản, chính sách riêng tư, miễn trừ y tế, giấy phép bên thứ ba, gửi phản hồi.
7. **Light theme:** mockup 100 % hex tối. App đã có `theme.ts` sáng/tối, nhưng màu nhấn sáng `#0F9D6B` chỉ đạt 3,47:1 trên nền trắng (chữ thường cần 4,5:1). Chưa có token cho thẻ trạng thái, thang dữ liệu, boss, Aura.

---

## 1. Tóm tắt ý tưởng

- **Người dùng:** người Việt muốn giảm mỡ / giữ cân / tăng cơ, mọi trình độ; beta là chủ dự án + 5–10 bạn bè, dùng iPhone.
- **Vòng lặp lõi:** sáng mở "Hôm nay" → mỗi bữa chụp ảnh hoặc chọn lại món → AI ước tính kcal/macro, hỏi tối đa 3 câu, người dùng xác nhận → tối có điểm ngày 0–100, streak, nhân vật sáng/mệt → Chủ nhật chỉnh TDEE, Boss tuần mới.
- **Khác biệt:**
  - câu hỏi làm rõ tính trên máy (không gọi AI lần 2), ưu tiên cách ghi 0 AI;
  - ngân sách kcal tuần + "báo giá" ngày tự do + "Về đích ngày…";
  - "Ăn gì bây giờ?" lấy từ chính món của người dùng;
  - nhân vật Kai/Mira phản ánh dữ liệu thật, hai núm Khắt khe × Giọng văn;
  - món Việt (phở, quẩy, cơm gà) và tiếng Việt từ đầu;
  - tập luyện khoa học (RIR, ngưỡng set/tuần, bản đồ hồi phục cơ có "Vì sao?").

---

## 2. Điểm mạnh, điểm yếu, rủi ro

### 2.1 Điểm mạnh

| Điểm mạnh | Thể hiện ở |
|---|---|
| Lõi rõ, rẻ: một lần gọi AI trả cả câu hỏi làm rõ kèm mức chênh | Màn 4, D-014 |
| Con số giải thích được | 17 (BMR × hệ số = TDEE − 550), 12 ("Vì sao ngực trên mỏi?"), 20 (báo giá) |
| Có rào an toàn | Sàn kcal, không thưởng ăn dưới sàn, ngày tự do không bị gọi là thất bại |
| Hợp người Việt | Câu hỏi "Cỡ bát?", "Có quẩy?", giọng Bestie |
| Backend đã chắc | RLS 49/49 bảng, Security Advisor 0 cảnh báo |
| Tập luyện có cơ sở khoa học | 31, 34, 35 có trích nguồn |
| Mockup bám HIG khá tốt | Danh sách nhóm, nút 44 px ở phần lớn hành động chính, `aria-label` cho nút icon |

### 2.2 Điểm yếu

| Điểm yếu | Chi tiết |
|---|---|
| **Phạm vi quá rộng cho một người** | 61 chức năng beta, 37 màn, 8 loại "tiền tệ" game (điểm, streak, mảnh khiên, khiên, XP, Level, Aura, 8 chỉ số) + nhiệm vụ, boss, huy hiệu, streak đôi |
| **Công sức thiết kế lệch khỏi lõi** | 10 màn cho bản đồ cơ / tập (9, 9b, 9c, 12, 13, 14, 31–35) so với 6 màn dinh dưỡng; dinh dưỡng thiếu sửa/xoá, quản lý Món của tôi |
| **Game hoá khó hiểu cho người mới** | Không có màn giải thích điểm ngày, khiên, Aura; người dùng phải tự đoán vì sao 78 điểm |
| **Ngôn ngữ thiết kế iOS cho sản phẩm web-first** | Liquid Glass, SF Symbols, SF Pro Rounded, sheet native đều phải giả lập; người dùng Android/desktop nhận giao diện "giả iOS" |
| **"Nhập liệu gần như bằng không" không giữ được trên web** | Không có Apple Health nên ngủ, cân, bước chân đều nhập tay |

### 2.3 Rủi ro sản phẩm

| Rủi ro | Mức | Dấu hiệu trong mockup / tài liệu | Giảm thiểu |
|---|---|---|---|
| Phạm vi: làm nông mọi thứ, trễ beta | Cao | 31/61 chức năng mới vẽ một phần; 3 phương án Phục hồi + 2 phương án Bản đồ cơ chưa chốt | Khoá phạm vi beta web vào vòng ăn → điểm → streak; giấu WRK-13…20 và 9b/9c/14 sau cờ tính năng |
| Độ chính xác AI với món trộn (bún, lẩu, cơm đĩa), khẩu phần | Cao | Màn 4 không cho sửa món / khẩu phần | Spike AI đang có trong kế hoạch; màn 4 phải sửa được từng món; nhãn "AI không chắc" khi độ tin cậy thấp |
| Giữ chân: app đếm calo thường rơi mạnh sau 1–2 tuần (cần số liệu beta để kiểm chứng) | Cao | Nhắc nhở trên iPhone chỉ khi đã cài PWA; không có thẻ nhắc trong app | Bước cài PWA trong onboarding; thẻ nhắc trong app; đo % cài và giữ chân ngày 7/14 |
| Tâm lý: đếm calo + chế độ Khắc nghiệt + áp lực streak có thể hại người có tiền sử rối loạn ăn uống | Cao | Onboarding (16) không có sàng lọc, không giới hạn tuổi, không miễn trừ y tế | Hỏi tuổi, câu sàng lọc, miễn trừ y tế; khoá chế độ Khắc nghiệt khi mục tiêu kcal chạm sàn |
| Quyền riêng tư dữ liệu sức khoẻ + ảnh | Vừa | Story hiện "ngày 92 điểm" (29) trong khi đặc tả nói bạn bè chỉ thấy tên, nhân vật, streak, story | Chốt lại danh sách trường công khai; màn đồng ý xử lý dữ liệu sức khoẻ (quy định Việt Nam về dữ liệu nhạy cảm: cần kiểm chứng) |
| Gian lận / mất tin vào điểm | Vừa | Nhiệm vụ HLV (25) đánh dấu bằng tay | Tự xác nhận từ dữ liệu, đúng nguyên tắc "bảng game hoá chỉ server ghi" |
| Mạng xã hội cần hiệu ứng mạng | Thấp | 5–10 người beta | Giữ tối thiểu (story + streak đôi), đo dùng thật rồi mới mở rộng |
| Thu tiền trên web | Vừa | `launch-plan.md` dựa vào mua trong app của Apple | Cần phương án thanh toán web trước khi có Premium |

---

## 3. Bảng phủ chức năng

Đánh giá chặt hơn `screen-map.md`: **Đủ** = màn thể hiện hành vi chính của đặc tả; **Một phần** = có màn nhưng thiếu thao tác chính (sửa, quản lý, trạng thái); **Chưa có** = không có màn.

| Mã | Chức năng | Màn (số · file) | Mức | Còn thiếu |
|---|---|---|---|---|
| ONB-01 | Đăng nhập Google + OTP | 15 · `Welcome` | Một phần | Gửi lại mã, mã sai/hết hạn, email ngoài danh sách beta, lỗi Google trong PWA |
| ONB-02 | Ngôn ngữ vi/en | 15 · `Welcome`, 30 · `Settings` | Đủ | – |
| ONB-03 | Onboarding ngắn | 16 · `OnbBody`, 17 · `OnbResult` | Một phần | Trình độ tập (D-006); bộ chọn số; "ngày sinh" (mockup là năm sinh) |
| ONB-04 | Khắt khe + giọng văn | 17, 5 · `Character`, 30 | Đủ | – |
| ONB-05 | Chọn Kai / Mira | 5 · `Character` | Đủ | – |
| ONB-06 | Hỏi dần | 26 · `TrainPlan`, 22 · `AppleHealth` | Một phần | Thẻ hỏi dần trên Hôm nay; hỏi % mỡ |
| ONB-07 | Sign in with Apple | – | Chưa có (Later) | Không cần cho beta web |
| NUT-01 | Mục tiêu kcal/macro | 17, 1 · `Main` | Một phần | Màn xem/chỉnh mục tiêu sau onboarding, lịch sử mục tiêu |
| NUT-02 | Ảnh + AI | 3 · `AddFood`, 4 · `ConfirmMeal` | Một phần | Chọn ảnh có sẵn; đang phân tích; độ tin cậy thấp; bữa nhiều món; hạn mức 15 ảnh |
| NUT-03 | Câu hỏi làm rõ ≤ 3 | 4 | Đủ | – |
| NUT-04 | Mô tả chữ / giọng nói | 18 · `TextLog` | Một phần | Sửa từng món trong kết quả |
| NUT-05 | Món của tôi | 3, 4 | Một phần | Chỉnh khẩu phần ×0,5–×2; màn quản lý; gợi ý lưu khi ghi ≥ 2 lần |
| NUT-06 | Gần đây / lặp lại | 3 | Một phần | Chỉ có một dòng "Như bữa tối hôm qua", không có danh sách Gần đây |
| NUT-07 | Mã vạch | 19 · `Barcode` | Một phần | Không tìm thấy; chưa cấp quyền camera; nhập gram |
| NUT-08 | Nhật ký ngày | 2 · `Diary` | Một phần | Sửa/xoá bữa; chi tiết bữa; tổng chất trong ngày |
| NUT-09 | Ngày tự do + báo giá | 20 · `FreeDay`, 2, 17 | Đủ | Huỷ ngày đã bật; dùng khiên khi vượt |
| NUT-10 | Ăn gì bây giờ? | 1, 3 | Đủ | Trạng thái khi Món của tôi trống |
| NUT-11 | Ngân sách tuần | 20 | Đủ | Chưa nói rõ "ăn ít không cộng dồn" |
| NUT-12 | Chất xơ, natri | 30 | Một phần | Có công tắc nhưng không màn nào hiện xơ/natri |
| HLT-01 | Nước + nhắc | 1, 30 | Một phần | Nút +500 ml; chỉnh mục tiêu; lịch sử |
| HLT-02 | Cân nặng + xu hướng | 21 · `HealthLog`, 7 · `Profile` | Một phần | Biểu đồ điểm cân thật + đường xu hướng; lịch sử |
| HLT-03 | Chỉnh TDEE tuần | 21 | Đủ | Link "Xem cách tính" chưa có đích |
| HLT-04 | Giấc ngủ | 21, 1 | Đủ | – |
| HLT-05 | Apple Health | 22 | Đủ trên iOS · không dùng được trên web | Xem §9 |
| HLT-06 | Tổng hợp ngày | – | Không cần màn | Chạy ở server |
| TSK-01 | Nhiệm vụ 4 loại | 23 · `Tasks` | Một phần | Tạo/sửa/xoá, lịch lặp |
| TSK-02 | Hẹn giờ tập trung | 24 · `Focus` | Một phần | Cài giờ làm việc; kết thúc phiên |
| TSK-03 | Thư viện mẫu | 23 | Một phần | Màn thư viện mẫu, "Tự tạo" |
| COA-01 | Điểm ngày | 1 | Một phần | Phân rã 6 trụ cột; trạng thái trước khi chốt 03:00 |
| COA-02 | Streak, khiên | 1, 8 · `Celebrate` | Một phần | Dùng khiên; mất streak; lịch sử khiên |
| COA-03 | Level, Aura, chỉ số | 7 | Đủ | – |
| COA-04 | Nhiệm vụ HLV | 25 · `Quests`, 1 | Đủ | Nên tự xác nhận (§5) |
| COA-05 | Boss tuần | 25, 7 | Đủ | Kết quả thắng/thua |
| COA-06 | Nhân vật theo dữ liệu | 1, 7, 8 | Một phần | 6 nét mặt (rạng rỡ, ngái ngủ, khát, đói, bốc lửa, buồn) |
| COA-07 | Giọng văn + nhắc | 5, 30, 1 | Một phần | Mẫu thông báo; thẻ nhắc trong app |
| COA-08 | Tuyên dương + huy hiệu | 8 | Một phần | Biến thể lên level, mốc streak, PR, thắng boss; bộ sưu tập huy hiệu |
| WRK-01 | Thư viện gym / nhà / calisthenics | 10 · `Library` | Một phần | Lọc theo nơi tập |
| WRK-02 | Hồ sơ dụng cụ | 26, 33 · `GymProfile` | Đủ | – |
| WRK-03 | Sinh giáo án | 26, 34 · `Templates` | Một phần | Luồng nhập đầu vào (mục tiêu, trình độ, số ngày, thời lượng); xem từng buổi |
| WRK-04 | Buổi tập | 6 · `Workout`, 31 · `WorkoutSet` | Một phần | Đổi bài; sửa kg × rep tại dòng; tóm tắt cuối buổi |
| WRK-05 | Tự chỉnh tạ | 6, 31 | Đủ | – |
| WRK-06 | Readiness | 1, 26 | Một phần | Giải thích; Nhận / Bỏ qua. Canvas ghi WRK-06 cho màn 6 nhưng màn 6 không hiện readiness |
| WRK-07 | PR, 1RM | 6, 11 · `ExerciseDetail` | Một phần | Bậc calisthenics |
| WRK-09 | Thư viện 9 × 9 | 10, 11 | Đủ | GIF thật |
| WRK-10 | Hồi phục 2D | 9, 9b, 9c | Đủ | 3 phương án chưa chốt; màu lệch đặc tả |
| WRK-11 | Chi tiết phần cơ + Vì sao? | 12 · `RecoveryDetail` | Đủ | Mới vẽ cho ngực |
| WRK-12 | Bản đồ cơ chi tiết | 13 · `MuscleMap`, 14 · `MuscleMapOld` | Đủ | 2 phương án chưa chốt |
| WRK-13 | Ngưỡng khối lượng | 35 · `VolumeZones`, 13 | Đủ | Ngưỡng mâu thuẫn với 13 |
| WRK-14 | RIR / RPE | 31 | Đủ | RPE chưa có (tuỳ chọn) |
| WRK-15 | Xoay vòng A/B/C | 34 | Đủ | – |
| WRK-16 | Nghỉ mặc định | 31, 6 | Đủ | – |
| WRK-17 | Bài dự phòng | 31 | Đủ | – |
| WRK-18 | Phòng gym + máy tính bánh tạ | 33 | Đủ | Thêm/đổi phòng |
| WRK-19 | Tạ đeo, từng bên, dây | 32 · `SpecialLoad` | Đủ | – |
| WRK-20 | 7 giáo án mẫu | 34 | Đủ | Xem trước buổi |
| PRG-01 | Hôm nay | 1 | Đủ | Trạng thái rỗng / lần đầu |
| PRG-02 | Biểu đồ ngày → năm | 27 · `Progress` | Một phần | Chỉ có kcal; thiếu khoảng "ngày" và protein, cân, ngủ, nước, khối lượng tập |
| PRG-03 | Heatmap | 27 | Một phần | Chạm xem ngày; chú giải |
| PRG-04 | Tổng kết tuần + Về đích | 27, 7 | Đủ | – |
| FRD-01 | Kết bạn | 28 · `Friends` | Một phần | QR thật; huỷ kết bạn; nhận lời mời qua link |
| FRD-02 | Story bữa ăn | 29 · `StoryView`, 2 | Một phần | Bật/ẩn chia sẻ từng bữa ở màn 4 |
| FRD-03 | Streak đôi | 28 | Một phần | Ghép cặp; cứu bằng khiên |
| LAT-01 → 08 | Sau beta | – | Chưa có (Later) | LAT-01 không làm được trên web (§9) |

**Tổng kết (61 chức năng beta):**

| | Bản rà soát này | `screen-map.md` |
|---|---|---|
| Đủ | 29 | 57 |
| Một phần | 31 | 3 |
| Chưa có | 0 | 0 |
| Không cần màn | 1 | 1 |

Theo module: Onboarding 3/6 đủ · **Dinh dưỡng 4/12** · Sức khoẻ 3/5 · Daily Tasks 0/3 · Huấn luyện viên 3/8 · **Tập luyện 14/19** · Tiến độ 2/4 · Bạn bè 0/3.

---

## 4. Trạng thái còn thiếu theo màn

**Hiện trạng:** 0/37 màn vẽ trạng thái đang tải, lỗi, mất mạng hay chưa cấp quyền. Chỉ 15 (bước nhập email), 18 (nút Phân tích / Phân tích lại) và 28 (có / không có lời mời) có biến thể.

Ký hiệu: **Thiếu** = cần vẽ · – = không áp dụng.

| Màn | Rỗng | Đang tải | Lỗi | Mất mạng | Chưa cấp quyền | Lần đầu dùng |
|---|---|---|---|---|---|---|
| 1 Hôm nay | Thiếu: chưa ghi bữa, chưa có điểm | Thiếu: khung xương từng thẻ | Thiếu: lỗi từng thẻ + thử lại | Thiếu: banner + số liệu cache | Thiếu: thẻ "Bật nhắc" (thông báo) | Thiếu: chưa có streak, chưa chọn giáo án, chưa có điểm hôm qua |
| 2 Nhật ký | Thiếu: ngày chưa có bữa; ngày tương lai | Thiếu | Thiếu | Thiếu: bữa "chờ đồng bộ" | – | Thiếu: chưa có bạn → ẩn hàng story |
| 3 Thêm món | Thiếu: Món của tôi trống; không có bữa hôm qua; tìm không thấy | – | – | Thiếu: chỉ cho ghi từ Món của tôi | Thiếu: camera / thư viện ảnh | Thiếu: hướng dẫn 5 cách ghi |
| 4 Xác nhận món | – | **Thiếu: AI đang phân tích (vài giây)** | **Thiếu: AI lỗi / hết giờ / ảnh không phải đồ ăn / hết hạn mức** | Thiếu: giữ ảnh, gửi sau | – | Thiếu: giải thích câu hỏi làm rõ |
| 5 Nhân vật | – | – | – | – | – | Đây chính là màn lần đầu |
| 6, 31, 32 Buổi tập | – | – | Thiếu: lưu set lỗi | Thiếu: ghi set offline | Thiếu: thông báo đồng hồ nghỉ | Thiếu: khôi phục buổi đang dở sau khi tải lại trang (A7) |
| 7 Tôi | Thiếu: < 30 ngày dữ liệu | Thiếu | Thiếu | Thiếu | – | Thiếu: Aura, chỉ số khi chưa có dữ liệu |
| 8 Tuyên dương | – | – | – | – | – | Biến thể theo loại thành tích |
| 9 / 9b / 9c / 12 / 13 Phục hồi, bản đồ cơ | Thiếu: chưa tập buổi nào (toàn xám nghĩa là gì?) | Thiếu | Thiếu | – | – | Thiếu: giải thích màu |
| 10, 11 Thư viện, chi tiết bài | Thiếu: tìm không thấy; lịch sử rỗng | Thiếu: GIF đang tải | Thiếu: GIF lỗi | Thiếu | – | – |
| 15 Đăng nhập | – | Thiếu: đang gửi mã / đang xác thực | **Thiếu: mã sai, hết hạn, email ngoài danh sách beta, Google không quay về** | Thiếu | – | Thiếu: bước cài PWA |
| 16, 17 Onboarding | – | – | Thiếu: số liệu ngoài khoảng (tuổi, chiều cao) | – | – | Thiếu: thông báo khi mục tiêu chạm sàn an toàn |
| 18 Mô tả | Thiếu: ô trống | Thiếu: đang phân tích | Thiếu: AI không hiểu; hết 50 lượt/ngày | Thiếu | Thiếu: micro bị từ chối | – |
| 19 Mã vạch | – | Thiếu: đang tra | **Thiếu: không tìm thấy sản phẩm** | Thiếu | **Thiếu: camera bị từ chối** | Thiếu: nhập mã bằng tay |
| 20 Ngày tự do | Thiếu: đã đặt 0 ngày | – | – | – | – | Thiếu: tuần đầu chưa đủ dữ liệu ngân sách |
| 21 Sức khoẻ | Thiếu: chưa cân lần nào | – | Thiếu: lưu lỗi | Thiếu | – | Thiếu: chưa đủ dữ liệu để chỉnh TDEE (đặc tả có, mockup không có) |
| 22 Apple Health | – | Thiếu: đang đồng bộ | Thiếu | – | Thiếu: đã từ chối; đã kết nối | Trên web: thay cả màn (§9) |
| 23 Thói quen | Thiếu: chưa có nhiệm vụ | – | – | – | – | Thiếu: chọn mẫu đầu tiên; đạt tối đa 7 |
| 24 Tập trung | – | – | Thiếu: phiên bị gián đoạn khi Safari dừng trang | – | Thiếu: thông báo | – |
| 25 Nhiệm vụ & Boss | Thiếu: chưa giao nhiệm vụ | – | – | – | – | Thiếu: tuần đầu chưa có boss |
| 26 Tập | – | Thiếu | Thiếu | Thiếu | – | **Thiếu: chưa chọn giáo án** |
| 27 Tiến độ | Thiếu: < 7 ngày dữ liệu | Thiếu | Thiếu | Thiếu | – | – |
| 28, 29 Bạn bè, story | Thiếu: chưa có bạn; story đã xem hết | Thiếu | Thiếu: link mời hết hạn; ảnh story không tải (P1 backend) | Thiếu | – | – |
| 30 Cài đặt | – | – | – | – | Thiếu: thông báo đang tắt | – |

Ngoài bảng: thiếu trạng thái **vượt mục tiêu kcal** ở 1 và 2, **hết hạn mức AI** ở 3/4/18, và **phiên đăng nhập hết hạn** dùng chung.

---

## 5. Vấn đề UX cụ thể từng màn

| # · File | Vấn đề | Mức |
|---|---|---|
| 1 · `Main.dc.html` | Điểm 78/100 không chạm được để xem phân rã 6 trụ cột (trái nguyên tắc "mọi con số giải thích được") | Vừa |
| | Nút streak và khiên là `button` nhưng không có đích (không xem, không dùng được khiên) | Vừa |
| | Hàng "Nhiệm vụ 1/3 · +60 XP" trùng chữ "nhiệm vụ" của Daily Tasks; Daily Tasks và cân nặng không có lối vào từ Hôm nay (cân nằm sau hàng "Giấc ngủ") | Vừa |
| | Nước chỉ có +250, đặc tả có 250 / 500 ml | Thấp |
| 2 · `Diary.dc.html` | Dòng bữa là `div`, không chạm được → không sửa / xoá (NUT-08) | **Cao** |
| | Không nhóm theo Sáng / Trưa / Tối / Phụ; không có tổng macro ngày | Vừa |
| | Story bạn bè nằm trên nhật ký riêng tư, chiếm chỗ của phần chính | Thấp |
| | Ngày tương lai chỉ làm mờ (`#5A5A60`, 3,07:1) nhưng vẫn là nút bấm | Thấp |
| 3 · `AddFood.dc.html` | Chỉ "Chụp ảnh", không có "Chọn ảnh có sẵn" | Vừa |
| | Không hiện số lượt AI còn lại trong ngày | Vừa |
| | Nút + thêm ngay, không chọn khẩu phần ×0,5–×2, không hoàn tác | Vừa |
| | Thứ tự khác đặc tả (Gần đây → Món của tôi → mã vạch → chữ → ảnh); nút micro và mã vạch chỉ có icon, không chữ | Thấp |
| 4 · `ConfirmMeal.dc.html` | Chỉ một tên món + tổng; không có danh sách thành phần, không sửa tên / khẩu phần, không thêm / xoá món → AI sai thì không sửa được (D-011) | **Cao** |
| | Giờ "19:12" và bữa không đổi được; không có công tắc chia sẻ story cho bữa này | Vừa |
| | "Phân tích lại" không báo sẽ tốn thêm lượt AI | Vừa |
| | Công tắc màu xanh hệ thống `#30D158` thay vì màu nhấn; chữ chênh kcal 11 px `#C7C7CC` trên ô chọn chỉ 3,56:1 | Thấp |
| 5 · `Character.dc.html` | Giá trị ô "Tên" màu `#A1A1A8` trông như placeholder | Thấp |
| | "Giọng nói chuyện" khác "Giọng văn" (Cài đặt); "người đồng hành" khác "huấn luyện viên" | Thấp |
| 6 · `Workout.dc.html` | "Kết thúc buổi tập" dẫn thẳng tới Tuyên dương "điểm hôm qua" → sai ngữ cảnh; không có tóm tắt buổi, không hỏi lại khi còn set chưa xong | **Cao** |
| | Dòng set chỉ là chữ, không sửa kg × rep tại chỗ; không có đổi bài (WRK-04) | Vừa |
| | Tên tiếng Anh "Bench Press", thư viện gọi "Đẩy ngực ngang tạ đòn"; "Kéo cáp mặt" vs "Kéo cáp về mặt" | Vừa |
| | Link "Ghi set chi tiết ›" nằm giữa câu, vùng chạm nhỏ | Thấp |
| 7 · `Profile.dc.html` | Không có bộ sưu tập huy hiệu (gamification §9: "Huy hiệu lưu trong Hồ sơ") | Vừa |
| | Hàng Boss tuần không chạm được (ở Hôm nay thì dẫn tới 25) | Thấp |
| | Không có hồ sơ cá nhân / cơ thể; nhãn bậc Aura 10 px | Thấp |
| 8 · `Celebrate.dc.html` | Mới có một biến thể "Ngày xuất sắc" | Thấp |
| | "Chia sẻ" chưa định nghĩa chia sẻ gì (ảnh thẻ, link); CTA vàng nằm ngoài hệ màu (nên ghi vào design-language nếu giữ) | Thấp |
| 9, 9b, 9c · `Recovery*.dc.html` | 3 phương án (14 nhóm / 35 / 41 cơ) trong khi D-044 chốt 18 vùng → 37 phần | Vừa |
| | Thang hồng–tím (`#FF6A8A` → `#6E6B7C`) khác đặc tả và màn 12/13 (đỏ `#FF453A` → `#48484A`) | Vừa |
| | Nút "Quay lại Tập" trỏ tới Buổi tập (6) thay vì tab Tập (26); vừa có tab bar vừa có nút back | Vừa |
| | "Chưa tập" được đếm vào "đã hồi phục"; chữ in hoa tiếng Việt 11 px giãn chữ khó đọc | Thấp |
| 10 · `Library.dc.html` | Không lọc "tại nhà / calisthenics" (WRK-01), không lọc kết hợp nhóm cơ + dụng cụ | Vừa |
| | Nút back về Phục hồi (9) thay vì Tập (26); chỉ hiện 4/10 bài, không có "xem thêm" | Thấp |
| 11 · `ExerciseDetail.dc.html` | CTA "Thêm vào buổi tập" mơ hồ khi chưa có buổi đang chạy | Thấp |
| | Chip "0,5× · 1×" trông như nút nhưng là `span`; chip "Ngực" chữ trắng trên `#FF453A` chỉ 3,41:1 | Thấp |
| 12 · `RecoveryDetail.dc.html` | Mới có hình ngực; 18 vùng cần quy ước hình riêng (khối lượng vẽ lớn) | Thấp |
| | Bài gợi ý nằm trong đoạn chữ, không chạm để mở bài | Thấp |
| 13, 14 · `MuscleMap*.dc.html` | Thang 4 bậc mâu thuẫn với 3 vùng ở 35: Vai 12 set "Khá cao" ↔ "Hiệu quả"; Tay trước 8 set "Vừa" ↔ "Dưới mức kích thích" | **Cao** |
| | Khối cơ rất nhỏ (ô bụng ≈ 14 × 11 px trên màn) → khó chạm; không có danh sách thay thế | Vừa |
| 15 · `Welcome.dc.html` | Luồng OTP không có nút "Gửi mã", gửi lại, đếm ngược, mã sai / hết hạn, đổi email; email ngoài `beta_allowlist` không có thông báo | **Cao** |
| | Ô OTP là `span`: không gõ / dán được, không tự điền mã | Vừa |
| | "Điều khoản", "Chính sách" không phải link; chưa có bước cài PWA | Vừa |
| 16 · `OnbBody.dc.html` | Thiếu "trình độ tập" (D-006) dù giáo án (34) dựa vào trình độ | Vừa |
| | Tốc độ Tăng cơ hiện +0,25 / +0,5 / +0,75 kg/tuần; đặc tả và `packages/core` là +0,1 / +0,25 / +0,4 | Vừa |
| | Không giới hạn tuổi, không sàng lọc an toàn, không miễn trừ y tế | Vừa |
| | "Năm sinh" khác đặc tả "ngày sinh"; segmented 30–32 px, nhãn tốc độ 12 px | Thấp |
| 17 · `OnbResult.dc.html` | "Khắc nghiệt · tự dùng khiên" dễ hiểu thành "tự động dùng", ngược đặc tả ("phải chủ động dùng") | Vừa |
| | `aria-label="Bước 3–4 trên 5"` khó hiểu; không có lối chỉnh kcal / macro tay | Thấp |
| 18 · `TextLog.dc.html` | Có kết quả rồi mà nút màu nhấn vẫn là "Phân tích lại", còn "Lưu bữa tối" là nút phụ → đảo thứ bậc | Vừa |
| | Nhãn "sửa nếu chưa đúng" nhưng dòng kết quả không chạm được | Vừa |
| | Bữa cố định "tối"; nút "giữ để nói" phụ thuộc nền tảng (§9) | Thấp |
| 19 · `Barcode.dc.html` | Không có nhánh "không tìm thấy" (app đã có gợi ý mô tả chữ, A5) | Vừa |
| | Không có trạng thái từ chối camera, không nhập mã tay | Vừa |
| | Chỉ chọn "Số hộp" bước 0,5, không nhập gram; tự gán "bữa phụ" | Thấp |
| 20 · `FreeDay.dc.html` | CTA tím `#8F84FF` (màu Protein) phá quy tắc một màu nhấn | Vừa |
| | Không có trạng thái "đã bật hôm nay" / huỷ; không có dùng khiên khi vượt số ngày | Vừa |
| | Cột vượt mục tiêu chỉ báo bằng màu cam (trùng màu Fat), cột không có số | Thấp |
| 21 · `HealthLog.dc.html` | "Xem cách tính" `href="#"`; không có biểu đồ / lịch sử cân | Vừa |
| | Giờ ngủ là `span` trông như ô chọn; sao rộng 36 px; mở từ hàng "Giấc ngủ" nhưng phần đầu là Cân nặng | Thấp |
| 22 · `AppleHealth.dc.html` | Không dùng được trên web / PWA | **Cao** (web) |
| | "Nguồn đã thấy" hiện trước khi cấp quyền (chưa thể biết); thiếu trạng thái từ chối / đã kết nối | Thấp |
| 23 · `Tasks.dc.html` | Không tạo / sửa / xoá; "+ Tự tạo" không có màn | Vừa |
| | Nút back về Hôm nay nhưng màn mở từ Tôi | Vừa |
| | Nút −/+ và "Bắt đầu" cao 36 px; "8.000 bước · Tự động · từ Apple Health" không chạy trên web | Thấp |
| 24 · `Focus.dc.html` | "Khoá màn hình vẫn đếm tiếp", "thông báo + rung" không đúng trên web | **Cao** (web) |
| | Nút dừng không hỏi lại; 2 hàng cài đặt không có dấu chạm; `aria-live` trên đồng hồ sẽ đọc mỗi giây | Thấp |
| 25 · `Quests.dc.html` | Nhiệm vụ HLV đánh dấu tay → mâu thuẫn "bảng game hoá chỉ server ghi"; nên tự xác nhận từ dữ liệu | Vừa |
| | Phần thưởng "Áo mới cho Kai" thuộc LAT-02 (v1.1), chưa có trong beta | Vừa |
| | XP màu `#A79FFF` (màu Ngủ); tiêu đề 30 px | Thấp |
| 26 · `TrainPlan.dc.html` | "Readiness 82" chỉ là chữ: không giải thích, không Nhận / Bỏ qua (WRK-06) | Vừa |
| | Đặc tả đặt bản đồ phục hồi "đầu tab Tập", mockup chỉ là nút nhỏ | Vừa |
| | Hàng lịch tuần không chạm được (lỡ buổi, đổi ngày); "Kho dụng cụ ›" là link chữ 13 px | Thấp |
| 27 · `Progress.dc.html` | Chỉ biểu đồ kcal; thiếu 5 chỉ số và khoảng "ngày" (PRG-02) | Vừa |
| | Heatmap: ô 0 điểm trùng màu nền thẻ (`#1C1C1E`, 1,00:1); không chú giải, không chạm xem ngày | Vừa |
| 28 · `Friends.dc.html` | Không có huỷ kết bạn / chặn / báo cáo (`social.md` có "huỷ kết bạn") | Vừa |
| | Streak đôi không có hành động; nút 36 px; QR là ô giữ chỗ | Thấp |
| 29 · `StoryView.dc.html` | Hiện "ngày 92 điểm" của bạn; `social.md` nói bạn bè chỉ thấy tên, nhân vật, streak, story; view `public_coach_state` chỉ có streak, Aura, tâm trạng | Vừa |
| | Không có vùng chạm trước / sau, báo cáo ảnh, trạng thái hết story | Thấp |
| 30 · `Settings.dc.html` | Thiếu xoá tài khoản (P2), hỏi lại khi đăng xuất, đăng xuất mọi thiết bị, chính sách, miễn trừ y tế | **Cao** |
| | Thiếu giao diện sáng / tối, quyền thông báo, hồ sơ và mục tiêu, trợ giúp / phản hồi | Vừa |
| | "Ảnh AI mỗi ngày · 15" có chevron như chỉnh được (là hạn mức; nên hiện "đã dùng 3/15") | Thấp |
| 31 · `WorkoutSet.dc.html` | Hai cách ghi set (tích ở 6 và màn 31), chưa rõ khi nào dùng cách nào | Thấp |
| | Nút ±15 cao 36 px; link "Tạ đeo · từng bên…" 13 px | Thấp |
| 32 · `SpecialLoad.dc.html` | Cân nặng cơ thể lấy từ đâu, cập nhật khi nào chưa rõ | Thấp |
| 33 · `GymProfile.dc.html` | Một phòng cố định "Gym gần nhà"; không thêm / đổi phòng, không sửa bước máy; stepper 40 px | Thấp |
| 34 · `Templates.dc.html` | Không xem trước bài của từng buổi; không "tự tạo"; mô tả 12 px | Thấp |
| 35 · `VolumeZones.dc.html` | Ngưỡng mâu thuẫn với 13 (xem trên) | **Cao** |
| | Dải nền 3 vùng gần như không thấy (1,2–1,4:1 trên thẻ); trích dẫn "Pelland 2026" cần kiểm chứng năm và nguồn | Thấp |

---

## 6. Không nhất quán

### 6.1 Điều hướng

| Vấn đề | Chi tiết | Đề xuất |
|---|---|---|
| Tab bar trên màn đẩy | Có tab bar: 1, 2, 7, 9, 9b, 9c, 10, 26. Không có: 11–14, 21, 23, 25, 27, 28, 30, 33–35. Cùng ngăn Tập mà 9, 10 giữ tab bar còn 13, 33, 34, 35 thì không | Chọn một quy tắc. Kiểu iOS: giữ tab bar ở mọi màn đẩy, ẩn ở sheet và màn toàn màn hình (6, 24, 29) |
| Đích nút back sai | 9 → 6 (nhãn "Quay lại Tập"); 10 → 9; 23 → 1 (mở từ 7) | Back = quay về màn trước trong ngăn; mockup trỏ về màn cha thật |
| Đóng / quay lại / thu nhỏ | X ở sheet (3, 12, 19, 20); < trong sheet lồng (4, 18); ˅ ở màn đang chạy (6, 24) | Hợp lý; ghi thành quy tắc trong design-language |
| Lối vào khó tìm | Daily Tasks chỉ từ Tôi; cân nặng qua hàng "Giấc ngủ"; Tuyên dương chỉ từ Kết thúc buổi tập; Tiến độ chỉ từ Tôi | Thêm hàng Thói quen và Cân nặng vào Hôm nay; Tuyên dương mở khi chốt ngày |
| Kiểu tiêu đề | Nút kính nổi + Large Title bên dưới, nhưng cỡ title thay đổi (34 / 30 / 28 / 26) | Màn tab: 34; màn đẩy: 34 hoặc 22 theo HIG, không dùng 30 / 28 / 26 |

### 6.2 Tên gọi

| Khái niệm | Các tên đang dùng | Đề xuất |
|---|---|---|
| Daily Tasks (TSK) | "Daily Tasks", "Sống chất lượng", "Chất lượng sống", "4 nhiệm vụ" | **Thói quen** (đề xuất) – tránh trùng "Nhiệm vụ" |
| Nhiệm vụ huấn luyện viên (COA-04) | "Nhiệm vụ", "Nhiệm vụ & Boss" | Giữ "Nhiệm vụ" |
| Giọng văn | "Giọng nói chuyện" (5), "Giọng văn" (30, tài liệu) | "Giọng văn" |
| Vai trò Kai / Mira | "người đồng hành" (5), "huấn luyện viên" (17, tài liệu) | Chọn một |
| Tên bài tập | "Bench Press" (6) vs "Đẩy ngực ngang tạ đòn" (10, 11, 26); "Kéo cáp mặt" vs "Kéo cáp về mặt"; "Arnold press" vs "Đẩy vai Arnold" | Lấy tên duy nhất từ catalog `exercises` (vi + en) |
| Cơ | "Xô" (9) vs "Cơ xô" (9b); "Cơ dựng sống" (13) vs "Lưng dưới" (9b); "Chân" (10) vs "Đùi trước / Đùi sau / Bắp chân" (9) | Bảng thuật ngữ cơ một nguồn |
| Số lượng cơ | 9 nhóm (10), 14 (9), 18 vùng / 37 phần (D-044), 35 (9b), 41 (9c), ~34 (13) | Chốt theo D-044 hoặc sửa D-044 |
| Thuật ngữ tiếng Anh | "Readiness", "Lv", "PR", "1RM", "RIR" | Có tên Việt hoặc chú thích lần đầu |

### 6.3 Màu (so với "một màu nhấn, màu dữ liệu chỉ trong biểu đồ")

| Lệch | Ở đâu |
|---|---|
| CTA không dùng màu nhấn | 20 tím `#8F84FF` (= Protein), 8 vàng `#FFD27A` |
| Màu dữ liệu dùng làm màu trạng thái | Vượt mục tiêu `#FFB36B` (= Fat) ở 20, 27; XP `#A79FFF` (= Ngủ) ở 25; bước chân `#5AB0FF` (= Nước / Carb) ở 23 |
| Màu ngoài bảng | Công tắc `#30D158` (4, 22, 30); vàng `#FFD60A` cho sao (21), tạm dừng (24), "hôm nay" (26); boss `#FF375F` / `#FF6B8A` gần màu Đường `#F58FB4` và màu phục hồi `#FF6A8A` |
| Thang phục hồi | Hồng–tím ở 9, 9b, 9c; đỏ ở 11, 12, 13, 14 và đặc tả |
| Thang khối lượng | 13: `#2F6BFF` / `#2ECC52` / `#E3E04A` / `#FF6A1A`; 14: `#3D7BFF` / `#34C759` / `#E8D33F` / `#FF8A1F`; 35: `#5A8CFF` / `#4BE3A7` / `#FF9F0A`; code `ZONE_COLORS` lại dùng `#5AB0FF` |
| Thẻ tô màu tự đặt | Xanh `#12221D`, lam `#13263D`, cam `#2A1D10`, tím `#221E3A`, hồng `#22141B` – mỗi màn một kiểu, chưa có token |

### 6.4 Cỡ chữ (thang chuẩn: 34 / 22 / 17 / 15 / 13 / 12, số 28–56)

| Ngoài thang | Ở đâu |
|---|---|
| Tiêu đề 30 | 5, 16, 23, 25, 32, 33, 34, 35 |
| Tiêu đề 28 / 26 / 24 | 6, 22, 31 (28); 11 (26); 15 (24) |
| Chữ 16 / 14 | 34 (tên giáo án 16); 4 (nhãn đáp án 14), 13, 14 (chip 14) |
| Chữ 10–11 | Nhãn tab bar 10; bậc Aura 10 (7); nhãn trục 10 (27); "GIF" 10 (10); nhãn in hoa 11 (9); chênh kcal 11 (4) |

### 6.5 Bo góc và khoảng cách

- Nhóm 26 dùng đúng ở hầu hết màn. Lệch: nhóm cấp ngoài bo 22 ở 17, 28 (lời mời, streak đôi), 31 (hàng nghỉ).
- Phần tử trong: 18 (ô thư viện), 16 (RIR), 14 (ô nhập), 12 (tìm kiếm, OTP, ảnh món), 10 / 8 (segmented), 8 (ô icon). Thang 16–18 của đặc tả chưa phủ 12 / 14 / 10.
- Sheet bo 38, chưa có trong design-language.
- Khoảng giữa nhóm: đặc tả 24–32; mockup dùng 12–22 (9 là 12, 4 là 14, 1 là 20). Mockup dày hơn đặc tả.
- Lề: 16 ở hầu hết; 15 dùng 20, 8 dùng 24.
- Đề xuất bổ sung token bo góc: `sheet 38 · group 26 · groupInSheet 22 · tile 18 · field 14 · segment 10 · iconTile 8 · pill`.

### 6.6 Tài liệu lệch nhau

- `canvas.json` (ghi chú) và tiêu đề `screen-map.md` nói 35 màn; thực tế 37 (thêm 9b, 9c).
- Mã chức năng theo màn khác nhau giữa canvas và screen-map: 6 (screen-map thêm WRK-16), 7 (thêm HLT-02), 13 (thêm WRK-13), 31 (thêm WRK-05), 34 (thêm WRK-03).
- `TONG_HOP.md` còn ghi "iOS trước", "11 màn", "43 quyết định", "chưa viết code".
- `FEATURES.md` để mọi chức năng ở trạng thái "đã đặc tả" dù app đã có màn cho mọi module.

---

## 7. Trợ năng

### 7.1 Tương phản (đo theo công thức WCAG, chữ thường cần ≥ 4,5:1, thành phần đồ hoạ ≥ 3:1)

| Cặp màu | Tỉ lệ | Ở đâu | Kết luận |
|---|---|---|---|
| `#A1A1A8` trên `#000` / `#1C1C1E` / `#2C2C2E` | 8,18 / 6,63 / 5,43 | Chữ phụ mọi màn | Đạt |
| `#8E8E93` trên `#000` / `#1C1C1E` | 6,44 / 5,22 | Chú thích, pháp lý | Đạt |
| `#5A5A60` trên `#000` | 3,07 | Ngày tương lai (2) | Không đạt |
| `#C7C7CC` trên `#636366` | 3,56 | Chênh kcal trong ô chọn (4) | Không đạt |
| Trắng trên `#FF453A` | 3,41 | Chip "Ngực" (11) | Không đạt (13 px) |
| `#00140C` trên CTA bạc hà | 9,34 | Mọi CTA | Đạt |
| `#48484A` (cơ sẵn sàng) trên `#1C1C1E` / `#000` | 1,86 / 2,30 | 12, 13 | Không đạt 3:1 – cơ "sẵn sàng" gần như chìm |
| Bậc phục hồi cạnh nhau (hồng) | 1,11–1,44 | 9, 9b, 9c | Khó phân biệt bằng độ sáng |
| Bậc phục hồi cạnh nhau (đỏ) | 1,30–1,46 | 12, 13, 14 | Như trên – trái với câu "khác nhau cả về độ sáng" trong đặc tả |
| Heatmap bậc 0 / bậc 1 trên thẻ | 1,00 / 1,44 | 27 | Không thấy ô |
| Dải nền vùng khối lượng trên thẻ | 1,20–1,36 | 35 | Không thấy |

### 7.2 Vùng chạm 44 × 44

| Dưới 44 px | Ở đâu |
|---|---|
| Segmented 30–32 px | 3, 5, 10, 11, 13, 14, 15, 16, 20, 26, 27, 32, 34 (control chuẩn iOS cao 32 pt; cần mở rộng vùng chạm) |
| Nút 36 px | 23 (−/+, Bắt đầu), 28 (Chia sẻ link, Bỏ qua, Đồng ý), 31 (±15) |
| Nút 40 px | 33 (stepper, bánh tạ), 23 (chip mẫu) |
| Sao rộng 36 px | 21 |
| Link chữ trong câu | 6 "Ghi set chi tiết ›", 26 "Kho dụng cụ ›", 31 "Tạ đeo…", 21 "Xem cách tính" |
| Khối cơ, ô heatmap | 13, 14 (≈ 14 × 11 px), 27 (15 px) – dưới cả mức 24 px của WCAG 2.2 AA |

### 7.3 Nhãn và trình đọc màn hình

- Tốt: nút icon có `aria-label`; segmented dùng `aria-pressed`; biểu đồ có `role="img"` + mô tả; `lang="vi"`.
- Thiếu:
  - ô OTP là `span` (15) → cần `input` với `autocomplete="one-time-code"`;
  - stepper (kg, rep, cân, số hộp) không công bố giá trị mới;
  - tab bar không có `aria-current`;
  - `aria-live` trên đồng hồ 24 đọc mỗi giây → nên đọc theo phút;
  - heatmap (27) chỉ có nhãn chung, không đọc được từng ngày;
  - từ tiếng Anh (Readiness, Bench Press) sẽ bị giọng đọc tiếng Việt phát âm sai.

### 7.4 Màu là tín hiệu duy nhất

| Ở đâu | Đề xuất |
|---|---|
| Hình cơ thể 9–14 (mức mỏi), 13 (khối lượng) | Danh sách % bên dưới đã có; thêm hoa văn / nhãn số trên vùng đang chọn; chọn thang có độ sáng chênh ≥ 3:1 giữa các bậc |
| Heatmap 27 | Chú giải + chạm xem điểm |
| Cột vượt mục tiêu 20, 27 | Thêm dấu hoặc số trên cột |
| Ngày tương lai 2; bánh tạ đang có 33; ô thư viện đang chọn 10 | Thêm dấu chọn (✓) như màn 5, 17 đã làm |

### 7.5 Cỡ chữ động

- Mockup là khung cố định 390 × 844, thanh dưới đặt `position: absolute`; khi phóng to chữ sẽ đè nội dung.
- Trên web nên dùng `rem` để tôn trọng cỡ chữ trình duyệt; kiểm tra màn 1, 4, 17 ở 200 %.
- Chưa có biến thể "Giảm chuyển động" cho màn 8.

---

## 8. Sẵn sàng cho light theme

### 8.1 Hiện trạng

- **Mockup:** mọi màu viết cứng cho nền tối. Không có biến CSS.
- **App:** `apps/mobile/src/ui/theme.ts` đã có bảng sáng / tối cho nền, bề mặt, chữ, đường kẻ, tint, màu dữ liệu, icon. `useTheme()` theo giao diện hệ thống (`userInterfaceStyle: automatic`); chưa có lựa chọn sáng / tối trong Cài đặt.
- **Màu cứng còn trong app:** `Sheet.tsx` (`#1C1C1E`), `BarChart.tsx` (`#FFB36B`), `useRecovery.ts` (thang khối lượng), `app/(tabs)/me.tsx` (6 màu Aura), `MuscleMap.tsx` (chữ trắng), `app/workout/gym.tsx` (màu bánh tạ).

### 8.2 Màu tối đang viết cứng và token cần có

| Đang dùng (tối) | Ở đâu | Token | Ghi chú bản sáng |
|---|---|---|---|
| `#000`, `#1C1C1E`, `#2C2C2E`, `#38383A` | Mọi màn | `background`, `surface`, `surfaceNested`, `separator` | Đã có |
| `#1C1C1E` làm nền sheet, `#2C2C2E` nhóm trong sheet | 3, 4, 12, 18, 20 | **`sheetSurface`, `sheetGroup`** (mới) | Sheet sáng: nền `#F2F2F7`, nhóm `#FFFFFF` |
| `#A1A1A8` (đặc) | Mọi màn | `secondaryLabel` | Bản sáng `rgba(60,60,67,0.6)` ≈ 3,4:1 trên trắng → chữ 13 px không đạt 4,5:1 trên web; cần sắc đậm hơn cho chữ thông tin |
| `#8E8E93`, `#5A5A60` | Pháp lý, chevron, ngày tương lai | **`tertiaryLabel`, `chevron`, `disabledLabel`** (mới) | |
| `#3A3A3C`, `#48484A` | Viền ô tích chưa chọn, ô trống | **`controlBorder`** (mới) | |
| `rgba(58,58,64,.45)` + blur | Header, tab bar, thanh dưới | `glassFallback`, `glassBorder` | Đã có |
| `#EBEBF5` | Chữ trên kính, đoạn văn nhân vật | **`labelOnGlass`** (mới) | |
| `#12221D` / `#8FE3C1` / `#C7E9DC` | Thẻ gợi ý 21, 23, 27, 31, 32, 33 | **`successSoftBg`, `successSoftText`** | |
| `#13263D` / `#8CC8FF` | 31, 35 | **`infoSoftBg`, `infoSoftText`** | |
| `#2A1D10` / `#FFC58A` / `#F5C98A` | 28, 31, 32, 33, 35 | **`warningSoftBg`, `warningSoftText`** | |
| `#22141B`, `#3A2530`, `#FF375F`, `#FF6B8A`, `#F2B8C8` | Boss 7, 25 | **`boss.*`** | |
| `#FFD27A`, `#1A1305` | Tuyên dương 8 | **`celebrate.*`** | |
| 6 bậc Aura | 1, 7, 28 | **`aura.gray…fire`** | Hào quang gradient trên nền sáng cần đậm hơn |
| 4 bậc phục hồi + nền hình `#18171D` | 9–14 | **`recovery.l0…l3`, `recovery.canvas`** | Phong cách "thân đen viền mảnh" (D-045) vốn tối: hoặc giữ thẻ tối trong bản sáng, hoặc vẽ bản sáng – cần chốt |
| Thang khối lượng, nền vùng | 13, 14, 35 | **`volume.*`** (sau khi chốt một thang) | |
| 5 bậc heatmap | 27 | **`heatmap.0…4`** (bậc 0 khác `surface`) | |
| `#FFB36B` vượt mục tiêu, gạch `#8E8E93` | 20, 27 | **`chart.over`, `chart.target`** | Tách khỏi `data.fat` |
| `#30D158` công tắc | 4, 22, 30 | **`switchOn`** (= tint hoặc success) | |
| `#FFD60A` | 21, 24, 26 | **`rating`, `attention`** | Vàng trên trắng 1,41:1 – cần bản đậm |
| Lớp phủ ảnh `rgba(40,40,46,.5)`, nền camera `#0D0D0F` | 4, 11, 19, 29 | **`overlayScrim`, `cameraBackground`** | Giữ tối ở cả hai giao diện |
| Bánh tạ, dây kháng lực | 32, 33 | Giữ màu vật lý | Bánh 5 kg `#F2F2F7` trên trắng 1,12:1 → thêm viền |
| Bóng CTA `rgba(75,227,167,.28)` | CTA | **`tintGlow`** | |

### 8.3 Bản sáng hiện tại trong `theme.ts` cần chỉnh

| Token | Giá trị sáng | Tỉ lệ | Đề xuất |
|---|---|---|---|
| `tint` (chữ, link) | `#0F9D6B` | 3,47 trên trắng · 3,11 trên `#F2F2F7` | Đậm hơn, ví dụ `#0A7F56` (5,02 / 4,50) |
| `onTint` trắng trên nút `#0F9D6B` | – | 3,47 | Cùng đổi như trên (trắng trên `#0A7F56` = 5,02) |
| `data.fat` | `#D9822B` | 2,93 | Đậm hơn (ví dụ `#B8650F` = 4,28) nếu dùng cho chữ / thanh mảnh |
| `streak` / `shield` | `#FF9500` / `#32ADE6` | 2,20 / 2,54 | Số streak, khiên cần bản đậm cho chữ |

Giá trị đề xuất chỉ để bắt đầu; cần xem lại trên màn thật.

### 8.4 Việc cần làm

1. Chuyển mockup sang biến CSS theo đúng tên token của `theme.ts`, rồi thêm biến thể sáng cho 5 màn chính (1, 2, 4, 6, 7).
2. Bổ sung các token mới ở bảng 8.2; xoá hex cứng trong 6 file app đã liệt kê.
3. Thêm "Giao diện: Hệ thống / Sáng / Tối" vào Cài đặt. Trên web, NativeWind đã đặt `darkMode: 'class'`; việc `useColorScheme` của React Native Web theo `prefers-color-scheme` cần kiểm chứng.

---

## 9. Hệ quả của hướng web-first / PWA

Cột "Độ chắc": **Dự án** = đã ghi trong `web-first-plan.md` / `backend-config-plan.md`; **Cần kiểm chứng** = chưa xác minh trong lần rà soát này.

| Giả định iOS gốc | Màn / mã bị ảnh hưởng | Trên web / PWA iPhone | Thay thế đề xuất | Độ chắc |
|---|---|---|---|---|
| **Apple Health (HealthKit)** | HLT-05 (22); ngủ tự điền (HLT-04); "Tự động · 8.000 bước" (23, TSK-01); nhịp tim nghỉ cho Readiness (WRK-06); năng lượng vận động (NUT-01); "Apple Health · Đã kết nối" (30) | Trình duyệt không đọc được HealthKit | Ẩn 22 trên web; nhập tay nhanh (ngủ, cân, bước); nhiệm vụ "tự động" đổi thành "đếm"; Readiness bỏ nhịp tim. Sau này: nhập file xuất của Apple Health hoặc Phím tắt iOS gửi số liệu | Dự án; hai phương án sau: cần kiểm chứng |
| **Thông báo đặt lịch trên máy** | Nhắc nước, cân, bữa (HLT-01, HLT-02, COA-07); hết giờ nghỉ (6); hết phiên (24); streak đôi | Web Push trên iPhone chỉ khi đã cài ra màn hình chính (iOS 16.4+), xin quyền sau thao tác của người dùng; không có thông báo cục bộ hẹn giờ | Nhắc gửi từ server (pg_cron → `send-push`, W4); thẻ nhắc trong app; màn giải thích trước khi xin quyền | Dự án (Push); hẹn giờ cục bộ: cần kiểm chứng |
| **Chạy nền khi khoá máy** | Đồng hồ nghỉ (6), "Khoá màn hình vẫn đếm tiếp" (24), WRK-04 "vẫn báo khi khoá màn hình" | JavaScript dừng khi trang chạy nền | Đếm theo mốc thời gian; Wake Lock giữ màn hình sáng; sửa chữ trên 24 | Dự án; Wake Lock trong PWA đã cài: cần kiểm chứng |
| **Haptics / rung** | Lưu bữa, đánh dấu set, nước, tuyên dương (COA-08); "thông báo + rung" (24) | Safari iPhone không rung được | Phản hồi hình ảnh ≤ 300 ms, âm thanh tuỳ chọn; bỏ chữ "rung" trên web | Dự án |
| **Live Activity, Dynamic Island, widget màn hình khoá** | LAT-01 (v1.1); đồng hồ nghỉ (6) | Không có trên web | Thanh nghỉ dính trong app; Push khi hết nghỉ (độ trễ cần đo); số đếm trên icon app (Badging API) | Không có: chắc; Badging và độ trễ Push: cần kiểm chứng |
| **Sign in with Apple** | ONB-07, 15 | Làm được trên web nhưng cần tài khoản Apple Developer; chỉ bắt buộc khi lên App Store | Beta web: OTP là chính, Google phụ | Dự án; chi tiết cấu hình: cần kiểm chứng |
| **Google OAuth trong PWA đã cài** | 15 | Hay lỗi quay về (mở Safari, không về app) | OTP là cách chính; thử Google trên iPhone thật ở W2 | Dự án |
| **Liquid Glass, tab bar / sheet native, large title co lại** | Mọi màn | Không có; `backdrop-filter` thay thế | Tab bar và sheet tự vẽ; đo hiệu năng blur trên iPhone cũ; tắt blur khi người dùng bật "Giảm độ trong suốt" | Dự án; hiệu năng: cần kiểm chứng |
| **SF Symbols** | Mọi màn | Giấy phép không cho dùng ngoài nền tảng Apple | Bảng ánh xạ icon (đã có trong kế hoạch W1) | Dự án |
| **SF Pro Rounded (`ui-rounded`)** | Số liệu mọi màn | Chỉ có trên trình duyệt của Apple; Android / desktop rơi về font khác | Chấp nhận, hoặc chọn font số mở có đủ dấu tiếng Việt | Cần kiểm chứng |
| **`Alert` / `ActionSheet` native** | Đăng xuất, xoá (30), chọn ảnh (3) | React Native Web bỏ qua `Alert.alert` | Helper `confirm()` / `choose()` dùng sheet tự vẽ | Dự án |
| **Quét mã vạch bằng camera** | 19 | `BarcodeDetector` chưa có trên Safari; quyền camera trong PWA có thể bị hỏi lại mỗi lần mở | Thư viện quét bằng JS; ô nhập mã tay | Cần kiểm chứng |
| **Chụp / chọn ảnh** | 3, 4 | `input type=file` + `capture` chạy được; xử lý ảnh HEIC | Thêm "Chọn ảnh"; nén bằng canvas | Dự án; HEIC: cần kiểm chứng |
| **"Giữ để nói"** | 18 | Web Speech API trên Safari iPhone hạn chế; chất lượng tiếng Việt chưa rõ | Dùng mic đọc chính tả của bàn phím iOS; bỏ nút "giữ để nói" trên web | Cần kiểm chứng |
| **Vuốt mép để quay lại, thanh trình duyệt** | Mọi màn đẩy | PWA chạy toàn màn hình không có nút back của trình duyệt | Giữ nút back trong app ở mọi màn (mockup đã có) | Hành vi vuốt: cần kiểm chứng |
| **Link mời / QR mở thẳng app** | 28, FRD-01 | Link mở trong Safari, không mở PWA đã cài | Trang nhận lời mời trên web: lưu mã, hướng dẫn mở app | Cần kiểm chứng |
| **Lưu trữ cục bộ, phiên đăng nhập** | Toàn app; buổi tập (A7) | Phiên trong `localStorage`; PWA đã cài có thể có kho dữ liệu tách khỏi Safari; Safari có thể xoá dữ liệu trang lâu không dùng | Cài PWA trước rồi mới đăng nhập; lưu buổi tập bằng `persist`; hàng đợi offline bằng IndexedDB | Dự án (A7); hai điểm còn lại: cần kiểm chứng |
| **Mua trong app của Apple (Premium)** | `launch-plan.md` §3 | Không có trên web | Cổng thanh toán web (thẻ quốc tế hoặc ví điện tử nội địa); quy định của App Store khi làm native sau này | Cần kiểm chứng |
| **Chia sẻ** | 8 "Chia sẻ", 28 link mời | Web Share API có trên Safari | `navigator.share`, dự phòng "Sao chép link"; chia sẻ kèm ảnh | Dự án; chia sẻ ảnh: cần kiểm chứng |
| **Chế độ Tập trung của iOS** | 24 "Không làm phiền" | Web không điều khiển được | Đổi chữ thành "Không nhắc trong giờ làm việc" (chỉ áp dụng cho nhắc của app) | Chắc |

**Tài liệu chính thức để kiểm chứng** (lần rà soát này không mở):
- WebKit – Web Push cho web app trên iOS / iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- MDN: Vibration API https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API · Screen Wake Lock https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API · Barcode Detection https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API · Web Speech https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API · Web Share https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API · Badging https://developer.mozilla.org/en-US/docs/Web/API/Badging_API
- Apple: HealthKit https://developer.apple.com/documentation/healthkit · ActivityKit https://developer.apple.com/documentation/activitykit · WidgetKit https://developer.apple.com/documentation/widgetkit · Sign in with Apple JS https://developer.apple.com/documentation/signinwithapplejs
- WCAG 2.2: tương phản https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html · vùng chạm https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html · Apple HIG trợ năng https://developer.apple.com/design/human-interface-guidelines/accessibility

---

## 10. Màn còn thiếu cho một sản phẩm hoàn chỉnh

Chỉ liệt kê, chưa thiết kế. **(B)** = nên có trước beta web.

**Tài khoản và bảo mật**
- Hồ sơ cá nhân: tên, username, ảnh, email **(B)**
- Xoá tài khoản + xác nhận, gắn Edge Function `delete-account` (P2) **(B)**
- Phiên đăng nhập / "Đăng xuất khỏi mọi thiết bị" **(B)**
- Xuất dữ liệu (đã có hàng trong 30, chưa có màn)
- Liên kết phương thức đăng nhập (Google, Apple sau này)
- Từ chối đăng ký: email ngoài danh sách beta **(B)**

**Thông báo**
- Màn giải thích trước khi xin quyền + hướng dẫn cài PWA **(B)**
- Cài đặt thông báo theo loại (nước, cân, bữa, tập, bạn bè)
- Hộp nhắc trong app (thay thông báo khi chưa cài PWA) **(B)**

**Cài đặt giao diện**
- Sáng / Tối / Hệ thống; đơn vị (kg, ml); giảm chuyển động; cỡ chữ (web)

**Mục tiêu và cơ thể**
- Chỉnh mục tiêu, tốc độ, cân nặng đích; lịch sử mục tiêu **(B)**
- Chỉnh macro thủ công; % mỡ (ONB-06)

**Dinh dưỡng**
- Chi tiết / sửa bữa ăn **(B)**
- Quản lý "Món của tôi" (sửa, gộp combo, xoá) **(B)**
- Gần đây; nhập kcal thủ công; chi tiết dinh dưỡng ngày (xơ, natri)
- Chọn ngày trên lịch tháng (nút lịch ở 2 chưa có đích)

**Sức khoẻ**
- Lịch sử + biểu đồ cân nặng; lịch sử ngủ; nước (mục tiêu, lịch sử)
- "Cách tính TDEE" **(B)**

**Huấn luyện viên**
- Phân rã điểm ngày **(B)**; giải thích Aura, khiên, streak
- Dùng khiên / mất streak; bộ sưu tập huy hiệu
- Bộ 6 nét mặt nhân vật; tổng kết buổi sáng

**Tập luyện**
- Tóm tắt sau buổi tập **(B)**; lịch sử buổi tập; danh sách PR
- Đổi bài trong buổi; thêm bài từ thư viện
- Luồng sinh giáo án theo đầu vào; giáo án tự tạo; Readiness: giải thích + Nhận / Bỏ qua

**Thói quen (Daily Tasks)**
- Tạo / sửa nhiệm vụ, lịch lặp, nhắc; thống kê thói quen

**Bạn bè**
- Hồ sơ bạn; lời mời đang chờ; trang nhận lời mời qua link (web) **(B)**
- Ghép cặp streak đôi, cứu bằng khiên; chặn / báo cáo / huỷ kết bạn

**Trợ giúp và pháp lý**
- Chính sách quyền riêng tư; Điều khoản; Miễn trừ y tế **(B)**
- Đồng ý xử lý dữ liệu sức khoẻ **(B)**
- Giấy phép bên thứ ba (MIT của mô hình cơ thể workout.lol, nguồn GIF) **(B)**
- Trợ giúp / FAQ ("AI ước tính thế nào, sai số bao nhiêu"); gửi phản hồi, báo lỗi beta **(B)**; giới thiệu, phiên bản

**Gói Premium**
- Màn so sánh gói (paywall); quản lý gói; khôi phục mua
- Hết hạn mức AI trong ngày (dùng ngay cả khi chưa có Premium) **(B)**

**Hệ thống (web)**
- Không tìm thấy trang (404); có bản cập nhật PWA; bảo trì; lỗi chung; mất mạng; desktop cột giữa ≤ 480 px

**Admin** (giai đoạn đầu có thể dùng Supabase Dashboard thay màn riêng)
- Danh sách beta (`beta_allowlist`)
- Chi phí và hạn mức AI theo người (`ai_requests`)
- Catalog bài tập + media + nguồn giấy phép; mẫu nhiệm vụ, huy hiệu, boss
- Báo cáo story cần xử lý; người dùng yêu cầu xoá dữ liệu
- Cờ tính năng, chọn nhà cung cấp AI; thông báo hệ thống

---

## 11. Đề xuất ưu tiên (top 15)

1. **Khoá phạm vi beta web** quanh vòng ăn → điểm → streak; giấu WRK-13…20, 9b, 9c, 14 sau cờ tính năng cho tới khi lõi xong.
2. **Màn Xác nhận món (4) đầy đủ:** danh sách món, sửa tên / khẩu phần, thêm / xoá món, công tắc story; trạng thái đang phân tích, độ tin cậy thấp, lỗi, hết hạn mức.
3. **Nhật ký sửa / xoá bữa + chi tiết bữa;** màn quản lý "Món của tôi" và danh sách "Gần đây".
4. **Bộ trạng thái dùng chung** (rỗng, tải, lỗi, mất mạng, chưa cấp quyền, lần đầu) và vẽ cho 10 màn lõi: 1, 2, 3, 4, 15, 18, 19, 21, 26, 28.
5. **Đăng nhập + cài PWA:** OTP gửi lại / sai / hết hạn, email ngoài danh sách beta, ô OTP tự điền; bước "Thêm vào màn hình chính" trước khi đăng nhập; xin quyền thông báo có giải thích.
6. **Gỡ giả định native trên web:** sửa chữ ở 24 (khoá máy, rung), ẩn 22 và "Đã kết nối" ở 30, đổi bước chân tự động ở 23; đồng hồ nghỉ theo mốc thời gian.
7. **Cài đặt đủ cho beta:** xoá tài khoản, đăng xuất mọi thiết bị, chính sách riêng tư, miễn trừ y tế, giấy phép bên thứ ba, gửi phản hồi.
8. **An toàn ở onboarding:** hỏi trình độ tập (D-006), sửa tốc độ tăng cơ trên 16 cho khớp `packages/core`, giới hạn tuổi, câu sàng lọc, sửa câu "tự dùng khiên" ở 17.
9. **Tóm tắt buổi tập** thay cho "Kết thúc → Tuyên dương"; thêm đổi bài, sửa set tại dòng; lưu buổi tập cục bộ (A7).
10. **Chốt một thang màu phục hồi và một thang khối lượng** (4 bậc ở 13 hay 3 vùng ở 35), một phương án bản đồ, một số lượng cơ; cập nhật D-044, `muscle-recovery.md`, `useRecovery.ts`.
11. **Giải thích con số và chống tự khai:** sheet phân rã điểm ngày; Readiness có giải thích + Nhận / Bỏ qua; đích cho "Xem cách tính"; nhiệm vụ HLV tự xác nhận từ dữ liệu.
12. **Token màu và light theme:** thêm token ở §8.2, đậm màu nhấn sáng (≈ `#0A7F56`), bỏ hex cứng trong 6 file app; thêm lựa chọn giao diện.
13. **Thống nhất tên:** "Thói quen" cho TSK, "Nhiệm vụ" cho COA-04, "Giọng văn"; tên bài và tên cơ lấy từ catalog; bảng thuật ngữ vi / en.
14. **Quy tắc điều hướng:** tab bar trên màn đẩy, sửa đích back của 9, 10, 23; thêm lối vào Thói quen và Cân nặng từ Hôm nay; chốt trường công khai cho bạn bè (bỏ hay giữ "điểm ngày" ở 29).
15. **Trợ năng:** vùng chạm ≥ 44 (segmented, stepper 36–40, link chữ, khối cơ), `aria-live` theo phút ở 24, nhãn ngoài màu cho bản đồ cơ và heatmap, cỡ chữ theo `rem`, sửa 3 cặp màu không đạt ở §7.1.

## Phụ lục – kiểm tra bố cục tự động 37 màn cũ (2026-12-10)

Cách kiểm: dựng tĩnh từng artboard trong khung 390 px (font hệ thống của Chrome trên Windows), đo phần tử tràn khung, chữ tràn hộp, vùng chạm < 44 px.

| Mức | Màn | Vấn đề |
|---|---|---|
| Vừa | `Settings.dc.html` (30) | Nội dung cao 1 324 px nhưng khung 1 180 px: hai dòng cuối "Tải dữ liệu của tôi", "Đăng xuất" bị cắt. |
| Vừa | `Profile.dc.html` (7) | Nội dung cao 1 319 px trong khung 1 100 px: "Boss tuần", "Tiến độ & biểu đồ", "Bạn bè", "Sống chất lượng" bị cắt sau thanh tab, không cuộn được. |
| Thấp | 14 màn có segmented control | Mục chọn cao 30–32 px (đúng kích thước nhìn của iOS) nhưng vùng chạm trên web nên ≥ 44 px: AddFood, Character, ExerciseDetail, FreeDay, Library, MuscleMap, MuscleMapOld, OnbBody, Progress, SpecialLoad, Templates, TrainPlan, Welcome. Cách sửa: giữ hình 32 px, nới vùng chạm bằng padding trong suốt. |
| Thấp | Liên kết chữ nhỏ | "Xem cách tính" (HealthLog, cao 20), "Kho dụng cụ ›" (TrainPlan, 18), "Ghi set chi tiết ›" (Workout, 20), "Tạ đeo · từng bên…" (WorkoutSet, 18): thêm padding dọc để đạt 44. |
| Thấp | Nút nhỏ | Stepper ± 36–40 px (Tasks, GymProfile), nút ±15 giây 44×36 (WorkoutSet), nút lời mời 36 px (Friends), chip thêm nhiệm vụ 40 px (Tasks). |
| – | Công tắc 51×31 | Đúng chuẩn iOS; trên web bọc cả dòng làm vùng chạm (label). |

Các màn còn lại không có phần tử tràn khung hay chữ tràn hộp.

## Đã xử lý trong đợt 12/2026

| Phát hiện | Đã làm |
|---|---|
| Màn Tôi (7) và Cài đặt (30) bị cắt nội dung | Cuộn được tới dòng cuối |
| Cài đặt không có lối vào tài khoản, dữ liệu, giao diện, cài app | Thêm dòng dẫn tới màn 40, 42, 53–60, 67 và 37 |
| Màu nhấn sáng, chữ phụ, màu Fat dưới 4.5:1; Nước trùng Carb | Bộ token mới (`design-language.md` §3, artboard 36) |
| Không sửa được món AI đoán sai, không sửa/xoá bữa | Màn 61, 62, 63 |
| Không có trạng thái rỗng / tải / lỗi / mất mạng | Màn 39, 41 |
| Thiếu giải thích điểm ngày và Readiness | Màn 66 |
| Streak cứng | Màn 67 (chế độ nghỉ, streak tuần, ẩn số) |
| Chưa có theme sáng | 8 màn lõi chuyển sang token + bản sáng; mọi màn mới có tweak theme |

Những mục còn lại ở trên (tên gọi, điều hướng của 9/10/23, nét mặt nhân vật, 29 màn cũ chưa chuyển token) chưa làm.

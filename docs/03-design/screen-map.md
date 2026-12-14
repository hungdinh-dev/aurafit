# Bản đồ màn hình ↔ chức năng

> **Đã cũ (dừng ở 10/12/2026).** Từ 14/12/2026, bảng màn ↔ mã chức năng ↔ route ↔ trạng thái nằm ở trang **"0 · Theo dõi"** trên canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v); trạng thái từng mã nằm trong [`../FEATURES.md`](../FEATURES.md). File này giữ lại làm lịch sử: trạng thái ❌/🟡 bên dưới là trạng thái **mockup** lúc đó, không phải app.

Đối chiếu bản xem trước **AuraFit UI Preview** với danh mục chức năng `docs/FEATURES.md`. Mục 1–3: 37 màn beta (cập nhật 13/11/2026). Mục 4: màn mới đề xuất 12/2026 – xem `expansion-2026-12.md`.

- **Mã chức năng** (ví dụ `NUT-02`) lấy từ `FEATURES.md`. Mỗi màn trong bản xem trước có số thứ tự và mã ngay trên tên màn.
- **Trạng thái mockup:** ✅ có màn thể hiện đầy đủ · 🟡 mới một phần · ❌ chưa có màn.

## 1. Mỗi màn thể hiện chức năng nào

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| 1 | Hôm nay | Tab Hôm nay | PRG-01, NUT-01, NUT-10, HLT-01, HLT-04, COA-01, COA-02, COA-03, COA-04, COA-06, COA-07, WRK-06 |
| 2 | Nhật ký | Tab Nhật ký | NUT-08, NUT-09, FRD-02 |
| 3 | Thêm món | Nút chụp (sheet) | NUT-02, NUT-04, NUT-05, NUT-06, NUT-07, NUT-10 |
| 4 | Xác nhận món | Sau khi chụp | NUT-02, NUT-03, NUT-05 |
| 5 | Chọn nhân vật & giọng | Onboarding bước 5 | ONB-04, ONB-05, COA-07 |
| 6 | Buổi tập | Tập → Bắt đầu | WRK-04, WRK-05, WRK-06, WRK-07, WRK-16 |
| 7 | Tôi | Tab Tôi | COA-03, COA-05, PRG-04, HLT-02 |
| 8 | Tuyên dương | Sau khi chốt ngày | COA-08, COA-02 |
| 9 | Phục hồi | Tập → Phục hồi | WRK-10 |
| 9b | Phục hồi – bản chi tiết 35 cơ | (phương án so sánh với màn 9) | WRK-10 |
| 9c | Phục hồi – bản giải phẫu 41 cơ | (phương án so sánh với màn 9) | WRK-10 |
| 10 | Thư viện bài tập | Tập → Thư viện | WRK-01, WRK-09 |
| 11 | Chi tiết bài tập | Thư viện → bài | WRK-09, WRK-07 |
| 12 | Chi tiết phần cơ + Vì sao? | Phục hồi → chạm vùng cơ | WRK-11 |
| 13 | Bản đồ cơ – bản mới | Phục hồi → nút góc phải | WRK-12, WRK-13 |
| 14 | Bản đồ cơ – bản cũ 2.5D | (phương án so sánh) | WRK-12 |
| 15 | Chào mừng & đăng nhập | Mở app lần đầu | ONB-01, ONB-02 |
| 16 | Onboarding: về bạn | Sau đăng nhập | ONB-03 |
| 17 | Onboarding: mục tiêu & khắt khe | Bước tiếp theo | NUT-01, ONB-04, NUT-09 |
| 18 | Mô tả bữa ăn | Thêm món → micro | NUT-04 |
| 19 | Quét mã vạch | Thêm món → mã vạch | NUT-07 |
| 20 | Ngày tự do & ngân sách tuần | Nhật ký → Ngày tự do | NUT-09, NUT-11 |
| 21 | Sức khoẻ: cân nặng, giấc ngủ, TDEE | Hôm nay → Giấc ngủ | HLT-02, HLT-03, HLT-04 |
| 22 | Apple Health | Sức khoẻ → Apple Health | HLT-05 |
| 23 | Sống chất lượng (Daily Tasks) | Tôi → Sống chất lượng | TSK-01, TSK-03 |
| 24 | Làm việc tập trung | Daily Tasks → Bắt đầu | TSK-02 |
| 25 | Nhiệm vụ & Boss tuần | Hôm nay → Nhiệm vụ | COA-04, COA-05 |
| 26 | Tập: hồ sơ dụng cụ & lịch tuần | Tab Tập | WRK-02, WRK-03, ONB-06 |
| 27 | Tiến độ | Tôi → Tiến độ & biểu đồ | PRG-02, PRG-03, PRG-04 |
| 28 | Bạn bè & streak đôi | Tôi → Bạn bè | FRD-01, FRD-03 |
| 29 | Xem story bữa ăn | Bạn bè → bạn | FRD-02 |
| 30 | Cài đặt | Tôi → nút bánh răng | ONB-02, ONB-04, NUT-12, HLT-01, COA-07 |
| 31 | Ghi set: RIR, nghỉ, bài dự phòng | Buổi tập → "Ghi set chi tiết" | WRK-14, WRK-16, WRK-17, WRK-05 |
| 32 | Tải đặc biệt | Ghi set → "Tạ đeo · từng bên · dây kháng lực" | WRK-19 |
| 33 | Phòng gym & máy tính bánh tạ | Tập → "Kho dụng cụ" | WRK-18, WRK-02 |
| 34 | Chọn giáo án mẫu + lịch xoay vòng | Tập → "Giáo án" | WRK-20, WRK-15, WRK-03 |
| 35 | Khối lượng tuần theo ngưỡng | Bản đồ cơ → "Ngưỡng set/tuần" | WRK-13 |

## 2. Mỗi chức năng đã có màn chưa

| Mã | Chức năng | Mockup | Màn |
|---|---|---|---|
| ONB-01 | Đăng nhập Google + email OTP | ✅ | 15 |
| ONB-02 | Ngôn ngữ Việt / Anh | ✅ | 15 (bấm VI/EN đổi chữ thật), 30 |
| ONB-03 | Onboarding: thông số, mục tiêu, tốc độ | ✅ | 16 |
| ONB-04 | Mức khắt khe + giọng văn | ✅ | 17, 5, 30 |
| ONB-05 | Chọn nhân vật Kai / Mira | ✅ | 5 |
| ONB-06 | Hỏi dần trong tuần đầu | 🟡 | 26 ("Hôm nay bạn tập ở đâu?"), 22 – chưa có màn tổng hợp các câu hỏi dần |
| NUT-01 | Mục tiêu kcal/macro | ✅ | 17, 1 |
| NUT-02 | Ghi món bằng ảnh + AI | ✅ | 3, 4 |
| NUT-03 | Câu hỏi làm rõ ≤ 3 | ✅ | 4 |
| NUT-04 | Mô tả chữ / giọng nói | ✅ | 18 |
| NUT-05 | Món của tôi | ✅ | 3, 4 |
| NUT-06 | Gần đây / Lặp lại bữa | ✅ | 3 |
| NUT-07 | Quét mã vạch | ✅ | 19 |
| NUT-08 | Nhật ký ngày | ✅ | 2 |
| NUT-09 | Ngày tự do + báo giá | ✅ | 20, 2, 17 |
| NUT-10 | Ăn gì bây giờ? | ✅ | 1, 3 |
| NUT-11 | Ngân sách tuần | ✅ | 20 |
| NUT-12 | Chất xơ, natri | ✅ | 30 |
| HLT-01 | Nước + nhắc thông minh | ✅ | 1, 30 |
| HLT-02 | Cân nặng + xu hướng | ✅ | 21, 7 |
| HLT-03 | Chỉnh TDEE hằng tuần | ✅ | 21 |
| HLT-04 | Giấc ngủ | ✅ | 21, 1 |
| HLT-05 | Apple Health | ✅ | 22 |
| HLT-06 | Tổng hợp theo ngày | – | Chạy ở server |
| TSK-01 | Nhiệm vụ 4 loại | ✅ | 23 |
| TSK-02 | Hẹn giờ tập trung | ✅ | 24 |
| TSK-03 | Thư viện mẫu | ✅ | 23 |
| COA-01 | Điểm ngày | ✅ | 1 |
| COA-02 | Streak, khiên | ✅ | 1, 8 |
| COA-03 | Level, Aura, chỉ số cứng | ✅ | 7 |
| COA-04 | Nhiệm vụ huấn luyện viên | ✅ | 25, 1 |
| COA-05 | Boss tuần | ✅ | 25, 7 |
| COA-06 | Nhân vật theo dữ liệu | 🟡 | 1, 7 – mới có hào quang, chưa vẽ các nét mặt (ngái ngủ, khát, đói…) |
| COA-07 | Giọng văn + nhắc nhở | ✅ | 1, 5, 30 |
| COA-08 | Tuyên dương + huy hiệu | ✅ | 8 |
| WRK-01 | Thư viện gym / nhà / calisthenics | ✅ | 10 |
| WRK-02 | Hồ sơ dụng cụ | ✅ | 26 |
| WRK-03 | Giáo án dài + ngắn hạn | ✅ | 26 |
| WRK-04 | Buổi tập | ✅ | 6 |
| WRK-05 | Tự chỉnh tạ | ✅ | 6 |
| WRK-06 | Readiness | 🟡 | 1, 6, 26 – hiện điểm, chưa có màn giải thích cách tính |
| WRK-07 | PR, 1RM | ✅ | 6, 11 |
| WRK-09 | Thư viện 9 nhóm cơ × 9 dụng cụ | ✅ | 10, 11 |
| WRK-10 | Bản đồ hồi phục cơ 2D | ✅ | 9 |
| WRK-11 | Chi tiết phần cơ + Vì sao? | ✅ | 12 |
| WRK-12 | Bản đồ cơ chi tiết | ✅ | 13, 14 |
| WRK-13 | Ngưỡng khối lượng | ✅ | 35, 13 |
| WRK-14 | Ghi RIR / RPE | ✅ | 31 |
| WRK-15 | Lịch xoay vòng A/B/C | ✅ | 34 |
| WRK-16 | Thời gian nghỉ mặc định | ✅ | 31, 6 |
| WRK-17 | Bài dự phòng 1 chạm | ✅ | 31 (nút "Máy đang bận") |
| WRK-18 | Hồ sơ phòng gym + máy tính bánh tạ | ✅ | 33, 26 |
| WRK-19 | Tạ đeo, rep từng bên, dây kháng lực | ✅ | 32 |
| WRK-20 | 7 giáo án mẫu | ✅ | 34 |
| PRG-01 | Màn Hôm nay | ✅ | 1 |
| PRG-02 | Biểu đồ ngày → năm | ✅ | 27 |
| PRG-03 | Heatmap điểm ngày | ✅ | 27 |
| PRG-04 | Tổng kết tuần + Về đích | ✅ | 27, 7 |
| FRD-01 | Kết bạn | ✅ | 28 |
| FRD-02 | Story bữa ăn | ✅ | 29, 2 |
| FRD-03 | Streak đôi | ✅ | 28 |

## 3. Tổng kết

| | Số chức năng beta |
|---|---|
| ✅ Có màn đầy đủ | 57 |
| 🟡 Có một phần | 3 (ONB-06, COA-06, WRK-06) |
| ❌ Chưa có màn | 0 |
| – Không cần màn (chạy ở server) | 1 (HLT-06) |
| **Tổng** | **61** (khớp `FEATURES.md`) |

**Còn có thể vẽ thêm nếu cần:**
- Bộ nét mặt nhân vật (COA-06).
- Sheet giải thích điểm Readiness (WRK-06).
- Màn tổng hợp các câu hỏi "hỏi dần" trong tuần đầu (ONB-06).

## 4. Màn mới 12/2026 (đề xuất, mã 💡 trong `FEATURES.md` mục 10)

Canvas chia theo trang. Mọi màn mới có tweak **theme** (tối / sáng). App mặc định tối, web công khai và admin mặc định sáng.

### 4.1 App – nền tảng PWA (trang "App – màn mới")

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| 36 | Design system: token sáng/tối, kính, thành phần (trang 1440) | Tài liệu thiết kế, trang "Giao diện sáng" | PWA-05 |
| 37 | Cài app vào màn hình chính (iPhone / Android, trình duyệt trong Zalo, Messenger) | Banner cài app · Cài đặt → Cài app · trước khi đăng nhập | PWA-01 |
| 38 | Xin quyền đúng lúc: thông báo, camera, khi bị từ chối | Lần đầu bật nhắc · lần đầu chụp món | PWA-03, NTF-03 |
| 39 | Mất mạng, hàng chờ đồng bộ, có bản cập nhật | Tự hiện khi mất mạng / có bản mới | PWA-02, PWA-04 |
| 40 | Giao diện: hệ thống / sáng / tối, cỡ chữ, giảm trong suốt, tăng tương phản | Cài đặt → Giao diện | PWA-05 |
| 41 | Nhật ký – rỗng, đang tải, lỗi | Tab Nhật ký | PWA-06, NUT-08 |

### 4.2 App – lấp lỗ hổng luồng lõi

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| 61 | Chi tiết bữa ăn: sửa, xoá, hoàn tác, lưu thành Món của tôi | Nhật ký → chạm bữa | NUT-08, NUT-05 |
| 62 | Sửa món AI đoán: đổi món, khẩu phần kiểu Việt, cách chế biến | Xác nhận món / Chi tiết bữa → chạm món | NUT-02, NUT-03, NUT-13, NUT-16 |
| 63 | Món của tôi & gần đây | Thêm món → Món của tôi | NUT-05, NUT-06 |
| 64 | Đăng nhập bằng mã email (gợi ý cài app trước) | Chào mừng → Tiếp tục với email | ONB-01, PWA-01 |
| 65 | Tóm tắt buổi tập | Buổi tập → Kết thúc | WRK-04, WRK-07 |
| 66 | Điểm hôm nay & sẵn sàng tập: cách tính | Hôm nay → chạm điểm / Readiness | COA-01, WRK-06 |
| 67 | Chế độ nghỉ & ẩn số | Cài đặt → Chế độ nghỉ & ẩn số | COA-09, COA-10 |

### 4.3 App – công cụ tính

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| 42 | Công cụ | Cài đặt → Công cụ tính | CAL-01 |
| 43 | Máy tính TDEE / BMR + lộ trình mục tiêu | Công cụ → TDEE | CAL-02 |
| 44 | Máy tính macro | Công cụ → Macro · TDEE → Chia macro | CAL-03 |
| 45 | Chỉ số cơ thể: BMI thang châu Á, % mỡ, cân nặng hợp lý | Công cụ → Chỉ số cơ thể | CAL-04 |
| 46 | Nước, protein, chất xơ mỗi ngày | Công cụ → Nước, protein, chất xơ | CAL-05 |

### 4.4 App – thực đơn (v1.x)

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| 47 | Tạo thực đơn | Công cụ → Thực đơn | PLN-01 |
| 48 | Thực đơn tuần | Sau khi tạo thực đơn | PLN-02 |
| 49 | Đổi món tương đương | Thực đơn tuần → Đổi | PLN-03 |
| 50 | Công thức | Thực đơn → Công thức | PLN-04 |
| 51 | Chi tiết công thức | Công thức → món | PLN-04 |
| 52 | Danh sách đi chợ | Thực đơn tuần → Đi chợ | PLN-05 |

### 4.5 App – thông báo, tài khoản, Premium, trợ giúp

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| 53 | Thông báo (hộp thư) | Hôm nay → chuông | NTF-01 |
| 54 | Cài đặt thông báo | Thông báo → bánh răng · Cài đặt → Thông báo | NTF-02, NTF-04 |
| 55 | Tài khoản & bảo mật | Cài đặt → Tài khoản & bảo mật | ACC-01 |
| 56 | Phiên đăng nhập & lịch sử | Tài khoản → Thiết bị / Lịch sử đăng nhập | ACC-02, ACC-03 |
| 57 | Passkey & xác minh 2 bước | Tài khoản → Passkey | ACC-04 |
| 58 | Dữ liệu & quyền riêng tư: tải dữ liệu, xoá tài khoản, đồng ý | Cài đặt → Dữ liệu & quyền riêng tư | ACC-05, ACC-06, ACC-07 |
| 59 | Gói Premium | Cài đặt → Gói | PRM-01, PRM-02 |
| 60 | Trợ giúp & phản hồi | Cài đặt → Trợ giúp & phản hồi | HLP-01 |

### 4.6 Giao diện sáng (trang "Giao diện sáng")

Bản sáng của 8 màn lõi (1, 2, 3, 4, 6, 7, 27, 30) và một số màn mới. Tên file thêm hậu tố `Light` (ví dụ `MainLight.dc.html`). 8 màn lõi gốc đã chuyển sang token, bản tối giữ nguyên hình.

### 4.7 Web công khai & desktop (trang "Web", khung 1440)

| # | Màn | Mở từ đâu | Mã chức năng |
|---|---|---|---|
| W1 | Trang giới thiệu | Tên miền chính | WEB-01 |
| W2 | Công cụ TDEE công khai (SEO) | Tìm kiếm Google · W1 | WEB-02, CAL-02 |
| W3 | App trên máy tính: Hôm nay | Mở app trên màn hình rộng | WEB-03, PRG-01 |

### 4.8 Trang quản trị (trang "Admin", khung 1440)

| # | Màn | Nhóm menu | Mã chức năng |
|---|---|---|---|
| A1 | Đăng nhập quản trị (MFA bắt buộc) | – | ADM-01 |
| A2 | Tổng quan | Tổng quan | ADM-02 |
| A3 | Người dùng | Người dùng | ADM-03 |
| A4 | Chi tiết người dùng | Người dùng | ADM-03 |
| A5 | Vai trò & phân quyền | Bảo mật | ADM-04 |
| A6 | Cài đặt xác thực | Bảo mật | ADM-05 |
| A7 | Lịch sử đăng nhập | Bảo mật | ADM-06 |
| A8 | Nhật ký hoạt động | Bảo mật | ADM-07 |
| A9 | Thông báo & chiến dịch | Tương tác | ADM-08 |
| A10 | Soạn chiến dịch | Tương tác | ADM-08 |
| A11 | Món ăn & mã vạch | Nội dung | ADM-09 |
| A12 | Bài tập, media & giáo án mẫu | Nội dung | ADM-10 |
| A13 | Kiểm duyệt | Nội dung | ADM-11 |
| A14 | Theo dõi AI | Vận hành | ADM-12 |
| A15 | Feature flag & cấu hình | Vận hành | ADM-13 |
| A16 | Gói & thanh toán | Vận hành | ADM-14 |
| A17 | Yêu cầu quyền riêng tư | Người dùng | ADM-15 |
| A18 | Hỗ trợ & phản hồi | Người dùng | ADM-16 |
| A19 | Sức khoẻ hệ thống | Vận hành | ADM-17 |
| A20 | Cài đặt chung | Bảo mật | ADM-18 |

### 4.9 Mã đề xuất chưa có màn riêng

| Mã | Ghi chú |
|---|---|
| NUT-14 | Đĩa chung / mâm chung – thể hiện một phần ở 62 |
| NUT-15 | Thư viện món Việt chuẩn – thể hiện ở tìm kiếm của 63 và A11 |
| HLT-07 | Check-in tuần có giải thích – nên vẽ thêm khi chốt |
| COA-11 | Kỷ lục streak, khởi đầu mới – một phần ở 67 |
| WRK-21, WRK-22 | "Lần trước" và đồng hồ nghỉ theo mốc thời gian – áp vào màn 6, 31 khi chuyển sang token |

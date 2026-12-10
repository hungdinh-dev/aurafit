# Mở rộng thiết kế 12/2026 – rà soát, khảo sát, màn mới

Ngày: 2026-12-10. Trạng thái: **đề xuất, chờ chủ dự án duyệt**. Chưa có quyết định nào ở đây được ghi vào `decisions.md`.

Tài liệu này gom kết quả của một đợt làm việc:

1. Rà soát lại toàn bộ ý tưởng và 37 màn đã vẽ.
2. Khảo sát app và web phổ biến (dinh dưỡng, tập luyện, sức khoẻ, admin, PWA).
3. Đề xuất nhóm chức năng mới, có mã.
4. Vẽ thêm màn mới trên canvas **AuraFit UI Preview**, kèm theme sáng/tối.

## 1. Tài liệu nguồn

| Nội dung | File |
|---|---|
| Rà soát ý tưởng + 37 màn (phủ chức năng, trạng thái thiếu, UX, trợ năng, light theme, web-first) | [audit/2026-12-10-ra-soat-du-an.md](audit/2026-12-10-ra-soat-du-an.md) |
| Khảo sát app dinh dưỡng, máy tính TDEE/macro/BMI, lập thực đơn, thị trường Việt | [../01-discovery/research/01-dinh-duong-va-may-tinh.md](../01-discovery/research/01-dinh-duong-va-may-tinh.md) |
| Khảo sát app tập, hồi phục, thói quen, game hoá, thông báo | [../01-discovery/research/02-tap-luyen-suc-khoe-game-hoa.md](../01-discovery/research/02-tap-luyen-suc-khoe-game-hoa.md) |
| Trang quản trị: vai trò, ma trận quyền, xác thực admin, audit log, pháp lý Việt Nam | [../01-discovery/research/03-admin-quan-tri.md](../01-discovery/research/03-admin-quan-tri.md) |
| PWA trên iPhone/Android, Liquid Glass trên web, token sáng/tối | [../01-discovery/research/04-pwa-liquid-glass-theme.md](../01-discovery/research/04-pwa-liquid-glass-theme.md) |
| Danh sách màn ↔ mã chức năng (đã thêm màn mới) | [screen-map.md](screen-map.md) |
| Danh mục chức năng (đã thêm mục 10 – đề xuất) | [../FEATURES.md](../FEATURES.md) |

## 2. Mười điều quan trọng nhất rút ra

| # | Điều | Hệ quả |
|---|---|---|
| 1 | **Luồng lõi được vẽ mỏng hơn luồng phụ.** Màn Xác nhận món chưa sửa được món AI đoán sai; Nhật ký chưa sửa/xoá được bữa; không màn nào có trạng thái tải, lỗi, mất mạng | Vẽ thêm 61–63 (chi tiết bữa, sửa món, Món của tôi), 39 và 41 (offline, trạng thái Nhật ký) |
| 2 | **AI ảnh không còn là điểm khác biệt**; app lớn nào cũng có. Khác biệt nằm ở **độ chính xác với món Việt và tốc độ sửa**. Nghiên cứu cho thấy AI ước sai phở bò +49 %, trà sữa −76 % | Ưu tiên đơn vị khẩu phần kiểu Việt, hỏi dầu mỡ ẩn, thư viện món Việt chuẩn, màn sửa món nhanh (62) |
| 3 | **iPhone từ iOS 26 mở mọi trang "Thêm vào MH chính" như web app**, nhưng không có lời nhắc cài; bản cài có bộ nhớ riêng nên **phải đăng nhập lại** | Màn hướng dẫn cài (37), gợi ý cài **trước** khi đăng nhập (64 – trạng thái `install-first`) |
| 4 | **Push trên iPhone chỉ có ở bản đã cài** (iOS 16.4+), không có thông báo hẹn giờ cục bộ, `BarcodeDetector` vẫn tắt | Hộp thư trong app là kênh chính (53); đồng hồ nghỉ theo mốc thời gian + Wake Lock, push từ server khi khoá máy; quét mã bằng ZXing WASM |
| 5 | **Safari chưa hỗ trợ `prefers-reduced-transparency`**, chữ xám trên kính không bảo đảm tương phản | Công tắc "Giảm trong suốt" trong app (40); trên kính chỉ dùng chữ chính |
| 6 | **Bảng màu sáng hiện tại trượt chuẩn 4.5:1** (màu nhấn `#0F9D6B` ≈ 3.5:1, chữ phụ ≈ 3.4:1, Fat ≈ 2.7:1); Nước trùng màu Carb | Bộ token mới (mục 5), màn Design system (36) |
| 7 | **Streak cứng gây hại**: làm nổi streak gãy khiến người dùng ít quay lại; bán khiên cứu streak bị xếp vào thiết kế lừa | Chế độ nghỉ, streak theo tuần, ẩn số (67); bỏ thông báo "Mất streak" |
| 8 | **Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15** (hiệu lực 01/01/2026) thay Nghị định 13; dữ liệu sức khoẻ là dữ liệu nhạy cảm, **không được miễn** cho doanh nghiệp nhỏ; phạt khi không lưu nhật ký đồng ý | Bảng `consent_records` từ người dùng thật đầu tiên; màn Dữ liệu & quyền riêng tư (58); admin Yêu cầu quyền riêng tư có đếm hạn (A17) |
| 9 | **Admin không đọc trực tiếp bảng sức khoẻ.** Mọi thao tác đi qua Edge Function `admin-api`: kiểm quyền, MFA (aal2), ghi audit trước, che dữ liệu khi trả về. **Không ai xem được ảnh bữa ăn**, trừ ảnh bị báo cáo | 20 trang admin A1–A20 theo đúng quy tắc này |
| 10 | **Admin chưa cần ở beta kín.** Beta mở rộng mới cần bộ tối thiểu (đăng nhập MFA, tổng quan, người dùng, lịch sử đăng nhập, audit, kiểm duyệt, quyền riêng tư, AI, hệ thống) | Phân kỳ ở mục 6 |

## 3. Nhóm mã chức năng mới

Chi tiết từng mã ở [FEATURES.md mục 10](../FEATURES.md). Tất cả đang ở trạng thái 💡 đề xuất.

| Nhóm | Ý nghĩa | Số mã |
|---|---|---|
| `PWA-` | Nền tảng web cài được: cài app, offline/đồng bộ, quyền, cập nhật, giao diện, trạng thái chung | 6 |
| `CAL-` | Công cụ tính: TDEE/BMR, macro, chỉ số cơ thể, nước/protein/chất xơ | 5 |
| `PLN-` | Thực đơn: lập thực đơn, tuần, đổi món, công thức, đi chợ | 5 |
| `NTF-` | Thông báo: hộp thư, cài đặt, web push, nhắc thông minh | 4 |
| `ACC-` | Tài khoản & bảo mật: phiên, lịch sử đăng nhập, passkey/2 bước, xuất/xoá dữ liệu, đồng ý | 7 |
| `PRM-` | Gói Premium | 2 |
| `HLP-` | Trợ giúp & phản hồi | 1 |
| `WEB-` | Web công khai (SEO) và bố cục desktop | 3 |
| `ADM-` | Trang quản trị | 18 |
| Thêm vào nhóm cũ | `NUT-13…16`, `HLT-07`, `COA-09…11`, `WRK-21…22` | 10 |

## 4. Màn mới trên canvas

Tổng cộng 56 màn mới + 17 bản sao sáng / tối. Canvas được chia **trang** để dễ xem:

| Trang | Nội dung |
|---|---|
| App – màn hiện có | 37 màn cũ (giữ nguyên vị trí). Đã sửa: Cài đặt (30) và Tôi (7) cuộn được tới dòng cuối. 8 màn lõi có tweak theme và nối sang màn mới: chuông và điểm ở Hôm nay, chạm bữa ở Nhật ký, "Xem tất cả" Món của tôi, "Sửa" ở Xác nhận món, "Kết thúc" buổi tập → tóm tắt, các dòng mới trong Cài đặt |
| App – màn mới | 37–67 (31 màn): lấp lỗ hổng luồng lõi, PWA, công cụ tính, thông báo & tài khoản, thực đơn |
| Design system & giao diện sáng | 36 · Design system (khung 1440, bảng token và tương phản) + bản sáng của 8 màn lõi và 8 màn mới |
| Web công khai & desktop | W1–W3 (khung 1440, tự xếp lại ở bề rộng điện thoại) |
| Admin | A1–A20 + bản tối của A2 |
| Mục lục | Trang mục lục bấm được tới mọi màn |

Danh sách đầy đủ (số, file, mã) ở [screen-map.md](screen-map.md) mục "Màn mới 12/2026".

## 5. Design system: token sáng/tối + Liquid Glass

- Mọi màn mới dùng **biến CSS** (`--bg`, `--surface`, `--label`, `--label-2`, `--accent`, `--accent-text`, `--protein`…) và có tweak **theme** (tối/sáng) trên canvas.
- 8 màn lõi cũ (Hôm nay, Nhật ký, Thêm món, Xác nhận món, Buổi tập, Tôi, Cài đặt, Tiến độ) đã chuyển sang token. Bản tối giữ nguyên hình.
- Bảng token và tỉ lệ tương phản: artboard **36 · Design system** và `design-language.md` mục 3 (đã cập nhật).

Thay đổi chính so với `design-language.md` cũ:

| Token | Tối | Sáng (cũ → mới) |
|---|---|---|
| Màu nhấn (nền nút) | `#4BE3A7` | `#0F9D6B` → `#0B7A53` (chữ trắng 5.35:1) |
| Màu nhấn dạng chữ | `#4BE3A7` | `#096B49` (≥ 4.5:1 cả trên nền xám nhạt) |
| Chữ phụ | `#A1A1A8` | → `#636366` (5.4:1 trên `#F2F2F7`) |
| Chữ mờ | `#8E8E93` | `#6E6E73` |
| Nước | `#5AB0FF` → `#40C8E0` (tách khỏi Carb) | `#08758C` |
| Protein · Carb · Fat (sáng) | – | `#5E52E0` · `#1A6DBF` · `#A8590F` |
| Kính | `rgba(58,58,64,0.45)` → `rgba(28,28,30,0.72)` + blur 28 (chữ trắng ≥ 6.7:1 cả khi dưới là ảnh sáng) | `rgba(250,250,252,0.72)` + blur 28 |
| Đỏ cảnh báo | `#FF453A` → `#FF6961` | `#D70015` |

Quy tắc Liquid Glass trên web:

1. Kính chỉ dùng cho **lớp điều khiển nổi**: tab bar, nút header, thanh hành động, sheet, toast.
2. Trên kính chỉ đặt chữ màu chính.
3. Mỗi màn không quá 4 khối kính.
4. Có công tắc **Giảm trong suốt** riêng (đổi kính thành nền đặc).

## 6. Phân kỳ đề xuất

| Giai đoạn | Thêm gì (ngoài kế hoạch M0–M7 hiện có) |
|---|---|
| **Beta kín** (5–10 người) | PWA-01, PWA-04, PWA-05, ACC-01, ACC-02, ACC-06, ACC-07 (nhật ký đồng ý), HLP-01, CAL-02. Lấp luồng lõi: 61–64. Bảng `audit_logs`, `consent_records` có từ đầu; admin dùng Supabase Dashboard |
| **Beta mở rộng** (50–200 người) | PWA-02, PWA-03, PWA-06, NTF-01, NTF-02, NUT-13…15, COA-09, COA-10. Admin bộ tối thiểu: ADM-01, 02, 03, 06, 07, 11, 12, 15, 17 |
| **v1.0** | CAL-01, 03, 04, 05, NTF-03, NTF-04, ACC-03, ACC-05, WEB-01, WEB-02. Admin: ADM-04, 05, 08, 09, 10, 13, 16, 18 |
| **v1.x** | PLN-01…05, PRM-01, PRM-02, ACC-04 (passkey khi Supabase hết beta), WEB-03, ADM-14 |

## 7. Quyết định cần chủ dự án chốt

| # | Câu hỏi | Gợi ý |
|---|---|---|
| 1 | Expo web hay Vite cho bản web | Để ngỏ – xem `web-first-plan.md` |
| 2 | Giữ bản bản đồ phục hồi nào: 9 / 9b / 9c | Để ngỏ |
| 3 | Thang khối lượng tuần: 4 bậc (màn 13) hay 3 vùng (màn 35)? Hai màn đang mâu thuẫn, `useRecovery.ts` cũng vậy | Chốt một thang, sửa cả hai màn + đặc tả |
| 4 | Thang màu phục hồi: hồng (9/9b/9c) hay đỏ (12–14, đặc tả)? | Chốt một; bản sáng đã có token `--rec-*` |
| 5 | Streak ngày cứng hay streak tuần (4/7) làm mặc định? | Gợi ý: giữ streak ngày + Chế độ nghỉ; streak tuần là tuỳ chọn |
| 6 | Bỏ thông báo "Mất streak" khỏi `gamification.md`? | Gợi ý: bỏ |
| 7 | Thực đơn (PLN) làm ở v1.x hay sớm hơn? | Gợi ý: v1.x – lõi ghi bữa chưa xong |
| 8 | Ai là người phụ trách bảo vệ dữ liệu (DPO), có cần hồ sơ đánh giá tác động trước beta mở rộng? | Cần hỏi luật sư; xem `03-admin-quan-tri.md` §0.2 |
| 9 | Có hiển thị điểm ngày của bạn bè trong story (màn 29) không? `social.md` nói không | Gợi ý: bỏ khỏi story |
| 10 | Giá Premium chính thức | Màn 59 và A16 đang để ô `[GIÁ]` |
| 11 | Tab đang chọn trên thanh kính: chữ màu nhấn (như hiện tại) hay chữ chính + icon màu nhấn? Chữ màu nhấn chỉ đạt 3.6:1 khi cuộn qua ảnh sáng | Gợi ý: chữ chính đậm + icon màu nhấn |
| 12 | Nội dung pháp lý: điều khoản, chính sách riêng tư, miễn trừ y tế (màn 58, 60, W1) | Cần người rà pháp lý; câu chữ hiện là bản nháp |

## 8. Việc còn lại sau đợt này

- Thử trên iPhone thật: cài ra màn hình chính, đăng nhập Google trong bản cài, push, camera, Wake Lock, hiệu năng kính trên máy cũ.
- Chuyển 29 màn cũ còn lại sang token (cùng cách làm với 8 màn lõi).
- Vẽ bản sáng cho bản đồ phục hồi cơ.
- 29 màn cũ chưa chuyển token vẫn dùng kính tối cũ `rgba(58,58,64,0.45)`; sẽ đồng bộ khi chuyển.
- Cập nhật `theme.ts` trong code theo bộ token mới (khi bắt đầu W1 của kế hoạch web).
- Đưa các quyết định ở mục 7 vào `decisions.md` sau khi chốt.
- Điểm còn sơ sài trong các màn mới:
  - Tab phụ của admin (mẫu thông báo, phân khúc, mã vạch, media, nhiệm vụ) mới vẽ gọn hơn tab chính.
  - Giá Premium để ô `[GIÁ]`; số liệu protein, chất xơ của món là ước lượng, chưa đối chiếu bảng thành phần.
  - Màn 62 dùng ví dụ cơm tấm, màn 61 là cơm gà – chưa cùng một bữa.
  - Chưa kiểm tra Supabase Auth hỗ trợ passkey ở mức nào (màn 57, ACC-04).
- Nút chọn dạng segmented ở màn 3, 4 cũ vẫn cao 32 px (< 44 px).

# Bảng theo dõi chức năng

Một dòng cho mỗi chức năng **đang được làm** (đã có hồ sơ). Sửa cột Giai đoạn mỗi khi chuyển giai đoạn ([WORKFLOW.md](WORKFLOW.md)). Danh mục đầy đủ mọi chức năng ở [../FEATURES.md](../FEATURES.md).

Cập nhật lần cuối ngày 29/12/2026 · Giai đoạn 0 "Số đúng", tab Kế hoạch, check-in sáng, Buổi hẹn tuần, Ghi chú, lịch chung và trang quản trị nhóm A: đã phát hành 29/12 (`420343a`), chờ PO thử trên iPhone

## Đang làm

| Mã | Chức năng | Giai đoạn | Trạng thái | Bước tiếp theo | Chờ ai | Hồ sơ |
|---|---|---|---|---|---|---|
| HLT-03 · HLT-02 · COA-01 · COA-02 · OPS-01 · WRK-26 · WRK-07 · WRK-06 · HLT-08 · PRG-02 · PRG-06 · PRG-07 · NUT-01 · NUT-02 · ADM-02 | **Giai đoạn 0 "Số đúng"**: calo chỉ đổi khi bạn đồng ý, tính lại 7 ngày, chưa ghi khác bằng 0, tự kết thúc buổi tập bị quên, lưu kỷ lục, hai trang tiến độ cùng một số | 8 Phát hành | 🟡 đã phát hành 29/12 (`420343a`): migration, `send-push` v3, `close-day` v5, `weekly-review` v6; đã tính lại toàn bộ lịch sử một lần | PO xem lại điểm các ngày cũ ở Tiến độ và danh sách kỷ lục ở trang Sức mạnh; từ 20:00 Chủ nhật 03/01 máy chủ tự xét mức calo theo công thức mới | PO | [plans/2026-12-29-ra-soat-va-ke-hoach.md](plans/2026-12-29-ra-soat-va-ke-hoach.md) |
| PRG-07 · HLT-02 · HLT-04 · HLT-07 · PRG-10 · ONB-06 · WRK-03 · KNW-01 | **Kế hoạch sống và Buổi hẹn tuần**: tab Kế hoạch thay Cẩm nang, ba việc mỗi tuần, 7 ngày đầu, check-in sáng, bản 20 phút, Buổi hẹn tuần 4 bước | 8 Phát hành | 🟡 đã phát hành 29/12 (`420343a`) | PO thử check-in sáng và tab Kế hoạch; Buổi hẹn của tuần 21–27/12 mở tới hết thứ Tư 30/12, tuần sau mở từ 17:00 Chủ nhật 03/01 | PO | canvas P6 · CI1 · HT1–HT6 · [đặc tả](../02-features/progress-insights.md) |
| NOT-01 · NOT-02 · NOT-03 · WRK-35 · WRK-37 | (đề xuất) **Ghi chú và lịch chung**: ghi chú có hoặc không có giờ ở Hôm nay, nhắc đúng giờ, lịch theo giờ ra khỏi phần Tập | 8 Phát hành | 🟡 đã phát hành 29/12 (`420343a`) | PO đặt một ghi chú có giờ và xem thông báo có tới iPhone đúng giờ không | PO | canvas GC1–GC3 · LC1 · [đặc tả](../02-features/notes-calendar.md) |
| ADM-02 · ADM-03 · ADM-06 · ADM-07 · ADM-12 · ADM-16 · ADM-17 | **Trang quản trị nhóm A**: Tổng quan, Theo dõi AI, Sức khoẻ hệ thống, Người dùng, Góp ý, Lịch sử đăng nhập, Nhật ký quản trị | 8 Phát hành | 🟡 đã phát hành 29/12 (`420343a`) | PO mở từng trang với dữ liệu thật; chốt nhóm B (xác thực hai lớp, chi tiết người dùng, khoá tài khoản) | PO | canvas A2 · A3 · A7 · A8 · A14 · A18 · A19 · [FEATURES](../FEATURES.md) |
| WRK-46 · WRK-26 · ADM-22 · NTF-02 · NTF-03 | **Quên bấm kết thúc buổi tập**: hỏi giờ tập xong, sửa giờ bằng bánh cuộn, nhắc bằng thông báo, quy tắc đặt ở trang quản trị | 9 Theo dõi | ✅ đã phát hành 30/12 | Thử thông báo nhắc và vuốt bánh cuộn trên iPhone thật | PO | canvas 65c · 65d · 65e · B5b · B5c · A28 · A28b · 54d · 93c |
| WRK-47 · WRK-33 · WRK-36 · WRK-18 | **Tập bù và sửa lỗi đổi buổi**: nút Tập bù ở ngày lỡ, chọn được mọi buổi cho ngày sắp tới, buổi bị thay tự dời, mặc định nơi tập là Gym | 9 Theo dõi | ✅ đã phát hành 2/1/2027 (`ddfd1f5`) | PO thử Tập bù trên iPhone | PO | [FEATURES](../FEATURES.md) |
| WRK-48 · NTF-04 | **Nhắc ngày lễ**: thẻ ở Hôm nay, thông báo tối hôm trước, tên ngày lễ trên lịch tập | 7 Kiểm thử | 🟡 đã code và thử trên web bằng dữ liệu giả 2/1/2027, chưa commit, chưa phát hành | PO cho phát hành (trước 3/2, tối nhắc Tết); tháng 10/2027 nhập lịch lễ 2028 | PO | [FEATURES](../FEATURES.md) |
| PRG-01 · PRG-05 | **Hôm nay mới** (bản vẽ H7) | 3 Duyệt | ⏸️ không làm bản H7: PO giữ màn đang chạy (29/12) | PO gửi kế hoạch riêng cho màn này | PO | canvas H7 |
| ONB-01 · ADM-20 | Chỉ đăng nhập bằng Google; admin xác nhận bằng Google | 8 Phát hành | 🟡 đã phát hành 28/12 (`0418d42`) | PO đổi màu mặc định trên iPhone đã cài app để thử xác nhận bằng Google thật | PO | [D-029](../01-discovery/decisions.md) |
| ACC-05 · ACC-06 | Tải dữ liệu của tôi, Xoá tài khoản | 8 Phát hành | 🟡 hai hàm máy chủ và lịch tự xoá đã bật 23/12 | Thử Tải dữ liệu bằng tài khoản thật; thử Xoá tài khoản bằng tài khoản thử nghiệm | PO | [FEATURES](../FEATURES.md) |
| UI-05 | (đề xuất) Màu riêng cho từng tài khoản, màu admin là mặc định | 8 Phát hành | 🟡 đã phát hành 24/12 (`a593814`), migration đã áp | PO thử bằng 2 tài khoản thật, trên iPhone nhớ thử kéo thanh màu bằng ngón tay | PO | canvas 40b · 40c · 40d · A24b |
| NUT-15 | Kho thực phẩm AuraFit và VDD | 7 Kiểm thử | 🟡 Supabase đã cập nhật, app chưa phát hành | Thử trên thiết bị, kiểm tra 38 nguồn còn lại | PO | [Hồ sơ](../viendinhduong/README.md) |
| NUT-23 | Ảnh hệ thống cho món trong kho | 8 Phát hành | 🟡 383 ảnh cho 1.355 món, đã phát hành 28/12 (`6e27d79`); 209 ảnh kém đã thay bằng ảnh AI, phát hành 28/12 (`86adace`) | PO xem trên iPhone, báo mã ảnh chưa ưng; bổ sung ảnh cho 790 món còn biểu tượng | PO | [FEATURES](../FEATURES.md) |
| NUT-25 | (đề xuất) Trang cả buổi: gom mọi món của buổi, sửa / thêm / vuốt trái để xoá | 8 Phát hành | 🟡 | Đã phát hành 23/12 (`7885f2c`); PO thử với tài khoản thật, nhất là vuốt trên iPhone | PO | canvas 61d · H6d |
| PRG-05 · PRG-06 | Hôm nay v2: xem ngày trước, bộ lọc ngày, thâm hụt calo, ghi bù đúng ngày; 15/12 thêm thẻ Vận động (H1b), đầu trang gọn, nước −/+ | 6 Kiểm thử | 🔨 | PO duyệt H1b trên canvas rồi phát hành lên `main`, `dev`; thử trên máy; trả lời Q-3 | PO | [PRG-05-hom-nay-v2.md](features/PRG-05-hom-nay-v2.md) |
| KNW-01 → 03 · NUT-08 | Cẩm nang thay tab Nhật ký; Nhật ký mở từ thẻ Bữa ăn (K1–K3, H1c, 2b) | 6 Review | 🔨 | PO thử; chốt ai viết và duyệt bài, ảnh cho thẻ chủ đề | PO | canvas K1–K3 |
| CAL-03 · CAL-04 · CAL-05 | Máy tính macro, chỉ số cơ thể, nước – đạm – chất xơ | 6 Review | 🔨 | PO thử; chốt có nút "lưu làm mục tiêu" không | PO | canvas 44–46 |
| NTF-01 → 04 · COA-09 · COA-10 | Thông báo trong app, chế độ nghỉ, ẩn số | 6 Review | 🔨 | Migration đã áp, `close-day` + `weekly-review` đã deploy 15/12; PO chốt giới hạn dùng chế độ nghỉ, TDEE thích ứng có bỏ ngày nghỉ không | PO | canvas 53, 54, 38, 67 |
| WRK-23 · WRK-24 | Lịch tập tuần / tháng, đổi lịch ngày, môn cố định | 6 Review | 🔨 | PO thử; sau đó tính môn thể thao vào phục hồi và calo | PO | canvas 68–71 |
| PLN-01 → 05 | Thực đơn tuần, đổi món, công thức, đi chợ | 6 Review | 🔨 | PO thử thực đơn và giá ước tính | PO | canvas 47–52 |
| NUT-17 · NUT-18 · PRG-07 | Mục tiêu có thời hạn, Giảm mỡ + tăng cơ, Cấp tốc, trang Kế hoạch chi tiết | 8 Đã phát hành | 🔨 | PO thử trên máy, trả lời Q-1 → Q-3 | PO | [NUT-17-ke-hoach-muc-tieu.md](features/NUT-17-ke-hoach-muc-tieu.md) |
| HLT-08 | Calo buổi tập (ròng) và phần ăn thêm ngày tập nhiều | 8 Đã phát hành | 🔨 | Thử với đồng hồ thật, PO chốt mục 8 nghiên cứu 06 | PO | [HLT-08-calo-van-dong.md](features/HLT-08-calo-van-dong.md) |
| WRK-25 | Tập v2: mô hình phục hồi ở đầu trang, thẻ chỉ số 30 ngày mở bảng chi tiết | 8 Đã phát hành | 🔨 | PO thử, trả lời Q-2 (bài cho thẻ 1RM) | PO | [WRK-25-tap-v2.md](features/WRK-25-tap-v2.md) |
| UI-01 | Icon sạch: bỏ ô nền | 8 Đã phát hành | 🔨 | PO duyệt đơn sắc + màu theo nghĩa; còn vài icon sót | PO | [UI-01-icon-sach.md](features/UI-01-icon-sach.md) |
| OPS-01 | Trang Tiến độ trống: tác vụ chốt ngày chưa bật lại sau khi dựng lại Supabase | 9 Theo dõi | ✅ | Xem 14/12 các lần chạy tự động lúc :05 (`cron.job_run_details`); cân nhắc lấp ngày chưa chốt bằng số tạm tính | PO | [plans/2026-12-13-can-nang-tap-cardio.md](plans/2026-12-13-can-nang-tap-cardio.md) |
| WRK-26 | Ghi bù buổi tập đã qua, sửa ngày giờ, hỏi khi bắt đầu sau 0 giờ | 8 Đã phát hành | 🔨 | Phát hành 13/12. Còn: chạm ngày trống trên lịch để ghi, bổ sung set cho buổi ghi nhanh, kiểu "Kết hợp". Sửa và phát hành 28/12: buổi trống không che buổi thật cùng ngày, buổi chưa ghi set nào chỉ huỷ được | PO | [plans/2026-12-13-can-nang-tap-cardio.md](plans/2026-12-13-can-nang-tap-cardio.md) |
| HLT-09 | Cardio: lối vào ở trang Tập, ước tính kcal rõ nguồn | 8 Đã phát hành | 🔨 | Phát hành 13/12. Còn: bố cục form mới (lưới môn, bước nhảy), biểu tượng xe đạp, quy đổi "≈ 1 bát cơm" | PO | [plans/2026-12-13-can-nang-tap-cardio.md](plans/2026-12-13-can-nang-tap-cardio.md) |
| WRK-27 | Tập: 30 ngày xem theo khối lượng (set, bài, phút, kcal) | 8 Đã phát hành | 🔨 | Phát hành 13/12. Kcal tạ vẫn chỉ ước tính theo thời lượng | PO | [plans/2026-12-13-can-nang-tap-cardio.md](plans/2026-12-13-can-nang-tap-cardio.md) |
| PRG-08 | Trang Xu hướng cân nặng | 8 Đã phát hành | 🔨 | Phát hành 13/12. Còn: sửa/xoá số cân đã ghi, chọn ngày xa hơn hôm qua | PO | [plans/2026-12-13-can-nang-tap-cardio.md](plans/2026-12-13-can-nang-tap-cardio.md) |
| WRK-29 · WRK-26 · WRK-33 · WRK-34 | Tập T1c (chuông, Bắt đầu tập trên danh sách bài, nơi tập từng ngày), T1d (chuông: Kết thúc / Huỷ buổi), Lịch tập gợi ý từ ngày khảo sát Tuần / Tháng (L1b, L1c), đổi buổi một ngày (L1d), buổi tập dạng danh sách (6b) | 8 Đã phát hành | 🔨 phát hành 20/12 | PO thử bằng tài khoản (Dùng lịch này, Đổi buổi); sau đó cập nhật seed `program-templates.mjs` cho giáo án 5 buổi | PO | canvas trang 5 · Tập |
| WRK-35 · WRK-36 · UI-04 · WRK-30 | Lịch giờ (L1e), đặt giờ + nhắc (L1f2), danh sách bài có hình và kéo đổi thứ tự (L2b, L2c), mức tạ bằng thước / dải rep (L3b, 31b), buổi tập có hình (6c), đổi buổi hôm nay (T1f) | 8 Đã phát hành | 🔨 phát hành 21/12 | PO thử trên iPhone: nhắc trước giờ tập khi app đóng, kéo thả bằng tay. Lịch giờ 1 ngày / Tuần / Tháng đã xong ở WRK-37. Còn: tạ từng hiệp, bài dự phòng | PO | canvas trang 5 · Tập |
| UI-02 | Hiệu ứng chuyển động cho mọi trang | 8 Đã phát hành | 🔨 | Đo FPS trên máy thật, PO duyệt cảm giác | PO | [UI-02-hieu-ung.md](features/UI-02-hieu-ung.md) |
| HLT-15 · HLT-16 · PRG-09 | (đề xuất) Cơ thể: nhập phiếu InBody / VISBODY, xu hướng mỡ và cơ, so sánh hai lần đo | 8 Đã phát hành | 🔨 bản đầu 22/12 (`854f6d7`); nơi đo, chiều cao, creatine, đọc ảnh phiếu 29/12 (`9f5204d`) | PO xem hai phiếu thật và thử chụp phiếu trên iPhone | PO | [plans/2026-12-22-theo-doi-co-the.md](plans/2026-12-22-theo-doi-co-the.md) |
| WRK-37 | Lịch giờ đủ tuần và tháng, lịch sử tập, màu theo trạng thái | 8 Đã phát hành | ✅ phát hành 22/12 (`0a264b2`) | PO xem trên điện thoại | PO | [FEATURES](../FEATURES.md) |
| WRK-40 | Thiết lập lịch tập 3 bước, Lịch tập chỉ để xem | 8 Đã phát hành | 🔨 phát hành 26/12 (`2801a4d`), đã thêm gợi ý bài và loại buổi mới theo góp ý lần 1, chọn ngày bắt đầu theo góp ý lần 2, đổi hôm nay sang buổi bất kỳ (WRK-36) và thẻ buổi tập gọn (WRK-29) theo góp ý lần 3, kéo bài lên đầu trong buổi tập (WRK-34) theo góp ý lần 4 | PO thử trên điện thoại ở phòng tập | PO | `/workout/setup`, `/workout/schedule` |
| UI-06 · WRK-42 · PRG-11 | (đề xuất) Thanh tab dạng viên, trang Tập gọn, tab Tiến độ bốn phần | 8 Đã phát hành | ✅ phát hành 28/12 (`cb572dd`), đi thử bằng dữ liệu giả ở 360 và 375 px, sáng / tối, Việt / Anh | PO thử trên điện thoại | PO | canvas TB2, T1h, TD1–TD4 |
| UI-07 | (đề xuất) Sửa lỗi giao diện sau đợt rà 14 điểm | 8 Phát hành | 🟡 nhóm A (6 lỗi) đã phát hành 28/12 (`f8237e2`), đi thử bằng dữ liệu giả ở 375 và 390 px. Nhóm B, C mới vẽ | PO thử trên iPhone; duyệt nhóm B, C | PO | canvas M1, 30c, H1e, 37b, B2b, 6e |
| UI-03 · UI-08 | Âm thanh không làm tắt nhạc; Tuỳ chỉnh nhanh trên đầu trang (âm thanh, ngôn ngữ, màu) | 8 Đã phát hành | 🟡 phát hành 28/12 (`28a79e6`, `0fc7dc6`), đi thử bằng dữ liệu giả ở 320 đến 1280 px, sáng / tối, Việt / Anh | PO nghe thử với nhạc đang phát trên iPhone | PO | canvas H1f, H1g, H1h |
| WRK-43 | (đề xuất) Biểu đồ tiến bộ từng bài theo Ngày / Tuần / Tháng trong tab Lịch sử | 8 Đã phát hành | ✅ phát hành 28/12 (`cb572dd`), đi thử bằng dữ liệu giả ở 360 và 375 px, sáng / tối, Việt / Anh | PO thử trên điện thoại | PO | canvas 11b |
| WRK-44 · WRK-45 | (đề xuất) Báo cáo tuần; sự phát triển nhóm cơ | 8 Đã phát hành | ✅ phát hành 28/12 (`b9bc678`), đi thử bằng dữ liệu tuần 21 – 27/12 ở 360 và 375 px, sáng / tối, Việt / Anh | PO thử trên điện thoại | PO | canvas trang 5 (BT1c thay BT1, BT1b, BT2, BT3), TD1b, 11c |
| WRK-39 · WRK-17 · WRK-32 | Tìm bài theo từng từ, bài thay thế từ cả thư viện, nút Đổi bài cho buổi đã lưu, hệ số phần ngực | 8 Đã phát hành | ✅ phát hành 28/12 (`b9bc678`), migration `20261228090000` đã áp; phần còn lại của WRK-39 chưa code | PO thử trên điện thoại | PO | [FEATURES](../FEATURES.md) |
| WRK-38 · WRK-39 · WRK-41 · WRK-30 | (đề xuất) Ngày mang tên buổi đã tập, sửa buổi đã lưu, mức tạ điền sẵn và đặt từng hiệp | 3 Duyệt | 🎨 vẽ 26/12, chưa code | PO duyệt bản vẽ và chọn đợt làm trước (đợt 1: WRK-38, WRK-39, phần điền sẵn của WRK-41; không cần migration) | PO | canvas trang 9 (kế hoạch, C1, H1, P1, S1) và trang 5 (T1g, L1g, L2d, 6d, 65b) |
| NUT-02 · NUT-03 · NUT-04 · HLT-16 · ADM-12 | Phần AI. PO nối xong Gemini miễn phí (Owner) và đọc trên máy ngày 22/12 | 8 Đã phát hành (một phần) | 🔨 | Còn: mô tả bữa ăn bằng chữ, câu hỏi làm rõ, mở cho người dùng khác, trang theo dõi AI | PO | [ai-iphone.md](../02-features/ai-iphone.md) |

## Chờ làm (đã có ý tưởng, chưa có hồ sơ)

| Mã | Chức năng | Nguồn | Ghi chú |
|---|---|---|---|
| HLT-10…14 · WRK-28 · ADM-19…21 · UI-03 | PM chốt các mã đề xuất cho phần đã có trong app nhưng chưa có mã | Đối chiếu 14/12 | Xem `FEATURES.md`, chữ "(đề xuất)"; cần vẽ màn cho các phần ghi "chưa có màn vẽ" |
| OPS-02 | (đề xuất) Nút báo lỗi cho bản dev: chụp màn hình, trạng thái app, log, thao tác gần nhất; che thông tin nhạy cảm | PO, quy tắc làm việc 19/12 | Chưa có hồ sơ, chưa vẽ; PO chốt mã rồi mới làm |
| – | Đồng bộ bản sao `03-design/ui-preview/` với canvas (hoặc bỏ bản sao) | Đối chiếu 14/12 | `screen-map.md` đã ghi là cũ; bảng chính là "0 · Theo dõi" trên canvas |

## Đã xong gần đây

| Mã | Chức năng | Ngày | Ghi chú |
|---|---|---|---|
| – | Xem [CHANGELOG.md](CHANGELOG.md) | | |

## Cách đọc
- **Giai đoạn:** 0 Ý tưởng · 1 BRD · 2 Thiết kế · 3 Duyệt · 4 Kế hoạch kỹ thuật · 5 Đang code · 6 Review · 7 Kiểm thử · 8 Đã phát hành · 9 Theo dõi
- **Trạng thái:** 💡 Đề xuất · 📝 Đã đặc tả · 🔨 Đang làm · ⏸️ Tạm dừng · ✅ Xong · ❌ Bỏ

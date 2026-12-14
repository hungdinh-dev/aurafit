# Bản xem trước giao diện (mockup)

> **Bản sao trong repo, dừng ở 11/12/2026.** Canvas đã sắp lại ngày 14/12/2026: chia trang theo nhóm mã chức năng (ONB, PRG, NUT, HLT, WRK, COA, cài đặt, admin, chưa triển khai), thêm bảng "0 · Theo dõi" và màn mới, bỏ các bản sao sáng (`*Light`), `AdminDashboardDark`, các bản `Clean*`, `MuscleMapOld`, `RecoveryFull` và `Index`. Mô tả bên dưới là của bản sao này; bản chính là canvas. Quy tắc vẽ: [`../../../CLAUDE.md`](../../../CLAUDE.md).

Mã nguồn 110 artboard của artifact **AuraFit UI Preview** (https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v): 37 màn beta, 56 màn mới đề xuất 12/2026, 17 bản sao sáng / tối và trang Mục lục (xem [`../expansion-2026-12.md`](../expansion-2026-12.md)).

- Màn app rộng 390 (iPhone), cao 844 hoặc hơn nếu màn dài. Trang web công khai, Design system và admin rộng 1440. Số thứ tự và mã chức năng của từng màn nằm trong `canvas.json` (trường `title`).
- Canvas chia trang: **App – màn hiện có** (37 màn beta), **App – màn mới** (36–67), **Design system & giao diện sáng**, **Web công khai & desktop** (W1–W3), **Admin** (A1–A20), **Mục lục** (`Index.dc.html`).
- Màn mới và 8 màn lõi (`Main`, `Diary`, `AddFood`, `ConfirmMeal`, `Workout`, `Profile`, `Settings`, `Progress`) dùng biến màu và có tweak **theme** (tối / sáng). File `*Light.dc.html` là bản sao đặt mặc định sáng; `AdminDashboardDark.dc.html` là bản tối của A2.
- Công cụ kiểm tra, tạo bản sáng, dựng mục lục: [`tools/`](tools/README.md).
- Đối chiếu màn ↔ chức năng: [`../screen-map.md`](../screen-map.md).
- Các file dùng định dạng "Design canvas" (`{{ biến }}`, `sc-for`, `sc-if`, lớp `Component extends DCLogic`) và cần `support.js` của artifact để chạy, nên mở trực tiếp bằng trình duyệt sẽ không hiển thị đúng. Xem bản chạy được ở link artifact.
- Đây là tài liệu tham khảo cho `apps/mobile`, không phải code của app.
- Khảo sát vào app v2 (màn 72, 75–89: `WelcomeSnap`, `Onb*`, bản đồ câu hỏi `OnbMap`) và admin A23 `AdminSurvey`, A24 `AdminTheme` được chép vào đây 11/12/2026 khi bắt đầu code (`apps/mobile/app/survey`, `apps/mobile/app/admin`). Canvas có thể đã sửa tiếp sau ngày đó.

## Thành phần bên thứ ba

- **Mô hình cơ thể trong `Recovery.dc.html`, `RecoveryFull.dc.html` và `RecoveryAnatomy.dc.html`** lấy từ workout.lol (`components/Muscles/Illustration.js` trong https://github.com/workout-lol/workout-lol), đã nắn lại tỉ lệ thành dáng tập gym (vai, ngực, tay, đùi, bắp chân to hơn; eo thon lại) và đổi màu theo độ mỏi. Giấy phép MIT, Copyright (c) 2023 Vincent Will; toàn văn giấy phép nằm trong chú thích đầu file. Khi đưa mô hình này vào `apps/mobile` hoặc bản web, phải giữ nguyên thông báo bản quyền và giấy phép đó (ví dụ trong file `THIRD_PARTY_NOTICES`).
- `Recovery.dc.html` (màn 9) gộp thành 14 nhóm cơ: Ngực, Vai, Tay trước, Tay sau, Cẳng tay, Bụng, Bụng chéo, Cơ thang, Xô, Lưng dưới, Mông, Đùi trước, Đùi sau, Bắp chân. Không tách vai trước/giữa/sau, lưng giữa hay đùi trong như danh sách cơ chi tiết của app.
- `RecoveryFull.dc.html` (màn 9b) dùng cùng khung nhưng tách thành 35 cơ theo bản đồ giải phẫu: cổ; cơ thang trên/giữa/dưới; vai trước/giữa/sau; ngực trên/dưới; cơ răng cưa; tay trước đầu dài/ngắn; tay sau đầu dài/ngoài/trong; cơ cánh tay quay; cẳng tay cơ gấp/cơ duỗi; bụng trên/dưới; bụng chéo; cơ dưới gai; xô; lưng dưới; mông lớn/nhỡ; đùi trước giữa/ngoài/trong; đùi trong; đùi sau ngoài/trong; bắp chân; cơ dép; cơ chày trước. Ngực, vai trước/giữa, cơ thang giữa/dưới và mông lớn/nhỡ được cắt từ mảnh gốc theo đường thẳng, nên ranh giới chỉ gần đúng.
- `RecoveryAnatomy.dc.html` (màn 9c) có 41 cơ: thêm cơ cánh tay, căng mạc đùi, cơ may, cơ thon, cơ mác và cơ tròn lớn so với màn 9b. Các vùng được cắt từ mảnh gốc theo đường cong (đường spline qua các điểm đặt tay), gồm cả ngực trên/dưới, vai trước/giữa, cơ thang giữa/dưới và mông lớn/nhỡ. Ranh giới theo vị trí giải phẫu, không vẽ lại từ một hình minh hoạ cụ thể nào.

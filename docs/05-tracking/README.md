# Theo dõi phát triển chức năng

Thư mục này trả lời ba câu hỏi: **chức năng nào đang làm, đang ở bước nào, và đã thay đổi những gì**. Mỗi chức năng có một hồ sơ riêng gồm BRD, hiện trạng (as-is), trạng thái đích (to-be), luồng, thiết kế, dữ liệu, tiêu chí chấp nhận, to-do và lịch sử.

| Muốn xem | Mở |
|---|---|
| Đang làm gì, chờ ai | [BOARD.md](BOARD.md) |
| Quy trình 10 giai đoạn, cổng duyệt, Định nghĩa Sẵn sàng / Xong | [WORKFLOW.md](WORKFLOW.md) |
| Đã thay đổi gì, khi nào | [CHANGELOG.md](CHANGELOG.md) |
| Hồ sơ từng chức năng | [features/](features/) |
| Mẫu hồ sơ mới | [templates/FEATURE.md](templates/FEATURE.md) |

## Hồ sơ hiện có

| Hồ sơ | Giai đoạn |
|---|---|
| [PRG-05 · PRG-06 Hôm nay v2: xem ngày trước, bộ lọc, thâm hụt](features/PRG-05-hom-nay-v2.md) | 3 Duyệt |
| [NUT-17 · NUT-18 · PRG-07 Mục tiêu có thời hạn, Giảm mỡ + tăng cơ, Kế hoạch chi tiết](features/NUT-17-ke-hoach-muc-tieu.md) | 3 Duyệt |
| [HLT-08 Calo buổi tập và phần ăn thêm ngày tập nhiều](features/HLT-08-calo-van-dong.md) | 3 Duyệt |
| [WRK-25 Tập v2: thẻ chỉ số mở bảng chi tiết](features/WRK-25-tap-v2.md) | 3 Duyệt |
| [UI-01 Icon sạch](features/UI-01-icon-sach.md) | 3 Duyệt |

## Mở một chức năng mới
1. Chép `templates/FEATURE.md` sang `features/<MÃ>-<ten-ngan>.md`.
2. Điền thông tin chung và mục 1 (BRD), thêm một dòng vào `BOARD.md` ở giai đoạn 0 hoặc 1.
3. Đi theo [WORKFLOW.md](WORKFLOW.md); mỗi lần chuyển giai đoạn: sửa BOARD + thêm dòng ở mục 12 của hồ sơ.
4. Khi phát hành: dòng mới trong `CHANGELOG.md`, cột Trạng thái trong `../FEATURES.md`.

## Liên hệ với tài liệu khác
- `../FEATURES.md`: danh mục **mọi** chức năng (kể cả chưa làm). Hồ sơ ở đây chỉ cho chức năng **đang làm** hoặc đã làm từ 12/2026.
- `../02-features/`: đặc tả gốc theo module. Hồ sơ dẫn về đó, không chép lại.
- `../03-design/screen-map.md`: màn ↔ mã. Canvas **AuraFit UI Preview** là nơi vẽ và duyệt giao diện.
- `../04-database/`: schema. Đổi schema vẫn theo quy ước ở đó.
- `../01-discovery/decisions.md`: quyết định đã chốt (`D-xxx`).

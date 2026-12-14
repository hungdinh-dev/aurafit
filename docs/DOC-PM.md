# Đọc tài liệu AuraFit theo thứ tự (dành cho PM)

> Lập 14/12/2026. File này chỉ nói **đọc gì, theo thứ tự nào, bỏ qua gì**. Mục lục đầy đủ ở [README.md](README.md).

## Tóm tắt một dòng

App đang chạy trên web tại https://aurafit-cxp.pages.dev (bản nhánh `main`). Danh mục chức năng [FEATURES.md](FEATURES.md) có 93 mã đã chạy, 12 mã mới làm một phần, 42 mã đề xuất chưa code. Bản iOS chưa phát hành.

## Lộ trình đọc

Đọc lần đầu khoảng 1 giờ (bước 1–4). Từ bước 5 trở đi chỉ đọc khi cần.

| Bước | Để biết | Đọc | Thời gian |
|---|---|---|---|
| 1 | Sản phẩm là gì, cho ai | [TONG_HOP.md](TONG_HOP.md) mục 0–3, rồi [00-vision/product-vision.md](00-vision/product-vision.md). Gặp từ lạ thì tra [00-vision/glossary.md](00-vision/glossary.md) | 15 phút |
| 2 | App **đã có** gì | Canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v), trang **"0 · Theo dõi"**: mỗi dòng là một màn, có mã chức năng, route và trạng thái. Sau đó lướt [FEATURES.md](FEATURES.md), chỉ đọc cột Trạng thái | 20 phút |
| 3 | Đang làm gì, **chờ bạn** gì | [05-tracking/BOARD.md](05-tracking/BOARD.md): cột "Chờ ai" = PO là việc của bạn. Rồi vài dòng đầu [05-tracking/CHANGELOG.md](05-tracking/CHANGELOG.md) (mới nhất ở trên) | 10 phút |
| 4 | Quy trình làm một chức năng, bạn duyệt ở đâu | [05-tracking/WORKFLOW.md](05-tracking/WORKFLOW.md) (10 giai đoạn, cổng duyệt), [05-tracking/templates/FEATURE.md](05-tracking/templates/FEATURE.md) (một hồ sơ gồm những gì), quy tắc vẽ trong [../CLAUDE.md](../CLAUDE.md) | 15 phút |
| 5 | Chi tiết một chức năng trước khi duyệt | Hồ sơ trong [05-tracking/features/](05-tracking/features/) nếu có, rồi đặc tả gốc của module (link ở tiêu đề từng mục trong `FEATURES.md`), rồi [01-discovery/decisions.md](01-discovery/decisions.md) cho các quyết định `D-xxx` liên quan | Khi cần |
| 6 | Vì sao công thức / con số như vậy | [01-discovery/research/](01-discovery/research/): dinh dưỡng và máy tính TDEE (01), tập luyện và game hoá (02), TDEE và thâm hụt vận động (05), calo buổi tập (06) | Khi cần |
| 7 | Lịch sử dự án theo ngày | [05-tracking/reports/BAO-CAO-THEO-NGAY.md](05-tracking/reports/BAO-CAO-THEO-NGAY.md) (04/06 → 13/12/2026) | Khi cần |
| 8 | Kỹ thuật, hạ tầng, chi phí | [03-design/web-first-plan.md](03-design/web-first-plan.md) (vì sao làm web trước), [03-design/web-deploy-cloudflare.md](03-design/web-deploy-cloudflare.md), [03-design/launch-plan.md](03-design/launch-plan.md) (ra mắt, Premium, chi phí AI), [04-database/README.md](04-database/README.md) | Khi cần |

## Việc thường gặp: mở file nào

| Bạn muốn | Mở |
|---|---|
| Xem một màn trông thế nào, đã chạy chưa | Canvas, trang theo nhóm mã (ONB, PRG, NUT, HLT, WRK, COA, cài đặt, admin) hoặc trang "Chưa triển khai" |
| Biết một mã chức năng đã làm chưa | [FEATURES.md](FEATURES.md), cột Trạng thái |
| Chốt các mã ghi "(đề xuất)" | [FEATURES.md](FEATURES.md), tìm chữ "đề xuất"; đồng ý thì bỏ chữ đó |
| Thêm ý tưởng mới | Chép [05-tracking/templates/FEATURE.md](05-tracking/templates/FEATURE.md), điền mục BRD, thêm một dòng vào `BOARD.md` |
| Trả lời câu hỏi đang chờ | Hồ sơ chức năng trong `05-tracking/features/`, mục câu hỏi `Q-…` |
| Xem đã phát hành gì tuần này | [05-tracking/CHANGELOG.md](05-tracking/CHANGELOG.md) |

## Không cần đọc

| File | Lý do |
|---|---|
| `legacy/` | Tài liệu bản cũ trước khi xây lại |
| `03-design/implementation-plan.md`, `mvp-roadmap.md`, `m0-checklist.md` | Kế hoạch gốc 11/2026 (iOS trước, M0 → M7). Thực tế đã chuyển sang web trước từ 10/12/2026 |
| `03-design/screen-map.md` | Dừng ở 10/12/2026. Dùng trang "0 · Theo dõi" trên canvas |
| `03-design/expansion-2026-12.md` | Đề xuất 12/2026, đã đưa vào `FEATURES.md` mục 10 |
| `03-design/audit/`, `01-discovery/open-questions.md` | Biên bản rà soát và hỏi đáp gốc; quyết định cuối cùng đã nằm trong `decisions.md` |
| `03-design/ui-preview/` | Bản sao mã nguồn mockup, dừng ở 11/12/2026. Canvas mới là bản chính |
| `02-features/*.md` (đọc hết) | Chỉ mở đúng module khi cần (bước 5) |

## Nguồn nào đúng khi hai file nói khác nhau

1. **Code đang chạy** trên https://aurafit-cxp.pages.dev.
2. **[FEATURES.md](FEATURES.md)** và **trang "0 · Theo dõi"** trên canvas (đối chiếu với code ngày 14/12/2026).
3. **[05-tracking/](05-tracking/README.md)**: BOARD, CHANGELOG, hồ sơ chức năng.
4. Đặc tả `02-features/`, quyết định `decisions.md`: mô tả ý định ban đầu, có thể đã đổi khi code.
5. `TONG_HOP.md` mục 4 trở đi, kế hoạch trong `03-design/`: kế hoạch gốc 11/2026.

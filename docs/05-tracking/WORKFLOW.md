# Quy trình phát triển một chức năng

Mỗi chức năng đi qua 10 giai đoạn. Chỉ chuyển sang giai đoạn sau khi qua **cổng** của giai đoạn hiện tại. Giai đoạn và lịch sử ghi trong hồ sơ chức năng (`features/<MÃ>-*.md`) và trên [BOARD.md](BOARD.md).

```mermaid
flowchart LR
  G0[0 Ý tưởng] --> G1[1 BRD] --> G2[2 Thiết kế] --> G3{3 Duyệt}
  G3 -- sửa --> G2
  G3 -- đồng ý --> G4[4 Kế hoạch kỹ thuật] --> G5[5 Đang code] --> G6[6 Review]
  G6 -- sửa --> G5
  G6 --> G7[7 Kiểm thử] --> G8[8 Phát hành] --> G9[9 Theo dõi]
  G9 -- cần cải tiến --> G0
```

| # | Giai đoạn | Làm gì | Đầu ra | Cổng để đi tiếp | Ai duyệt |
|---|---|---|---|---|---|
| 0 | Ý tưởng | Ghi vấn đề, nguồn (phản hồi, ảnh app khác) | Một dòng trên BOARD, hồ sơ từ template | Có vấn đề rõ ràng | PO |
| 1 | BRD | Mục 1–3 của hồ sơ: mục tiêu, câu chuyện, phạm vi, FR/BR, as-is, to-be | Hồ sơ mục 1–3 | Đủ FR và phạm vi, câu hỏi mở không chặn | PO |
| 2 | Thiết kế | Vẽ artboard trên canvas AuraFit UI Preview, đủ trạng thái (rỗng, đang tải, lỗi, sáng / tối) | Link artboard ở mục 5 | Mọi FR có màn tương ứng | – |
| 3 | Duyệt | PO xem canvas, comment trực tiếp | Ghi "Đã duyệt" + ngày ở mục 5 | PO đồng ý | PO |
| 4 | Kế hoạch kỹ thuật | Mục 6: dữ liệu, migration, API, file sẽ sửa; tách việc nhỏ | Mục 6 + To-do chi tiết | Không còn ẩn số về dữ liệu | Dev |
| 5 | Đang code | Nhánh `claude/<ten>` hoặc `feat/<ma>`; commit ghi mã chức năng | Code + test | Test chạy xanh, typecheck, lint | Dev |
| 6 | Review | `/code-review`, tự kiểm tra theo tiêu chí chấp nhận | PR | Không còn lỗi quan trọng | Dev / PO |
| 7 | Kiểm thử | Chạy tay trên web 375 px, sáng / tối, VoiceOver; mục 8 | Bảng kiểm thử đánh dấu ✅ | Mọi AC đạt | PO |
| 8 | Phát hành | Merge `main`, deploy Cloudflare Pages / Supabase | Dòng mới trong [CHANGELOG.md](CHANGELOG.md) | Bản chạy trên aurafit-cxp.pages.dev | PO |
| 9 | Theo dõi | Xem KPI ở mục 1.2, phản hồi người dùng | Ghi kết quả vào mục 12 | – | PO |

## Định nghĩa "Sẵn sàng code" (Definition of Ready)
- BRD có FR, BR, phạm vi trong / ngoài.
- Thiết kế đã duyệt, đủ trạng thái.
- Biết dữ liệu lấy từ đâu; nếu đổi schema đã có kế hoạch migration.
- Tiêu chí chấp nhận viết dạng Cho trước / Khi / Thì.

## Định nghĩa "Xong" (Definition of Done)
- Mọi AC đạt, test unit cho phần logic mới.
- `npm run typecheck`, `npm run lint`, `npm test` xanh.
- Chạy được trên web, sáng và tối, chữ vi và en.
- Cập nhật: hồ sơ (giai đoạn + lịch sử), `BOARD.md`, `CHANGELOG.md`, `docs/FEATURES.md` (cột trạng thái), `docs/03-design/screen-map.md` nếu có màn mới, `docs/04-database/` nếu đổi schema.

## Quy ước
- **Mã chức năng** theo `docs/FEATURES.md`. Chức năng mới chưa có mã: lấy số tiếp theo trong nhóm, đánh 💡 cho tới khi duyệt.
- **Commit / PR** ghi mã: `PRG-05: dải chọn ngày ở Hôm nay`.
- **Mỗi lần chuyển giai đoạn** thêm một dòng vào mục 12 của hồ sơ và sửa cột Giai đoạn trên BOARD.
- **Quyết định lớn** (đổi phạm vi, đổi dữ liệu) ghi `D-xxx` vào `docs/01-discovery/decisions.md`.

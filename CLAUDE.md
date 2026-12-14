# AuraFit – quy tắc cho Claude

## Vẽ thiết kế (UI, luồng, sơ đồ)

- **Luôn vẽ vào canvas "AuraFit UI Preview":** https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v (slug `82efee20-c840-4873-b140-2df10e56eafb`). Không tạo artifact thiết kế mới cho AuraFit.
- **Không làm trang v2, v3.** Bản mới của một màn đặt **ngay bên phải màn cũ, cùng trang, cùng hàng**. Tiêu đề bản cũ ghi "bản cũ, thay bằng …". Chỉ xoá bản cũ khi PO đồng ý.
- **Trang chia theo nhóm mã chức năng** (ONB, PRG, NUT, HLT, WRK, COA, cài đặt). Màn chưa có trong code nằm ở trang "Chưa triển khai"; khi màn đó được code thì chuyển nó về trang nhóm của nó.
- **Tiêu đề mỗi màn** theo mẫu: `<trạng thái> <số màn> · <tên> — <mã chức năng> · <route>`.
  Trạng thái: ✅ đã chạy trong app · 🟡 một phần · ⬜ chưa triển khai · ⏪ bản cũ đã thay.
- **Sau mỗi lần vẽ hoặc phát hành**, cập nhật bảng "0 · Theo dõi" (`Tracking.dc.html`): mã, màn, route, trạng thái. Mã mới phải có trong `docs/FEATURES.md` (hoặc ghi rõ là mã đề xuất).
- Không vẽ bản sáng / tối riêng: mỗi màn đã có tweak theme.

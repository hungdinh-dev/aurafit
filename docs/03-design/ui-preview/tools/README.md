# Công cụ cho bản xem trước

Chạy bằng Node 20+. Không phải code của app.

| Lệnh | Làm gì |
|---|---|
| `node tools/dc-lint.mjs *.dc.html` | Kiểm tra định dạng artboard, gồm cả lỗi `sc-for` đặt trong `<table>` / `<select>` (trình duyệt sẽ đẩy ra ngoài) |
| `node tools/normalize-tokens.mjs X.dc.html` | Thay dòng token `.af.dark{…}` / `.af.light{…}` bằng bộ token chuẩn trong `tools/design-system.md` |
| `node tools/mklight.mjs X.dc.html . Light light` | Tạo bản sao mặc định theme sáng `XLight.dc.html` |
| `node tools/mkindex.mjs canvas.json Index.dc.html` | Dựng lại trang Mục lục từ `canvas.json` |
| `node tools/build-canvas.mjs in.json layout.json . out.json` | Thêm trang, hàng màn và tiêu đề hàng vào `canvas.json` |
| `node tools/gallery.mjs ten 390 844 0.4 dark,light X.dc.html` | Dựng tĩnh nhiều màn ở cả hai theme vào một trang để soát (thư mục tạm của hệ điều hành) |
| `layout-check.js` | Chạy trong trang gallery: báo phần tử tràn khung, chữ tràn hộp, vùng chạm < 44 px |
| `node tools/contrast.mjs "#fg/#bg"` | Tính tỉ lệ tương phản WCAG |

`design-system.md`: bộ token sáng/tối, lớp kính và đặc tả thành phần dùng chung cho mọi màn mới.

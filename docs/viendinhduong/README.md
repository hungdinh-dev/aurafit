# NUT-15 · Danh mục thực phẩm AuraFit

Cập nhật ngày 16/12/2026. Supabase `aurafit` đã áp dụng migration và công bố dữ liệu. Mã app nằm trên nhánh `codex/food-catalog`, chưa phát hành. Dữ liệu lấy từ [món ăn](https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an) và [thực phẩm](https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham) của Viện Dinh dưỡng.

| Nguồn | Bản ghi nguồn | Công bố | Gộp vào bản khác | Chờ xác minh |
|---|---:|---:|---:|---:|
| AuraFit | 240 | 240 | 0 | 0 |
| VDD món theo phần | 1.092 | 1.071 | 2 | 19 |
| VDD thực phẩm trên 100 g ăn được | 853 | 834 | 0 | 19 |
| **Tổng** | **2.185** | **2.145** | **2** | **38** |

## Kết quả rà soát 879 mục

839 mục được công bố thêm, 2 mục gộp, 38 mục tạm giữ. Xem [báo cáo từng quyết định](review.json), [38 mục cần xác minh](pending.md) và [đối chiếu với 240 món](comparison.json).

| Món | Mã VDD gộp | Mã VDD giữ |
|---|---|---|
| Cơm rang thập cẩm | VPF-000004 | VPF-000009 |
| Xôi thịt thập cẩm | HAP-211082 | HAP-213056 |

Khóa so sánh gồm tên tiếng Việt giữ dấu, đơn vị tham chiếu, vùng, năng lượng và tập các chỉ số đã có kèm đơn vị. Chuẩn hóa tên chất tương đương, chẳng hạn lipid và chất béo. So sánh số 0 như một giá trị đã biết. Giữ cả ID nguồn và bản chi tiết khi gộp. Không cộng hay lấy trung bình.

- Cơm nắm có hai bản ghi cùng chỉ số chính nhưng khác đơn vị beta-caroten. Mỳ tim cật lệch magiê. Giữ riêng cả hai cặp theo mã.
- Nước mía theo phần có các mức 184, 228,9 và 269,4 kcal tùy nguồn vùng. Bản theo 100 g là một lựa chọn riêng. Không tự suy ra khối lượng một phần.
- Tên khớp bí danh của AuraFit chỉ giúp đối chiếu. Các ước tính AuraFit có khối lượng riêng. Tên hiện thêm vùng hoặc mã khi cần phân biệt.
- Hai bản ghi không có năng lượng và bốn bản ghi chỉ ghi 1 kcal, không có chỉ số chi tiết, đều được giữ lại để kiểm tra. 32 mục còn lại có số liệu năng lượng mâu thuẫn. Kiểm tra này là bước sàng lọc, không xác định số đúng để thay thế.

## Ô trống và số 0

Trong 1.905 mục VDD đang công bố, 397 thiếu ít nhất một giá trị đạm, carbohydrate hoặc chất béo. Danh mục giữ `NULL` cho trường thiếu hoặc đơn vị không dùng được. Khi nguồn ghi rõ 0, app hiển thị 0. Dấu — trong màn khẩu phần biểu thị chưa có số liệu. Bộ lọc theo chất chỉ nhận giá trị đã biết.

Khi thêm trực tiếp vào nhật ký, `meal_items` cũ vẫn yêu cầu số. App cộng phần đã biết, dùng 0 cho phần chưa rõ trong phép cộng và lưu các trường thiếu trong `clarifications` với dấu `food.missing`. Tổng ngày có thể thấp hơn thực tế. Combo và lưu món cá nhân chưa bảo đảm giữ dấu này. Thực đơn tự động vẫn dùng danh sách đã phân loại về chế độ ăn, dị ứng và giá.

## Dữ liệu và phiên bản

- [Món gốc](mon-an.json), [thực phẩm gốc](thuc-pham.json), [món đã chuẩn hóa](dish.json), [thực phẩm đã chuẩn hóa](ingredient.json). Trường `resolution.status` là quyết định cuối cùng. `issues` liệt kê dấu hiệu ban đầu, có thể có trên bản ghi đã công bố.
- `food_admin.food_import_staging` giữ bản gốc trong `payload.source_record`. `food_sources.merged_into` trỏ đến mã giữ. `food_nutrients` có 51.985 dòng, gồm giá trị nguồn và trường quy đổi bổ sung ở vị trí từ 1001. `food_servings` là view của đơn vị tham chiếu. Ứng dụng không có quyền vào schema này.
- `public.food_catalog` bật RLS. Người đăng nhập có quyền đọc. `food_catalog_v2()` trả 1.905 mục VDD. App bổ sung 240 món tích hợp, có bộ nhớ đệm v2 và bản ngoại tuyến. `food_catalog_v1()` giữ 1.066 mục VDD cho app cũ.
- Đã so khớp bản ngoại tuyến với toàn bộ RPC v2 dưới vai trò authenticated. Hai lần nhập cục bộ cho cùng số lượng. Dấu kiểm tra 41 bản ghi nhật ký trước và sau trùng khớp.

## Tạo lại bản dữ liệu

1. Dùng Node 24 ở thư mục gốc. Giữ hai JSON gốc khi tái tạo bản này. Chạy `node docs/viendinhduong/normalize.mjs` rồi rà soát [review.json](review.json). `export.mjs` chỉ dùng khi chủ động thay nguồn.
2. Chạy `node docs/viendinhduong/seed.mjs` để cập nhật bản ngoại tuyến. Tạo lại cả báo cáo chờ duyệt bằng `node docs/viendinhduong/pending.mjs`.
3. Trên database mới, áp dụng bốn migration danh mục theo thứ tự 20261216042004, 20261216042216, 20261216043105, 20261216044237. Không chạy lại migration đã áp dụng.
4. Chuyển đầu ra UTF-8 của `node docs/viendinhduong/seed.mjs sql` vào psql với ON_ERROR_STOP=1 bằng quyền quản trị. [publish.sql](publish.sql) kiểm tra số lượng của bản này. Nếu thay nguồn cần đối chiếu lại ID, ô trống, đơn vị và điều kiện kiểm tra trước khi công bố.

```sql
select origin, status, count(*) from food_admin.food_sources group by origin, status;
select id, merged_into from food_admin.food_sources where status = 'merged';
select id, payload #> '{resolution,reason}' from food_admin.food_import_staging where payload->>'status' = 'review';
```

# AuraFit · Kế hoạch AI cá nhân

## Quyết định và phạm vi

Bản cá nhân dùng từ PWA iPhone hoặc web trên máy có Codex. AuraFit chỉ gửi yêu cầu khi người dùng chọn ảnh hoặc bấm hỏi. Tiến trình Node trên máy gọi Codex CLI đăng nhập bằng ChatGPT. Suy luận diễn ra trên dịch vụ OpenAI. Không sao chép token ChatGPT và không cài API key vào ứng dụng. Hạn mức Codex phụ thuộc tài khoản và có thể dùng chung với công việc lập trình. Không đảm bảo chi phí bằng 0 nếu đã bật mua thêm lượt trên tài khoản.

Tài liệu chính thức về [xác thực](https://developers.openai.com/codex/auth), [codex exec](https://developers.openai.com/codex/noninteractive) và [thanh toán API riêng](https://help.openai.com/en/articles/9039756-billing-settings-in-chatgpt-vs-platform). Với dịch vụ tự động cho nhiều người, đánh giá lại phương án API và phê duyệt ngân sách trước khi bật.

## PWA iPhone

1. Máy tính Windows cần có Node 22 trở lên, Codex CLI đã đăng nhập ChatGPT, ứng dụng đã cài dependencies và apps/mobile/.env có cấu hình Supabase công khai. Chạy `npm run ai:iphone` trong thư mục gốc nếu dịch vụ chưa bật. Chờ SUBSCRIBED. Máy phải thức và có mạng. Không cần chung Wi-Fi. Không chạy đồng thời với ai:preview hay ai:local vì dùng chung cổng.
2. Mở tệp `%USERPROFILE%\.aurafit\pairing.txt` trên máy hoặc chạy `npm run ai:code`. Giữ mã này riêng tư vì người có mã có thể sử dụng hạn mức Codex qua dịch vụ. Dừng dịch vụ rồi chạy `npm run ai:iphone -- --rotate` nếu cần thay mã. Dịch vụ chạy nền có thể tắt trong Task Manager bằng PID của tiến trình node chạy iphone-ai.mjs.
3. Mở https://aurafit-cxp.pages.dev trên iPhone, cập nhật PWA và đăng nhập. Vào Thêm món hôm nay khi khay trống hoặc Tiến độ → Cân nặng → Ghi cân nặng. Mở nút ChatGPT, nhập mã 24 ký tự. Sau lần gửi thành công mã nằm trong sessionStorage theo tài khoản. Bấm Quên mã trước khi chia sẻ máy. Không đóng PWA trong lúc chờ.
4. Dùng Chụp và gửi ảnh hoặc Chọn và gửi ảnh. Tư vấn cần tải xong mục tiêu, nhật ký và kế hoạch. Chọn đúng nút ChatGPT để đi qua Codex. Ảnh và câu hỏi gửi qua Supabase Realtime Broadcast đã mã hoá AES-GCM bằng Web Crypto, máy tính giải mã trước khi gửi tới Codex. Mã không được gửi lên Realtime. Kênh broadcast dùng khoá công khai của dự án, không dùng quyền đặc biệt. Có thể quan sát kích thước và thời gian gửi. Mỗi gói tối đa 160.000 byte trước mã hoá. Giữ đồng hồ hai thiết bị đúng giờ. Không tạo bảng, không ghi nội dung vào cơ sở dữ liệu. Lượt Realtime và băng thông vẫn tính theo gói Supabase.

## Chạy và tắt trên máy tính

**Chạy nhanh với bản web đã build**. Chạy `npm run ai:preview` tại thư mục gốc, mở http://localhost:8092 rồi làm theo bước 4. Khi mã giao diện thay đổi cần chạy lại `npm run build:web`. Các bước 1–3 bên dưới dành cho chế độ phát triển.

1. Tại thư mục gốc chạy `codex login status`. Cần kết quả `Logged in using ChatGPT`. Nếu thiếu, đăng nhập bằng `codex login` trên máy riêng.
2. Chạy `npm run ai:local`. Giữ cửa sổ này mở. Mã ngẫu nhiên thay đổi mỗi lần chạy. Không chia sẻ mã.
3. Tại terminal khác chạy `npm run start --workspace @aurafit/mobile -- --web --localhost --port 8081`. Mở http://localhost:8081 và đăng nhập AuraFit. Cũng có thể dùng bản build mới qua `npm run preview:web --workspace @aurafit/mobile` trên cổng 8092.
4. Mở Thêm món của hôm nay khi khay trống hoặc mở Ghi cân nặng trong Tiến độ. Mở mục ChatGPT, dán mã và chọn thao tác. Chọn ảnh sẽ gửi ngay. Che tên, mã khách hàng và chi tiết nhận dạng trước khi chọn. Có thể chọn ảnh đã chụp từ điện thoại và chuyển sang máy.
5. Bấm Quên mã để xoá mã trong giao diện. Ctrl+C tại terminal dịch vụ để ngắt tất cả kết nối và xoá bộ nhớ đệm. Tắt trong khi yêu cầu đang chạy có thể để lại ảnh tạm trong thư mục hệ thống. Đóng bảng không thu hồi dữ liệu đã gửi.

## Ba luồng nghiệp vụ

| Luồng | Dữ liệu và hành vi hiện tại | Điều kiện nghiệm thu tiếp theo |
| --- | --- | --- |
| Quét món | Ảnh JPEG, tối đa 8 thành phần. Ước tính gram và kcal, đạm, carb, béo, đường từng phần. Chuyển vào bản nháp xác nhận hiện có. Không tự lưu ảnh hay bữa ăn. | Thử món Việt một đĩa, nhiều món, đồ uống và ảnh không có đồ ăn. So với cân bếp. Bổ sung vật chuẩn, câu hỏi về dầu và phần ăn, đối chiếu bảng thực phẩm trước khi lưu. |
| Tư vấn | Đọc mục tiêu, ngân sách còn lại do core tính từ nhật ký, bữa đang chọn và tối đa 10 món trong kế hoạch hôm nay chưa đánh dấu đã ăn. Chỉ gửi tên, bữa và số suất. Không gửi ID, lịch sử chat hoặc hồ sơ đầy đủ. Mỗi câu hỏi độc lập. | Thử thiếu kế hoạch, vượt ngân sách, thay đổi mục tiêu, món đã ghi và dị ứng. Bổ sung lọc dị ứng xác định bằng quy tắc, kiểm tra số liệu bằng core và nút đưa món vào khay sau khi xác nhận. |
| InBody | Trích cân nặng kg, khối lượng cơ xương kg và tỷ lệ mỡ %. Thiếu số liệu trả về trống. Xem lại rồi bấm điền kg vào form cân nặng và xác nhận ngày, sau đó mới lưu. | Kiểm tra phiếu có nhiều cột lịch sử, đơn vị lb, ảnh mờ và dấu phẩy thập phân. Thiết kế form chuyên biệt cho SMM, PBF, khối lượng mỡ, nước, BMR và ngày đo. Không ghi đè số đo cũ. |

Các nút chụp món cũ vẫn đi qua Supabase analyze-meal với nhà cung cấp mặc định Gemini. Hai đường gọi độc lập. Chọn mục ChatGPT để dùng Codex. Không tự gọi dịch vụ khác khi lỗi. Kết quả AI cần đối chiếu, không dùng để chẩn đoán.

## Giới hạn và dữ liệu

- Mã ghép nối 96 bit, chỉ lắng nghe 127.0.0.1:48731. Kiểm tra Host, Origin, mã, loại nội dung, kích thước và cấu trúc. Không chuyển tiếp biến môi trường API key. Mỗi lượt dùng thư mục tạm riêng, chỉ đọc, tắt shell, ứng dụng, plugin, tác nhân con và tìm kiếm web. Xoá thư mục sau khi xử lý. Không mở cổng qua LAN hoặc tunnel.
- Giới hạn tự đặt cho thử nghiệm là 1 lượt đang chạy, nghỉ 15 giây, 5 lượt/giờ, 20 lượt/24 giờ theo cửa sổ trượt. Lỗi sau khi gọi cũng tính lượt. Hạn mức lưu trong RAM và đặt lại khi dịch vụ khởi động lại. Kết quả trùng được dùng lại trong 5 phút trên cùng tiến trình. Không dùng chung dịch vụ giữa nhiều tài khoản.
- Giới hạn câu hỏi 400 ký tự, ảnh cạnh dài 1.280 px, JPEG tối đa 1.575.000 byte, yêu cầu tối đa 2.200.000 byte. Không gửi lịch sử. Yêu cầu trả lời dưới 120 từ, kiểm tra tối đa 1.200 ký tự. Đây là giới hạn dữ liệu, chưa phải giới hạn cứng token mô hình. Codex có chi phí ngữ cảnh nền lớn. Không tự thử lại khi lỗi. Thời gian chờ mỗi lệnh 90 giây.
- 403 kiểm tra mã và địa chỉ. 429 chờ hết giới hạn. 502 kiểm tra đăng nhập, hạn mức hoặc chất lượng ảnh. Không ghi nội dung yêu cầu hay kết quả vào log AuraFit. Quy định lưu dữ liệu của nhà cung cấp áp dụng riêng.

## Lộ trình trước khi mở rộng

1. **Kiểm thử trên máy**. Chạy `node --test apps/mobile/scripts/local-ai.test.mjs`, typecheck, lint và Jest. Dùng tài khoản thử để kiểm tra lưu, huỷ, sửa khẩu phần, đổi người dùng và mất mạng. Đối chiếu ít nhất 20 bữa đã cân và 10 phiếu đã ẩn danh. Ghi nhận sai số gram, tỷ lệ đọc đúng từng trường, thời gian chờ, số lượt và token. Chưa công bố độ chính xác khi chưa có kết quả.
2. **Hoàn thiện dữ liệu**. Thiết kế bảng số đo InBody có chủ sở hữu, thời điểm, đơn vị, nguồn, chính sách RLS, chống ghi trùng, sửa và xoá. Cập nhật migration, types, tài liệu DB và kiểm thử hai tài khoản. Chỉ lưu trường đã xác nhận. Không lưu ảnh gốc mặc định.
3. **Mở rộng nhiều người**. Giữ dịch vụ cá nhân cho một chủ máy. Đánh giá API riêng, xác minh JWT và duyệt ngân sách trước khi hỗ trợ nhiều người.
4. **Phát hành**. Bật thử riêng cho chủ tài khoản, quan sát lỗi và mức dùng bằng số đếm không chứa ảnh hoặc câu hỏi. Kiểm tra thủ công Safari, quyền camera, sửa trước lưu, xoá dữ liệu và quay lại nhập tay khi không có AI. Tắt qua công tắc tính năng khi vượt ngân sách hoặc sai số chưa đạt yêu cầu.

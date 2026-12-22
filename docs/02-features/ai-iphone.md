# Trợ lý AuraFit trên iPhone

Vào Thêm món hôm nay khi khay trống hoặc Tiến độ → Cân nặng → Ghi cân nặng. Mở mục AI, chọn nguồn xử lý. Mặc định chạy trên thiết bị. Không tự chuyển dịch vụ khi lỗi. Chụp từ nút chính trên web với quyền Owner sẽ mở bước xác nhận gửi Gemini. Kết quả là bản nháp, ảnh không được tải lên kho lưu trữ. Luồng mô tả bằng chữ riêng vẫn dùng analyze-text.

| Nguồn | Quét món | Hỏi về ăn uống | InBody |
| --- | --- | --- | --- |
| Trên máy | Nhận diện ba ứng viên, chọn món tương ứng và sửa khẩu phần | Lọc món có sẵn theo từ khóa, mục tiêu còn lại và hiển thị kế hoạch | Đọc ký tự tại máy, kiểm tra ba số và điền cân nặng |
| Gemini | Chỉ ảnh món ăn không có thông tin cá nhân | Chỉ gửi tên chủ đề định sẵn và mã ngôn ngữ. Phần cá nhân hóa chạy trên điện thoại | Không gửi phiếu hoặc số đo cho Google |
| ChatGPT | Qua máy tính | Câu hỏi tự do qua máy tính | Chỉ khi chủ động chọn ChatGPT, ảnh gửi qua máy tính |

## Chi phí và dữ liệu

- Đăng nhập bằng tài khoản có vai trò owner của AuraFit để hiện Gemini. Quyền này độc lập với chủ sở hữu ChatGPT Business. Không cần bật máy tính cho hai chế độ đầu. Vẫn cần mạng khi tải dữ liệu, mô hình hoặc gọi Gemini.
- Tại [Google AI Studio](https://aistudio.google.com/api-keys) chỉ dùng project Free tier không liên kết Billing. Đặt khóa tại Supabase Edge Functions Secrets với tên GEMINI_FREE_API_KEY. Không dùng tên GEMINI_API_KEY cho luồng này. Xóa riêng khóa mới nếu muốn ngắt. Không nâng hạng dự án. Dịch vụ không tự kiểm tra được trạng thái thanh toán. [Bảng giá](https://ai.google.dev/gemini-api/docs/pricing).
- [Điều khoản Google](https://ai.google.dev/gemini-api/terms) giới hạn dịch vụ cho mục đích phát triển chuyên nghiệp, người đủ 18 tuổi tại khu vực được phép. Không gửi ảnh người, tên, hồ sơ, tài liệu, số đo hay thông tin nhạy cảm đến dịch vụ miễn phí. Google có thể dùng nội dung để cải thiện dịch vụ. Chế độ thử nghiệm này chỉ dành cho chủ dự án phát triển ứng dụng. Không dùng để chẩn đoán hoặc tư vấn y tế.
- Edge Function aurafit-free kiểm tra JWT, người dùng và vai trò, chỉ gọi gemini-3.1-flash-lite. Dùng ai_requests lưu trạng thái, token và thời gian, không ghi ảnh, văn bản hay phản hồi. Mỗi lần gọi lên Google kể cả lỗi tính vào hạn mức. Dùng khóa chính theo cửa sổ 30 giây chống gửi đồng thời. Nghỉ 30 giây, tối đa 5 lượt/giờ, 10 ảnh và 15 câu hỏi/24 giờ. Mỗi ảnh JPEG tối đa 1.575.000 byte. Tối đa 900 token đầu ra cho ảnh, 240 cho chủ đề. Cache kết quả 5 phút trong phiên theo người dùng và nội dung. Hạn mức Google có thể thấp hơn.
- Khi đổi nguồn hoặc không đọc được dữ liệu, tiếp tục bằng nhập tay. Mọi bữa ăn, cân nặng đều cần kiểm tra và bấm lưu. Không dùng kết quả ước lượng để thay thế cân thực phẩm.

## Thành phần chạy trực tiếp

- [MobileNet V2 Food101](https://huggingface.co/AlexKoff88/mobilenet_v2_food101) của AlexKoff88, bản 7d05d3878ee7f2aad7ad159018a8e5fdb4953d41, Apache 2.0. Bản ONNX v2 xuất lại từ state_dict của pytorch_model.bin (bỏ tiền tố module., torchvision MobileNet V2, 101 lớp, eval, opset 17), SHA-256 14e5aab33b86c361b218887d284e3cf75432ccf1892d24677679d6d5ce7cdf6f. Nhận diện 101 nhãn, hạn chế với món Việt, không đo khối lượng. Dùng ONNX Runtime Web trên một luồng.
- Tesseract.js với dữ liệu tiếng Anh. Chụp gần phần Weight, SMM, PBF có nhãn và số cùng dòng, đơn vị kg và %. Không tự động chọn giữa các cột lịch sử hoặc chuyển pound. Xem lại trước khi lưu.
- npm run build:web sao chép tài nguyên nội bộ, không cần CDN khi xử lý ảnh. Khi chạy Expo dev, chạy node apps/mobile/scripts/device-assets.mjs trước.
